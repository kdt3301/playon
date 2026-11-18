import { governanceStore } from './governanceState.js';
import { requireProgramMockUser,withProgramWrite } from './programState.js';
import { mockAccounts } from '../Data/MockAccounts.js';
// TODO: Replace with server-authorized, transactional request/review/moderation APIs.
export const requestApproval=payload=>withProgramWrite(()=>governanceStore.request(requireProgramMockUser(),payload));
export const reviewApproval=({id,status,reason})=>withProgramWrite(()=>governanceStore.review(requireProgramMockUser(),id,status,reason));
export const moderateContent=({kind,id,restricted,reason})=>withProgramWrite(()=>governanceStore.force(requireProgramMockUser(),kind,id,restricted,reason));
export const moderateCenter=({id,suspended,reason})=>withProgramWrite(()=>governanceStore.centerAction(requireProgramMockUser(),id,suspended,reason));
export const moderateMember=({id,restricted,reason})=>withProgramWrite(()=>{if(!mockAccounts.some(row=>row.id===id))throw new Error('회원을 찾을 수 없습니다.');return governanceStore.memberAction(requireProgramMockUser(),id,restricted,reason);});
export const getApprovalRequests=()=>governanceStore.requestsFor(requireProgramMockUser());
