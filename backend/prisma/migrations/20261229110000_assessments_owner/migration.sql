-- AlterTable
ALTER TABLE "pronunciation_assessments" ADD COLUMN "owner_id" TEXT NOT NULL DEFAULT 'anonymous';

-- CreateIndex
CREATE INDEX "pronunciation_assessments_owner_id_created_at_idx" ON "pronunciation_assessments"("owner_id", "created_at");
