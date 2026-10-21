"use client";

import type { ReactNode } from "react";
import { Button, Card } from "@/components/ui";

/** Card holding an editable, reorderable list of entries (experience, education, ...). */
export function ListSection<T>({
  title,
  description,
  items,
  onChange,
  create,
  itemLabel,
  renderItem,
}: {
  title: string;
  description?: string;
  items: T[];
  onChange: (next: T[]) => void;
  create: () => T;
  itemLabel: (item: T, index: number) => string;
  renderItem: (item: T, update: (patch: Partial<T>) => void) => ReactNode;
}) {
  const update = (i: number, patch: Partial<T>) =>
    onChange(items.map((item, j) => (j === i ? { ...item, ...patch } : item)));
  const move = (i: number, delta: number) => {
    const next = [...items];
    const [item] = next.splice(i, 1);
    next.splice(i + delta, 0, item);
    onChange(next);
  };

  return (
    <Card
      title={title}
      description={description}
      actions={
        <Button variant="secondary" onClick={() => onChange([...items, create()])}>
          + Add
        </Button>
      }
    >
      {items.length === 0 && <p className="text-sm text-slate-400">Nothing here yet.</p>}
      <ol className="space-y-4">
        {items.map((item, i) => (
          <li key={i} className="rounded-md border border-slate-200 p-3 sm:p-4">
            <div className="mb-3 flex items-center justify-between gap-2">
              <span className="truncate text-sm font-medium text-slate-700">
                {itemLabel(item, i) || `Entry ${i + 1}`}
              </span>
              <div className="flex shrink-0 gap-1">
                <Button variant="ghost" aria-label="Move up" disabled={i === 0} onClick={() => move(i, -1)}>
                  ↑
                </Button>
                <Button
                  variant="ghost"
                  aria-label="Move down"
                  disabled={i === items.length - 1}
                  onClick={() => move(i, 1)}
                >
                  ↓
                </Button>
                <Button variant="danger" onClick={() => onChange(items.filter((_, j) => j !== i))}>
                  Remove
                </Button>
              </div>
            </div>
            {renderItem(item, (patch) => update(i, patch))}
          </li>
        ))}
      </ol>
    </Card>
  );
}
