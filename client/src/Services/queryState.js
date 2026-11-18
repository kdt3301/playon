import { ApiNotConnectedError } from './apiConnection.js';

// 화면용 목록을 검증하며, 잘못된 응답을 빈 배열로 대체하지 않습니다.
export function requireList(data) {
  if (!Array.isArray(data)) throw new Error('목록 데이터 형식을 확인해야 합니다.');
  return data;
}

export function resolveQueryData(data) {
  if (data === undefined) throw new Error('서비스 어댑터의 반환값이 없습니다.');
  return { status: Array.isArray(data) && data.length === 0 ? 'empty' : 'success', data, error: null };
}

export function resolveQueryError(error) {
  return { status: error instanceof ApiNotConnectedError ? 'unavailable' : 'error', data: null, error };
}
