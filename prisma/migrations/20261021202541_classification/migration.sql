-- AlterTable
ALTER TABLE "JobOffer" ADD COLUMN "arrangement" TEXT;
ALTER TABLE "JobOffer" ADD COLUMN "classifiedAt" DATETIME;
ALTER TABLE "JobOffer" ADD COLUMN "classifiedWith" TEXT;
ALTER TABLE "JobOffer" ADD COLUMN "country" TEXT;
ALTER TABLE "JobOffer" ADD COLUMN "evidence" JSONB;
ALTER TABLE "JobOffer" ADD COLUMN "remoteEligible" TEXT;
ALTER TABLE "JobOffer" ADD COLUMN "remoteRegions" TEXT;
ALTER TABLE "JobOffer" ADD COLUMN "remoteScope" TEXT;
ALTER TABLE "JobOffer" ADD COLUMN "visaAi" JSONB;
ALTER TABLE "JobOffer" ADD COLUMN "visaSponsorship" TEXT;
ALTER TABLE "JobOffer" ADD COLUMN "workMode" TEXT;

-- CreateIndex
CREATE INDEX "JobOffer_workMode_idx" ON "JobOffer"("workMode");

-- CreateIndex
CREATE INDEX "JobOffer_visaSponsorship_idx" ON "JobOffer"("visaSponsorship");

-- CreateIndex
CREATE INDEX "JobOffer_country_idx" ON "JobOffer"("country");
