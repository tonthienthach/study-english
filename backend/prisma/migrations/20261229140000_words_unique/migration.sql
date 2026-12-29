-- Nullable, so the previous version of the API keeps working until it is replaced.
ALTER TABLE "words" ADD COLUMN "dedupe_key" TEXT;

-- Same rule as Word.dedupeKey. Of existing duplicates only the oldest gets a key; none is deleted.
UPDATE "words" SET "dedupe_key" = encode(sha256(convert_to(lower(normalize("term" || E'\n' || "meaning", NFC)), 'UTF8')), 'hex')
WHERE "id" IN (
  SELECT DISTINCT ON ("owner_id", lower(normalize("term" || E'\n' || "meaning", NFC))) "id"
  FROM "words"
  ORDER BY "owner_id", lower(normalize("term" || E'\n' || "meaning", NFC)), "created_at", "id"
);

-- CreateIndex
CREATE UNIQUE INDEX "words_owner_id_dedupe_key_key" ON "words"("owner_id", "dedupe_key");
