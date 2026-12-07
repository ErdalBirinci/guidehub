"use client";

import { useEffect, useRef, useState } from "react";

export type ThreadMessage = {
  id: string;
  body: string;
  createdAt: string;
  senderId: string;
  senderName: string;
  hidden?: boolean;
};

export function MessageThread({
  conversationId,
  currentUserId,
  initialMessages,
  locale,
  emptyLabel,
  hiddenLabel,
}: {
  conversationId: string;
  currentUserId: string;
  initialMessages: ThreadMessage[];
  locale: string;
  emptyLabel: string;
  hiddenLabel: string;
}) {
  const [messages, setMessages] = useState<ThreadMessage[]>(initialMessages);
  const endRef = useRef<HTMLLIElement>(null);

  useEffect(() => {
    setMessages(initialMessages);
  }, [initialMessages]);

  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        const response = await fetch(`/api/conversations/${conversationId}/messages`, {
          cache: "no-store",
        });
        if (!response.ok) return;
        const data = (await response.json()) as { messages: ThreadMessage[] };
        if (active) setMessages(data.messages);
      } catch {
        /* transient network error: keep the current thread */
      }
    };
    const interval = window.setInterval(load, 5000);
    return () => {
      active = false;
      window.clearInterval(interval);
    };
  }, [conversationId]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: "nearest" });
  }, [messages.length]);

  if (messages.length === 0) {
    return <p className="px-4 py-8 text-center text-sm text-muted">{emptyLabel}</p>;
  }

  return (
    <ol className="max-h-[28rem] space-y-3 overflow-y-auto bg-sand/40 p-4">
      {messages.map((message) => {
        const own = message.senderId === currentUserId;
        return (
          <li key={message.id} className={`flex ${own ? "justify-end" : "justify-start"}`}>
            <div
              className={`max-w-[85%] rounded-xl border px-3.5 py-2.5 text-sm ${
                own
                  ? "border-petrol-700 bg-petrol-800 text-white"
                  : "border-line bg-white text-slate-700"
              }`}
            >
              <p className={`text-[0.6875rem] font-medium ${own ? "text-petrol-200" : "text-muted"}`}>
                {message.senderName} ·{" "}
                {new Intl.DateTimeFormat(locale === "tr" ? "tr-TR" : "en-GB", {
                  day: "2-digit",
                  month: "short",
                  hour: "2-digit",
                  minute: "2-digit",
                }).format(new Date(message.createdAt))}
              </p>
              <p className={`mt-1 whitespace-pre-line ${message.hidden ? "line-through opacity-60" : ""}`}>
                {message.hidden ? `${hiddenLabel}: ${message.body}` : message.body}
              </p>
            </div>
          </li>
        );
      })}
      <li ref={endRef} aria-hidden="true" />
    </ol>
  );
}

/** Marks a conversation read when it is opened, without a visible control. */
export function AutoMarkRead({
  action,
  conversationId,
}: {
  action: (formData: FormData) => Promise<void>;
  conversationId: string;
}) {
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    ref.current?.requestSubmit();
    // Intentionally runs once per opened conversation.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [conversationId]);
  return (
    <form ref={ref} action={action} className="hidden" aria-hidden="true">
      <input type="hidden" name="conversationId" value={conversationId} />
    </form>
  );
}
