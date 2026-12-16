-- AlterTable
ALTER TABLE "words" ADD COLUMN "owner_id" TEXT NOT NULL DEFAULT 'anonymous';

-- CreateIndex
CREATE INDEX "words_owner_id_created_at_idx" ON "words"("owner_id", "created_at");
