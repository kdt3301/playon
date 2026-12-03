import { reservationNumber } from '../../Utils/reservationNumbers.js';
import { applicationTypeLabel, applicationType } from '../../Utils/consultations.js';
import PortalLayout from '../../Components/PortalLayout.jsx';
import PortalIcon from '../../Components/PortalIcon.jsx';
import QueryState from '../../Components/QueryState.jsx';
import useMainPage from '../../Hooks/useMainPage.js';
import useRegisteredCenters from '../../Hooks/useRegisteredCenters.js';
import MainBanner from '../../Components/MainBanner/MainBanner.jsx';
import { formatKoreanDate } from '../../Utils/noticePresentation.js';
import { programStatusLabel } from '../../Utils/programCatalog.js';
import ContentImage from '../../Components/ContentImage.jsx';
import './MainPage.css';

const menus = [
  ['centers', 'pin', '센터 찾기/등록', '내 주변 센터 찾기 및 등록 신청'],
  ['programs', 'calendar', '수강신청', '운동 프로그램 신청'],
  ['facilities', 'court', '시설 대관', '체육관·경기장 등 예약'],
  ['schedules', 'check', '센터 일정', '운영 시간 및 휴관일 확인'],
  ['events', 'tag', '할인/혜택', '등록한 센터별 할인·혜택'],
  ['center-register', 'user', '내 센터 등록', '내 센터 정보 등록 및 신청'],
  ['account-link', 'link', '외부 계정 연동', '스포츠센터 계정 연동'],
];

function PanelHeading({ title, icon, href, more = '더보기' }) {
  return (
    <div className="dashboard-panel-heading">
      <h2>{icon && <PortalIcon name={icon} />}{title}</h2>
      <a href={href}>{more}<span aria-hidden="true">›</span></a>
    </div>
  );
}

export default function MainPage() {
  const { programs, reservations, notices } = useMainPage();
  const registered = useRegisteredCenters();

  return (
    <PortalLayout active="main">
      <main className="dashboard">
        <MainBanner />
        <nav className="dashboard-menus" aria-label="서비스 바로가기">
          {menus.map(([route, icon, label, description]) => (
            <a key={route} href={`#/${route}`}>
              <PortalIcon name={icon} />
              <strong>{label}</strong>
              <span>{description}</span>
            </a>
          ))}
        </nav>
        <div className="dashboard-panels">
          <section className="dashboard-panel dashboard-programs">
            <PanelHeading title="인기 프로그램" href="#/programs" more="전체 보기" />
            {registered.loading ? (
              <div className="query-state" role="status"><p>등록한 센터 정보를 확인하고 있습니다.</p></div>
            ) : !registered.canUse || !registered.hasRegistered ? (
              <div className="query-state">
                <p>센터 찾기/등록에서 이용할 센터를 먼저 등록해 주세요.</p>
                <a className="portal-button portal-button-primary" href="#/centers">센터 찾기/등록</a>
              </div>
            ) : (
              <QueryState query={programs} pendingText="프로그램 조회를 준비 중입니다." emptyText="등록한 센터에 공개된 인기 프로그램이 없습니다.">
                {items => (
                  <div className="popular-grid">
                    {items.slice(0, 3).map((program, index) => (
                      <a className="popular-card" href={`#/programs/${encodeURIComponent(program.id)}`} key={program.id}>
                        <div className="program-image">
                          <span className="program-rank" aria-label={`인기 프로그램 ${index + 1}위`}>{index + 1}위</span>
                          <ContentImage src={program.imageUrl} alt={`${program.name} 대표 이미지`} fallback={<PortalIcon name="calendar" />} />
                        </div>
                        <div className="popular-card-copy">
                          <span className="program-label">{programStatusLabel(program)}</span>
                          <h3>{program.name}</h3>
                          <p>{applicationTypeLabel(program)}</p>
                          <p>{program.schedule}</p>
                          <p>신청 {program.applicantCount} / 정원 {program.capacity}</p>
                          <p><PortalIcon name="pin" />{program.centerName}</p>
                          <span className="popular-application-action">
                            {applicationType(program) === 'consultation' ? '상담 신청' : '수강 신청'} · 상세 보기
                          </span>
                        </div>
                      </a>
                    ))}
                  </div>
                )}
              </QueryState>
            )}
          </section>

          <section className="dashboard-panel dashboard-reservations">
            <PanelHeading title={reservations.isMember ? `나의 예약 현황 (${reservations.count}건)` : '나의 예약 현황'} icon="check" href="#/reservations" more="전체보기" />
            {!reservations.isMember ? (
              <div className="query-state">
                <p>로그인 후 본인의 예약 내역을 확인할 수 있습니다.</p>
                <a href="#/login">로그인</a>
              </div>
            ) : (
              <QueryState query={reservations} pendingText="예약 내역 조회를 준비 중입니다." emptyText="예약 내역이 없습니다.">
                {items => (
                  <div className="reservation-preview">
                    {items.slice(0, 3).map(item => (
                      <a href={`#/reservations/${encodeURIComponent(item.displayNumber || item.id)}`} key={item.id}>
                        <span className="reservation-kind">{item.kind}</span>
                        <div>
                          <strong>{item.name}</strong>
                          <small className="reservation-center">{reservationNumber(item)}</small>
                          <small className="reservation-center">{item.centerName}</small>
                          <p>{item.kind === '수강' && item.firstSessionDate ? '첫 수업: ' : ''}{item.date} {item.time}</p>
                        </div>
                        <span className="reservation-status">{item.status.replace(/\s*\(예시\)$/, '')}</span>
                      </a>
                    ))}
                  </div>
                )}
              </QueryState>
            )}
          </section>

          <section className="dashboard-panel dashboard-notices">
            <PanelHeading title="공지사항" icon="notice" href="#/notices" />
            <QueryState query={notices} pendingText="공지사항 조회를 준비 중입니다." emptyText="등록된 공지사항이 없습니다.">
              {items => (
                <ul className="notice-preview">
                  {items.slice(0, 4).map(item => (
                    <li key={item.id}>
                      <a href={`#/notices/${encodeURIComponent(item.id)}`}>
                        <span>{item.title}</span>
                        <time dateTime={item.createdAt}>{formatKoreanDate(item.createdAt)}</time>
                      </a>
                    </li>
                  ))}
                </ul>
              )}
            </QueryState>
          </section>
        </div>
      </main>
    </PortalLayout>
  );
}
