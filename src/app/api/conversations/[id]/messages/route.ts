import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth/session";
import { getConversationForUser, getMessages } from "@/lib/queries/messaging";

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const { id } = await context.params;
  const conversation = await getConversationForUser(id, user.id);
  if (!conversation) return NextResponse.json({ error: "forbidden" }, { status: 403 });

  const url = new URL(request.url);
  const messages = await getMessages(id, url.searchParams.get("after") ?? undefined);

  return NextResponse.json(
    {
      messages: messages.map((message) => ({
        id: message.id,
        body: message.body,
        createdAt: message.createdAt.toISOString(),
        senderId: message.senderId,
        senderName: `${message.sender.firstName} ${message.sender.lastName}`,
        hidden: message.hiddenByAdmin,
      })),
    },
    { headers: { "Cache-Control": "private, no-store" } },
  );
}
