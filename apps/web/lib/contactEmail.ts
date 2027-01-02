import { fetchLandingContent } from './apiClient';

export type Contact = { name: string; email: string; phone: string; message: string };

const settings = () => ({ key: process.env.RESEND_API_KEY?.trim(), from: process.env.BOOKING_EMAIL_FROM?.trim() });

/** Whether this server can send mail at all. */
export const canSendContact = () => { const { key, from } = settings(); return Boolean(key && from); };

/** Sends a visitor's message to the academy. Replying to it answers the visitor. */
export async function sendContactEmail(contact: Contact) {
  const { key, from } = settings();
  if (!key || !from) throw new Error('Contact email is not set up.');
  const { footer } = await fetchLandingContent();
  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      from,
      to: [footer.contactRecipientEmail || footer.email],
      reply_to: contact.email,
      subject: `Website message from ${contact.name.replace(/\s+/g, ' ').slice(0, 80)}`,
      text: [`Name: ${contact.name}`, `Email: ${contact.email}`, `Phone: ${contact.phone || '-'}`, '', contact.message].join('\n'),
    }),
  });
  if (!response.ok) throw new Error(`Email provider refused the contact message (${response.status}).`);
}
