"use client";

import { useRef, useState, type DragEvent } from "react";
import { Button, Card, Spinner } from "@/components/ui";

export function ResumeUpload({
  currentFileName,
  busy,
  onUpload,
}: {
  currentFileName: string | null;
  busy: boolean;
  onUpload: (file: File) => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);

  const onDrop = (e: DragEvent) => {
    e.preventDefault();
    setDragging(false);
    const file = e.dataTransfer.files[0];
    if (file && !busy) onUpload(file);
  };

  return (
    <Card
      title="Resume"
      description={
        currentFileName ? (
          <>
            Current file: <span className="font-medium text-fg">{currentFileName}</span>
          </>
        ) : (
          "Upload a PDF or DOCX. The AI extracts it into the editable profile below."
        )
      }
    >
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={onDrop}
        className={`flex flex-col items-center justify-center gap-3 rounded-md border-2 border-dashed px-4 py-8 text-center transition-colors ${
          dragging ? "border-primary bg-primary-soft" : "border-line-strong"
        }`}
      >
        {busy ? (
          <p className="flex items-center gap-2 text-sm text-muted">
            <Spinner /> Reading your resume and extracting the profile. This can take up to a minute…
          </p>
        ) : (
          <>
            <p className="text-sm text-muted">Drag a file here, or</p>
            <Button onClick={() => inputRef.current?.click()}>
              {currentFileName ? "Upload a new resume" : "Choose a file"}
            </Button>
            <p className="text-xs text-faint">PDF or DOCX, up to 10 MB</p>
          </>
        )}
        <input
          ref={inputRef}
          type="file"
          accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = "";
            if (file) onUpload(file);
          }}
        />
      </div>
    </Card>
  );
}
