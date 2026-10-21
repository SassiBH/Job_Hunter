"use client";

import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { Alert, Button, Spinner } from "@/components/ui";
import { apiFetch } from "@/lib/fetcher";
import type { getLetterForExport } from "@/lib/letters";

type LetterExport = Awaited<ReturnType<typeof getLetterForExport>>;

/**
 * A4 print layout. The browser's "Save as PDF" lays out right-to-left and
 * mixed-direction text correctly, which the server-side PDF library can't.
 */
export function PrintLetter() {
  const { id } = useParams<{ id: string }>();
  const [data, setData] = useState<LetterExport | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    apiFetch<LetterExport>(`/api/letters/${id}`).then(setData).catch((e: Error) => setError(e.message));
  }, [id]);

  if (error) return <Alert tone="error">{error}</Alert>;
  if (!data) {
    return (
      <p className="flex items-center gap-2 text-sm text-slate-500">
        <Spinner /> Loading…
      </p>
    );
  }

  const { letter, header } = data;
  const paragraphs = letter.body.split(/\n\s*\n/).filter((p) => p.trim());

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2 print:hidden">
        <p className="text-sm text-slate-600">
          Choose <strong>Save as PDF</strong> as the printer. Turn off “Headers and footers” in the print options.
        </p>
        <Button onClick={() => window.print()}>Print / Save as PDF</Button>
      </div>

      <article
        lang={letter.language}
        dir={letter.rtl ? "rtl" : "ltr"}
        className="mx-auto w-full max-w-[210mm] bg-white px-[16mm] py-[15mm] text-[11pt] leading-relaxed text-black shadow print:max-w-none print:p-0 print:shadow-none"
        style={{ fontFamily: letter.rtl ? "'Noto Naskh Arabic', 'Arial', sans-serif" : "'Noto Sans', 'Arial', sans-serif" }}
      >
        <p className="text-[15pt] font-bold">{header.senderName}</p>
        {header.senderLines.map((l, i) => (
          <p key={i} className="text-[9.5pt] text-neutral-600">
            {l}
          </p>
        ))}
        <div className="mt-6">
          {header.recipientLines.map((l, i) => (
            <p key={i}>{l}</p>
          ))}
        </div>
        <p className="mt-5 text-end">{header.date}</p>
        <p className="mt-5 font-bold">{letter.subject}</p>
        {paragraphs.map((p, i) => (
          <p key={i} className="mt-3 whitespace-pre-line">
            {p}
          </p>
        ))}
      </article>
    </div>
  );
}
