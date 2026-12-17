import { Resend } from "resend";
import { RESEND_KEY } from "./constant";
import type { SendMailProps } from "./types";

export const SendMail = async ({ to, subject, body, key }: SendMailProps) => {
  const apiKey = key || RESEND_KEY || process.env.RESEND_API_KEY;
  if (!apiKey) {
    throw new Error("Resend API key is required to send email");
  }

  const resend = new Resend(apiKey);
  const from = process.env.RESEND_FROM_EMAIL || "onboarding@resend.dev";

  await resend.emails.send({
    from,
    to,
    subject: subject || "Workflow Notification",
    html: body,
  });
};
