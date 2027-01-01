-- Also created by the admin on first save, so either can come first.
CREATE TABLE IF NOT EXISTS "SiteContent" (
  "key" TEXT PRIMARY KEY,
  "value" JSONB NOT NULL,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
