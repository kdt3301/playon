import MemberProfile from '../../Components/MemberProfile/MemberProfile.jsx';
import { useState } from 'react';
import { historyRecords,courseConsultations,isCancelledRecord } from '../../Utils/recordHistory.js';
import ReservationNumber from '../../Components/ReservationNumber.jsx';
import ConsultationRecords from '../../Components/Consultations/ConsultationRecords.jsx';
import PortalLayout from '../../Components/PortalLayout.jsx';
import PortalIcon from '../../Components/PortalIcon.jsx';
import MemberAccess from '../../Components/MemberAccess.jsx';
import QueryState from '../../Components/QueryState.jsx';
import useMyPage from '../../Hooks/useMyPage.js';
import MyCenterApplications from '../../Components/CenterApplications/MyCenterApplications.jsx';
import useMemberManagement from '../../Hooks/useMemberManagement.js';
import ManagementModal from '../../Components/MemberManagement/ManagementModal.jsx';
import { enrollmentPermissions, facilityPermissions } from '../../Utils/memberManagement.js';
import { formatKoreanDate } from '../../Utils/noticePresentation.js';
import Toast from '../../Components/Toast/Toast.jsx';
import './MyPage.css';

export default function MyPage({ profileOnly = false }) {
  return <PortalLayout><main className="portal-content my-page"><a className="portal-back" href="#/main">← 홈</a><div className="portal-page-heading"><h1>{profileOnly ? '회원정보 관리' : '마이페이지'}</h1></div><MemberAccess>{profileOnly ? <MemberProfile /> : <MemberDashboard />}</MemberAccess></main></PortalLayout>;
}
function MemberDashboard() {
  const { session, dashboard,ownedCenters } = useMyPage();
  return <><section className="portal-panel my-profile"><div className="my-avatar"><PortalIcon name="user" /></div><div><p>일반 회원</p><h2>{session.user.displayName}님</h2></div><a className="portal-button" href="#/mypage/profile">회원정보 관리</a></section>
    {dashboard.data?.storageError&&<p className="my-page-notice" role="status">{dashboard.data.storageError}</p>}
    <QueryState query={dashboard} pendingText="회원 내역 API 연결을 준비 중입니다." emptyText="표시할 내역이 없습니다.">{data => <MemberRecords key={session.user.id} enrollments={data.enrollments} facilities={data.facilities} consultations={data.consultations||[]} canManage={import.meta.env.DEV && session.isMock && data.isMock} />}</QueryState>
    <section className="portal-panel my-center-registration"><div><h2>내 스포츠센터 등록하기</h2><p>센터 정보를 작성하고 등록 신청 상태를 확인할 수 있습니다.</p></div><a className="portal-button portal-button-primary" href="#/center-register">센터 등록 신청</a></section>
    {ownedCenters.length>0&&<section className="portal-panel"><h2>내 센터 운영</h2><p>승인된 본인 센터의 프로그램을 관리할 수 있습니다.</p><a className="portal-button" href="#/operator">센터 운영 화면</a></section>}
    <MyCenterApplications />
  </>;
}
export function MemberRecords({ enrollments, facilities, consultations=[],canManage = false }) {
  const [courseHistory,setCourseHistory]=useState(false),[facilityHistory,setFacilityHistory]=useState(false);
  const courses=historyRecords(enrollments,courseHistory),bookings=historyRecords(facilities,facilityHistory),consulting=historyRecords(courseConsultations(consultations,enrollments),courseHistory);
  const courseRecords=[...courses,...consulting];
  const manager = useMemberManagement(enrollments, facilities, canManage);
  return <>
    <Toast notification={manager.toast.notification} onClose={manager.toast.close} />
    {manager.message && <p className="my-management-feedback" role="status">{manager.message}</p>}
    <div className="my-records"><section className="portal-panel"><div className="my-section-title"><h2>내 수강·상담 현황</h2><RecordCount rows={courseRecords} /></div><HistoryTabs label="수강·상담" history={courseHistory} onChange={setCourseHistory} />{courses.length ? <div className="portal-table-wrap"><table className="portal-table"><thead><tr><th>예약번호</th><th>신청 유형</th><th>프로그램명</th><th>센터명</th><th>신청일</th><th>신청 상태</th><th>관리</th></tr></thead><tbody>{courses.map(item => {
      const policy = enrollmentPermissions(item);
      return <tr key={item.id}><td><ReservationNumber record={item} /></td><td>수강 신청</td><td>{item.programName}{!item.isLegacyFixture&&<small className="my-management-reason">첫 수업: {item.firstSessionDate||'일정 확인 중'} · 다음 수업: {item.nextSessionDate||'예정된 수업 없음'}</small>}</td><td>{item.centerName}</td><td>{item.appliedAt.includes('T')?formatKoreanDate(item.appliedAt):item.appliedAt}</td><td><span className={`my-status${item.status === '취소 완료' ? ' is-cancelled' : ''}`}>{item.status.replace(/\s*\(예시\)$/,'')}</span>{isCancelledRecord(item)&&<small className="my-management-reason">취소 일시: {item.cancelledAt?formatKoreanDate(item.cancelledAt):'기록 없음 (이전 내역)'}</small>}</td><td><div className="my-management-cell"><div className="my-management-buttons"><button type="button" disabled={!canManage || !policy.canCancel || manager.pending} onClick={() => manager.open('cancel-enrollment', item)} aria-label={`${item.programName} 신청 취소`}>신청 취소</button></div>{!policy.canCancel && <small className="my-management-reason">{policy.reason}</small>}</div></td></tr>;
    })}</tbody></table></div> : <p className="my-empty">{courseHistory?'취소한 수강 신청이 없습니다.':'신청한 프로그램이 없습니다.'}</p>}<ConsultationRecords history={courseHistory} /></section>
    <section className="portal-panel"><div className="my-section-title"><h2>내 시설 예약</h2><RecordCount rows={bookings} /></div><HistoryTabs label="시설 예약" history={facilityHistory} onChange={setFacilityHistory} />{bookings.length ? <div className="portal-table-wrap"><table className="portal-table"><thead><tr><th>예약번호</th><th>신청 유형</th><th>시설명</th><th>센터명</th><th>예약 날짜 및 시간</th><th>예약 상태</th><th>관리</th></tr></thead><tbody>{bookings.map(item => {
      const policy = facilityPermissions(item);
      return <tr key={item.id}><td><ReservationNumber record={item} /></td><td>시설 예약</td><td>{item.facilityName}</td><td>{item.centerName}</td><td>{item.date}<br />{item.time}{item.isSimulatedChange && <small className="my-management-reason">변경 반영</small>}</td><td><span className={`my-status${item.status === '예약 취소' ? ' is-cancelled' : ''}`}>{item.status.replace(/\s*\(예시\)$/,'')}</span>{isCancelledRecord(item)&&<small className="my-management-reason">취소 일시: {item.cancelledAt?formatKoreanDate(item.cancelledAt):'기록 없음 (이전 내역)'}</small>}</td><td><div className="my-management-cell"><div className="my-management-buttons"><button type="button" disabled={!canManage || !policy.canEdit || manager.pending} onClick={() => manager.open('edit-facility', item)} aria-label={`${item.facilityName} 예약 변경`}>예약 변경</button><button type="button" disabled={!canManage || !policy.canCancel || manager.pending} onClick={() => manager.open('cancel-facility', item)} aria-label={`${item.facilityName} 예약 취소`}>예약 취소</button></div>{!policy.canEdit && <small className="my-management-reason">{policy.reason}</small>}</div></td></tr>;
    })}</tbody></table></div> : <p className="my-empty">{facilityHistory?'취소한 시설 예약이 없습니다.':'예약한 시설이 없습니다.'}</p>}</section></div>
    {manager.modal && <ManagementModal key={`${manager.modal.type}-${manager.modal.item.id}`} manager={manager} />}
  </>;
}

function HistoryTabs({label,history,onChange}){return <div className="my-history-tabs" role="group" aria-label={`${label} 내역 분류`}>{[[false,'진행 중'],[true,'취소 내역']].map(([value,text])=><button key={text} type="button" className="portal-button" aria-pressed={history===value} onClick={()=>onChange(value)}>{text}</button>)}</div>;}
function RecordCount({rows}){return <span>{rows.length}건</span>;}
