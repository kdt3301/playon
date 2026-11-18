import { sessionStore } from './sessionStore.js';
import { roleOf } from '../Utils/roles.js';
import { withMockWriteLock } from './mockWriteLock.js';
import { governanceStore } from './governanceState.js';
// TODO: 서버 인증 회원의 본인 프로필 수정 API로 교체합니다. 이메일 인증/로그인 ID 변경과 별개입니다.
export async function updateMemberProfile(values){const requested=sessionStore.getSnapshot();return withMockWriteLock(()=>{const current=sessionStore.getSnapshot();if(!import.meta.env.DEV||current!==requested||current.source!=='mock'||roleOf(current.user)!=='USER')throw new Error('현재 회원의 정보만 수정할 수 있습니다.');governanceStore.assertCurrent();if(governanceStore.memberPolicy(current.user.id).restricted)throw new Error('이용 제한된 계정입니다.');return sessionStore.updateMockProfile(values);});}
