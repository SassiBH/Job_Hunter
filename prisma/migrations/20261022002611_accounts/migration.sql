-- CreateTable
CREATE TABLE "User" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "email" TEXT NOT NULL,
    "name" TEXT NOT NULL DEFAULT '',
    "passwordHash" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- CreateTable
CREATE TABLE "Session" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "userId" TEXT NOT NULL,
    "expiresAt" DATETIME NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Session_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "UserSettings" (
    "userId" TEXT NOT NULL PRIMARY KEY,
    "aiProvider" TEXT NOT NULL DEFAULT 'server',
    "geminiKeyEnc" TEXT,
    "geminiKeyLast4" TEXT,
    "geminiModel" TEXT,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "UserSettings_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_ClaudeUsage" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "userId" TEXT,
    "feature" TEXT NOT NULL,
    "model" TEXT NOT NULL,
    "inputTokens" INTEGER NOT NULL,
    "outputTokens" INTEGER NOT NULL,
    "cacheReadTokens" INTEGER NOT NULL DEFAULT 0,
    "cacheWriteTokens" INTEGER NOT NULL DEFAULT 0,
    "estimatedCostUsd" REAL NOT NULL,
    "stopReason" TEXT,
    "durationMs" INTEGER NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ClaudeUsage_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
INSERT INTO "new_ClaudeUsage" ("cacheReadTokens", "cacheWriteTokens", "createdAt", "durationMs", "estimatedCostUsd", "feature", "id", "inputTokens", "model", "outputTokens", "stopReason") SELECT "cacheReadTokens", "cacheWriteTokens", "createdAt", "durationMs", "estimatedCostUsd", "feature", "id", "inputTokens", "model", "outputTokens", "stopReason" FROM "ClaudeUsage";
DROP TABLE "ClaudeUsage";
ALTER TABLE "new_ClaudeUsage" RENAME TO "ClaudeUsage";
CREATE INDEX "ClaudeUsage_createdAt_idx" ON "ClaudeUsage"("createdAt");
CREATE INDEX "ClaudeUsage_feature_idx" ON "ClaudeUsage"("feature");
CREATE TABLE "new_JobOffer" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "userId" TEXT,
    "dedupKey" TEXT NOT NULL,
    "source" TEXT NOT NULL,
    "externalId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "company" TEXT NOT NULL,
    "location" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "url" TEXT NOT NULL,
    "postedAt" DATETIME,
    "tags" JSONB NOT NULL,
    "jobTypes" JSONB NOT NULL,
    "salaryText" TEXT,
    "salaryMin" INTEGER,
    "salaryMax" INTEGER,
    "salaryCurrency" TEXT,
    "remoteHint" BOOLEAN,
    "visaHint" BOOLEAN,
    "sources" JSONB NOT NULL,
    "raw" JSONB,
    "firstSeenAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastSeenAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "workMode" TEXT,
    "arrangement" TEXT,
    "country" TEXT,
    "remoteScope" TEXT,
    "remoteRegions" TEXT,
    "remoteEligible" TEXT,
    "visaSponsorship" TEXT,
    "evidence" JSONB,
    "visaAi" JSONB,
    "classifiedAt" DATETIME,
    "classifiedWith" TEXT,
    "prefilterScore" REAL,
    "matchScore" INTEGER,
    CONSTRAINT "JobOffer_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
INSERT INTO "new_JobOffer" ("arrangement", "classifiedAt", "classifiedWith", "company", "country", "dedupKey", "description", "evidence", "externalId", "firstSeenAt", "id", "jobTypes", "lastSeenAt", "location", "matchScore", "postedAt", "prefilterScore", "raw", "remoteEligible", "remoteHint", "remoteRegions", "remoteScope", "salaryCurrency", "salaryMax", "salaryMin", "salaryText", "source", "sources", "tags", "title", "url", "visaAi", "visaHint", "visaSponsorship", "workMode") SELECT "arrangement", "classifiedAt", "classifiedWith", "company", "country", "dedupKey", "description", "evidence", "externalId", "firstSeenAt", "id", "jobTypes", "lastSeenAt", "location", "matchScore", "postedAt", "prefilterScore", "raw", "remoteEligible", "remoteHint", "remoteRegions", "remoteScope", "salaryCurrency", "salaryMax", "salaryMin", "salaryText", "source", "sources", "tags", "title", "url", "visaAi", "visaHint", "visaSponsorship", "workMode" FROM "JobOffer";
DROP TABLE "JobOffer";
ALTER TABLE "new_JobOffer" RENAME TO "JobOffer";
CREATE INDEX "JobOffer_userId_postedAt_idx" ON "JobOffer"("userId", "postedAt");
CREATE INDEX "JobOffer_postedAt_idx" ON "JobOffer"("postedAt");
CREATE INDEX "JobOffer_source_idx" ON "JobOffer"("source");
CREATE INDEX "JobOffer_workMode_idx" ON "JobOffer"("workMode");
CREATE INDEX "JobOffer_visaSponsorship_idx" ON "JobOffer"("visaSponsorship");
CREATE INDEX "JobOffer_country_idx" ON "JobOffer"("country");
CREATE INDEX "JobOffer_matchScore_idx" ON "JobOffer"("matchScore");
CREATE UNIQUE INDEX "JobOffer_userId_dedupKey_key" ON "JobOffer"("userId", "dedupKey");
CREATE TABLE "new_Profile" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "userId" TEXT,
    "data" JSONB NOT NULL,
    "rawResumeText" TEXT,
    "resumeFileName" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "Profile_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
INSERT INTO "new_Profile" ("createdAt", "data", "id", "rawResumeText", "resumeFileName", "updatedAt") SELECT "createdAt", "data", "id", "rawResumeText", "resumeFileName", "updatedAt" FROM "Profile";
DROP TABLE "Profile";
ALTER TABLE "new_Profile" RENAME TO "Profile";
CREATE UNIQUE INDEX "Profile_userId_key" ON "Profile"("userId");
CREATE TABLE "new_SearchPreferences" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "data" JSONB NOT NULL,
    "profileId" INTEGER NOT NULL,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "SearchPreferences_profileId_fkey" FOREIGN KEY ("profileId") REFERENCES "Profile" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
INSERT INTO "new_SearchPreferences" ("data", "id", "profileId", "updatedAt") SELECT "data", "id", "profileId", "updatedAt" FROM "SearchPreferences";
DROP TABLE "SearchPreferences";
ALTER TABLE "new_SearchPreferences" RENAME TO "SearchPreferences";
CREATE UNIQUE INDEX "SearchPreferences_profileId_key" ON "SearchPreferences"("profileId");
CREATE TABLE "new_Task" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "userId" TEXT,
    "type" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "progress" REAL NOT NULL DEFAULT 0,
    "message" TEXT,
    "details" JSONB,
    "error" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "startedAt" DATETIME,
    "finishedAt" DATETIME,
    CONSTRAINT "Task_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
INSERT INTO "new_Task" ("createdAt", "details", "error", "finishedAt", "id", "message", "progress", "startedAt", "status", "type") SELECT "createdAt", "details", "error", "finishedAt", "id", "message", "progress", "startedAt", "status", "type" FROM "Task";
DROP TABLE "Task";
ALTER TABLE "new_Task" RENAME TO "Task";
CREATE INDEX "Task_type_status_idx" ON "Task"("type", "status");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;

-- CreateIndex
CREATE UNIQUE INDEX "User_email_key" ON "User"("email");

-- CreateIndex
CREATE INDEX "Session_userId_idx" ON "Session"("userId");
