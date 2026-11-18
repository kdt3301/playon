import { koreaToday } from '../Utils/programs.js';
import { governanceStore,configureGovernance } from './governanceState.js';
import { createProgramStore } from './programStoreCore.js';
import { centerApplicationStore } from './centerApplicationApi.js';
import { sessionStore } from './sessionStore.js';
import { createMockStorage,subscribeMockStorageChanges } from './mockStorage.js';
import { mockEnrollments,mockFacilityReservations,mockMember } from '../Data/MockMember.js';
import { mockCenterOperators } from '../Data/MockCenterOperators.js';
import { mockFacilityCatalog,legacyFacilityLinks } from '../Data/MockFacilities.js';
import { imageStorage } from './imageStorage.js';
import { withMockWriteLock } from './mockWriteLock.js';
let storage=null;if(import.meta.env.DEV){try{storage=globalThis.localStorage;}catch{/* 메모리로 동작 */}}
function centers(){const state=centerApplicationStore.getSnapshot();return state.managedCenters.map(center=>{const application=state.applications.find(row=>row.id===center.id);return{...center,ownerId:application?.ownerId||mockCenterOperators[center.id],binding:application?`${center.id}:${application.submittedAt}`:`seed:${center.id}`};});}
export const programStore=createProgramStore({autoMigrateNumbers:false,contentPolicy:governanceStore.contentPolicy,enabled:import.meta.env.DEV,getCenters:centers,
 seedEnrollments:mockEnrollments.map(row=>({...row,memberId:mockMember.id,programId:null,isMock:true,isLegacyFixture:true})),
 seedFacilities:mockFacilityReservations.map(row=>({...row,memberId:mockMember.id,isMock:true,isLegacyFixture:true})),
 seedFacilityCatalog:mockFacilityCatalog,legacyFacilityLinks,
 persistence:import.meta.env.DEV&&storage?createMockStorage(storage,'playon.dev.programsAndReservations.v1'):null,
 createImage:file=>imageStorage.createUrl(file),releaseImage:url=>imageStorage.releaseUrl(url),
});
configureGovernance({getCenters:centers,getResources:kind=>kind==='program'?programStore.getSnapshot().programs:programStore.getSnapshot().facilityCatalog,getWarnings:centerId=>[...programStore.getSnapshot().facilities.filter(row=>row.centerId===centerId&&row.date>=koreaToday()&&!row.status.includes('취소')).map(row=>`예약 ${row.date} ${row.time}`),...programStore.getSnapshot().consultations.filter(row=>row.centerId===centerId&&!['상담 취소','수강 확정'].includes(row.status)).map(row=>`진행 상담 ${row.programName}`)]});
const unsubscribeImages=imageStorage.subscribe(()=>programStore.setImageWarning(imageStorage.getWarning()));
export async function restoreResourceImages(){
 if(!import.meta.env.DEV)return;
 const snapshot=programStore.getSnapshot();
 await Promise.all([['program',snapshot.programs],['facility',snapshot.facilityCatalog]].flatMap(([kind,rows])=>rows.filter(row=>row.imageId&&!row.deleted&&!row.imageUrl).map(async row=>{
  try{const blob=await imageStorage.get(row.imageId);if(blob)programStore.attachImage(kind,row.id,row.imageId,imageStorage.createUrl(blob));else programStore.setImageWarning('저장된 이미지를 찾을 수 없습니다. 운영자 화면에서 이미지를 다시 선택해 주세요.');}
  catch(error){programStore.setImageWarning(error.message);}
 })));
}
// 번호 보완도 신규 신청·예약과 같은 출처 잠금 안에서 처리합니다.
export const imageReady=import.meta.env.DEV?withMockWriteLock(()=>{if(typeof window!=='undefined'&&!storage)throw new Error('예약번호 저장소를 확인할 수 없습니다.');programStore.migrateNumbers();}).catch(error=>programStore.setImageWarning(error.message)).then(restoreResourceImages):Promise.resolve();
// 외부 변경을 자동 병합하지 않습니다. 오래된 탭은 쓰기를 거부하고 재확인을 요구합니다.
const unsubscribeStorage=import.meta.env.DEV&&typeof window!=='undefined'?subscribeMockStorageChanges(window,storage,'playon.dev.programsAndReservations.v1',()=>programStore.checkForExternalChanges()):()=>{};
if(import.meta.hot)import.meta.hot.dispose(unsubscribeStorage);
export const withProgramWrite=operation=>{
 const requested=sessionStore.getSnapshot();
 return withMockWriteLock(()=>{
  const current=sessionStore.getSnapshot();
  if(current.user!==requested.user||current.source!==requested.source)throw new Error('대기 중 로그인 정보가 변경되었습니다. 내용을 확인하고 다시 시도해 주세요.');
  if(typeof window!=='undefined'&&!storage)throw new Error('브라우저 저장소를 확인할 수 없어 변경을 저장하지 않았습니다. 저장 권한을 확인해 주세요.');
  governanceStore.assertCurrent();if(programStore.checkForExternalChanges())throw new Error('다른 탭에서 콘텐츠가 변경되었습니다. 새로고침 후 확인해 주세요.');return operation();
 });
};
if(import.meta.hot)import.meta.hot.dispose(()=>{unsubscribeImages();const state=programStore.getSnapshot();[...state.programs,...state.facilityCatalog].forEach(row=>{if(row.imageUrl)imageStorage.releaseUrl(row.imageUrl);});});
export function requireProgramMockUser(){const session=sessionStore.getSnapshot();if(!import.meta.env.DEV||session.source!=='mock'||!session.user?.isMock)throw new Error('프로그램 API 연결 전에는 개발용 Mock 계정에서만 처리할 수 있습니다.');if(governanceStore.memberPolicy(session.user.id).restricted)throw new Error('이용 제한된 계정입니다.');return session.user;}
// TODO: 실제 API로 교체할 때 서버 인증·센터 소유권·정원 트랜잭션을 검증해야 합니다.
