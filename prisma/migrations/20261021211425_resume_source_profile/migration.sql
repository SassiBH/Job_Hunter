/*
  Warnings:

  - Added the required column `sourceProfile` to the `TailoredResume` table without a default value. This is not possible if the table is not empty.

*/
-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_TailoredResume" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "offerId" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "language" TEXT NOT NULL,
    "content" JSONB NOT NULL,
    "flags" JSONB NOT NULL,
    "sourceProfile" JSONB NOT NULL,
    "profileHash" TEXT NOT NULL,
    "model" TEXT NOT NULL,
    "edited" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "TailoredResume_offerId_fkey" FOREIGN KEY ("offerId") REFERENCES "JobOffer" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
INSERT INTO "new_TailoredResume" ("content", "createdAt", "edited", "flags", "id", "language", "model", "offerId", "profileHash", "updatedAt", "version") SELECT "content", "createdAt", "edited", "flags", "id", "language", "model", "offerId", "profileHash", "updatedAt", "version" FROM "TailoredResume";
DROP TABLE "TailoredResume";
ALTER TABLE "new_TailoredResume" RENAME TO "TailoredResume";
CREATE UNIQUE INDEX "TailoredResume_offerId_version_key" ON "TailoredResume"("offerId", "version");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;
