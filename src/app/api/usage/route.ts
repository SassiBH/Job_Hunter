import { withUser } from "@/lib/auth/route";
import { currentUserId } from "@/lib/auth/context";
import { connection } from "next/server";
import { errorResponse } from "@/lib/api";
import { db } from "@/lib/db";

async function handleGET() {
  // Reads the database: must run per request, never be prerendered at build time.
  await connection();
  try {
    const userId = currentUserId();
    const [recent, byFeature, totals] = await Promise.all([
      db.claudeUsage.findMany({ where: { userId }, orderBy: { createdAt: "desc" }, take: 50 }),
      db.claudeUsage.groupBy({
        by: ["feature"],
        where: { userId },
        _count: { _all: true },
        _sum: { inputTokens: true, outputTokens: true, estimatedCostUsd: true },
      }),
      db.claudeUsage.aggregate({
        where: { userId },
        _count: { _all: true },
        _sum: { inputTokens: true, outputTokens: true, estimatedCostUsd: true },
      }),
    ]);
    return Response.json({
      totals: {
        calls: totals._count._all,
        inputTokens: totals._sum.inputTokens ?? 0,
        outputTokens: totals._sum.outputTokens ?? 0,
        costUsd: totals._sum.estimatedCostUsd ?? 0,
      },
      byFeature: byFeature.map((f) => ({
        feature: f.feature,
        calls: f._count._all,
        inputTokens: f._sum.inputTokens ?? 0,
        outputTokens: f._sum.outputTokens ?? 0,
        costUsd: f._sum.estimatedCostUsd ?? 0,
      })),
      recent,
    });
  } catch (error) {
    return errorResponse(error);
  }
}

// Every route requires a signed-in user; see lib/auth/route.ts.
export const GET = withUser(handleGET);
