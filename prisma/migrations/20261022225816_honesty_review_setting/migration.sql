-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_UserSettings" (
    "userId" TEXT NOT NULL PRIMARY KEY,
    "aiProvider" TEXT NOT NULL DEFAULT 'server',
    "geminiKeyEnc" TEXT,
    "geminiKeyLast4" TEXT,
    "geminiModel" TEXT,
    "aiHonestyReview" BOOLEAN NOT NULL DEFAULT false,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "UserSettings_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
INSERT INTO "new_UserSettings" ("aiProvider", "geminiKeyEnc", "geminiKeyLast4", "geminiModel", "updatedAt", "userId") SELECT "aiProvider", "geminiKeyEnc", "geminiKeyLast4", "geminiModel", "updatedAt", "userId" FROM "UserSettings";
DROP TABLE "UserSettings";
ALTER TABLE "new_UserSettings" RENAME TO "UserSettings";
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;
