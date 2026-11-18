import { roleOf } from '../Utils/roles.js';
import { requestApproval } from './governanceApi.js';
import { notConnected } from './apiConnection.js';
// TODO: 실제 API 응답을 화면 모델로 변환합니다. Mock 인기는 유효 신청 수/최근 신청/ID 순으로 집계합니다.
import { programStore,requireProgramMockUser,withProgramWrite } from './programState.js';
import { saveResourceImage } from './resourceImages.js';
export const getPrograms = async () => import.meta.env.DEV?programStore.getPrograms():notConnected();
export const getPopularPrograms = async () => import.meta.env.DEV?programStore.getPopular():notConnected();
export const getProgram = async ({id}) => import.meta.env.DEV?programStore.getProgram(id):notConnected();
export const manageProgram = async payload => withProgramWrite(()=>{const user=requireProgramMockUser();if(roleOf(user)==='ADMIN')throw new Error('홈페이지 관리자는 콘텐츠를 감독하며 직접 등록·수정할 수 없습니다.');if(payload.values.managementStatus==='INACTIVE')throw new Error('비공개 전환은 승인 요청을 이용해 주세요.');const previous=programStore.getSnapshot().programs.find(row=>row.id===payload.id);return saveResourceImage(payload.file,previous,imageId=>{if(requireProgramMockUser().id!==user.id)throw new Error('로그인 정보가 변경되었습니다.');return programStore.save(user,payload.values,payload.file,payload.id,payload.imageAction,imageId,{enforceConfirmation:true,changeAcknowledged:payload.changeAcknowledged,initialVisibility:'PRIVATE'});});});
export const deleteProgram=async()=>{throw new Error('데이터 삭제 대신 공개 상태 변경 승인을 요청해 주세요.');};
export const applyProgram = async id => withProgramWrite(()=>programStore.apply(requireProgramMockUser(),id));
export const getOperatorApplicants = async id => {const user=requireProgramMockUser();if(roleOf(user)==='ADMIN')throw new Error('개별 신청자 관리는 센터 운영자 업무입니다.');return programStore.getApplicants(user,id);};

export const deactivateProgram=(id,reason='프로그램 비활성화 신청')=>requestApproval({kind:'program',id,public:false,reason});
export const activateProgram=(id,reason='프로그램 활성화 신청')=>requestApproval({kind:'program',id,public:true,reason});
