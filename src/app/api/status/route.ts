import { connection } from "next/server";
import { configStatus } from "@/lib/env";

export async function GET() {
  // Read env at request time, not at build time.
  await connection();
  return Response.json(configStatus());
}
