export class ApiNotConnectedError extends Error {
  constructor() {
    super('서비스를 현재 이용할 수 없습니다.');
    this.name = 'ApiNotConnectedError';
  }
}

// TODO: 각 서비스 함수를 실제 서버 연동으로 교체합니다.
// URL/HTTP 규격/서버 응답 구조는 확정하지 않습니다. 가짜 빈 배열도 반환하지 않습니다.
export async function notConnected() {
  throw new ApiNotConnectedError();
}
