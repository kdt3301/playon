import { mockMember } from './MockMember.js';
// 개발용 고정 식별자입니다. 비밀번호, 인증 토큰 및 실제 개인정보를 포함하지 않습니다.
export const mockAdmin=Object.freeze({id:'dev-admin-001',displayName:'홈페이지 관리자',email:'admin@example.invalid',role:'ADMIN',joinedAt:'2026-11-01',isMock:true,accountStatus:'정상 (예시)'});
export const mockOperator=Object.freeze({id:'dev-operator-001',displayName:'센터 운영자',email:'operator@example.invalid',role:'CENTER_OPERATOR',joinedAt:'2026-11-02',isMock:true,accountStatus:'정상 (예시)'});
export const mockAccounts=Object.freeze([
 {...mockMember,accountStatus:'정상 (예시)'},
 mockOperator,
 mockAdmin,
]);
