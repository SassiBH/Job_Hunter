-- AlterTable
ALTER TABLE "JobOffer" ADD COLUMN "matchScore" INTEGER;

-- CreateIndex
CREATE INDEX "JobOffer_matchScore_idx" ON "JobOffer"("matchScore");
