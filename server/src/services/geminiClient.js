import { GoogleGenAI } from '@google/genai';
import { HttpError } from '../errors.js';

export const DEFAULT_GEMINI_MODEL = 'gemini-3.5-flash-lite';
const FALLBACK_GEMINI_MODELS = Object.freeze([
  'gemini-3.5-flash',
  'gemini-2.5-flash-lite',
]);

export const AI_ERROR_MESSAGES = Object.freeze({
  AI_QUOTA_EXCEEDED: '현재 AI 무료 호출 한도(토큰)를 일시적으로 초과했습니다. 약 1분 후 다시 시도해 주세요.',
  URL_FETCH_FAILED: '해당 홈페이지에서 정보를 불러올 수 없습니다. URL을 확인하거나 직접 입력(또는 이미지 분석)을 이용해 주세요.',
  AI_AUTH_ERROR: 'AI API 인증에 실패했습니다. 서버 API 키 설정을 확인해 주세요.',
  AI_UNKNOWN_ERROR: 'AI 분석 중 일시적인 오류가 발생했습니다. 잠시 후 다시 시도해 주세요.',
});

function sanitizeErrorMessage(rawMessage, apiKey = '') {
  let msg = String(rawMessage || 'Unknown Gemini error');
  if (apiKey) {
    msg = msg.split(apiKey).join('[REDACTED]');
  }
  // 혹시 URL 쿼리 등에 키 문자열이 섞여 있을 경우 마스킹
  msg = msg.replace(/(?:AIza|AQ\.)[A-Za-z0-9._-]{10,}/g, '[REDACTED_KEY]');
  return msg;
}

export function logAiError({ stage = 'gemini', model = '', err, apiKey = '' }) {
  if (process.env.NODE_ENV === 'test') return;
  const status = err?.status ?? err?.statusCode ?? err?.code ?? 'N/A';
  const name = err?.name || 'Error';
  const safeMessage = sanitizeErrorMessage(err?.message, apiKey);
  console.error(`[AI][${stage}] model=${model || DEFAULT_GEMINI_MODEL} status=${status} name=${name} message=${safeMessage}`);
}

function isTransientHighDemandError(err) {
  const status = Number(err?.status ?? err?.statusCode ?? err?.code ?? 0);
  const msg = String(err?.message || '');
  return status === 503 || /503|UNAVAILABLE|high demand|overloaded/i.test(msg);
}

export function mapGeminiError(err, {
  stage = 'gemini',
  model = DEFAULT_GEMINI_MODEL,
  apiKey = '',
  defaultMessage = AI_ERROR_MESSAGES.AI_UNKNOWN_ERROR,
} = {}) {
  if (err instanceof HttpError) return err;
  logAiError({ stage, model, err, apiKey });

  const status = Number(err?.status ?? err?.statusCode ?? err?.code ?? 0);
  const msg = String(err?.message || '');

  if (status === 429 || /429|RESOURCE_EXHAUSTED|Too Many Requests|quota|rate.?limit/i.test(msg)) {
    return new HttpError(429, 'AI_QUOTA_EXCEEDED', AI_ERROR_MESSAGES.AI_QUOTA_EXCEEDED);
  }
  if (status === 401 || status === 403 || /API_KEY_INVALID|API key not valid|PERMISSION_DENIED/i.test(msg)) {
    return new HttpError(503, 'AI_AUTH_ERROR', AI_ERROR_MESSAGES.AI_AUTH_ERROR);
  }
  if (status === 404 || /NOT_FOUND|no longer available|is not found for API version/i.test(msg)) {
    return new HttpError(
      502,
      'AI_UNKNOWN_ERROR',
      `설정된 AI 모델(${model})을 사용할 수 없습니다. GEMINI_MODEL 설정을 확인해 주세요.`,
    );
  }
  if (err?.name === 'TimeoutError' || err?.name === 'AbortError' || /timeout|timed out/i.test(msg)) {
    return new HttpError(504, 'AI_UNKNOWN_ERROR', 'AI 응답 시간이 초과되었습니다. 잠시 후 다시 시도해 주세요.');
  }
  return new HttpError(502, 'AI_UNKNOWN_ERROR', defaultMessage || AI_ERROR_MESSAGES.AI_UNKNOWN_ERROR);
}

export function parseJsonLoose(rawText) {
  if (!rawText || typeof rawText !== 'string') return null;
  const cleaned = rawText
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
  try {
    return JSON.parse(cleaned);
  } catch {
    const start = cleaned.indexOf('{');
    const end = cleaned.lastIndexOf('}');
    if (start >= 0 && end > start) {
      try {
        return JSON.parse(cleaned.slice(start, end + 1));
      } catch {
        return null;
      }
    }
    return null;
  }
}

export function createGeminiClient({
  apiKey = '',
  model = DEFAULT_GEMINI_MODEL,
  useVertexAi = false,
  generateContent = null,
} = {}) {
  const resolvedModel = (model || DEFAULT_GEMINI_MODEL).trim() || DEFAULT_GEMINI_MODEL;
  let cachedSdkClient = null;

  function ensureConfigured() {
    if (!generateContent && !apiKey) {
      throw new HttpError(503, 'AI_AUTH_ERROR', 'AI 서비스 설정(GEMINI_API_KEY)이 필요합니다.');
    }
  }

  function getSdkClient() {
    ensureConfigured();
    if (!cachedSdkClient) {
      cachedSdkClient = useVertexAi
        ? new GoogleGenAI({ vertexai: true, apiKey })
        : new GoogleGenAI({ apiKey });
    }
    return cachedSdkClient;
  }

  async function callModel(targetModel, { contents, responseSchema, temperature }) {
    const requestPayload = {
      model: targetModel,
      contents,
      config: {
        responseMimeType: 'application/json',
        responseSchema,
        temperature,
      },
    };
    const response = typeof generateContent === 'function'
      ? await generateContent(requestPayload)
      : await getSdkClient().models.generateContent(requestPayload);

    const rawText = typeof response === 'string' ? response : response?.text;
    return { rawText, parsed: parseJsonLoose(rawText), usedModel: targetModel };
  }

  async function generateJson({
    contents,
    responseSchema,
    temperature = 0.1,
    stage = 'gemini',
    defaultErrorMessage = AI_ERROR_MESSAGES.AI_UNKNOWN_ERROR,
  }) {
    ensureConfigured();
    try {
      return await callModel(resolvedModel, { contents, responseSchema, temperature });
    } catch (err) {
      // 실제 Gemini API 호출 시 503 UNAVAILABLE(모델 일시 과부하)가 발생하면 대체 경량 모델로 1회 자동 재시도
      // (429 할당량 초과는 추가 호출하지 않고 즉시 AI_QUOTA_EXCEEDED 반환, 테스트 목 주입 시 재시도 안 함)
      if (!generateContent && isTransientHighDemandError(err)) {
        logAiError({ stage: `${stage}:primary-503`, model: resolvedModel, err, apiKey });
        const fallbackModel = FALLBACK_GEMINI_MODELS.find(m => m !== resolvedModel);
        if (fallbackModel) {
          try {
            return await callModel(fallbackModel, { contents, responseSchema, temperature });
          } catch (fallbackErr) {
            throw mapGeminiError(fallbackErr, {
              stage: `${stage}:fallback`,
              model: fallbackModel,
              apiKey,
              defaultMessage: defaultErrorMessage,
            });
          }
        }
      }

      throw mapGeminiError(err, {
        stage,
        model: resolvedModel,
        apiKey,
        defaultMessage: defaultErrorMessage,
      });
    }
  }

  return {
    model: resolvedModel,
    ensureConfigured,
    generateJson,
  };
}
