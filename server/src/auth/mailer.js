import nodemailer from 'nodemailer';

// 메일 발송기 (비밀번호 재설정 안내)
// - SMTP 설정(SMTP_HOST 등)이 있으면 실제 메일을 보냅니다. 예: Gmail 은 smtp.gmail.com / 465(SMTP_SECURE=true) / 앱 비밀번호
// - 설정이 없으면 메일 대신 서버 콘솔에 링크를 출력합니다 (사용자 결정: 둘 다 지원). 개발·시연용이므로 운영 배포에서는 SMTP 를 설정하세요.
export function createMailer(settings = {}, { log = console.log } = {}) {
  if (!settings.host) {
    return {
      mode: 'console',
      async sendPasswordReset({ to, link, minutes }) {
        log(`[개발용 메일] 비밀번호 재설정 링크 → ${to} (${minutes}분 동안 유효)\n${link}`);
      },
    };
  }
  const transport = nodemailer.createTransport({
    host: settings.host,
    port: settings.port,
    secure: settings.secure,
    auth: settings.user ? { user: settings.user, pass: settings.pass } : undefined,
  });
  return {
    mode: 'smtp',
    async sendPasswordReset({ to, name, link, minutes }) {
      await transport.sendMail({
        from: settings.from,
        to,
        subject: '[PLAYON] 비밀번호 재설정 안내',
        text: [
          `${name || '회원'}님, 안녕하세요.`,
          '',
          'PLAYON 비밀번호 재설정을 요청하셨다면 아래 링크에서 새 비밀번호를 설정해 주세요.',
          link,
          '',
          `이 링크는 ${minutes}분 동안 한 번만 사용할 수 있습니다.`,
          '요청하지 않으셨다면 이 메일을 무시해 주세요. 비밀번호는 바뀌지 않습니다.',
        ].join('\n'),
      });
    },
  };
}
