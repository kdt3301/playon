// 같은 출처의 프로그램/신청/시설/예약은 동일한 잠금을 사용합니다.
// 서버/다른 브라우저에는 적용되지 않습니다. 실제 동시성은 DB 트랜잭션이 필요합니다.
export async function withMockWriteLock(operation, environment=globalThis) {
 if(typeof environment.window==='undefined')return operation(); // 격리된 Node/SSR 검사
 const locks=environment.navigator?.locks;
 if(!locks?.request)throw new Error('이 브라우저에서는 안전한 개발용 저장 잠금을 사용할 수 없어 작업을 중단했습니다. Web Locks 지원 환경에서 다시 시도해 주세요.');
 return locks.request('playon.dev.programsAndReservations.v1',{mode:'exclusive'},operation);
}
