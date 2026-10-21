import { config } from "dotenv";
import { defineConfig, env } from "prisma/config";

// Next.js reads .env.local; load the same file for the Prisma CLI.
config({ path: ".env.local" });
config();

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
  },
  datasource: {
    url: env("DATABASE_URL"),
  },
});
