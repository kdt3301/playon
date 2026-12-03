import { MOCK_MODE } from '../Services/apiClient.js';
import { useEffect,useState } from 'react';
import useToast from './useToast.js';
import useProgramData from './useProgramData.js';
import { useFacilitySlots } from './useFacilities.js';
import { programStore } from '../Services/programState.js';
import { reserveFacility,fetchFacilityQuote } from '../Services/facilityApi.js';
import { koreaToday } from '../Utils/programs.js';
import { roleOf } from '../Utils/roles.js';
export default function useFacilityBooking(facility){
 const data=useProgramData(),toast=useToast(),[draft,setDraft]=useState({date:koreaToday(),startTime:'',endTime:''}),[confirmation,setConfirmation]=useState(null);
 const query=useFacilitySlots(facility.id,draft.date),slots=Array.isArray(query.data)?query.data:[];
 let quote=null;try{if(MOCK_MODE&&draft.startTime&&draft.endTime)quote=programStore.getFacilityQuote(facility.id,draft);}catch{/* 비공개 전환은 조회/확정 시 안내 */}
 // 서버 모드: GET /facilities/:id/quote (선택이 바뀔 때마다, key 가 현재 선택과 같을 때만 사용)
 const [remote,setRemote]=useState({key:'',quote:null}),quoteKey=`${facility.id}|${draft.date}|${draft.startTime}|${draft.endTime}`;
 useEffect(()=>{
  if(MOCK_MODE||!draft.startTime||!draft.endTime)return;
  const controller=new AbortController(),key=`${facility.id}|${draft.date}|${draft.startTime}|${draft.endTime}`;
  fetchFacilityQuote(facility.id,draft,{signal:controller.signal}).then(result=>setRemote({key,quote:result})).catch(error=>{if(error?.name!=='AbortError')setRemote({key,quote:{errors:{availability:error.message},estimatedFee:null}});});
  return()=>controller.abort();
 },[facility.id,draft]);
 if(!MOCK_MODE&&draft.startTime&&draft.endTime&&remote.key===quoteKey)quote=remote.quote;
 const ends=[];let started=false;for(const slot of slots){if(slot.startTime===draft.startTime)started=true;if(started){if(!slot.available)break;ends.push(slot.endTime);}}
 function date(value){setDraft({date:value,startTime:'',endTime:''});}
 function choose(slot){setDraft(previous=>({...previous,startTime:slot.startTime,endTime:slot.endTime}));}
 function start(value){const slot=slots.find(row=>row.startTime===value);setDraft(previous=>({...previous,startTime:value,endTime:slot?.available?slot.endTime:''}));}
 function request(){if(!['USER','CENTER_OPERATOR'].includes(roleOf(data.session.user))){toast.show('시설 예약은 회원 로그인 후 이용할 수 있습니다.');return;}if(!quote||Object.keys(quote.errors).length){toast.show(quote?Object.values(quote.errors)[0]:'예약 날짜와 이용 시간을 선택해 주세요.');return;}setConfirmation({draft:{...draft},estimatedFee:quote.estimatedFee});}
 async function confirm(){try{if(!confirmation)throw new Error('예약 정보를 다시 선택해 주세요.');const row=await reserveFacility({id:facility.id,draft:confirmation.draft});toast.show(MOCK_MODE?`예약번호 ${row.displayNumber}: 현장 결제 예약을 이 기기에 저장했습니다.`:`예약번호 ${row.displayNumber}: 현장 결제 예약이 확정되었습니다. 이용 요금은 센터 방문 시 결제해 주세요.`,'success');setDraft(previous=>({...previous,startTime:'',endTime:''}));return row;}catch(error){toast.show(error.message);throw error;}}
 return{draft,slots,query,ends,quote,session:data.session,toast,date,choose,start,setEnd:value=>setDraft(previous=>({...previous,endTime:value})),request,confirmation,confirm,close:()=>setConfirmation(null)};
}
