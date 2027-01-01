import { Injectable } from '@nestjs/common';

/** Where the site is reached. Never read from a request: whoever sends one could make the link lead to their own site. */
const siteUrl = () =>
  (process.env.APP_URL || process.env.RENDER_EXTERNAL_URL || '').replace(
    /\/+$/,
    '',
  );

export const mailConfigured = () =>
  Boolean(process.env.BREVO_API_KEY && process.env.MAIL_FROM && siteUrl());

/** Brevo over HTTPS, because free Render services cannot reach mail servers. It needs no domain, only a confirmed sender. */
@Injectable()
export class MailService {
  async sendReset(to: string, token: string) {
    if (!mailConfigured()) return;
    const response = await fetch('https://api.brevo.com/v3/smtp/email', {
      method: 'POST',
      headers: {
        'api-key': process.env.BREVO_API_KEY!,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        sender: { name: 'Pivotal Pro', email: process.env.MAIL_FROM },
        to: [{ email: to }],
        subject: 'Choose a new password',
        // After the #, so it does not end up in the logs of a server
        textContent: `Open this link to choose a new password for Pivotal Pro. It works once, for one hour.\n\n${siteUrl()}/reset#${token}\n\nIf you did not ask for it, ignore this email. Your password stays the same.`,
      }),
      signal: AbortSignal.timeout(15_000),
    });
    if (!response.ok)
      throw new Error(
        `Brevo answered ${response.status}: ${(await response.text()).slice(0, 200)}`,
      );
  }
}
