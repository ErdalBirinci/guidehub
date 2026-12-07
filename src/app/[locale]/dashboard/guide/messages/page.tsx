import { notFound } from "next/navigation";
import { isLocale } from "@/lib/i18n";
import { requireGuide } from "@/lib/auth/guards";
import { MessagesWorkspace } from "@/components/domain/messages-workspace";

export const metadata = { title: "Messages" };

export default async function GuideMessagesPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const user = await requireGuide(locale);
  const query = await searchParams;
  const selectedId = typeof query.c === "string" ? query.c : undefined;

  return (
    <MessagesWorkspace
      user={user}
      locale={locale}
      basePath={`/${locale}/dashboard/guide/messages`}
      selectedId={selectedId}
    />
  );
}
