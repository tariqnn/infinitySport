ALTER TABLE "Booking"
  ADD COLUMN "discountType" TEXT NOT NULL DEFAULT 'NONE',
  ADD COLUMN "discountValue" INTEGER,
  ADD COLUMN "discountReason" TEXT;
