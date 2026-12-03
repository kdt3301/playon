import { api, notFoundToNull } from './apiClient.js';
import { MOCK_MODE } from './apiClient.js';
import { roleOf } from '../Utils/roles.js';
import { governanceStore } from './governanceState.js';
// TODO: 실제 API 응답을 화면 모델로 변환합니다. Mock 인기는 유효 신청 수/최근 신청/ID 순으로 집계합니다.
import { programStore,requireProgramMockUser,withProgramWrite } from './programState.js';
import { saveResourceImage } from './resourceImages.js';
import { imageIdOf, saveWithUploads } from './imageUploadApi.js';
// 서버 모드: GET /api/v1/programs (등록 센터 한정 목록), /programs/popular (등록 센터 인기 TOP 3), /programs/:id (비공개면 404 → null)
export const getPrograms = async ({signal}={}) => MOCK_MODE?programStore.getPrograms():(await api.get('/programs',{signal,query:{size:100,registeredOnly:true}})).items;
export const getPopularPrograms = async ({signal}={}) => MOCK_MODE?programStore.getPopular():(await api.get('/programs/popular',{signal,query:{registeredOnly:true}})).items;
export const getProgram = async ({id,signal}) => MOCK_MODE?programStore.getProgram(id):api.get(`/programs/${encodeURIComponent(id)}`,{signal}).catch(notFoundToNull);
// 서버 모드 (5-4): 이미지를 먼저 올린 뒤 POST /programs (등록, 비공개로 시작) · PATCH /programs/:id (수정)
//   신청자가 있는 프로그램의 일정·정원·수강료 변경은 화면 확인 후 changeAcknowledged:true 로 보냅니다.
const programBody=values=>({name:values.name,sport:values.sport,description:values.description,fee:Number(values.fee),capacity:Number(values.capacity),startDate:values.startDate,endDate:values.endDate,weekdays:values.weekdays,startTime:values.startTime,endTime:values.endTime,applicationStart:values.applicationStart,applicationEnd:values.applicationEnd,applicationType:values.applicationType||'direct',managementStatus:values.managementStatus==='PAUSED'?'PAUSED':'ACTIVE',visibility:values.visibility==='PRIVATE'?'PRIVATE':'PUBLIC'});
//   수정은 불러올 때의 version 을 함께 보내, 그 사이 다른 곳에서 먼저 고쳤으면 서버가 409 로 알려 줍니다 (덮어쓰기 방지).
async function saveServerProgram({values,file,id,imageAction,changeAcknowledged}){
 return saveWithUploads(file?[{file,alt:`${values.name} 대표 이미지`}]:[],([uploaded])=>{
  const imageId=imageIdOf(uploaded,imageAction);
  const body={...programBody(values),...(imageId===undefined?{}:{imageId})};
  return id?api.patch(`/programs/${encodeURIComponent(id)}`,{...body,changeAcknowledged:Boolean(changeAcknowledged),...(values.version===undefined?{}:{version:values.version})}):api.post('/programs',{...body,centerId:values.centerId});
 });
}
export const manageProgram = async payload => !MOCK_MODE?saveServerProgram(payload):withProgramWrite(()=>{const user=requireProgramMockUser();if(roleOf(user)==='ADMIN')throw new Error('홈페이지 관리자는 콘텐츠를 감독하며 직접 등록·수정할 수 없습니다.');if(payload.values.managementStatus==='INACTIVE')throw new Error('비공개 전환은 승인 요청을 이용해 주세요.');const previous=programStore.getSnapshot().programs.find(row=>row.id===payload.id);return saveResourceImage(payload.file,previous,imageId=>{if(requireProgramMockUser().id!==user.id)throw new Error('로그인 정보가 변경되었습니다.');return programStore.save(user,payload.values,payload.file,payload.id,payload.imageAction,imageId,{enforceConfirmation:true,changeAcknowledged:payload.changeAcknowledged,initialVisibility:'PRIVATE'});});});
export const deleteProgram=async()=>{throw new Error('데이터 삭제 대신 공개 상태 변경 승인을 요청해 주세요.');};
// 서버 모드: POST /programs/:id/applications → 수강 신청 (예약번호 C-…)
export const applyProgram = async id => MOCK_MODE?withProgramWrite(()=>programStore.apply(requireProgramMockUser(),id)):api.post(`/programs/${encodeURIComponent(id)}/applications`);
// 서버 모드: GET /operator/programs/:id/applications (회원 이름·전화번호 포함)
export const getOperatorApplicants = async (id,{signal}={}) => {if(!MOCK_MODE)return (await api.get(`/operator/programs/${encodeURIComponent(id)}/applications`,{signal})).items;const user=requireProgramMockUser();if(roleOf(user)==='ADMIN')throw new Error('개별 신청자 관리는 센터 운영자 업무입니다.');return programStore.getApplicants(user,id);};

// 운영자 직접 프로그램 활성화(공개) / 비활성화(비공개) 즉시 전환
export const setProgramVisibility = async (id, visible) => {
  if (!MOCK_MODE) return api.patch(`/programs/${encodeURIComponent(id)}/visibility`, { public: Boolean(visible) });
  return withProgramWrite(() => governanceStore.setProgramVisibility(requireProgramMockUser(), id, Boolean(visible), visible ? '운영자 직접 활성화' : '운영자 직접 비활성화'));
};
export const deactivateProgram = id => setProgramVisibility(id, false);
export const activateProgram = id => setProgramVisibility(id, true);
