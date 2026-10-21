-- AlterTable
ALTER TABLE "JobOffer" ADD COLUMN "prefilterScore" REAL;

-- CreateTable
CREATE TABLE "MatchScore" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "offerId" TEXT NOT NULL,
    "score" INTEGER NOT NULL,
    "matchedSkills" JSONB NOT NULL,
    "missingSkills" JSONB NOT NULL,
    "explanation" TEXT NOT NULL,
    "model" TEXT NOT NULL,
    "profileHash" TEXT NOT NULL,
    "offerHash" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "MatchScore_offerId_fkey" FOREIGN KEY ("offerId") REFERENCES "JobOffer" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateIndex
CREATE UNIQUE INDEX "MatchScore_offerId_key" ON "MatchScore"("offerId");

-- CreateIndex
CREATE INDEX "MatchScore_score_idx" ON "MatchScore"("score");
