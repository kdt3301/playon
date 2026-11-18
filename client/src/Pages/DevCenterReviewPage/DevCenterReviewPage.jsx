import AdminPage from '../AdminPage/AdminPage.jsx';
import { centerReviewEnabled } from '../../Services/centerApplicationApi.js';
// 기존 개발 경로도 동일한 관리자 심사 화면과 권한 검사를 재사용합니다.
export default function DevCenterReviewPage() {
 return centerReviewEnabled?<AdminPage section="applications" />:null;
}
