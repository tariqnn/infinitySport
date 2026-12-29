import type { auth as FirebaseAuth } from 'firebase-admin';

// The designed "choose your password" email. It needs RESEND_API_KEY. Without it,
// the page asks Firebase to send its own plain email instead.
const FROM = 'Infinity Sports <noreply@infinitysportsjo.com>';
const REPLY_TO = 'infinitysportsacademyjo@gmail.com';
const PAGE = 'https://infinitysportsjo.com/account';

const escapeHtml = (value: string) => value.replace(/[&<>"']/g, (char) => `&#${char.charCodeAt(0)};`);

export function passwordEmail(person: { name: string; email: string }, url: string): { subject: string; text: string; html: string } {
  const name = escapeHtml(person.name); const email = escapeHtml(person.email); const link = escapeHtml(url);
  return {
    subject: 'Choose your Infinity Sports password',
    text: `Hello ${person.name},\n\nOpen this link to choose a password for your Infinity Sports account, ${person.email}:\n${url}\n\nافتح الرابط لاختيار كلمة المرور.\n\nThe link works once and only for a short time. If you did not expect this email, you can ignore it.\n\nInfinity Sports`,
    html: `<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" bgcolor="#e9eef6" style="background:#e9eef6;"><tr><td align="center" style="padding:28px 12px;">
<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" bgcolor="#ffffff" style="max-width:520px;background:#ffffff;border-radius:20px;">
<tr><td height="6" bgcolor="#1d4ed8" style="height:6px;line-height:6px;font-size:0;border-radius:20px 20px 0 0;">&nbsp;</td></tr>
<tr><td style="padding:28px 28px 8px;"><img src="https://infinitysportsjo.com/email-logo.png" width="132" height="72" alt="Infinity Sports" style="display:block;border:0;"></td></tr>
<tr><td style="padding:12px 28px 0;font-family:Arial,Helvetica,sans-serif;color:#0b1733;"><h1 style="margin:0;font-size:24px;line-height:32px;">Choose your password</h1>
<p style="margin:12px 0 22px;font-size:16px;line-height:25px;color:#475569;">Hello ${name}. Use the button below to choose a password for your Infinity Sports account, ${email}.</p></td></tr>
<tr><td style="padding:0 28px;"><table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%"><tr><td align="center" bgcolor="#0b1733" style="border-radius:12px;"><a href="${link}" style="display:block;padding:16px 24px;font-family:Arial,Helvetica,sans-serif;font-size:16px;font-weight:bold;color:#ffffff;text-decoration:none;border-radius:12px;">Choose password &nbsp;|&nbsp; اختر كلمة المرور</a></td></tr></table></td></tr>
<tr><td dir="rtl" align="right" style="padding:26px 28px 0;font-family:Arial,Helvetica,sans-serif;color:#0b1733;"><h2 style="margin:0;font-size:21px;line-height:32px;">اختر كلمة المرور</h2>
<p style="margin:8px 0 0;font-size:16px;line-height:27px;color:#475569;">استخدم الزر أعلاه لاختيار كلمة مرور لحسابك في Infinity Sports. يعمل الرابط مرة واحدة ولمدة قصيرة.</p></td></tr>
<tr><td style="padding:22px 28px 28px;font-family:Arial,Helvetica,sans-serif;font-size:14px;line-height:22px;color:#64748b;">The link works once and only for a short time. If you did not expect this email, you can ignore it and nothing will change.</td></tr>
<tr><td style="padding:18px 28px 24px;border-top:1px solid #e2e8f0;font-family:Arial,Helvetica,sans-serif;font-size:13px;line-height:21px;color:#64748b;"><strong style="color:#0b1733;">Infinity Sports</strong><br>Shmeisani, Princess Alia College, Amman<br>+962 7 9624 4059</td></tr>
</table></td></tr></table>`,
  };
}

/** Returns false when the designed email could not be sent, so the caller can use Firebase's own. */
export async function sendPasswordEmail(auth: FirebaseAuth.Auth, person: { name: string; email: string }): Promise<boolean> {
  const key = process.env.RESEND_API_KEY?.trim();
  if (!key) return false;
  try {
    const code = new URL(await auth.generatePasswordResetLink(person.email)).searchParams.get('oobCode');
    if (!code) return false;
    const message = passwordEmail({ name: person.name || person.email, email: person.email }, `${PAGE}?mode=resetPassword&oobCode=${encodeURIComponent(code)}`);
    // Tests may replace the email service, and only with one on the same computer.
    const test = process.env.RESEND_TEST_URL?.startsWith('http://127.0.0.1:') ? process.env.RESEND_TEST_URL : '';
    const response = await fetch(test || 'https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from: FROM, to: [person.email], reply_to: REPLY_TO, ...message }),
      signal: AbortSignal.timeout(10_000),
    });
    if (response.ok) return true;
    console.error('[account-email] refused', response.status);
  } catch (error) {
    console.error('[account-email] failed', error instanceof Error ? error.message : error);
  }
  return false;
}
