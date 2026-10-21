"use client";

import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { Alert, Button, Spinner } from "@/components/ui";
import { apiFetch } from "@/lib/fetcher";
import type { getResumeForExport } from "@/lib/resume";
import { sectionTitles } from "@/lib/resume/resolve";

type ResumeExport = Awaited<ReturnType<typeof getResumeForExport>>;

function H({ children }: { children: string }) {
  return <h2 className="mb-1.5 mt-5 border-b border-neutral-400 pb-0.5 text-[11pt] font-bold uppercase">{children}</h2>;
}

/** A4 print layout, used for right-to-left resumes (browser "Save as PDF"). */
export function PrintResume() {
  const { id } = useParams<{ id: string }>();
  const [data, setData] = useState<ResumeExport | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    apiFetch<ResumeExport>(`/api/resumes/${id}`).then(setData).catch((e: Error) => setError(e.message));
  }, [id]);

  if (error) return <Alert tone="error">{error}</Alert>;
  if (!data) {
    return (
      <p className="flex items-center gap-2 text-sm text-slate-500">
        <Spinner /> Loading…
      </p>
    );
  }
  if (data.resume.unresolved > 0) {
    return <Alert tone="warning">Resolve the {data.resume.unresolved} honesty flag(s) on the resume page before printing.</Alert>;
  }

  const r = data.resolved;
  const t = sectionTitles(r.language);
  const sep = r.language === "ar" ? "، " : ", ";

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2 print:hidden">
        <p className="text-sm text-slate-600">
          Choose <strong>Save as PDF</strong> as the printer and turn off “Headers and footers”.
        </p>
        <Button onClick={() => window.print()}>Print / Save as PDF</Button>
      </div>
      <article
        lang={r.language}
        dir={data.resume.rtl ? "rtl" : "ltr"}
        className="mx-auto w-full max-w-[210mm] bg-white px-[14mm] py-[12mm] text-[10pt] leading-snug text-black shadow print:max-w-none print:p-0 print:shadow-none"
      >
        <h1 className="text-[18pt] font-bold">{r.name}</h1>
        <p className="text-[12pt]">{r.headline}</p>
        <p className="mt-1 text-[9pt] text-neutral-600">{r.contact.join("  |  ")}</p>

        {r.summary && (<><H>{t.summary}</H><p>{r.summary}</p></>)}
        {r.skills.length > 0 && (<><H>{t.skills}</H><p>{r.skills.join(sep)}</p></>)}
        {r.experience.length > 0 && (
          <>
            <H>{t.experience}</H>
            {r.experience.map((e, i) => (
              <section key={i} className="mt-2 break-inside-avoid">
                <p className="font-bold">{e.role} — {e.company}</p>
                <p className="text-[9pt] text-neutral-600">{[e.location, e.dates].filter(Boolean).join("  |  ")}</p>
                <ul className="mt-1 list-disc space-y-0.5 ps-5">
                  {e.bullets.map((b, j) => <li key={j}>{b}</li>)}
                </ul>
              </section>
            ))}
          </>
        )}
        {r.projects.length > 0 && (
          <>
            <H>{t.projects}</H>
            {r.projects.map((p, i) => (
              <section key={i} className="mt-2 break-inside-avoid">
                <p className="font-bold">{p.name}</p>
                {p.description && <p>{p.description}</p>}
                {p.technologies.length > 0 && <p className="text-[9pt] text-neutral-600">{p.technologies.join(", ")}</p>}
              </section>
            ))}
          </>
        )}
        {r.education.length > 0 && (
          <>
            <H>{t.education}</H>
            {r.education.map((e, i) => (
              <section key={i} className="mt-2">
                <p className="font-bold">{e.degree}</p>
                <p className="text-[9pt]">{[e.institution, e.location, e.dates].filter(Boolean).join("  |  ")}</p>
              </section>
            ))}
          </>
        )}
        {r.certifications.length > 0 && (
          <>
            <H>{t.certifications}</H>
            <ul className="list-disc ps-5">{r.certifications.map((c, i) => <li key={i}>{[c.name, c.issuer, c.date].filter(Boolean).join(" — ")}</li>)}</ul>
          </>
        )}
        {r.languages.length > 0 && (<><H>{t.languages}</H><p>{r.languages.map((l) => `${l.language} (${l.level})`).join(sep)}</p></>)}
      </article>
    </div>
  );
}
