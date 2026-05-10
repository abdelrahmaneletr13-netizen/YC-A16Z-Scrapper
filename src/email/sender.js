import nodemailer from "nodemailer";
import { createRateLimiter } from "./rateLimiter.js";

/**
 * @param {{
 *   host?: string;
 *   port?: number;
 *   user?: string;
 *   pass?: string;
 *   senderName?: string;
 *   senderEmail?: string;
 *   minIntervalMs?: number;
 * }} [opts]
 */
export function createMailSender(opts = {}) {
  const host = opts.host ?? process.env.SMTP_HOST;
  const port = Number(opts.port ?? process.env.SMTP_PORT ?? 587);
  const user = opts.user ?? process.env.SMTP_USER;
  const pass = opts.pass ?? process.env.SMTP_PASS;
  const senderName = opts.senderName ?? process.env.SENDER_NAME ?? "";
  const senderEmail = opts.senderEmail ?? process.env.SENDER_EMAIL;

  if (!host || !senderEmail) {
    throw new Error("SMTP_HOST and SENDER_EMAIL are required");
  }

  const transporter = nodemailer.createTransport({
    host,
    port,
    secure: port === 465,
    auth: user && pass ? { user, pass } : undefined,
  });

  const limit = createRateLimiter(opts.minIntervalMs ?? 2_000);

  return {
    /**
     * @param {{ to: string; subject: string; text: string; html?: string }} mail
     */
    async send(mail) {
      return limit(() =>
        transporter.sendMail({
          from: senderName
            ? `"${senderName}" <${senderEmail}>`
            : senderEmail,
          to: mail.to,
          subject: mail.subject,
          text: mail.text,
          html: mail.html,
        }),
      );
    },
    transporter,
  };
}
