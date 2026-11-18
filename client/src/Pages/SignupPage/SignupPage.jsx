import PlayonLogo from '../../Components/PlayonLogo.jsx';
import useSignupPage from '../../Hooks/useSignupPage.js';
import '../LoginPage/LoginPage.css';
import './SignupPage.css';

const fields = [
  { name: 'name', label: '이름', autoComplete: 'name', placeholder: '이름을 입력하세요' },
  { name: 'username', label: '아이디', autoComplete: 'username', placeholder: '영문으로 시작하는 4~20자' },
  { name: 'email', label: '이메일', type: 'email', autoComplete: 'email', placeholder: 'you@example.com' },
  { name: 'password', label: '비밀번호', type: 'password', autoComplete: 'new-password', placeholder: '8자 이상 입력하세요' },
  { name: 'confirmPassword', label: '비밀번호 확인', type: 'password', autoComplete: 'new-password', placeholder: '비밀번호를 한 번 더 입력하세요' },
  { name: 'phone', label: '전화번호', type: 'tel', autoComplete: 'tel', placeholder: '010-1234-5678' },
  { name: 'birthDate', label: '생년월일', type: 'date', autoComplete: 'bday' },
];

export default function SignupPage({ onLogin }) {
  const { values, errors, message, usernameMessage, pending, change, checkUsername, submit } = useSignupPage();
  return <main className="login-page signup-page">
    <div className="arc arc-top" aria-hidden="true" /><div className="arc arc-bottom" aria-hidden="true" />
    <header><PlayonLogo light /></header>
    <div className="login-layout">
      <section className="intro" aria-label="PLAYON 소개"><p className="eyebrow">BOOK · TRAIN · PLAY</p><h1>Play Sports.<br /><span>Anytime, Anywhere.</span></h1><p className="intro-description">우리 동네 스포츠센터를 한곳에서.<br />수강신청부터 시설 예약까지, PLAYON에서 시작하세요.</p></section>
      <section className="login-card signup-card" aria-labelledby="signup-title">
        <PlayonLogo />
        <div className="welcome"><p className="eyebrow">JOIN THE PLAY</p><h2 id="signup-title">함께 운동을 시작해요.</h2><p>PLAYON에서 나에게 맞는 스포츠를 만나세요.</p></div>
        <form onSubmit={submit} noValidate>
          {fields.map(field => <div className="signup-field" key={field.name}>
            <label htmlFor={`signup-${field.name}`}>{field.label}<span className="required-mark" aria-hidden="true"> *</span></label>
            <div className="signup-input-row">
              <div className="input-wrap"><input id={`signup-${field.name}`} name={field.name} type={field.type || 'text'} autoComplete={field.autoComplete} placeholder={field.placeholder} value={values[field.name]} onChange={change} required aria-invalid={Boolean(errors[field.name])} aria-describedby={errors[field.name] ? `${field.name}-error` : field.name === 'username' ? 'username-help' : undefined} min={field.type === 'date' ? '1900-01-01' : undefined} /></div>
              {field.name === 'username' && <button className="check-username" type="button" onClick={checkUsername} disabled={pending}>중복 확인</button>}
            </div>
            {field.name === 'username' && <p className="field-help" id="username-help">영문, 숫자, 밑줄 사용 가능 · 아이디 확인 기능은 준비 중입니다.</p>}
            {errors[field.name] && <p className="field-error" id={`${field.name}-error`} role="alert">{errors[field.name]}</p>}
            {field.name === 'username' && usernameMessage && <p className="field-help" role="status">{usernameMessage}</p>}
          </div>)}
          <fieldset className="signup-consents"><legend>필수 약관 동의</legend>
            {[['terms', <><a className="signup-policy-link" href="#/terms">이용약관</a>에 동의합니다.</>], ['privacy', <><a className="signup-policy-link" href="#/privacy" aria-label="개인정보 처리방침 보기">개인정보 수집 및 이용</a>에 동의합니다.</>]].map(([name, label]) => <div key={name}>
              <label className="consent-label"><input type="checkbox" name={name} checked={values[name]} onChange={change} required aria-invalid={Boolean(errors[name])} aria-describedby={errors[name] ? `${name}-error` : undefined} /><span><strong>[필수]</strong> {label}</span></label>
              {errors[name] && <p className="field-error" id={`${name}-error`} role="alert">{errors[name]}</p>}
            </div>)}
            <p className="field-help">서비스 준비 중입니다. 정식 약관 및 개인정보 수집·이용 안내는 가입 기능 오픈 전 제공됩니다.</p>
          </fieldset>
          <button className="login-button" type="submit" disabled={pending}>회원가입<span aria-hidden="true">→</span></button>
          {message && <p className="form-message" role="status">{message}</p>}
        </form>
        <p className="login-return">이미 계정이 있으신가요? <button className="text-button" type="button" onClick={onLogin}>로그인</button></p>
      </section>
    </div>
  </main>;
}
