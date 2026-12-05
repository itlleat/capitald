import nodemailer from 'nodemailer';

export function createRecoveryMailer(env) {
  const keys = ['SMTP_HOST', 'SMTP_PORT', 'SMTP_USER', 'SMTP_PASSWORD', 'SMTP_FROM', 'APP_ORIGIN'];
  if (!keys.slice(0, -1).some(key => env[key])) return undefined;
  if (keys.some(key => !env[key])) throw new Error(`Password recovery requires ${keys.join(', ')}.`);
  const origin = new URL(env.APP_ORIGIN);
  const localHttp = origin.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(origin.hostname);
  if (origin.origin !== env.APP_ORIGIN || (origin.protocol !== 'https:' && !localHttp)) throw new Error('APP_ORIGIN must be an HTTPS origin (or local HTTP for development), without a path.');
  const port = Number(env.SMTP_PORT);
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('SMTP_PORT must be a valid port.');
  const transport = nodemailer.createTransport({
    host: env.SMTP_HOST,
    port,
    secure: port === 465,
    requireTLS: port !== 465,
    auth: { user: env.SMTP_USER, pass: env.SMTP_PASSWORD },
  });
  return async (email, token) => {
    const text = token
      ? `A password reset was requested for your Clearpath account. Open this link within 30 minutes:\n\n${env.APP_ORIGIN}/#reset=${token}\n\nIf you did not request this, you can ignore this email.`
      : 'A password reset was requested for this email address, but no Clearpath account was found. If you did not make this request, you can ignore this email.';
    await transport.sendMail({ from: env.SMTP_FROM, to: email, subject: 'Clearpath password recovery', text });
  };
}
