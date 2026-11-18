import ConsultationModal from '../../Components/Consultations/ConsultationModal.jsx';
import { applicationType,applicationTypeLabel,activeConsultation } from '../../Utils/consultations.js';
import { useState } from 'react';
import PortalLayout from '../../Components/PortalLayout.jsx';
import QueryState from '../../Components/QueryState.jsx';
import AdminConfirm from '../../Components/AdminConfirm.jsx';
import Toast from '../../Components/Toast/Toast.jsx';
import ContentImage from '../../Components/ContentImage.jsx';
import usePrograms from '../../Hooks/usePrograms.js';
import useProgramData from '../../Hooks/useProgramData.js';
import useProgramApplication from '../../Hooks/useProgramApplication.js';
import { roleOf } from '../../Utils/roles.js';
import { enrollmentState } from '../../Utils/enrollments.js';
import { selectPrograms,programStatusLabel } from '../../Utils/programCatalog.js';
import { formatKoreanDate } from '../../Utils/noticePresentation.js';
import { koreaTimestamp,weekdayNames } from '../../Utils/programs.js';
import { loginNavigation } from '../../Services/loginNavigation.js';
import './ProgramPage.css';

export default function ProgramPage({id}) {
 const query=usePrograms(id),data=useProgramData(),application=useProgramApplication();
 const [filters,setFilters]=useState({search:'',sport:'',centerId:'',sort:'popular'});
 const programs=Array.isArray(query.data)?query.data:[];
 const visible=selectPrograms(programs,filters);
 const sports=[...new Set(programs.map(row=>row.sport))].sort((a,b)=>a.localeCompare(b,'ko'));
 const centers=[...new Map((import.meta.env.DEV?data.centers.approvedCenters:programs.map(row=>({id:row.centerId,name:row.centerName}))).map(row=>[row.id,{id:row.id,name:row.name}])).values()];
 const mine=data.dashboard?.enrollments||[];
 const [consulting,setConsulting]=useState(null);
 function change(event){const {name,value}=event.target;setFilters(previous=>({...previous,[name]:value}));}
 function button(program) {
  if(!data.session.user)return <div className="program-card-actions"><button type="button" className="portal-button" onClick={()=>application.toast.show('수강신청은 일반 회원 로그인 후 이용할 수 있습니다.')}>로그인 후 신청</button><a href="#/login" onClick={()=>loginNavigation.remember(id?`#/programs/${id}`:'#/programs')}>로그인</a></div>;
  if(roleOf(data.session.user)!=='USER')return <p className="program-hint">일반 회원만 신청할 수 있습니다.</p>;
  const isConsultation=applicationType(program)==='consultation',hasConsultation=(data.dashboard?.consultations||[]).some(row=>row.programId===program.id&&activeConsultation(row));
  const duplicate=mine.some(row=>row.programId===program.id&&enrollmentState(row)==='APPLIED');
  return <button type="button" className="portal-button portal-button-primary" disabled={!program.canApply||duplicate||hasConsultation} onClick={()=>isConsultation?setConsulting(program):application.request(program)}>{hasConsultation?'상담 진행 중':duplicate?'신청한 프로그램':program.canApply?(isConsultation?'상담 신청':'수강 신청'):programStatusLabel(program)}</button>;
 }
 return <PortalLayout active="programs"><main className="portal-content program-page">
  <a className="portal-back" href={id?'#/programs':'#/main'}>← {id?'수강신청 목록':'홈'}</a>
  <div className="portal-page-heading"><h1>{id?'프로그램 상세':'수강신청'}</h1></div>
  {!id&&<p className="program-intro">센터별 운동 프로그램을 검색하고 일정과 잔여 자리를 확인해 보세요.</p>}
  {import.meta.env.DEV&&<p className="program-hint">결제는 진행되지 않습니다.</p>}
  <Toast notification={application.toast.notification} onClose={application.toast.close} />
  {!id&&<form className="portal-panel program-filters" role="search" aria-label="프로그램 검색 및 필터" onSubmit={event=>event.preventDefault()}>
   <label htmlFor="program-search">프로그램 검색<input id="program-search" name="search" type="search" value={filters.search} onChange={change} placeholder="프로그램명, 센터명, 운동 종목" /></label>
   <label htmlFor="program-filter-sport">운동 종목<select id="program-filter-sport" name="sport" value={filters.sport} onChange={change}><option value="">전체 종목</option>{sports.map(sport=><option key={sport} value={sport}>{sport}</option>)}{filters.sport&&!sports.includes(filters.sport)&&<option value={filters.sport}>{filters.sport}</option>}</select></label>
   <label htmlFor="program-filter-center">센터<select id="program-filter-center" name="centerId" value={filters.centerId} onChange={change}><option value="">전체 센터</option>{centers.map(center=><option key={center.id} value={center.id}>{center.name}</option>)}{filters.centerId&&!centers.some(row=>row.id===filters.centerId)&&<option value={filters.centerId}>선택한 센터 (공개 종료)</option>}</select></label>
   <label htmlFor="program-sort">정렬<select id="program-sort" name="sort" value={filters.sort} onChange={change}><option value="popular">인기순</option><option value="newest">최신 등록순</option><option value="deadline">신청 마감 임박순</option><option value="fee">수강료 낮은순</option></select></label>
  </form>}
  {!id&&query.status==='success'&&<div className="program-results"><p role="status">검색 결과 <strong>{visible.length}개</strong></p><button type="button" className="portal-button" onClick={()=>setFilters({search:'',sport:'',centerId:'',sort:'popular'})}>조건 초기화</button></div>}
  <section className="portal-panel"><QueryState query={query} pendingText="프로그램 조회를 준비 중입니다." emptyText="등록된 프로그램이 없습니다.">{result=>id?result?<article className="program-detail">
   <ProgramImage program={result} /><h2>{result.name}</h2><ProgramFacts program={result} detailed /><p className="portal-body-text">{result.description}</p>{button(result)}
  </article>:<p>프로그램을 찾을 수 없습니다.</p>:visible.length?<div className="program-grid">{visible.map(program=><article className="portal-data-card program-card" key={program.id}>
   <a className="program-card-link" href={`#/programs/${encodeURIComponent(program.id)}`}><ProgramImage program={program} /><h2>{program.name}</h2><ProgramFacts program={program} /></a>
   <div className="program-card-actions"><a className="portal-button" href={`#/programs/${encodeURIComponent(program.id)}`}>상세 보기</a>{button(program)}</div>
  </article>)}</div>:<div className="query-state" role="status"><p>검색 결과가 없습니다.</p><small>검색어나 필터 조건을 변경해 주세요.</small></div>}</QueryState></section>
 </main>{consulting&&data.session.user&&roleOf(data.session.user)==='USER'&&<ConsultationModal program={consulting} user={data.session.user} onClose={()=>setConsulting(null)} onSaved={row=>application.toast.show(`상담번호 ${row.displayNumber}: 이 기기에 저장했습니다. 결제는 진행되지 않습니다.`,'success')} />}{application.confirmation&&<AdminConfirm title="수강 신청 확인" description="선택한 프로그램과 일정을 확인해 주세요." confirmLabel="수강 신청" icon="calendar" summary={[['신청번호','저장 후 발급'],['프로그램명',application.confirmation.name],['센터명',application.confirmation.centerName],['운영 기간',`${application.confirmation.startDate} ~ ${application.confirmation.endDate}`],['수업 요일 및 시간',`${application.confirmation.weekdays.map(day=>weekdayNames[day]).join('·')} ${application.confirmation.startTime} ~ ${application.confirmation.endTime}`],['수강료',`${Number(application.confirmation.fee).toLocaleString('ko-KR')}원`]]} onConfirm={application.confirm} onClose={application.close} />}</PortalLayout>;
}
function ProgramFacts({program,detailed=false}) {
 return <><p>{program.centerName} · {program.sport}</p><p className="program-application-type">{applicationTypeLabel(program)}</p>{applicationType(program)==='consultation'&&<p className="program-hint">상담 신청만으로 결제·수강이 확정되지 않습니다. 상담 완료 후 회원 동의와 정원 확인이 필요합니다.</p>}<p>{program.schedule}</p>{detailed&&<p>첫 수업일: {program.firstSessionDate||'일정 확인 중'} · 다음 수업일: {program.nextSessionDate||'예정된 수업 없음'}</p>}<p>수강료 {Number(program.fee).toLocaleString('ko-KR')}원</p><p>신청 {program.applicantCount}명 / 정원 {program.capacity}명 · 잔여 {program.remainingSeats}석</p><p><span className={`program-status${program.canApply?' is-open':''}`}>{programStatusLabel(program)}</span></p>{detailed&&<p>수강 신청 기간: {formatKoreanDate(koreaTimestamp(program.applicationStart))} ~ {formatKoreanDate(koreaTimestamp(program.applicationEnd))}</p>}</>;
}
function ProgramImage({program}) {
 return <ContentImage src={program.imageUrl} className="program-cover" alt={`${program.name} 대표 이미지`} fallback={<div className="program-cover program-cover-empty">프로그램 이미지 준비 중</div>} />;
}
