import { useState } from 'react';
export default function AuthPasswordInput({ id, name, label, value, onChange, error, disabled }) {
  const [visible, setVisible] = useState(false);
  return <div className="recovery-field"><label htmlFor={id}>{label}</label><div className="input-wrap"><input id={id} name={name} type={visible ? 'text' : 'password'} value={value} onChange={onChange} autoComplete="new-password" placeholder="8자 이상 입력하세요" required disabled={disabled} aria-invalid={Boolean(error)} aria-describedby={error ? `${id}-error` : undefined} /><button className="auth-password-toggle" type="button" disabled={disabled} aria-pressed={visible} aria-label={`${label} ${visible ? '숨기기' : '표시'}`} onClick={() => setVisible(previous => !previous)}>{visible ? '숨기기' : '표시'}</button></div>{error && <p className="recovery-field-error" id={`${id}-error`} role="alert">{error}</p>}</div>;
}
