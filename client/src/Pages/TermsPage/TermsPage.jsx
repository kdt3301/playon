import InfoPageLayout from '../../Components/InfoPageLayout.jsx';
import './TermsPage.css';
const terms = [
  ['서비스의 성격', 'PLAYON은 여러 지역 스포츠센터를 연결하는 통합 예약 플랫폼입니다. 정식 이용 조건은 서비스 제공 전에 확정하여 안내합니다.'],
  ['제공을 준비하는 기능', '지역 스포츠센터 검색, 프로그램 수강신청, 시설 대관 및 본인 예약 조회를 위한 기능을 제공합니다. 이용 요금은 센터 방문 시 현장 결제로 진행됩니다.'],
  ['회원 정보와 이용', '실제 회원 가입과 인증 방식, 회원의 권리와 의무, 이용 제한 기준은 운영 전에 확정해야 합니다. 현재의 화면 구성이나 안내가 실제 회원 계약의 체결을 의미하지 않습니다.'],
  ['예약·취소 및 이용 조건', '센터별 운영 일정, 이용 요금, 신청 가능 여부, 취소 및 환불 기준은 아직 확정되지 않았습니다. 실제 거래나 예약 기능 제공 전에 별도의 검토와 안내가 필요합니다.'],
  ['개인정보 및 문의', '개인정보 처리방침과 고객센터의 세부 운영 내용은 아직 확정되지 않았습니다. 실제 개인정보 처리 절차, 문의 접수 및 답변 기능은 아직 운영하지 않습니다.'],
];
export default function TermsPage() {
  return <InfoPageLayout title="이용약관" eyebrow="TERMS OF SERVICE" className="terms-page"><aside className="info-note"><strong>이용약관 안내</strong><p>실제 운영 약관은 확정되지 않았으며, 서비스 운영 전 내용 검토와 정식 고지가 필요합니다.</p></aside><article className="portal-panel">{terms.map(([title, text], index) => <section className="info-section" key={title}><h2>{index + 1}. {title}</h2><p>{text}</p></section>)}<div className="info-links"><a href="#/privacy">개인정보 처리방침</a><a href="#/support">고객센터 안내</a></div></article></InfoPageLayout>;
}
