import { managedStatus } from '../Utils/programChanges.js';
import { validateFacility,bookingErrors,facilitySlots,minutes,normalizeFacilityReservation,facilityReservationStatus } from '../Utils/facilities.js';
import { applyMockManagement,facilityPermissions,validateReservationChange } from '../Utils/memberManagement.js';
import { koreaToday } from '../Utils/programs.js';
import { safeRandomUUID } from '../Utils/randomUuid.js';
// 독립 저장소를 만들지 않고 기존 공통 상태의 읽기/원자적 갱신 콜백을 사용합니다.
export function createFacilityDomain({getCatalog,getReservations,getBlocks,getCenters,getOwnedCenters,commit,requireMember,requireOwner,createImage,releaseImage,now,allocateNumber=()=>undefined,contentPolicy=null}){
 function policy(row){return contentPolicy?contentPolicy('facility',row):{publicVisible:!row.deleted&&managedStatus(row)!=='INACTIVE',restricted:false};}
 function currentCenter(row){return getCenters().find(center=>center.id===row.centerId&&center.binding===row.centerBinding&&center.approvalStatus==='APPROVED');}
 function find(id){return getCatalog().find(row=>row.id===id);}
 function publicRow(id){const row=find(id);return row&&policy(row).publicVisible&&currentCenter(row)?row:null;}
 function owned(user,id){const row=find(id);if(!row)throw new Error('시설을 찾을 수 없습니다.');requireOwner(user,row.centerId,row.centerBinding);return row;}
 function context(row,excludeId=null){return{center:currentCenter(row),reservations:getReservations(),blocks:getBlocks(),excludeId,now:now()};}
 function decorate(row,date){const center=currentCenter(row);return{...row,...policy(row),centerName:center?.name||row.centerName,region:center?.region||'',address:center?.address||'',canReserve:!policy(row).publicVisible||managedStatus(row)==='PAUSED'?false:date?facilitySlots(row,date,context(row)).some(slot=>slot.available):true,isMock:true};}
 function quote(id,draft,excludeId=null){const row=publicRow(id);if(!row||managedStatus(row)==='PAUSED')throw new Error('예약 접수가 중단된 시설입니다.');const errors=bookingErrors(row,draft,context(row,excludeId));return{errors,estimatedFee:Object.keys(errors).length?null:Number(row.hourlyFee)*(minutes(draft.endTime)-minutes(draft.startTime))/60,facility:decorate(row,draft.date)};}
 function myReservation(user,id){requireMember(user);const row=getReservations().find(item=>item.id===id&&item.memberId===user.id);if(!row)throw new Error('본인의 시설 예약만 관리할 수 있습니다.');return row;}
 return{
  getFacilities(date){return getCatalog().filter(row=>policy(row).publicVisible&&currentCenter(row)).map(row=>decorate(row,date));},
  getFacility(id,date){const row=publicRow(id);return row?decorate(row,date):null;},
  getOwnedFacilities(user){const centers=getOwnedCenters(user);return getCatalog().filter(row=>centers.some(center=>center.id===row.centerId&&center.binding===row.centerBinding)).map(row=>decorate(row));},
  saveFacility(user,values,file=null,id=null,imageAction='keep',imageId=null,options={}){
   const previous=id?owned(user,id):null;if(previous?.deleted)throw new Error('비공개 처리된 시설은 수정할 수 없습니다.');
   const center=requireOwner(user,previous?.centerId||values.centerId,previous?.centerBinding);
   if(previous&&values.centerId!==previous.centerId)throw new Error('시설의 소속 센터는 변경할 수 없습니다.');
   if(Object.keys(validateFacility(values,file,previous,imageAction)).length)throw new Error('시설 필수 항목과 이미지를 확인해 주세요.');
   const fields=['name','centerId','type','description','openTime','closeTime','rules'];
   const row={...previous,...Object.fromEntries(fields.map(key=>[key,values[key].trim()])),visibility:previous?.visibility||(previous?(managedStatus(previous)==='INACTIVE'?'PRIVATE':'PUBLIC'):options.initialVisibility||'PUBLIC'),location:values.location?.trim()||previous?.location||'',maxCapacity:values.maxCapacity===''?null:Number(values.maxCapacity)||previous?.maxCapacity||null,managementStatus:managedStatus(values),lastEditedBy:user.id,id:previous?.id||`facility-${safeRandomUUID()}`,centerName:center.name,centerBinding:center.binding,weekdays:[...new Set(values.weekdays)],hourlyFee:Number(values.hourlyFee),slotMinutes:Number(values.slotMinutes),imageName:file?.name||previous?.imageName,imageId:file?imageId:previous?.imageId||null,deleted:false,createdAt:previous?.createdAt||now().toISOString(),updatedAt:now().toISOString()};
   if(previous&&(previous.openTime!==row.openTime||previous.closeTime!==row.closeTime||Number(previous.slotMinutes)!==row.slotMinutes||[...previous.weekdays].sort().join(',')!==[...row.weekdays].sort().join(','))){for(const booking of getReservations().filter(item=>item.facilityId===id&&item.date>=koreaToday(now())&&['CONFIRMED','PENDING'].includes(facilityReservationStatus(item)))){const [start,end]=booking.time.split(' ~ ');const errors=bookingErrors(row,{date:booking.date,startTime:start,endTime:end},{center,reservations:[],blocks:[],now:new Date(`${booking.date}T00:00:00+09:00`)});if(Object.keys(errors).length)throw new Error('기존 예약이 운영 시간/요일/단위 밖으로 벗어나도록 수정할 수 없습니다.');}}
   row.imageUrl=file?createImage(file):previous?.imageUrl||null;
   commit({catalog:previous?getCatalog().map(item=>item.id===id?row:item):[...getCatalog(),row]});if(file&&previous?.imageUrl)releaseImage(previous.imageUrl);return decorate(row);
  },
  setFacilityStatus(user,id,status){owned(user,id);if(!['ACTIVE','PAUSED','INACTIVE'].includes(status))throw new Error('시설 상태를 확인해 주세요.');commit({catalog:getCatalog().map(item=>item.id===id?{...item,managementStatus:status,...(status==='ACTIVE'?{deleted:false}:{}),updatedAt:now().toISOString(),lastEditedBy:user.id}:item)});return{isMock:true};},
  removeFacility(user,id){const row=owned(user,id);if(row.deleted)throw new Error('이미 비공개 처리된 시설입니다.');commit({catalog:getCatalog().map(item=>item.id===id?{...item,deleted:true,imageUrl:null,imageId:null}:item)});if(row.imageUrl)releaseImage(row.imageUrl);return{isMock:true};},
  getFacilitySlots(id,date){const row=publicRow(id);return row&&managedStatus(row)!=='PAUSED'?facilitySlots(row,date,context(row)):[];},
  getFacilityQuote(id,draft){return quote(id,draft);},
  reserveFacility(user,id,draft){requireMember(user);const result=quote(id,draft);if(Object.keys(result.errors).length)throw new Error(Object.values(result.errors)[0]);const resource=find(id),center=currentCenter(resource);
   const booking={id:`facility-reservation-${safeRandomUUID()}`,facilityId:id,memberId:user.id,centerId:resource.centerId,facilityName:resource.name,centerName:center.name,date:draft.date,time:`${draft.startTime} ~ ${draft.endTime}`,status:'예약 확정',reservationStatus:'CONFIRMED',estimatedFee:result.estimatedFee,appliedAt:now().toISOString(),updatedAt:now().toISOString(),isMock:true,isLegacyFixture:false};
   booking.displayNumber=allocateNumber('F');commit({reservations:[...getReservations(),booking]});return booking;
  },
  getOwnReservationSlots(user,id,date){const row=myReservation(user,id);if(!facilityPermissions(row).canEdit)throw new Error('변경할 수 없는 예약입니다.');const resource=publicRow(row.facilityId);return resource?facilitySlots(resource,date,context(resource,id)):[];},
  getOwnReservationQuote(user,id,draft){const row=myReservation(user,id);if(!facilityPermissions(row).canEdit)throw new Error('변경할 수 없는 예약입니다.');return quote(row.facilityId,draft,id);},
  manageFacilityReservation(user,command){
   const row=myReservation(user,command.id);let estimatedFee=row.estimatedFee;
   if(command.type==='edit-facility'){
    const errors=validateReservationChange(command.draft,row,koreaToday(now()));if(Object.keys(errors).length)throw new Error(Object.values(errors)[0]);
    const result=quote(row.facilityId,command.draft,row.id);if(Object.keys(result.errors).length)throw new Error(Object.values(result.errors)[0]);estimatedFee=result.estimatedFee;
   }
   const next=applyMockManagement({enrollments:[],facilities:[row]},command,koreaToday(now())).facilities[0];
   const updated=normalizeFacilityReservation({...next,estimatedFee,...(command.type==='cancel-facility'?{cancelledAt:row.cancelledAt||now().toISOString()}:{}),updatedAt:now().toISOString()});commit({reservations:getReservations().map(item=>item.id===row.id?updated:item)});return updated;
  },
  getFacilityReservations(user,id){owned(user,id);return getReservations().filter(row=>row.facilityId===id).map(row=>({...row}));},
  getFacilityBlocks(user,id){owned(user,id);return getBlocks().filter(row=>row.facilityId===id).map(row=>({...row}));},
  blockFacility(user,id,draft){const row=owned(user,id);if(row.deleted)throw new Error('비공개 시설은 차단 시간을 설정할 수 없습니다.');const result=quote(id,draft);if(Object.keys(result.errors).length)throw new Error(Object.values(result.errors)[0]);const block={id:`block-${safeRandomUUID()}`,facilityId:id,date:draft.date,startTime:draft.startTime,endTime:draft.endTime};commit({blocks:[...getBlocks(),block]});return{...block,isMock:true};},
  unblockFacility(user,id,blockId){owned(user,id);if(!getBlocks().some(row=>row.id===blockId&&row.facilityId===id))throw new Error('차단 내역을 찾을 수 없습니다.');commit({blocks:getBlocks().filter(row=>row.id!==blockId)});return{isMock:true};},
  decorateFacilityReservation(row){const resource=find(row.facilityId);return resource?{...row,facilityName:resource.name,centerName:resource.centerName||currentCenter(resource)?.name||row.centerName}:row;},
 };
}
