import { useCallback, useEffect, useRef, useState } from 'react';
import { runMemberManagement } from '../Services/memberManagementApi.js';
import { reservationDraft, validateReservationChange } from '../Utils/memberManagement.js';
import useToast from './useToast.js';
import { getMyFacilityAvailability,getMyFacilityQuote,fetchMyFacilityAvailability,fetchMyFacilityQuote } from '../Services/facilityApi.js';
import { MOCK_MODE } from '../Services/apiClient.js';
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
  // 서버 모드: 변경 모달의 시간칸·예상 이용료를 서버에서 받아 둠 (key 가 현재 선택과 같을 때만 사용)
  const [remote,setRemote]=useState({key:'',slots:[],quote:null,message:''});
  const editing=!MOCK_MODE&&modal?.type==='edit-facility'&&modal.item.facilityId&&canManage?modal.item.id:null;
  const remoteKey=editing?`${editing}|${draft.date}|${draft.startTime}|${draft.endTime}`:'';
  useEffect(()=>{
    if(!editing||!draft.date)return;
    const controller=new AbortController(),key=`${editing}|${draft.date}|${draft.startTime}|${draft.endTime}`;
    Promise.all([fetchMyFacilityAvailability(editing,draft.date,{signal:controller.signal}),draft.startTime&&draft.endTime?fetchMyFacilityQuote(editing,draft,{signal:controller.signal}):null])
      .then(([slots,quote])=>setRemote({key,slots,quote,message:''}))
      .catch(error=>{if(error?.name!=='AbortError')setRemote({key,slots:[],quote:null,message:error.message});});
    return()=>controller.abort();
  },[editing,draft]);
  let availability=[],estimatedFee=null,availabilityMessage='';
  if(editing&&remote.key===remoteKey){availability=remote.slots;estimatedFee=remote.quote?.estimatedFee??null;availabilityMessage=remote.message;}
  if(MOCK_MODE&&modal?.type==='edit-facility'&&modal.item.facilityId&&canManage){try{availability=getMyFacilityAvailability(modal.item.id,draft.date);if(draft.startTime&&draft.endTime){const quote=getMyFacilityQuote(modal.item.id,draft);estimatedFee=quote.estimatedFee;}}catch(error){availabilityMessage=error.message;}}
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
      if(!Object.keys(next).length&&modal.item.facilityId){try{next={...next,...(MOCK_MODE?getMyFacilityQuote(modal.item.id,draft):await fetchMyFacilityQuote(modal.item.id,draft)).errors};}catch(error){next.availability=error.message;}}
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
      setMessage(modal.type === 'edit-facility' ? '변경한 날짜와 시간을 저장했습니다. 이용 요금은 센터 방문 시 현장 결제로 진행됩니다.' : '취소 상태를 저장했습니다. 현장 결제 예약이므로 별도 환불 절차 없이 취소 처리됩니다.');
    } catch (error) {
      if (request === version.current) setFailure(error.message || '처리하지 못했습니다. 다시 시도해 주세요.');
    } finally {
      if (request === version.current) { lock.current = false; setPending(false); }
    }
  }
  function selectSlot(slot){setDraft(previous=>({...previous,startTime:slot.startTime,endTime:slot.endTime}));setErrors({});setFailure('');}
  return { data, modal, draft, errors, message, failure, pending, open, close, change, confirm,toast,availability,estimatedFee,availabilityMessage,selectSlot };
}
