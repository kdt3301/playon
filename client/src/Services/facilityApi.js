import { governanceStore } from './governanceState.js';
import { roleOf } from '../Utils/roles.js';
import { requestApproval } from './governanceApi.js';
import { notConnected } from './apiConnection.js';
import { programStore,requireProgramMockUser,withProgramWrite } from './programState.js';
import { saveResourceImage } from './resourceImages.js';
export const getFacilities=async({id:date}={})=>import.meta.env.DEV?programStore.getFacilities(date):notConnected();
export const getFacility=async({id,date})=>import.meta.env.DEV?programStore.getFacility(id,date):notConnected();
export const getFacilitySlots=async({facilityId,date})=>import.meta.env.DEV?programStore.getFacilitySlots(facilityId,date):notConnected();
export const saveFacility=async payload=>withProgramWrite(()=>{const user=requireProgramMockUser();if(payload.values.managementStatus==='INACTIVE')throw new Error('비공개 전환은 승인 요청을 이용해 주세요.');const previous=programStore.getSnapshot().facilityCatalog.find(row=>row.id===payload.id);if(payload.id&&!programStore.getOwnedFacilities(user).some(row=>row.id===payload.id))throw new Error('본인 소유의 승인된 센터 시설만 수정할 수 있습니다. 센터 운영자 연결 상태를 확인해 주세요.');return saveResourceImage(payload.file,previous,imageId=>{if(requireProgramMockUser().id!==user.id)throw new Error('로그인 정보가 변경되었습니다.');return programStore.saveFacility(user,payload.values,payload.file,payload.id,payload.imageAction,imageId,{initialVisibility:roleOf(user)==='ADMIN'?'PUBLIC':'PRIVATE'});});});
export const deleteFacility=async()=>{throw new Error('데이터 삭제 대신 공개 상태 변경 승인을 요청해 주세요.');};
export const reserveFacility=async({id,draft})=>withProgramWrite(()=>programStore.reserveFacility(requireProgramMockUser(),id,draft));
export const getOwnedFacilityReservations=async id=>programStore.getFacilityReservations(facilityOperator(),id);
export const getOwnedFacilityBlocks=async id=>programStore.getFacilityBlocks(facilityOperator(),id);
export const blockFacility=async({id,draft})=>withProgramWrite(()=>({...programStore.blockFacility(facilityOperator(),id,draft),isMock:true}));
export const unblockFacility=async({id,blockId})=>withProgramWrite(()=>programStore.unblockFacility(facilityOperator(),id,blockId));
export const getMyFacilityAvailability=(id,date)=>programStore.getOwnReservationSlots(requireProgramMockUser(),id,date);
export const getMyFacilityQuote=(id,draft)=>programStore.getOwnReservationQuote(requireProgramMockUser(),id,draft);
// TODO: 모든 생성/변경/차단/상세 예약 조회는 서버에서 소유권·시간 충돌·동시성 검증 후 연결합니다.

export const deactivateFacility=(id,reason='시설 비활성화')=>changeVisibility(id,false,reason);
export const activateFacility=(id,reason='시설 활성화')=>changeVisibility(id,true,reason);
function facilityOperator(){return requireProgramMockUser();}
function changeVisibility(id,visible,reason){if(roleOf(requireProgramMockUser())!=='ADMIN')return requestApproval({kind:'facility',id,public:visible,reason});return withProgramWrite(()=>governanceStore.setFacilityVisibility(requireProgramMockUser(),id,visible,reason));}
