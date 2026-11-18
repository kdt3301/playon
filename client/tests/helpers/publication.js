// 격리된 Vite SSR 저장소에서만 테스트용 콘텐츠를 승인합니다. 실제 사용자 저장소에 접근하지 않습니다.
export async function publishFixture(server,kind,id,publicVisible=true){
 const {governanceStore}=await server.ssrLoadModule('/src/Services/governanceState.js');
 const {mockAccounts}=await server.ssrLoadModule('/src/Data/MockAccounts.js');
 const admin=mockAccounts.find(row=>row.role==='ADMIN');
 governanceStore.force({...admin,isMock:true},kind,id,!publicVisible,'격리 회귀 테스트 공개 상태 설정');
}
