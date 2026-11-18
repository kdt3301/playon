import { roleOf } from '../../Utils/roles.js';
import PortalLayout from '../../Components/PortalLayout.jsx';
import MemberAccess from '../../Components/MemberAccess.jsx';
import MyCenterApplications from '../../Components/CenterApplications/MyCenterApplications.jsx';
import useSession from '../../Hooks/useSession.js';
import useCenterRegistration from '../../Hooks/useCenterRegistration.js';
import { sportsOptions } from '../../Utils/centerApplications.js';
import Toast from '../../Components/Toast/Toast.jsx';
import { operatingHoursHelp } from '../../Utils/operatingHours.js';
import './CenterRegistrationPage.css';
const fields=[['name','스포츠센터 이름'],['representative','대표자 / 운영 담당자 이름'],['contact','연락처'],['address','센터 주소'],['detailAddress','상세 주소 (선택)'],['operatingHours','운영 시간'],['weekdayHours','평일 운영시간 (선택)'],['weekendHours','주말 운영시간 (선택)'],['holidays','휴무일 (선택)']];
export default function CenterRegistrationPage() {
  const {user}=useSession();
  return <PortalLayout><main className="portal-content center-registration"><a className="portal-back" href={roleOf(user)==='CENTER_OPERATOR'?'#/operator':'#/mypage'}>← 내 페이지</a><div className="portal-page-heading"><h1>스포츠센터 등록 신청</h1></div><MemberAccess allowOperator><RegistrationForm /><MyCenterApplications /></MemberAccess></main></PortalLayout>;
}
function RegistrationForm() {
  const {isMock}=useSession();
  const form=useCenterRegistration();
  return <form className="portal-panel" onSubmit={form.submit} noValidate aria-busy={form.pending}>
    <Toast notification={form.toast.notification} onClose={form.toast.close} />
    <p className="center-registration-notice">{isMock?'신청서를 이 기기에 저장합니다. 심사 후 공개됩니다.':'현재는 신청서를 저장할 수 없습니다.'}</p>
    <fieldset disabled={!isMock || form.pending} className="center-registration-fields"><legend>센터 기본 정보</legend>
      {fields.map(([name,label])=><div key={name}><label htmlFor={`center-${name}`}>{label}{!['detailAddress','holidays','weekdayHours','weekendHours'].includes(name)&&' *'}</label><div className={name==='address'?'center-address-row':''}><input id={`center-${name}`} name={name} type={name==='contact'?'tel':'text'} value={form.values[name]} onChange={form.change} onBlur={['contact','operatingHours','weekdayHours','weekendHours'].includes(name)?form.checkField:undefined} required={!['detailAddress','holidays','weekdayHours','weekendHours'].includes(name)} aria-invalid={Boolean(form.errors[name])} aria-describedby={form.errors[name]?`center-${name}-error`:undefined} placeholder={name==='operatingHours'?'예: 평일 09:00 ~ 21:00':name==='contact'?'예: 010-0000-0000':undefined} />{name==='address'&&<button type="button" className="portal-button" disabled={form.locating} onClick={form.checkAddress}>{form.locating?'확인 중':'주소 좌표 확인'}</button>}</div>{form.errors[name]&&<p className="center-registration-error" id={`center-${name}-error`} role="alert">{form.errors[name]}</p>}{['operatingHours','weekdayHours','weekendHours'].includes(name)&&<p className="center-registration-help">{operatingHoursHelp}{name!=='operatingHours'&&' · 쉬는 날은 휴무로 입력할 수 있습니다.'}</p>}{name==='address'&&<p className="center-registration-help" role="status">{form.geoMessage||'주소 검색 UI는 연동 준비 중입니다. 도로명 주소를 직접 입력할 수 있으며, 좌표를 확인하지 못해도 신청은 가능합니다. 좌표 미확인 센터는 거리 검색에서 제외됩니다.'}</p>}</div>)}
      <div className="center-registration-wide"><fieldset className="center-registration-sports"><legend>운영 종목 *</legend>{sportsOptions.map(sport=><label key={sport}><input type="checkbox" name="sports" aria-invalid={Boolean(form.errors.sports)} aria-describedby={form.errors.sports?"center-sports-error":undefined} value={sport} checked={form.values.sports.includes(sport)} onChange={form.change} />{sport}</label>)}</fieldset>{form.errors.sports&&<p id="center-sports-error" className="center-registration-error" role="alert">{form.errors.sports}</p>}</div>
      {[['description','센터 소개'],['facilities','주요 시설 정보']].map(([name,label])=><div className="center-registration-wide" key={name}><label htmlFor={`center-${name}`}>{label} *</label><textarea id={`center-${name}`} name={name} rows={4} value={form.values[name]} onChange={form.change} required aria-invalid={Boolean(form.errors[name])} aria-describedby={form.errors[name]?`center-${name}-error`:undefined} />{form.errors[name]&&<p className="center-registration-error" id={`center-${name}-error`} role="alert">{form.errors[name]}</p>}</div>)}
      <div className="center-registration-wide"><label htmlFor="center-image">센터 대표 이미지 *</label><input key={form.fileVersion} id="center-image" name="image" type="file" aria-invalid={Boolean(form.errors.image)} accept="image/jpeg,image/png,image/webp" onChange={form.chooseImage} aria-describedby="center-image-help" required /><p id="center-image-help" className="center-registration-help">JPG / PNG / WebP, 최대 5MB. 테스트용 이미지만 선택해 주세요. 서버로 업로드하지 않습니다.</p>{form.errors.image&&<p className="center-registration-error" role="alert">{form.errors.image}</p>}</div>
      <div className="center-registration-wide"><label htmlFor="center-static-map">고정 지도 이미지 (선택)</label><input key={form.mapFileVersion} id="center-static-map" name="staticMapImage" type="file" aria-invalid={Boolean(form.errors.staticMapImage)} accept="image/jpeg,image/png,image/webp" onChange={form.chooseStaticMapImage} aria-describedby="center-static-map-help" /><p id="center-static-map-help" className="center-registration-help">해당 센터 주소와 일치하는 지도 이미지만 선택해 주세요. JPG / PNG / WebP, 최대 5MB. 주소를 변경하면 선택이 초기화됩니다.</p>{form.errors.staticMapImage&&<p className="center-registration-error" role="alert">{form.errors.staticMapImage}</p>}</div>
    </fieldset>
    <button className="portal-button portal-button-primary" type="submit" disabled={!isMock||form.pending||form.locating}>{form.pending?'처리 중':'등록 신청'}</button>
    {form.message&&<p className="center-registration-result" role="status">{form.message}</p>}
  </form>;
}
