"use client";

import { ChartColumn } from "lucide-react";
import { useEffect, useState } from "react";
import { Alert, Card, PageHeader, PageSkeleton } from "@/components/ui";
import { apiFetch } from "@/lib/fetcher";

interface Row {
  feature: string;
  calls: number;
  inputTokens: number;
  outputTokens: number;
  costUsd: number;
}

interface Usage {
  totals: Omit<Row, "feature">;
  byFeature: Row[];
  recent: {
    id: number;
    feature: string;
    model: string;
    inputTokens: number;
    outputTokens: number;
    estimatedCostUsd: number;
    durationMs: number;
    createdAt: string;
  }[];
}

const usd = (n: number) => `$${n < 0.01 && n > 0 ? n.toFixed(4) : n.toFixed(2)}`;
const num = (n: number) => n.toLocaleString();

export function UsagePage() {
  const [usage, setUsage] = useState<Usage | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    apiFetch<Usage>("/api/usage").then(setUsage).catch((e: Error) => setError(e.message));
  }, []);

  if (error) return <Alert tone="error">{error}</Alert>;
  if (!usage) {
    return (
      <PageSkeleton />
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <PageHeader icon={ChartColumn} title="AI usage" />
        <p className="mt-1 text-sm text-muted">
          Costs are estimates from the token counts and the price table in <code>src/lib/claude/pricing.ts</code>.
        </p>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          ["Calls", num(usage.totals.calls)],
          ["Input tokens", num(usage.totals.inputTokens)],
          ["Output tokens", num(usage.totals.outputTokens)],
          ["Estimated cost", usd(usage.totals.costUsd)],
        ].map(([label, value]) => (
          <div key={label} className="rounded-lg border border-line bg-surface p-4">
            <p className="text-xs uppercase tracking-wide text-muted">{label}</p>
            <p className="mt-1 text-xl font-semibold tabular-nums">{value}</p>
          </div>
        ))}
      </div>

      <Card title="By feature">
        {usage.byFeature.length === 0 ? (
          <p className="text-sm text-faint">No AI calls yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="text-left text-xs uppercase text-muted">
                <tr>
                  <th className="py-2 pr-4">Feature</th>
                  <th className="py-2 pr-4 text-right">Calls</th>
                  <th className="py-2 pr-4 text-right">Input</th>
                  <th className="py-2 pr-4 text-right">Output</th>
                  <th className="py-2 text-right">Cost</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line tabular-nums">
                {usage.byFeature.map((r) => (
                  <tr key={r.feature}>
                    <td className="py-2 pr-4">{r.feature}</td>
                    <td className="py-2 pr-4 text-right">{num(r.calls)}</td>
                    <td className="py-2 pr-4 text-right">{num(r.inputTokens)}</td>
                    <td className="py-2 pr-4 text-right">{num(r.outputTokens)}</td>
                    <td className="py-2 text-right">{usd(r.costUsd)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {usage.recent.length > 0 && (
        <Card title="Recent calls">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="text-left text-xs uppercase text-muted">
                <tr>
                  <th className="py-2 pr-4">When</th>
                  <th className="py-2 pr-4">Feature</th>
                  <th className="py-2 pr-4">Model</th>
                  <th className="py-2 pr-4 text-right">Tokens in / out</th>
                  <th className="py-2 pr-4 text-right">Time</th>
                  <th className="py-2 text-right">Cost</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line tabular-nums">
                {usage.recent.map((r) => (
                  <tr key={r.id}>
                    <td className="whitespace-nowrap py-2 pr-4">{new Date(r.createdAt).toLocaleString()}</td>
                    <td className="py-2 pr-4">{r.feature}</td>
                    <td className="py-2 pr-4 text-xs">{r.model}</td>
                    <td className="py-2 pr-4 text-right">
                      {num(r.inputTokens)} / {num(r.outputTokens)}
                    </td>
                    <td className="py-2 pr-4 text-right">{(r.durationMs / 1000).toFixed(1)}s</td>
                    <td className="py-2 text-right">{usd(r.estimatedCostUsd)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}
    </div>
  );
}
