import InfoPageLayout from '../../Components/InfoPageLayout.jsx';
import InquiryBoard from '../../Components/Inquiries/InquiryBoard.jsx';
import './CustomerSupportPage.css';
// 자주 묻는 질문: 화면에 고정한 내용 (사용자 결정, 2026-11-20). 서버 규칙(취소 기한 등)과 같은 내용으로 적습니다.
const faqs=[
 ['결제는 어떻게 하나요?','PLAYON은 온라인 선결제 없이 현장 결제 예약 방식으로 운영됩니다. 이용 요금은 센터 방문 시 각 센터의 안내에 따라 현장 결제해 주세요.'],
 ['시설 예약은 언제까지 변경하거나 취소할 수 있나요?','이용 시작 1시간 전까지 마이페이지 또는 나의 예약 현황에서 변경·취소할 수 있습니다. 그 이후에는 센터로 문의해 주세요.'],
 ['수강 신청은 언제까지 취소할 수 있나요?','첫 수업이 시작되기 전까지 취소할 수 있습니다. 첫 수업이 시작된 뒤에는 취소할 수 없습니다.'],
 ['"상담 후 수강신청" 프로그램은 어떻게 신청하나요?','먼저 상담을 신청하면 센터가 연락 후 상담을 진행합니다. 상담이 완료되면 마이페이지에서 수강 확정에 동의해야 신청 인원에 반영되며, 이때 정원을 다시 확인합니다.'],
 ['예약번호의 C, F, S는 무엇인가요?','C는 수강 신청, F는 시설 예약, S는 상담 신청 번호입니다. 나의 예약 현황에서 번호로 상세 내용을 확인할 수 있습니다.'],
 ['우리 스포츠센터를 등록하고 싶어요.','로그인 후 센터 등록 신청서를 제출하면 홈페이지 관리자가 심사합니다. 승인되면 센터 운영자 권한이 부여되어 프로그램과 시설을 등록할 수 있습니다.'],
 ['비밀번호를 잊어버렸어요.','로그인 화면의 비밀번호 찾기에서 가입한 이메일을 입력하면 30분 동안 한 번 사용할 수 있는 재설정 링크를 보내 드립니다. 카카오·구글로 가입한 계정은 해당 소셜 로그인을 이용해 주세요.'],
];
export default function CustomerSupportPage() {
  return <InfoPageLayout title="고객센터" eyebrow="CUSTOMER SUPPORT" className="customer-support-page">
    <section className="portal-panel support-summary"><h2>PLAYON 고객센터 안내</h2><p>PLAYON 서비스 이용 관련 문의 안내입니다.</p><dl><div><dt>서비스명</dt><dd>PLAYON</dd></div><div><dt>고객센터</dt><dd>000-0000-0000 <span>(가상 번호)</span></dd></div></dl><p className="info-note">현재 전화 상담을 제공하지 않습니다.</p></section>
    <section className="portal-panel support-faq"><h2>자주 묻는 질문 (FAQ)</h2><dl>{faqs.map(([question,answer])=><details key={question}><summary>{question}</summary><p>{answer}</p></details>)}</dl><div className="info-links"><a href="#/guide">이용 안내</a><a href="#/center-intro">플랫폼 소개</a></div></section>
    <InquiryBoard />
  </InfoPageLayout>;
}
