import PlayonLogo from '../../Components/PlayonLogo.jsx';
import useSignupPage from '../../Hooks/useSignupPage.js';
import '../LoginPage/LoginPage.css';
import './SignupPage.css';

const fields = [
  { name: 'email', label: '이메일', type: 'email', autoComplete: 'email', placeholder: 'you@example.com' },
  { name: 'password', label: '비밀번호', type: 'password', autoComplete: 'new-password', placeholder: '8자 이상 입력하세요' },
  { name: 'confirmPassword', label: '비밀번호 확인', type: 'password', autoComplete: 'new-password', placeholder: '비밀번호를 한 번 더 입력하세요' },
  { name: 'name', label: '닉네임 (이름)', autoComplete: 'name', placeholder: '닉네임 또는 이름을 입력하세요' },
  { name: 'phone', label: '전화번호', type: 'tel', autoComplete: 'tel', placeholder: '010-1234-5678' },
  { name: 'birthDate', label: '생년월일', type: 'date', autoComplete: 'bday' },
];

export default function SignupPage({ onLogin }) {
  const {
    values,
    errors,
    message,
    pending,
    emailVerifyStatus,
    isEmailVerified,
    change,
    verifyEmail,
    submit,
  } = useSignupPage();

  const verifyButtonLabel = emailVerifyStatus === 'verifying'
    ? '인증 확인 중...'
    : isEmailVerified
      ? '인증 완료'
      : '이메일 인증';

  return (
    <main className="login-page signup-page">
      <div className="arc arc-top" aria-hidden="true" /><div className="arc arc-bottom" aria-hidden="true" />
      <header><PlayonLogo light /></header>
      <div className="login-layout">
        <section className="intro" aria-label="PLAYON 소개">
          <p className="eyebrow">BOOK · TRAIN · PLAY</p>
          <h1>Play Sports.<br /><span>Anytime, Anywhere.</span></h1>
          <p className="intro-description">우리 동네 스포츠센터를 한곳에서.<br />수강신청부터 시설 예약까지, PLAYON에서 시작하세요.</p>
        </section>
        <section className="login-card signup-card" aria-labelledby="signup-title">
          <PlayonLogo />
          <div className="welcome">
            <p className="eyebrow">JOIN THE PLAY</p>
            <h2 id="signup-title">함께 운동을 시작해요.</h2>
            <p>이메일 인증 후 PLAYON에서 나에게 맞는 스포츠를 만나세요.</p>
          </div>
          <form onSubmit={submit} noValidate>
            {fields.map(field => (
              <div className="signup-field" key={field.name}>
                <label htmlFor={`signup-${field.name}`}>
                  {field.label}<span className="required-mark" aria-hidden="true"> *</span>
                </label>
                <div className="signup-input-row">
                  <div className="input-wrap">
                    <input
                      id={`signup-${field.name}`}
                      name={field.name}
                      type={field.type || 'text'}
                      autoComplete={field.autoComplete}
                      placeholder={field.placeholder}
                      value={values[field.name]}
                      onChange={change}
                      required
                      aria-invalid={Boolean(errors[field.name])}
                      aria-describedby={
                        errors[field.name]
                          ? `${field.name}-error`
                          : field.name === 'email'
                            ? 'email-verify-help'
                            : undefined
                      }
                      min={field.type === 'date' ? '1900-01-01' : undefined}
                    />
                  </div>
                  {field.name === 'email' && (
                    <button
                      className={`verify-email${isEmailVerified ? ' is-verified' : ''}`}
                      type="button"
                      onClick={verifyEmail}
                      disabled={pending || emailVerifyStatus === 'verifying' || isEmailVerified}
                    >
                      {verifyButtonLabel}
                    </button>
                  )}
                </div>
                {field.name === 'email' && (
                  <p
                    className={isEmailVerified ? 'field-success' : 'field-help'}
                    id="email-verify-help"
                    role="status"
                  >
                    {emailVerifyStatus === 'verifying'
                      ? '이메일 인증을 확인 중입니다. 잠시만 기다려 주세요...'
                      : isEmailVerified
                        ? '이메일 인증이 완료되었습니다. 이메일을 변경하면 다시 인증해야 합니다.'
                        : '로그인에 사용할 이메일을 입력하고 이메일 인증을 완료해 주세요.'}
                  </p>
                )}
                {errors[field.name] && (
                  <p className="field-error" id={`${field.name}-error`} role="alert">
                    {errors[field.name]}
                  </p>
                )}
              </div>
            ))}
            <fieldset className="signup-consents">
              <legend>필수 약관 동의</legend>
              {[
                ['terms', <><a className="signup-policy-link" href="#/terms">이용약관</a>에 동의합니다.</>],
                ['privacy', <><a className="signup-policy-link" href="#/privacy" aria-label="개인정보 처리방침 보기">개인정보 수집 및 이용</a>에 동의합니다.</>],
              ].map(([name, label]) => (
                <div key={name}>
                  <label className="consent-label">
                    <input
                      type="checkbox"
                      name={name}
                      checked={values[name]}
                      onChange={change}
                      required
                      aria-invalid={Boolean(errors[name])}
                      aria-describedby={errors[name] ? `${name}-error` : undefined}
                    />
                    <span><strong>[필수]</strong> {label}</span>
                  </label>
                  {errors[name] && (
                    <p className="field-error" id={`${name}-error`} role="alert">
                      {errors[name]}
                    </p>
                  )}
                </div>
              ))}
            </fieldset>
            <button
              className="login-button"
              type="submit"
              disabled={pending || emailVerifyStatus === 'verifying' || !isEmailVerified}
            >
              {pending ? '가입 처리 중...' : '회원가입'}<span aria-hidden="true">→</span>
            </button>
            {!isEmailVerified && !message && (
              <p className="field-help signup-submit-hint" role="status">
                이메일 인증을 먼저 완료해 주세요.
              </p>
            )}
            {message && <p className="form-message" role="status">{message}</p>}
          </form>
          <p className="login-return">
            이미 계정이 있으신가요? <button className="text-button" type="button" onClick={onLogin}>로그인</button>
          </p>
        </section>
      </div>
    </main>
  );
}
