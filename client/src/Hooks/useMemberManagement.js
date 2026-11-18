import { useCallback, useEffect, useRef, useState } from 'react';
import { runMemberManagement } from '../Services/memberManagementApi.js';
import { reservationDraft, validateReservationChange } from '../Utils/memberManagement.js';
import useToast from './useToast.js';
import { getMyFacilityAvailability,getMyFacilityQuote } from '../Services/facilityApi.js';
import { koreaToday } from '../Utils/programs.js';
export default function useMemberManagement(enrollments, facilities, canManage) {
  const toast=useToast();
  const data={enrollments,facilities};
  const [modal, setModal] = useState(null);
  const [draft, setDraft] = useState({ date: '', startTime: '', endTime: '' });
  const [errors, setErrors] = useState({});
  const [message, setMessage] = useState('');
  const [failure, setFailure] = useState('');
  const [pending, setPending] = useState(false);
  const version = useRef(0);
  const lock = useRef(false);
  let availability=[],estimatedFee=null,availabilityMessage='';
  if(modal?.type==='edit-facility'&&modal.item.facilityId&&canManage){try{availability=getMyFacilityAvailability(modal.item.id,draft.date);if(draft.startTime&&draft.endTime){const quote=getMyFacilityQuote(modal.item.id,draft);estimatedFee=quote.estimatedFee;}}catch(error){availabilityMessage=error.message;}}
  useEffect(() => () => { version.current++; }, []);
  const close = useCallback(() => { version.current++; lock.current = false; setPending(false); setModal(null); setErrors({}); setFailure(''); }, []);
  function open(type, item) {
    if (!canManage || lock.current) return;
    setMessage(''); setFailure(''); setErrors({});
    setModal({ type, item });
    if (type === 'edit-facility') setDraft(reservationDraft(item));
  }
  function change(event) {
    const { name, value } = event.target;
    setDraft(previous => ({ ...previous, [name]: value }));
    setErrors({}); setFailure('');
  }
  async function confirm(event) {
    event?.preventDefault();
    if (!modal || lock.current) return;
    if (modal.type === 'edit-facility') {
      let next = validateReservationChange(draft, modal.item,koreaToday());
      if(!Object.keys(next).length&&modal.item.facilityId){try{next={...next,...getMyFacilityQuote(modal.item.id,draft).errors};}catch(error){next.availability=error.message;}}
      setErrors(next);
      if (Object.keys(next).length) return;
    }
    lock.current = true; setPending(true); setFailure('');
    const request = ++version.current;
    try {
      await runMemberManagement({ command: { type: modal.type, id: modal.item.id, draft }, isMock: canManage });
      if (request !== version.current) return;
      setModal(null);
      toast.show(modal.type==='cancel-enrollment'?'수강신청 취소가 완료되었습니다.':modal.type==='cancel-facility'?'시설 예약 취소를 반영했습니다.':'시설 예약 변경을 반영했습니다.','success');
      setMessage(modal.type === 'edit-facility' ? '변경한 날짜와 시간을 저장했습니다.' : '취소 상태를 저장했습니다. 결제·환불은 진행되지 않습니다.');
    } catch (error) {
      if (request === version.current) setFailure(error.message || '처리하지 못했습니다. 다시 시도해 주세요.');
    } finally {
      if (request === version.current) { lock.current = false; setPending(false); }
    }
  }
  function selectSlot(slot){setDraft(previous=>({...previous,startTime:slot.startTime,endTime:slot.endTime}));setErrors({});setFailure('');}
  return { data, modal, draft, errors, message, failure, pending, open, close, change, confirm,toast,availability,estimatedFee,availabilityMessage,selectSlot };
}
