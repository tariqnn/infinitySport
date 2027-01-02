import { prisma } from './db';

/** Same as the migration, so the page opens before the first message has arrived. */
export async function readyMessages() {
  await prisma.$executeRawUnsafe(`CREATE TABLE IF NOT EXISTS "WebsiteMessage" (
  "id" TEXT PRIMARY KEY,
  "name" TEXT NOT NULL,
  "email" TEXT NOT NULL,
  "phone" TEXT NOT NULL DEFAULT '',
  "message" TEXT NOT NULL,
  "answeredAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
)`);
}
