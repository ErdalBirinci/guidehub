import Link from "next/link";
import { getTranslator, type Locale } from "@/lib/i18n";
import { prisma } from "@/lib/db";
import { getConversationForUser, listConversationsForUser } from "@/lib/queries/messaging";
import { formatDateTime } from "@/lib/dates";
import {
  blockConversationFormAction,
  markConversationReadAction,
  sendMessageAction,
} from "@/lib/actions/collaboration";
import type { SessionUser } from "@/lib/auth/session";
import { PageHeader } from "@/components/layout/site-chrome";
import { ActionForm, Field } from "@/components/ui/form";
import { AutoMarkRead } from "@/components/domain/message-thread";
import { Badge, EmptyState, Textarea } from "@/components/ui/primitives";

export async function MessagesWorkspace({
  user,
  locale,
  basePath,
  selectedId,
}: {
  user: SessionUser;
  locale: Locale;
  basePath: string;
  selectedId?: string;
}) {
  const t = getTranslator(locale);
  const conversations = await listConversationsForUser(user);
  const active = selectedId ? await getConversationForUser(selectedId, user.id) : null;
  const messages = active
    ? await prisma.message.findMany({
        where: { conversationId: active.id },
        include: { sender: { select: { firstName: true, lastName: true } } },
        orderBy: { createdAt: "asc" },
        take: 200,
      })
    : [];

  const counterpartName = (conversation: (typeof conversations)[number]) =>
    user.role === "GUIDE" ? conversation.agency.name : conversation.guideProfile.displayName;

  return (
    <div>
      <PageHeader title={t("guide.nav.messages")} description={t("agency.discover.message")} />

      <div className="grid gap-4 lg:grid-cols-[320px_minmax(0,1fr)]">
        <div className="rounded-xl border border-line bg-white">
          <div className="border-b border-line px-4 py-3 text-sm font-semibold text-petrol-900">
            {t("label.message")}
          </div>
          {conversations.length === 0 ? (
            <p className="px-4 py-8 text-center text-sm text-muted">{t("empty.noMessages")}</p>
          ) : (
            <ul className="max-h-[34rem] divide-y divide-line overflow-y-auto">
              {conversations.map((conversation) => (
                <li key={conversation.id}>
                  <Link
                    href={`${basePath}?c=${conversation.id}`}
                    className={`block px-4 py-3 hover:bg-petrol-50 ${active?.id === conversation.id ? "bg-petrol-50" : ""}`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <p className="truncate text-sm font-semibold text-petrol-900">{counterpartName(conversation)}</p>
                      <span className="shrink-0 text-[0.625rem] text-slate-400">
                        {formatDateTime(conversation.lastMessageAt, locale)}
                      </span>
                    </div>
                    <p className="mt-1 truncate text-xs text-muted">{conversation.messages[0]?.body ?? "—"}</p>
                    {conversation.unreadCount > 0 ? (
                      <span className="mt-1 inline-flex">
                        <Badge tone="orange">{conversation.unreadCount}</Badge>
                      </span>
                    ) : null}
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="rounded-xl border border-line bg-white">
          {!active ? (
            <div className="p-6">
              <EmptyState title={t("empty.noMessages")} description={t("agency.discover.message")} />
            </div>
          ) : (
            <>
              <AutoMarkRead action={markConversationReadAction} conversationId={active.id} />
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-4 py-3">
                <div>
                  <p className="text-sm font-semibold text-petrol-900">
                    {user.role === "GUIDE" ? active.agency.name : active.guideProfile.displayName}
                  </p>
                  {active.listing ? <p className="text-xs text-muted">{active.listing.title}</p> : null}
                </div>
                <div className="flex items-center gap-3">
                  <Link
                    href={
                      user.role === "GUIDE"
                        ? `/${locale}/guides/${active.guideProfileId}`
                        : `/${locale}/guides/${active.guideProfileId}`
                    }
                    className="text-xs font-medium text-petrol-700 hover:underline"
                  >
                    {t("action.viewProfile")}
                  </Link>
                  <form action={blockConversationFormAction}>
                    <input type="hidden" name="locale" value={locale} />
                    <input type="hidden" name="conversationId" value={active.id} />
                    <button type="submit" className="text-xs font-medium text-slate-500 hover:text-red-700">
                      {t("action.block")}
                    </button>
                  </form>
                </div>
              </div>

              <ul className="max-h-[26rem] space-y-3 overflow-y-auto bg-sand/40 p-4">
                {messages.length === 0 ? (
                  <li className="py-8 text-center text-sm text-muted">{t("empty.noMessages")}</li>
                ) : null}
                {messages.map((message) => {
                  const own = message.senderId === user.id;
                  return (
                    <li key={message.id} className={`flex ${own ? "justify-end" : "justify-start"}`}>
                      <div
                        className={`max-w-[85%] rounded-xl border px-3.5 py-2.5 text-sm ${
                          own ? "border-petrol-700 bg-petrol-800 text-white" : "border-line bg-white text-slate-700"
                        }`}
                      >
                        <p className={`text-[0.6875rem] ${own ? "text-petrol-200" : "text-muted"}`}>
                          {message.sender.firstName} · {formatDateTime(message.createdAt, locale)}
                        </p>
                        <p className={`mt-1 whitespace-pre-line ${message.hiddenByAdmin ? "line-through opacity-60" : ""}`}>
                          {message.body}
                        </p>
                      </div>
                    </li>
                  );
                })}
              </ul>

              <div className="border-t border-line p-4">
                <ActionForm
                  action={sendMessageAction}
                  locale={locale}
                  submitLabel={t("action.send")}
                  hidden={{ conversationId: active.id }}
                  resetOnSuccess
                >
                  <Field label={t("label.message")} name="body" required>
                    <Textarea id="body" name="body" rows={3} required placeholder={t("agency.discover.messageBody")} />
                  </Field>
                </ActionForm>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
