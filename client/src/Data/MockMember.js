import { mockCenters } from './MockCenters.js';
const center = id => {
  const match = mockCenters.find(item => item.id === id);
  return { centerId: match.id, centerName: match.name };
};
// 전부 테스트용이며 인증 정보/비밀번호/토큰/실제 개인정보를 포함하지 않습니다.
export const mockMember = Object.freeze({ id: 'dev-member-001', displayName: '일반회원', role: 'member', isMock: true, email: 'member@example.invalid', joinedAt: '2026-11-01' });
export const mockEnrollments = Object.freeze([
  { id: 'dev-course-01', programName: '기초 수영', ...center('mock-anyang'), appliedAt: '2026-11-03', status: '신청 완료 (예시)' },
  { id: 'dev-course-02', programName: '그룹 피트니스', ...center('mock-pyeongchon'), appliedAt: '2026-11-05', status: '수강 중 (예시)' },
  { id: 'dev-course-03', programName: '기초 요가', ...center('mock-beomgye'), appliedAt: '2026-11-07', status: '신청 대기 (예시)' },
]);
export const mockFacilityReservations = Object.freeze([
  { id: 'dev-facility-01', facilityName: '실내 운동 공간 A', ...center('mock-anyang'), date: '2026-11-21', time: '10:00 ~ 11:00', status: '예약 확정 (예시)' },
  { id: 'dev-facility-02', facilityName: '다목적 체육관', ...center('mock-sanbon'), date: '2026-11-22', time: '14:00 ~ 16:00', status: '예약 대기 (예시)' },
  { id: 'dev-facility-03', facilityName: '테니스 코트 A', ...center('mock-uiwang'), date: '2026-11-28', time: '09:00 ~ 10:00', status: '예약 확정 (예시)' },
]);
