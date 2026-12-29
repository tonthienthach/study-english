-- Supabase serves every table in "public" through its Data API, and the anon key that opens it is public.
-- RLS without policies denies the anon/authenticated roles. The backend connects as the table owner,
-- which RLS does not apply to, so nothing changes for Prisma (Supabase or Neon).
ALTER TABLE "words" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "pronunciation_assessments" ENABLE ROW LEVEL SECURITY;

-- Prisma's own bookkeeping table lives in the same schema. IF EXISTS: absent in shadow databases.
ALTER TABLE IF EXISTS "_prisma_migrations" ENABLE ROW LEVEL SECURITY;
