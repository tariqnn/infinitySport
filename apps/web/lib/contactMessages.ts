import { randomUUID } from 'node:crypto';
import { neon } from '@neondatabase/serverless';
import type { Contact } from './contactEmail';

const address = () => process.env.DATABASE_URL?.trim();
export const canSaveContact = () => Boolean(address());

/** Keeps a visitor's message for the admin's Messages page. */
export async function saveContactMessage(contact: Contact) {
  const url = address();
  if (!url) throw new Error('DATABASE_URL is missing');
  const sql = neon(url.replace('-pooler.', '.'));
  // Same as the migration, so the first message is kept even before it has run.
  await sql`CREATE TABLE IF NOT EXISTS "WebsiteMessage" (
  "id" TEXT PRIMARY KEY,
  "name" TEXT NOT NULL,
  "email" TEXT NOT NULL,
  "phone" TEXT NOT NULL DEFAULT '',
  "message" TEXT NOT NULL,
  "answeredAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
)`;
  await sql`INSERT INTO "WebsiteMessage" ("id", "name", "email", "phone", "message") VALUES (${randomUUID()}, ${contact.name}, ${contact.email}, ${contact.phone}, ${contact.message})`;
}
