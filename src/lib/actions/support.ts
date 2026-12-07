"use server";

import "server-only";
import { headers } from "next/headers";
import { prisma } from "@/lib/db";
import { rateLimit } from "@/lib/rate-limit";
import { getSetting } from "@/lib/settings";
import { emailLayout, sendEmail } from "@/lib/email";
import { contactSchema } from "@/lib/validation";
import { formString, translatorFrom, validate, type FormState } from "./helpers";

/** Public contact form. Creates a support ticket; never sends marketing mail. */
export async function submitContactAction(prev: FormState, formData: FormData): Promise<FormState> {
  const t = translatorFrom(formData);
  const parsed = validate(
    contactSchema,
    {
      name: formString(formData, "name"),
      email: formString(formData, "email"),
      subject: formString(formData, "subject"),
      message: formString(formData, "message"),
      consent: formString(formData, "consent"),
    },
    t,
  );
  if (!parsed.success) return parsed.state;

  const h = await headers();
  const ip = (h.get("x-forwarded-for") ?? "unknown").split(",")[0]?.trim() ?? "unknown";
  if (!rateLimit(`contact:${ip}`, 5, 60 * 60_000).ok) {
    return { error: t("error.rateLimited") };
  }

  await prisma.supportTicket.create({
    data: {
      name: parsed.data.name,
      email: parsed.data.email,
      subject: parsed.data.subject,
      message: parsed.data.message,
      status: "OPEN",
    },
  });

  const supportEmail = String(await getSetting("platform.supportEmail"));
  await sendEmail({
    to: supportEmail,
    subject: `[GuideHub contact] ${parsed.data.subject}`,
    html: emailLayout({
      locale: "en",
      heading: parsed.data.subject,
      body: `<p><strong>${parsed.data.name}</strong> &lt;${parsed.data.email}&gt;</p><p>${parsed.data.message.replace(/</g, "&lt;")}</p>`,
    }),
    text: `${parsed.data.name} <${parsed.data.email}>\n\n${parsed.data.message}`,
  });

  return { ok: t("contact.form.success") };
}
