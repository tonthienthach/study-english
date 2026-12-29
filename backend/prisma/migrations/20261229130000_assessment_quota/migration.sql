-- CreateTable
CREATE TABLE "assessment_quotas" (
    "owner_id" TEXT NOT NULL,
    "calls" TIMESTAMPTZ(6)[],

    CONSTRAINT "assessment_quotas_pkey" PRIMARY KEY ("owner_id")
);

ALTER TABLE "assessment_quotas" ENABLE ROW LEVEL SECURITY;
