import { connection } from "next/server";
import { ALL_SOURCES, sourceStatus } from "@/lib/sources/registry";

export async function GET() {
  // Enabled state depends on env, so evaluate at request time.
  await connection();
  return Response.json(ALL_SOURCES.map(sourceStatus));
}
