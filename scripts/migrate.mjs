// Applies prisma/migrations to DATABASE_URL using the libSQL client, so it works on a
// local SQLite file and on a hosted Turso database (which `prisma migrate deploy` can't reach).
// Records applied migrations in Prisma's own _prisma_migrations table, so both tools agree.
import { createHash, randomUUID } from "node:crypto";
import { readdirSync, readFileSync, existsSync } from "node:fs";
import path from "node:path";
import { createClient } from "@libsql/client";
import { config } from "dotenv";

config({ path: ".env.local" });
config();

const url = process.env.DATABASE_URL || "file:./prisma/dev.db";
const client = createClient({ url, authToken: process.env.DATABASE_AUTH_TOKEN || undefined });
const dir = path.join(process.cwd(), "prisma", "migrations");

await client.execute(`CREATE TABLE IF NOT EXISTS "_prisma_migrations" (
  "id" TEXT PRIMARY KEY NOT NULL,
  "checksum" TEXT NOT NULL,
  "finished_at" DATETIME,
  "migration_name" TEXT NOT NULL,
  "logs" TEXT,
  "rolled_back_at" DATETIME,
  "started_at" DATETIME NOT NULL DEFAULT current_timestamp,
  "applied_steps_count" INTEGER UNSIGNED NOT NULL DEFAULT 0
)`);

const done = new Set(
  (await client.execute(`SELECT migration_name FROM "_prisma_migrations" WHERE finished_at IS NOT NULL AND rolled_back_at IS NULL`)).rows.map(
    (r) => r.migration_name,
  ),
);

const names = readdirSync(dir, { withFileTypes: true })
  .filter((d) => d.isDirectory() && existsSync(path.join(dir, d.name, "migration.sql")))
  .map((d) => d.name)
  .sort();

let applied = 0;
for (const name of names) {
  if (done.has(name)) continue;
  const sql = readFileSync(path.join(dir, name, "migration.sql"), "utf8");
  const started = new Date().toISOString();
  await client.executeMultiple(sql);
  await client.execute({
    sql: `INSERT INTO "_prisma_migrations" (id, checksum, migration_name, started_at, finished_at, applied_steps_count) VALUES (?, ?, ?, ?, ?, 1)`,
    args: [randomUUID(), createHash("sha256").update(sql).digest("hex"), name, started, new Date().toISOString()],
  });
  console.log(`Applied ${name}`);
  applied++;
}
console.log(applied ? `${applied} migration(s) applied.` : "Database is up to date.");
client.close();
