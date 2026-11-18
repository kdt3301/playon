import InfoPageLayout from '../../Components/InfoPageLayout.jsx';
import './CustomerSupportPage.css';
export default function CustomerSupportPage() {
  return <InfoPageLayout title="고객센터" eyebrow="CUSTOMER SUPPORT" className="customer-support-page">
    <section className="portal-panel support-summary"><h2>PLAYON 고객센터 안내</h2><p>PLAYON 서비스 이용 관련 문의 안내입니다.</p><dl><div><dt>서비스명</dt><dd>PLAYON</dd></div><div><dt>고객센터</dt><dd>000-0000-0000 <span>(가상 번호)</span></dd></div></dl><p className="info-note">현재 전화 상담을 제공하지 않습니다.</p></section>
    <div className="support-planned"><section className="portal-panel"><h2>문의 게시판</h2><p>추후 문의 작성과 조회 기능을 추가할 수 있도록 준비할 영역입니다.</p><p>문의 게시판과 FAQ는 준비 중입니다.</p></section><section className="portal-panel"><h2>자주 묻는 질문 (FAQ)</h2><p>추후 이용 방법과 예약 관련 질문을 정리할 영역입니다. 현재 등록된 FAQ 데이터는 없습니다.</p><div className="info-links"><a href="#/guide">이용 안내</a><a href="#/center-intro">플랫폼 소개</a></div></section></div>
  </InfoPageLayout>;
}
