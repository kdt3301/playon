// 개발용 보수적 정책입니다. 실제 취소/변경 가능 여부는 백엔드 정책으로 교체해야 합니다.
// 환불 및 결제 처리는 이 정책의 대상이 아닙니다.
const enrollmentPolicy = {
  '신청 완료': { cancel: true }, '신청 대기': { cancel: true },
};
const facilityPolicy = {
  '예약 확정': { edit: true, cancel: true },
  '예약 대기': { edit: false, cancel: true },
};
const statusOf = item => item.status.replace(/\s*\(예시\)$/, '');
export function enrollmentPermissions(item) {
  const status = statusOf(item);
  return { canCancel: Boolean(enrollmentPolicy[status]?.cancel), reason: status === '취소 완료' ? '이미 취소된 신청입니다.' : '수강 중·종료·기타 상태의 취소는 운영 정책 확인이 필요합니다.' };
}
export function facilityPermissions(item) {
  const status = statusOf(item);
  return {
    canEdit: Boolean(facilityPolicy[status]?.edit), canCancel: Boolean(facilityPolicy[status]?.cancel),
    reason: status === '예약 취소' ? '이미 취소된 예약입니다.' : status === '예약 대기' ? '대기 예약의 변경은 현재 지원하지 않습니다. 취소할 수 있습니다.' : '이 상태의 예약 관리는 운영 정책 확인이 필요합니다.',
  };
}

export function localToday(now = new Date()) {
  return `${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,'0')}-${String(now.getDate()).padStart(2,'0')}`;
}
export function reservationDraft(item) {
  const [startTime = '', endTime = ''] = item.time.split(' ~ ');
  return { date: item.date, startTime, endTime };
}
function minutes(value) {
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(value)) return null;
  const [hours, mins] = value.split(':').map(Number);
  return hours * 60 + mins;
}
export function validateReservationChange(draft, reservation, today = localToday()) {
  const errors = {};
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(draft.date);
  if (!match) errors.date = '변경할 예약 날짜를 선택해 주세요.';
  else {
    const [,y,m,d] = match.map(Number);
    const date = new Date(y,m-1,d);
    if (y < 1900 || date.getFullYear() !== y || date.getMonth() !== m-1 || date.getDate() !== d) errors.date = '유효한 날짜를 선택해 주세요.';
    else if (draft.date < today) errors.date = '과거 날짜로 변경할 수 없습니다.';
  }
  const start = minutes(draft.startTime);
  const end = minutes(draft.endTime);
  if (start === null) errors.startTime = '올바른 시작 시간을 선택해 주세요.';
  if (end === null) errors.endTime = '올바른 종료 시간을 선택해 주세요.';
  else if (start !== null && end <= start) errors.endTime = '종료 시간은 시작 시간보다 늦어야 합니다.';
  if (!Object.keys(errors).length && Array.isArray(reservation.availability)) {
    const allowed = reservation.availability.some(slot => slot.date === draft.date && minutes(slot.startTime) !== null && minutes(slot.endTime) !== null && start >= minutes(slot.startTime) && end <= minutes(slot.endTime));
    if (!allowed) errors.availability = 'Mock 데이터에 정의된 예약 가능 시간대 안에서 선택해 주세요.';
  }
  return errors;
}

// 서버 요청 없이 새로운 화면 상태를 계산합니다. 원본 Mock 데이터는 변경하지 않습니다.
export function applyMockManagement(data, command, today = localToday()) {
  if (command.type === 'cancel-enrollment') {
    const item = data.enrollments.find(item => item.id === command.id);
    if (!item || !enrollmentPermissions(item).canCancel) throw new Error('취소할 수 없는 수강 신청입니다.');
    return { ...data, enrollments: data.enrollments.map(row => row.id === command.id ? { ...row, status: '취소 완료',enrollmentStatus:'CANCELLED' } : row) };
  }
  const item = data.facilities.find(item => item.id === command.id);
  if (!item) throw new Error('시설 예약을 찾지 못했습니다.');
  if (command.type === 'cancel-facility') {
    if (!facilityPermissions(item).canCancel) throw new Error('취소할 수 없는 시설 예약입니다.');
    return { ...data, facilities: data.facilities.map(row => row.id === command.id ? { ...row, status: '예약 취소',reservationStatus:'CANCELLED' } : row) };
  }
  if (command.type === 'edit-facility') {
    if (!facilityPermissions(item).canEdit) throw new Error('변경할 수 없는 시설 예약입니다.');
    if (Object.keys(validateReservationChange(command.draft, item, today)).length) throw new Error('변경 날짜와 시간을 다시 확인해 주세요.');
    return { ...data, facilities: data.facilities.map(row => row.id === command.id ? { ...row, date: command.draft.date, time: `${command.draft.startTime} ~ ${command.draft.endTime}`, isSimulatedChange: true } : row) };
  }
  throw new Error('지원하지 않는 관리 작업입니다.');
}
