import InfoPageLayout from '../../Components/InfoPageLayout.jsx';
import './PrivacyPolicyPage.css';
const sections = [
  ['개인정보 처리 목적', '회원 식별, 프로그램 신청, 시설 예약 및 본인 예약 조회 기능을 위한 처리 목적을 검토하고 있습니다. 현재 정책을 검토 중이며 실제 운영 목적과 처리 범위는 확정되지 않았습니다.'],
  ['수집하는 개인정보 항목', '현재 회원가입 화면에는 이름, 아이디, 이메일, 비밀번호, 전화번호, 생년월일 입력란과 필수 동의 항목이 있습니다.  실제 수집 항목과 필수·선택 구분, 수집 방식은 운영 전 확정하여 안내해야 합니다.'],
  ['개인정보 보유 및 이용 기간', '보유 및 이용 기간, 파기 시점과 방법은 아직 확정되지 않았습니다. 실제 수집 전에 서비스 목적과 관련 기준을 검토하여 구체적인 기간과 처리 방법을 고지해야 합니다.'],
  ['개인정보의 제3자 제공', '제공 여부, 제공받는 대상, 제공 항목과 목적은 미확정입니다. 실제 센터 연계 과정에서 필요한 사항을 검토하고, 운영 전에 해당 내용을 안내해야 합니다.'],
  ['개인정보 처리 위탁', '위탁 여부와 수탁자, 위탁 업무는 아직 확정되지 않았습니다. 지도 서비스 선택이 개인정보 처리 위탁을 확정하는 것은 아니며 실제 연동 범위를 별도로 검토해야 합니다.'],
  ['개인정보 보호를 위한 조치', '접근 권한 관리, 인증, 비밀번호 저장 방식 등 필요한 보호 조치는 서비스 운영 전 검토 대상입니다. 이 안내는 암호화, 접근 기록 관리 등의 기능이 이미 운영 중임을 의미하지 않습니다.'],
  ['이용자의 권리 및 행사 방법', '열람, 정정, 삭제 및 처리 정지 요청을 접수하고 처리하는 절차는 아직 구현되지 않았습니다. 실제 운영 전에 본인 확인과 요청 처리 경로를 마련하고 안내해야 합니다.'],
  ['개인정보 관련 문의 안내', '현재 고객센터는 안내 화면이며 문의 접수 기능은 없습니다. 개인정보 담당자와 실제 연락처, 처리 절차는 운영 전 지정해야 합니다. 000-0000-0000은 연락할 수 있는 실제 고객센터 번호가 아닙니다.'],
];
export default function PrivacyPolicyPage() {
  return <InfoPageLayout title="개인정보 처리방침" eyebrow="PRIVACY POLICY" className="privacy-policy-page">
    <aside className="info-note"><strong>개인정보 처리방침 안내</strong><p>실제 개인정보 수집 및 운영 정책은 확정되지 않았습니다. 개인정보 처리의 법적 적합성을 보장하거나 실제 운영 절차를 고지하는 문서가 아닙니다.</p></aside>
    <article className="portal-panel">{sections.map(([title, text], index) => <section className="info-section" key={title}><h2>{index + 1}. {title}</h2><p>{text}</p></section>)}<div className="info-links"><a href="#/support">고객센터 안내</a><a href="#/terms">이용약관</a></div></article>
  </InfoPageLayout>;
}
