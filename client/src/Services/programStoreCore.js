import { migrateReservationNumbers } from '../Utils/reservationMigration.js';
import { isExampleRecord } from '../Utils/recordHistory.js';
import { managedStatus,programChanges } from '../Utils/programChanges.js';
import { nextReservationNumber } from '../Utils/reservationNumbers.js';
import { applicationType,activeConsultation,consultationStatuses } from '../Utils/consultations.js';
import { createConsultationDomain } from './consultationStoreCore.js';
import { roleOf } from '../Utils/roles.js';
import { applyMockManagement,enrollmentPermissions } from '../Utils/memberManagement.js';
import { validateProgram,koreaTimestamp,koreaToday,programSchedule,comparePopular,programSessions,isProgramSessionOn } from '../Utils/programs.js';
import { enrollmentState,normalizeEnrollment } from '../Utils/enrollments.js';
import { createFacilityDomain } from './facilityStoreCore.js';
import { normalizeFacilityReservation,validateFacility } from '../Utils/facilities.js';
import { dateWeekday } from '../Utils/facilities.js';
import { validDate } from '../Utils/programs.js';
import { safeRandomUUID } from '../Utils/randomUuid.js';
// 하나의 개발용 저장소: 프로그램/신청/시설 예약은 서버가 아닌 이 상태를 함께 구독합니다.
export function createProgramStore({enabled=false,getCenters=()=>[],seedEnrollments=[],seedFacilities=[],seedFacilityCatalog=[],legacyFacilityLinks={},persistence=null,createImage=()=>null,releaseImage=()=>{},now=()=>new Date(),contentPolicy=null,autoMigrateNumbers=true}) {
 const restored=enabled?persistence?.read():null;
 let persistenceToken=restored&&![1,2].includes(restored.version)?undefined:persistence?.getReadToken?.(),externalChange='';
 let numberCounters={},consultations=[],programs=[],enrollments=enabled?seedEnrollments.map(row=>({...row})):[],facilities=enabled?seedFacilities.map(row=>({...row})):[],facilityCatalog=enabled?seedFacilityCatalog.map(row=>({...row,centerName:getCenters().find(center=>center.id===row.centerId)?.name||''})):[],blocks=[],imageError='';
 if([1,2].includes(restored?.version)){
  if(restored.numberCounters&&typeof restored.numberCounters==='object'&&!Array.isArray(restored.numberCounters))numberCounters={...restored.numberCounters};
  programs=(Array.isArray(restored.programs)?restored.programs:[]).filter(row=>{
   try{if(!row||typeof row.id!=='string'||typeof row.centerBinding!=='string'||typeof row.centerName!=='string'||typeof row.createdAt!=='string')return false;const errors=validateProgram(row,null,row);delete errors.sessions;return Object.keys(errors).length===0;}catch{return false;}
  }).map(row=>({...row,imageUrl:null}));
  if(Array.isArray(restored.enrollments))enrollments=restored.enrollments.filter(row=>row&&typeof row.id==='string'&&typeof row.memberId==='string'&&typeof row.status==='string'&&typeof row.appliedAt==='string'&&typeof row.programName==='string'&&typeof row.centerName==='string');
  if(Array.isArray(restored.facilities))facilities=restored.facilities.filter(row=>row&&typeof row.id==='string'&&typeof row.memberId==='string'&&typeof row.status==='string'&&typeof row.facilityName==='string'&&typeof row.date==='string'&&typeof row.time==='string');
  if(Array.isArray(restored.facilityCatalog))facilityCatalog=restored.facilityCatalog.filter(row=>{try{if(!row||typeof row.id!=='string'||typeof row.centerBinding!=='string')return false;const errors=validateFacility(row,null,row);delete errors.image;return Object.keys(errors).length===0;}catch{return false;}}).map(row=>({...row,imageUrl:null}));
  if(Array.isArray(restored.consultations))consultations=restored.consultations.filter(row=>row&&typeof row.id==='string'&&typeof row.memberId==='string'&&typeof row.programId==='string'&&typeof row.centerId==='string'&&consultationStatuses.includes(row.status));
  if(Array.isArray(restored.blocks))blocks=restored.blocks.filter(row=>row&&typeof row.id==='string'&&typeof row.facilityId==='string'&&typeof row.date==='string'&&typeof row.startTime==='string'&&typeof row.endTime==='string');
 }
 enrollments=enrollments.map(normalizeEnrollment);
 facilities=facilities.map(row=>normalizeFacilityReservation({...row,facilityId:row.facilityId||legacyFacilityLinks[row.id]||null}));
 const restoredCollectionsInvalid=Boolean(restored&&Object.entries({programs,enrollments,facilities,facilityCatalog,consultations,blocks}).some(([key,rows])=>Array.isArray(restored[key])&&restored[key].length!==rows.length));
 const listeners=new Set();let snapshot;
 function refresh(){snapshot={programs,enrollments,facilities,facilityCatalog,blocks,consultations,numberCounters,storageError:[externalChange,persistence?.getError(),imageError].filter(Boolean).join(' ')};}refresh();let initial=snapshot;
 function publish(){
  const before=snapshot;
  try{
   const payload={...(restored&&[1,2].includes(restored.version)?restored:{}),version:2,numberCounters,consultations,programs:programs.map(row=>({...row,imageUrl:null})),enrollments,facilities,facilityCatalog:facilityCatalog.map(row=>({...row,imageUrl:null})),blocks};
   if(persistence?.writeIfUnchanged)persistenceToken=persistence.writeIfUnchanged(payload,persistenceToken);
   else persistence?.write(payload);
  }catch(error){
   const oldUrls=new Set([...before.programs,...before.facilityCatalog].map(row=>row.imageUrl));
   for(const row of [...programs,...facilityCatalog])if(row.imageUrl&&!oldUrls.has(row.imageUrl))releaseImage(row.imageUrl);
   ({programs,enrollments,facilities,facilityCatalog,blocks,consultations,numberCounters}=before);
   externalChange=error.message;refresh();listeners.forEach(fn=>fn());throw error;
  }
  externalChange='';refresh();listeners.forEach(fn=>fn());
 }
 // 기존 번호/ID/취소 이력을 보존하며 번호가 없는 행만 원자적인 메타데이터 저장으로 보완합니다.
 function migrateNumbers(){if(!enabled)return;try{if(restoredCollectionsInvalid){persistenceToken=undefined;throw new Error('일부 기존 기록을 확인하지 못해 번호 변환을 중단했습니다.');}const next=migrateReservationNumbers({enrollments,facilities,consultations,numberCounters});if(next.changed){({enrollments,facilities,consultations,numberCounters}=next);publish();initial=snapshot;}}catch(error){externalChange=error.message;refresh();initial=snapshot;}}
 if(autoMigrateNumbers)migrateNumbers();
 function allocateNumber(kind){const next=nextReservationNumber(kind,now(),numberCounters,[...enrollments,...facilities,...consultations]);numberCounters=next.counters;return next.number;}
 function member(user){if(!enabled||!user?.isMock||!user.id||!['USER','CENTER_OPERATOR'].includes(roleOf(user)))throw new Error('개발용 일반 회원 또는 센터 운영자 로그인에서만 신청·예약을 관리할 수 있습니다.');}
 function operator(user,centerId,binding){
  if(!enabled||!user?.isMock||!['USER','CENTER_OPERATOR','ADMIN'].includes(roleOf(user)))throw new Error('센터 운영자 권한이 필요합니다.');
  const center=getCenters().find(row=>row.id===centerId&&(row.ownerId===user.id||roleOf(user)==='ADMIN')&&(row.approvalStatus==='APPROVED'||roleOf(user)==='ADMIN'&&binding&&row.approvalStatus==='SUSPENDED')&&(!binding||row.binding===binding));
  if(!center)throw new Error('본인 소유의 승인된 센터만 관리할 수 있습니다.');return center;
 }
 function currentCenter(program){return getCenters().find(row=>row.id===program.centerId&&row.binding===program.centerBinding&&row.approvalStatus==='APPROVED');}
 function ownedCenters(user){if(!enabled||!user?.isMock||!['USER','CENTER_OPERATOR','ADMIN'].includes(roleOf(user)))return[];return getCenters().filter(row=>roleOf(user)==='ADMIN'||row.ownerId===user.id&&row.approvalStatus==='APPROVED');}
 const facilityDomain=createFacilityDomain({getCatalog:()=>facilityCatalog,getReservations:()=>facilities,getBlocks:()=>blocks,getCenters,getOwnedCenters:ownedCenters,requireMember:member,requireOwner:operator,contentPolicy:contentPolicy,createImage,releaseImage,now,allocateNumber,commit(next){if(next.catalog)facilityCatalog=next.catalog;if(next.reservations)facilities=next.reservations;if(next.blocks)blocks=next.blocks;publish();}});
 function policy(kind,row){return contentPolicy?contentPolicy(kind,row):{publicVisible:!row.deleted&&managedStatus(row)!=='INACTIVE',restricted:false};}
 function active(programId){return enrollments.filter(row=>row.programId===programId&&!isExampleRecord(row)&&enrollmentState(row)==='APPLIED');}
 function view(program){
  const people=active(program.id),center=currentCenter(program),count=people.length;
  const instant=now().getTime(),start=koreaTimestamp(program.applicationStart),end=koreaTimestamp(program.applicationEnd);
  const sessions=programSessions(program,now());
  const applicationStatus=!policy('program',program).publicVisible||!center?'비공개':managedStatus(program)==='PAUSED'?'모집 중단':!sessions.sessionCount?'일정 확인 필요':koreaToday(now())>program.endDate?'운영 종료':instant<start?'모집 예정':instant>end?'모집 마감':count>=program.capacity?'정원 마감':'신청 가능';
  return {...program,...policy('program',program),applicationType:applicationType(program),...sessions,centerName:center?.name||program.centerName,applicantCount:count,remainingSeats:Math.max(0,program.capacity-count),lastApplicationAt:people.reduce((latest,row)=>(row.appliedAt>latest?row.appliedAt:latest),''),canApply:applicationStatus==='신청 가능',applicationStatus,schedule:programSchedule(program),isMock:true};
 }
 function makeEnrollment(user,id){
   member(user);const source=programs.find(item=>item.id===id),row=source&&view(source);if(!row||!row.canApply)throw new Error(row?.applicationStatus||'신청할 수 없는 프로그램입니다.');
   if(active(id).some(item=>item.memberId===user.id))throw new Error('이미 신청한 프로그램입니다.');
   const application={id:`enrollment-${safeRandomUUID()}`,memberId:user.id,programId:id,programName:row.name,centerId:row.centerId,centerName:row.centerName,date:row.firstSessionDate,time:`${row.startTime} ~ ${row.endTime}`,appliedAt:now().toISOString(),status:'신청 완료',isMock:true,isLegacyFixture:false};
   application.displayNumber=allocateNumber('C');application.fee=row.fee;const normalized=normalizeEnrollment(application);return normalized;
  }
 const consultationDomain=createConsultationDomain({getRows:()=>consultations,getProgram:id=>{const row=programs.find(item=>item.id===id);return row&&view(row);},getOwnedCenters:ownedCenters,requireMember:member,requireOwner:operator,hasEnrollment:(user,id)=>active(id).some(row=>row.memberId===user.id),makeEnrollment,now,allocateNumber,commit(rows,enrollment){consultations=rows;if(enrollment)enrollments=[...enrollments,enrollment];publish();}});
 function myData(user){
  member(user);return{isMock:true,consultations:consultationDomain.getMyConsultations(user),storageError:snapshot.storageError,enrollments:enrollments.filter(row=>row.memberId===user.id).map(row=>{const program=programs.find(item=>item.id===row.programId);if(!program)return {...row};const sessions=programSessions(program,now());return {...row,...sessions,programName:program.name,centerName:program.centerName,date:sessions.firstSessionDate||'일정 확인 중',time:`${program.startTime} ~ ${program.endTime}`};}),facilities:facilities.filter(row=>row.memberId===user.id).map(row=>facilityDomain.decorateFacilityReservation({...row}))};
 }
 return {
  migrateNumbers,
  subscribe(fn){listeners.add(fn);return()=>listeners.delete(fn);},getSnapshot:()=>snapshot,getServerSnapshot:()=>initial,
  checkForExternalChanges(){if(persistence?.hasChanged?.(persistenceToken)){externalChange='다른 탭에서 데이터가 변경되었습니다. 새로고침 후 확인해 주세요. 현재 상태로는 변경을 저장할 수 없습니다.';refresh();listeners.forEach(fn=>fn());return true;}return false;},
  getPrograms(){return programs.filter(row=>policy('program',row).publicVisible&&currentCenter(row)).map(view);},
  getProgram(id){return this.getPrograms().find(row=>row.id===id)||null;},
  getPopular(){return this.getPrograms().sort(comparePopular).slice(0,3).map((row,index)=>({...row,rank:index+1}));},
  getOwnedCenters:ownedCenters,
  getOwnedPrograms(user){return programs.filter(row=>this.getOwnedCenters(user).some(center=>center.id===row.centerId&&center.binding===row.centerBinding)).map(view);},
  save(user,values,file=null,id=null,imageAction='keep',imageId=null,options={}){
   const previous=id?programs.find(row=>row.id===id):null;
   if(id&&(!previous||previous.deleted))throw new Error('수정할 프로그램을 찾을 수 없습니다.');
   const center=operator(user,previous?.centerId||values.centerId,previous?.centerBinding);
   if(previous&&values.centerId!==previous.centerId)throw new Error('기존 프로그램의 운영 센터는 변경할 수 없습니다.');
   if(Object.keys(validateProgram(values,file,previous,imageAction)).length)throw new Error('프로그램 입력 항목과 이미지를 확인해 주세요.');
   if(!center.sports.includes(values.sport))throw new Error('해당 센터의 운영 종목을 선택해 주세요.');
   if(previous&&Number(values.capacity)<active(previous.id).length)throw new Error('모집 정원을 현재 신청 인원보다 줄일 수 없습니다.');
   if(previous&&applicationType(previous)!==applicationType(values)&&(active(previous.id).length||consultations.some(row=>row.programId===previous.id&&activeConsultation(row))))throw new Error('유효 수강 신청 또는 진행 중 상담이 있어 신청 방식을 변경할 수 없습니다.');
   if(previous&&active(previous.id).length&&programChanges(previous,values).length&&options.enforceConfirmation&&!options.changeAcknowledged)throw new Error('신청자가 있는 프로그램의 변경 전후 내용을 확인해 주세요.');
   const fields=['name','centerId','sport','description','startDate','endDate','startTime','endTime','applicationStart','applicationEnd'];
   const data=Object.fromEntries(fields.map(key=>[key,values[key].trim()]));
   const imageUrl=file?createImage(file):previous?.imageUrl||null;
   const row={...previous,...data,visibility:previous?.visibility||(previous?(managedStatus(previous)==='INACTIVE'?'PRIVATE':'PUBLIC'):options.initialVisibility||'PUBLIC'),applicationType:applicationType(values),managementStatus:managedStatus(values),lastEditedBy:user.id,lastEditedRole:roleOf(user),changeHistory:[...(previous?.changeHistory||[]),{actorId:user.id,role:roleOf(user),at:now().toISOString(),changes:programChanges(previous,values)}],id:previous?.id||`program-${safeRandomUUID()}`,centerBinding:center.binding,centerName:center.name,weekdays:[...new Set(values.weekdays)],fee:Number(values.fee),capacity:Number(values.capacity),imageUrl,imageId:file?imageId:previous?.imageId||null,imageName:file?.name||previous?.imageName,deleted:false,updatedAt:now().toISOString(),createdAt:previous?.createdAt||now().toISOString()};
   programs=previous?programs.map(item=>item.id===id?row:item):[...programs,row];
   publish();if(file&&previous?.imageUrl)releaseImage(previous.imageUrl);return view(row);
  },
  setProgramStatus(user,id,status){const row=programs.find(item=>item.id===id);if(!row||row.deleted||!['ACTIVE','PAUSED','INACTIVE'].includes(status))throw new Error('프로그램 상태를 확인해 주세요.');operator(user,row.centerId,row.centerBinding);programs=programs.map(item=>item.id===id?{...item,managementStatus:status,updatedAt:now().toISOString(),lastEditedBy:user.id,lastEditedRole:roleOf(user)}:item);publish();},
  remove(user,id){const row=programs.find(item=>item.id===id);if(!row||row.deleted)throw new Error('이미 삭제되었거나 없는 프로그램입니다.');operator(user,row.centerId,row.centerBinding);programs=programs.map(item=>item.id===id?{...item,deleted:true,imageUrl:null,imageId:null}:item);publish();if(row.imageUrl)releaseImage(row.imageUrl);},
  apply(user,id){
   if(applicationType(this.getProgram(id))==='consultation')throw new Error('상담 완료 및 회원 동의 후 수강을 확정해 주세요.');
   if(consultations.some(row=>row.memberId===user?.id&&row.programId===id&&activeConsultation(row)))throw new Error('진행 중 상담이 있습니다.');
   const result=makeEnrollment(user,id);enrollments=[...enrollments,result];publish();return result;
  },
  ...consultationDomain,
  getMyDashboard:myData,
  manage(user,command){
   const data=myData(user);
   if(command.type!=='cancel-enrollment'&&data.facilities.some(row=>row.id===command.id&&row.facilityId&&facilityCatalog.some(resource=>resource.id===row.facilityId))){facilityDomain.manageFacilityReservation(user,command);return myData(user);}
   if(command.type==='cancel-enrollment'){
    const row=data.enrollments.find(item=>item.id===command.id);if(!row||!enrollmentPermissions(row).canCancel)throw new Error('취소할 수 없는 본인 수강 신청입니다.');
   }
   const result=applyMockManagement(data,command,koreaToday(now()));
   const stamp=now().toISOString();
   enrollments=enrollments.map(row=>{if(command.type!=='cancel-enrollment'||row.id!==command.id)return row;const next=result.enrollments.find(item=>item.id===row.id);return next?normalizeEnrollment({...row,status:next.status,enrollmentStatus:next.enrollmentStatus,cancelledAt:row.cancelledAt||stamp,updatedAt:stamp}):row;});
   facilities=facilities.map(row=>{const next=result.facilities.find(item=>item.id===row.id);return next?{...next,...(row.id===command.id?{updatedAt:stamp,...(command.type==='cancel-facility'?{cancelledAt:row.cancelledAt||stamp}:{})}:{})}:row;});publish();return myData(user);
  },
  getMyReservations(user){const data=myData(user);return[...data.enrollments.map(row=>({...row,kind:'수강',name:row.programName,date:row.date||'일정 확인 중',time:row.time||''})),...data.facilities.map(row=>({...row,kind:'대관',name:row.facilityName})),...data.consultations.map(row=>({...row,kind:'상담',name:row.programName,date:Number.isFinite(Date.parse(row.createdAt))?koreaToday(new Date(row.createdAt)):'일정 확인 중',time:row.preferredContactTime||'시간대 미지정',appliedAt:row.createdAt}))].sort((a,b)=>(b.updatedAt||b.appliedAt||'').localeCompare(a.updatedAt||a.appliedAt||'')||`${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`));},
  getApplicants(user,id){const row=programs.find(item=>item.id===id);if(!row)throw new Error('프로그램을 찾을 수 없습니다.');operator(user,row.centerId,row.centerBinding);return enrollments.filter(item=>item.programId===id).map(item=>({...item}));},
  ...facilityDomain,
  getSchedule(centerId,date,type='all'){
   if(!validDate(date))return[];const events=[];
   if(type!=='facility')for(const program of this.getPrograms().filter(row=>row.centerId===centerId&&isProgramSessionOn(row,date)))events.push({kind:'program',id:program.id,title:program.name,centerName:program.centerName,date,startTime:program.startTime,endTime:program.endTime,status:program.applicationStatus,href:`#/programs/${encodeURIComponent(program.id)}`});
   if(type!=='program')for(const facility of this.getFacilities().filter(row=>row.centerId===centerId&&row.weekdays.includes(dateWeekday(date))))events.push({kind:'facility',id:facility.id,title:facility.name,centerName:facility.centerName,date,slots:this.getFacilitySlots(facility.id,date),href:`#/facilities/${encodeURIComponent(facility.id)}`});
   return events;
  },
  setImageWarning(message){imageError=message;refresh();listeners.forEach(fn=>fn());},
  attachImage(kind,id,imageId,url){const collection=kind==='program'?programs:facilityCatalog,row=collection.find(item=>item.id===id);if(!enabled||!row||row.deleted||row.imageId!==imageId||row.imageUrl){releaseImage(url);return false;}const next=collection.map(item=>item.id===id?{...item,imageUrl:url}:item);if(kind==='program')programs=next;else facilityCatalog=next;refresh();listeners.forEach(fn=>fn());return true;},
 };
}
