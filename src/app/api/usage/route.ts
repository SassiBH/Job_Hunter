import { connection } from "next/server";
import { errorResponse } from "@/lib/api";
import { db } from "@/lib/db";

export async function GET() {
  // Reads the database: must run per request, never be prerendered at build time.
  await connection();
  try {
    const [recent, byFeature, totals] = await Promise.all([
      db.claudeUsage.findMany({ orderBy: { createdAt: "desc" }, take: 50 }),
      db.claudeUsage.groupBy({
        by: ["feature"],
        _count: { _all: true },
        _sum: { inputTokens: true, outputTokens: true, estimatedCostUsd: true },
      }),
      db.claudeUsage.aggregate({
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
