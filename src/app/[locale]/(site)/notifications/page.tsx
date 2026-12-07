import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getTranslator, isLocale } from "@/lib/i18n";
import { getCurrentUser } from "@/lib/auth/session";
import { prisma } from "@/lib/db";
import { formatDateTime } from "@/lib/dates";
import { markNotificationsReadAction } from "@/lib/actions/collaboration";
import { Badge, Button, EmptyState, Card } from "@/components/ui/primitives";

export const metadata = { title: "Notifications" };

export default async function NotificationsPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const user = await getCurrentUser();
  if (!user) redirect(`/${locale}/login?next=/${locale}/notifications`);
  const t = getTranslator(locale);
  const query = await searchParams;
  const filter = query.filter === "unread" ? "unread" : "all";

  const notifications = await prisma.notification.findMany({
    where: { userId: user.id, ...(filter === "unread" ? { readAt: null } : {}) },
    orderBy: { createdAt: "desc" },
    take: 100,
  });

  return (
    <div className="container-page max-w-3xl py-10">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold text-petrol-900">{t("notifications.title")}</h1>
          <p className="mt-1 text-sm text-muted">{t("account.emailNotificationsHelp")}</p>
        </div>
        <form action={markNotificationsReadAction}>
          <input type="hidden" name="locale" value={locale} />
          <Button type="submit" variant="outline" size="sm">
            {t("action.markAllRead")}
          </Button>
        </form>
      </div>

      <div className="mb-4 flex gap-2 text-sm">
        <Link
          href={`/${locale}/notifications`}
          className={`rounded-md px-3 py-1.5 font-medium ${filter === "all" ? "bg-petrol-800 text-white" : "border border-line bg-white text-slate-700"}`}
        >
          {t("label.all")}
        </Link>
        <Link
          href={`/${locale}/notifications?filter=unread`}
          className={`rounded-md px-3 py-1.5 font-medium ${filter === "unread" ? "bg-petrol-800 text-white" : "border border-line bg-white text-slate-700"}`}
        >
          {t("label.pending")}
        </Link>
      </div>

      {notifications.length === 0 ? (
        <EmptyState title={t("notifications.empty")} description={t("empty.noNotifications")} />
      ) : (
        <ul className="space-y-2">
          {notifications.map((notification) => {
            const params = (notification.params ?? {}) as Record<string, string | number>;
            const body = notification.bodyKey ? t(notification.bodyKey as never, params) : null;
            const content = (
              <div className={`flex items-start gap-3 rounded-xl border p-4 ${notification.readAt ? "border-line bg-white" : "border-petrol-200 bg-petrol-50/50"}`}>
                <span className={`mt-1 h-2 w-2 shrink-0 rounded-full ${notification.readAt ? "bg-slate-300" : "bg-orange-500"}`} aria-hidden="true" />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-petrol-900">{t(notification.titleKey as never, params)}</p>
                  {body ? <p className="mt-0.5 text-sm text-muted">{body}</p> : null}
                  <p className="mt-1 text-[0.6875rem] text-slate-400">{formatDateTime(notification.createdAt, locale)}</p>
                </div>
                {!notification.readAt ? <Badge tone="orange">{t("common.new")}</Badge> : null}
              </div>
            );
            return (
              <li key={notification.id}>
                {notification.link ? (
                  <Link href={notification.link} className="block hover:opacity-90">
                    {content}
                  </Link>
                ) : (
                  content
                )}
              </li>
            );
          })}
        </ul>
      )}

      <div className="mt-8">
        <Card className="p-5">
          <h2 className="text-sm font-semibold text-petrol-900">{t("account.notifications")}</h2>
          <p className="mt-1 text-xs text-muted">{t("account.emailNotificationsHelp")}</p>
          <Link href={`/${locale}/account`} className="mt-3 inline-block text-sm font-semibold text-petrol-700 underline">
            {t("account.settings")}
          </Link>
        </Card>
      </div>
    </div>
  );
}
