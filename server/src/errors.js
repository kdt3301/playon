// API 명세(PLAYON_API_SPEC.md 공통 계약)의 오류 형식:
// {"error":{"code":"BOOKING_CONFLICT","message":"...","fieldErrors":{},"requestId":"..."}}

export class HttpError extends Error {
  constructor(status, code, message, fieldErrors = {}) {
    super(message);
    this.name = 'HttpError';
    this.status = status;
    this.code = code;
    this.fieldErrors = fieldErrors;
  }
}

export const errors = {
  validation: (fieldErrors, message = '입력값을 확인해 주세요.') => new HttpError(400, 'VALIDATION_FAILED', message, fieldErrors),
  unauthenticated: (message = '로그인이 필요합니다.') => new HttpError(401, 'UNAUTHENTICATED', message),
  forbidden: (message = '접근 권한이 없습니다.') => new HttpError(403, 'FORBIDDEN', message),
  notFound: (message = '요청한 대상을 찾을 수 없습니다.') => new HttpError(404, 'NOT_FOUND', message),
  conflict: (code = 'CONFLICT', message = '현재 상태와 충돌하여 처리할 수 없습니다.') => new HttpError(409, code, message),
  unprocessable: (code, message) => new HttpError(422, code, message),
};

export function notFoundHandler(req, res, next) {
  next(new HttpError(404, 'NOT_FOUND', '존재하지 않는 API입니다.'));
}

// eslint-disable-next-line no-unused-vars
export function errorHandler(error, req, res, next) {
  let httpError = error;
  if (error?.type === 'entity.parse.failed') httpError = new HttpError(400, 'VALIDATION_FAILED', '요청 본문(JSON) 형식이 올바르지 않습니다.');
  else if (error?.type === 'entity.too.large') httpError = new HttpError(413, 'PAYLOAD_TOO_LARGE', '요청 본문이 너무 큽니다.');
  else if (!(error instanceof HttpError)) {
    // 원본 오류(쿼리, 비밀번호, 토큰 등)는 응답에 노출하지 않고 서버 로그에만 남깁니다.
    console.error(`[${req.id}]`, error);
    httpError = new HttpError(500, 'INTERNAL_ERROR', '일시적인 오류가 발생했습니다. 잠시 후 다시 시도해 주세요.');
  }
  res.status(httpError.status).json({
    errorCode: httpError.code,
    error: {
      code: httpError.code,
      errorCode: httpError.code,
      message: httpError.message,
      fieldErrors: httpError.fieldErrors || {},
      requestId: req.id,
    },
  });
}
