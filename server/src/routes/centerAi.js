import { Router } from 'express';
import multer from 'multer';
import { HttpError, errors } from '../errors.js';
import { requireRole } from '../auth/middleware.js';
import { assertManageableCenter } from './centerSchedules.js';
import { createAiParserService } from '../services/aiParserService.js';
import { createAiRecommendService } from '../services/aiRecommendService.js';
import { createAiScheduleService } from '../services/aiScheduleService.js';

// AI API
//   공개/회원 POST /ai/recommend-centers                     (자연어 기반 2단계 체육센터 추천)
//   회원      POST /ai/weekly-timetable                      (내 등록 센터 기반 맞춤 주간 운동 시간표)
//   회원/운영 POST /ai/parse-center-info                     (홈페이지 URL 기반 센터 기본 정보 자동 추출)
//   운영자    POST /centers/:centerId/ai/parse-discounts-url   (URL 기반 할인·혜택 표 추출)
//             POST /centers/:centerId/ai/parse-schedules-image (일정표 이미지 기반 월간 일정 추출)

const MAX_IMAGE_BYTES = 10 * 1024 * 1024; // 10MB
const ALLOWED_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);

function detectImageSignature(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 12) return null;
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) return 'image/jpeg';
  if (
    buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47
    && buffer[4] === 0x0d && buffer[5] === 0x0a && buffer[6] === 0x1a && buffer[7] === 0x0a
  ) {
    return 'image/png';
  }
  if (
    buffer.subarray(0, 4).toString('ascii') === 'RIFF'
    && buffer.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return 'image/webp';
  }
  return null;
}

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_IMAGE_BYTES,
    files: 1,
  },
  fileFilter(_req, file, cb) {
    if (!ALLOWED_MIME_TYPES.has(file.mimetype)) {
      cb(errors.validation({ image: 'JPG, PNG, WEBP 형식의 이미지 파일만 업로드할 수 있습니다.' }));
      return;
    }
    cb(null, true);
  },
});

function handleImageUpload(req, res, next) {
  upload.single('image')(req, res, (err) => {
    if (!err) {
      next();
      return;
    }
    if (err instanceof HttpError) {
      next(err);
      return;
    }
    if (err?.code === 'LIMIT_FILE_SIZE') {
      next(new HttpError(413, 'FILE_TOO_LARGE', '이미지 파일 크기는 최대 10MB까지 업로드할 수 있습니다.', {
        image: '10MB 이하의 이미지 파일을 선택해 주세요.',
      }));
      return;
    }
    next(errors.validation({ image: '이미지 업로드 형식을 확인해 주세요.' }));
  });
}

function parseOptionalYearMonth(body) {
  const rawYear = body?.year;
  const rawMonth = body?.month;
  let year = null;
  let month = null;
  const fieldErrors = {};

  if (rawYear !== undefined && rawYear !== null && String(rawYear).trim() !== '') {
    const parsed = Number(rawYear);
    if (!Number.isInteger(parsed) || parsed < 2000 || parsed > 2100) {
      fieldErrors.year = '연도는 2000~2100 사이의 정수여야 합니다.';
    } else {
      year = parsed;
    }
  }
  if (rawMonth !== undefined && rawMonth !== null && String(rawMonth).trim() !== '') {
    const parsed = Number(rawMonth);
    if (!Number.isInteger(parsed) || parsed < 1 || parsed > 12) {
      fieldErrors.month = '월은 1~12 사이의 정수여야 합니다.';
    } else {
      month = parsed;
    }
  }
  if (Object.keys(fieldErrors).length) throw errors.validation(fieldErrors);
  return { year, month };
}

export function centerAiRouter({ db, config = {}, aiParser, aiRecommender, aiScheduler } = {}) {
  const router = Router();
  const geminiConfig = {
    apiKey: config.gemini?.apiKey || '',
    model: config.gemini?.model || 'gemini-3.5-flash-lite',
    useVertexAi: Boolean(config.gemini?.useVertexAi),
  };
  const parser = aiParser || createAiParserService(geminiConfig);
  const recommender = aiRecommender || createAiRecommendService(geminiConfig);
  const scheduler = aiScheduler || createAiScheduleService(geminiConfig);

  // ── 0. 공개/회원: 자연어 기반 2단계 체육센터·시설 추천 ───────────
  router.post('/ai/recommend-centers', async (req, res) => {
    const result = await recommender.recommendCenters(db, {
      query: req.body?.query,
      latitude: req.body?.latitude,
      longitude: req.body?.longitude,
      radiusKm: req.body?.radiusKm,
    });
    res.json(result);
  });

  // ── 0-2. 회원: 내 등록 센터 기반 AI 맞춤 주간 운동 시간표 생성 ───
  router.post('/ai/weekly-timetable', requireRole('USER', 'CENTER_OPERATOR'), async (req, res) => {
    const result = await scheduler.generateWeeklyTimetable(db, req.user.id, req.body);
    res.json(result);
  });

  // ── 0-3. 회원·운영자·관리자: 홈페이지 URL 기반 센터 기본 정보 자동 추출 ──
  router.post(
    '/ai/parse-center-info',
    requireRole('USER', 'CENTER_OPERATOR', 'ADMIN'),
    async (req, res) => {
      const url = typeof req.body?.url === 'string' ? req.body.url.trim() : '';
      if (!url) {
        throw errors.validation({ url: '분석할 홈페이지 URL을 입력해 주세요.' });
      }
      const result = await parser.parseCenterInfoFromUrl(url);
      res.json(result);
    },
  );

  // ── 1. URL 기반 할인·혜택 추출 ───────────────────────────────────
  router.post(
    '/centers/:centerId/ai/parse-discounts-url',
    requireRole('CENTER_OPERATOR', 'ADMIN'),
    async (req, res) => {
      const { centerId } = req.params;
      await assertManageableCenter(db, req.user, centerId);

      const url = typeof req.body?.url === 'string' ? req.body.url.trim() : '';
      if (!url) {
        throw errors.validation({ url: '분석할 웹페이지 URL을 입력해 주세요.' });
      }

      const result = await parser.parseDiscountsFromUrl(url);
      res.json(result);
    },
  );

  // ── 2. 일정표 이미지 기반 월간 일정 추출 ─────────────────────────
  router.post(
    '/centers/:centerId/ai/parse-schedules-image',
    requireRole('CENTER_OPERATOR', 'ADMIN'),
    handleImageUpload,
    async (req, res) => {
      const { centerId } = req.params;
      await assertManageableCenter(db, req.user, centerId);

      const file = req.file;
      if (!file || !file.buffer?.length) {
        throw errors.validation({ image: '분석할 일정표 이미지 파일을 선택해 주세요.' });
      }

      const detectedMime = detectImageSignature(file.buffer);
      if (!detectedMime || !ALLOWED_MIME_TYPES.has(detectedMime)) {
        throw errors.validation({ image: '유효한 JPG, PNG, WEBP 이미지 파일만 업로드할 수 있습니다.' });
      }

      const { year, month } = parseOptionalYearMonth(req.body);
      const result = await parser.parseSchedulesFromImage({
        buffer: file.buffer,
        mimeType: detectedMime,
        year,
        month,
      });
      res.json(result);
    },
  );

  return router;
}
