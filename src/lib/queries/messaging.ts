import "server-only";
import { prisma } from "@/lib/db";
import type { SessionUser } from "@/lib/auth/session";

/** Conversations the user may access: as the guide user or as an agency member. */
export function conversationAccessWhere(userId: string) {
  return {
    OR: [
      { guideProfile: { userId } },
      { agency: { members: { some: { userId } } } },
    ],
  };
}

export async function getConversationForUser(conversationId: string, userId: string) {
  const conversation = await prisma.conversation.findUnique({
    where: { id: conversationId },
    include: {
      guideProfile: { include: { user: true } },
      agency: true,
      participants: true,
      listing: { select: { id: true, title: true } },
    },
  });
  if (!conversation) return null;

  const isGuideUser = conversation.guideProfile.userId === userId;
  const membership = await prisma.agencyMember.findUnique({
    where: { agencyId_userId: { agencyId: conversation.agencyId, userId } },
  });
  if (!isGuideUser && !membership) return null;
  return conversation;
}

export async function listConversationsForUser(user: SessionUser) {
  const conversations = await prisma.conversation.findMany({
    where: conversationAccessWhere(user.id),
    include: {
      guideProfile: { include: { user: true } },
      agency: true,
      listing: { select: { id: true, title: true } },
      messages: { orderBy: { createdAt: "desc" }, take: 1 },
    },
    orderBy: { lastMessageAt: "desc" },
    take: 60,
  });

  const unreadRows = await prisma.message.groupBy({
    by: ["conversationId"],
    where: {
      conversationId: { in: conversations.map((c) => c.id) },
      senderId: { not: user.id },
      readAt: null,
    },
    _count: { _all: true },
  });
  const unread = new Map(unreadRows.map((row) => [row.conversationId, row._count._all]));

  return conversations.map((conversation) => ({
    ...conversation,
    unreadCount: unread.get(conversation.id) ?? 0,
    counterpartName:
      user.role === "GUIDE" ? conversation.agency.name : conversation.guideProfile.displayName,
  }));
}

export async function getUnreadMessageCount(user: SessionUser): Promise<number> {
  const rows = await prisma.message.findMany({
    where: {
      readAt: null,
      senderId: { not: user.id },
      conversation: conversationAccessWhere(user.id),
    },
    select: { id: true },
    take: 200,
  });
  return rows.length;
}

export async function getMessages(conversationId: string, after?: string) {
  return prisma.message.findMany({
    where: {
      conversationId,
      ...(after ? { createdAt: { gt: new Date(after) } } : {}),
    },
    include: {
      sender: { select: { id: true, firstName: true, lastName: true, role: true } },
      attachments: { include: { file: true } },
    },
    orderBy: { createdAt: "asc" },
    take: 200,
  });
}
