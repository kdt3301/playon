import { api } from './apiClient.js';
import { MOCK_MODE } from './apiClient.js';
import { sessionStore } from './sessionStore.js';
import { roleOf } from '../Utils/roles.js';
import { withMockWriteLock } from './mockWriteLock.js';
import { governanceStore } from './governanceState.js';
// TODO: 서버 인증 회원의 본인 프로필 수정 API로 교체합니다. 이메일 인증/로그인 ID 변경과 별개입니다.
// 서버 모드: PATCH /me { displayName, phone } (이메일은 바꿀 수 없음) → 세션 정보 다시 읽기
export async function updateMemberProfile(values){if(!MOCK_MODE){const data=await api.patch('/me',{displayName:values.displayName,phone:values.phone,email:values.email});await sessionStore.refresh();return data?.user;}const requested=sessionStore.getSnapshot();return withMockWriteLock(()=>{const current=sessionStore.getSnapshot();if(!MOCK_MODE||current!==requested||current.source!=='mock'||!['USER','CENTER_OPERATOR'].includes(roleOf(current.user)))throw new Error('현재 회원의 정보만 수정할 수 있습니다.');governanceStore.assertCurrent();if(governanceStore.memberPolicy(current.user.id).restricted)throw new Error('이용 제한된 계정입니다.');return sessionStore.updateMockProfile(values);});}
