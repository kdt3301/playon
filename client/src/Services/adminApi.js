import { MOCK_MODE } from './apiClient.js';
import { governanceStore } from './governanceState.js';
import { mockAccounts } from '../Data/MockAccounts.js';
import { requireMockAdmin,resetCenterApplications } from './centerApplicationApi.js';
import { noticeStore } from './noticeApi.js';
// TODO: 실제 회원 목록/통계/작업 이력 API와 응답 규격은 백엔드 담당자와 협의합니다.
export function getAdminMockMembers(){requireMockAdmin();if(MOCK_MODE)return mockAccounts.map(({email,...row})=>({...row,maskedEmail:email?email.replace(/^(.).*(@.*)$/,'$1***$2'):'',accountStatus:governanceStore.memberPolicy(row.id).restricted?'이용 제한':'정상',restrictionReason:governanceStore.memberPolicy(row.id).reason||''}));throw new Error('관리자 회원 API 연결을 준비 중입니다.');}
export function resetAdminMockData(){requireMockAdmin();resetCenterApplications();noticeStore.reset();}
