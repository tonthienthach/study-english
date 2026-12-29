-- AlterTable: existing words become due immediately
ALTER TABLE "words" ADD COLUMN "box" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN "due_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP;

-- CreateIndex
CREATE INDEX "words_owner_id_due_at_idx" ON "words"("owner_id", "due_at");
