import { MOCK_MODE } from '../../Services/apiClient.js';
import PortalLayout from '../../Components/PortalLayout.jsx';
import BackButton from '../../Components/BackButton.jsx';
import QueryState from '../../Components/QueryState.jsx';
import ReservationNumber from '../../Components/ReservationNumber.jsx';
import useReservations from '../../Hooks/useReservations.js';
import useProgramData from '../../Hooks/useProgramData.js';
import useMemberManagement from '../../Hooks/useMemberManagement.js';
import ManagementModal from '../../Components/MemberManagement/ManagementModal.jsx';
import ConsultationRecords from '../../Components/Consultations/ConsultationRecords.jsx';
import Toast from '../../Components/Toast/Toast.jsx';
import { enrollmentPermissions,facilityPermissions } from '../../Utils/memberManagement.js';
import { formatKoreanDate } from '../../Utils/noticePresentation.js';
const amount=value=>value===null||value===undefined?'금액 확인 중':`${Number(value).toLocaleString('ko-KR')}원`;
export default function ReservationPage({id}){
 // Server must verify authenticated ownership for BOTH internal-ID and display-number lookups.
 const query=useReservations(id);
 return <PortalLayout><main className="portal-content"><BackButton fallbackHref={id?'#/reservations':'#/main'} fallbackLabel={id?'예약 목록':'홈'} /><div className="portal-page-heading"><h1>{id?'예약 상세':'나의 예약 현황'}</h1></div><section className="portal-panel">{!query.isMember?<p>회원 로그인이 필요합니다. <a href="#/login">로그인</a></p>:<QueryState query={query} pendingText="예약 내역 조회를 준비 중입니다." emptyText="예약 내역이 없습니다.">{data=>id?data?<ReservationDetail key={data.id} record={data} />:<p>예약 내역을 찾을 수 없습니다.</p>:<div className="portal-table-wrap"><table className="portal-table reservation-records-table"><thead><tr><th>예약번호</th><th>신청 유형</th><th>프로그램 / 시설명</th><th>센터명</th><th>날짜</th><th>시간</th><th>진행 상태</th><th>상세 보기</th></tr></thead><tbody>{data.map(row=><tr key={row.id}><td><ReservationNumber record={row} /></td><td>{row.kind}</td><td>{row.name}</td><td>{row.centerName}</td><td>{row.date}</td><td>{row.time}</td><td>{row.status.replace(/\s*\(예시\)$/,'')}</td><td><a href={`#/reservations/${encodeURIComponent(row.displayNumber||row.id)}`}>상세 보기</a></td></tr>)}</tbody></table></div>}</QueryState>}</section></main></PortalLayout>;
}
function ReservationDetail({record}){
 const data=useProgramData(),canManage=MOCK_MODE?data.session.isMock:data.session.source==='server',manager=useMemberManagement(data.dashboard?.enrollments||[],data.dashboard?.facilities||[],canManage);
 const enrollment=record.kind==='수강',consultation=record.kind==='상담',policy=enrollment?enrollmentPermissions(record):facilityPermissions(record);
 return <article className="reservation-detail"><h2>{record.name}</h2><dl><dt>예약번호</dt><dd><ReservationNumber record={record} /></dd><dt>신청 유형</dt><dd>{record.kind}</dd><dt>센터명</dt><dd>{record.centerName}</dd><dt>{enrollment||consultation?'프로그램명':'시설명'}</dt><dd>{record.name}</dd><dt>{consultation?'상담 희망 시간':'예약 일시'}</dt><dd>{record.date} {record.time}</dd><dt>신청일</dt><dd>{formatKoreanDate(record.appliedAt||record.createdAt)}</dd><dt>신청 상태</dt><dd>{record.status.replace(/\s*\(예시\)$/,'')}</dd>{record.cancelledAt&&<><dt>취소 일시</dt><dd>{formatKoreanDate(record.cancelledAt)}</dd></>}<dt>{enrollment?'수강료':'예상 금액'}</dt><dd>{consultation?'상담 접수로 결제·수강이 확정되지 않습니다.':amount(enrollment?record.fee:record.estimatedFee)}</dd></dl>{record.isMock&&<p className="program-hint">이용 요금은 센터 방문 시 현장 결제로 진행됩니다.</p>}{consultation?<ConsultationRecords onlyId={record.id} />:<div className="reservation-detail-actions">{!enrollment&&<button className="portal-button" type="button" disabled={!policy.canEdit||manager.pending||!canManage} onClick={()=>manager.open('edit-facility',record)}>예약 변경</button>}<button className="portal-button" type="button" disabled={!policy.canCancel||manager.pending||!canManage} onClick={()=>manager.open(enrollment?'cancel-enrollment':'cancel-facility',record)}>{enrollment?'신청 취소':'예약 취소'}</button>{!policy.canCancel&&<p>{policy.reason}</p>}</div>}<Toast notification={manager.toast.notification} onClose={manager.toast.close} />{manager.modal&&<ManagementModal key={`${manager.modal.type}-${manager.modal.item.id}`} manager={manager} />}</article>;
}