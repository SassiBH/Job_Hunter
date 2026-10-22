import { withUser } from "@/lib/auth/route";
import { connection } from "next/server";
import { ALL_SOURCES, sourceStatus } from "@/lib/sources/registry";

async function handleGET() {
  // Enabled state depends on env, so evaluate at request time.
  await connection();
  return Response.json(ALL_SOURCES.map(sourceStatus));
}

// Every route requires a signed-in user; see lib/auth/route.ts.
export const GET = withUser(handleGET);
