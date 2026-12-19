"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import {
  createScratchResume,
  listResumes,
  uploadResume,
  type ResumeSummary,
} from "@/lib/api";
import { useAuth } from "@/lib/auth/AuthProvider";
import { formatBytes, formatIstDateTime } from "@/lib/format";
import { EmptyState, ErrorAlert, LoadingPanel } from "@/components/portal/FeedbackStates";
import { FileTextIcon } from "@/components/ui/Icons";

const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;

export default function StudentResumesPage() {
  const router = useRouter();
  const { token } = useAuth();

  const [resumes, setResumes] = useState<ResumeSummary[]>([]);
  const [loading, setLoading] = useState(Boolean(token));
  const [error, setError] = useState<unknown>(null);

  const [file, setFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);

  const [scratchText, setScratchText] = useState("");
  const [creatingScratch, setCreatingScratch] = useState(false);

  useEffect(() => {
    if (!token) return;
    let cancelled = false;
    listResumes(token)
      .then((items) => {
        if (cancelled) return;
        setResumes(items);
        setError(null);
      })
      .catch((err: unknown) => {
        if (!cancelled) setError(err);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [token]);

  const handleUpload = async (e: FormEvent) => {
    e.preventDefault();
    if (!token || !file) return;
    setError(null);
    if (file.size > MAX_UPLOAD_BYTES) {
      setError(new Error("PDF must be 5 MB or smaller."));
      return;
    }
    setUploading(true);
    try {
      const created = await uploadResume(token, file);
      router.push(`/student/resume/${created.id}`);
    } catch (err) {
      setError(err);
    } finally {
      setUploading(false);
    }
  };

  const handleScratch = async (e: FormEvent) => {
    e.preventDefault();
    if (!token || !scratchText.trim()) return;
    setError(null);
    setCreatingScratch(true);
    try {
      const created = await createScratchResume(token, {
        extracted_text: scratchText.trim(),
      });
      router.push(`/student/resume/${created.id}`);
    } catch (err) {
      setError(err);
    } finally {
      setCreatingScratch(false);
    }
  };

  return (
    <div className="space-y-8">
      <div className="border-b border-line pb-6">
        <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-accent">
          Resume Builder
        </p>
        <h1 className="mt-2 text-3xl font-semibold tracking-[-0.03em] text-ink">
          Resumes
        </h1>
        <p className="mt-1.5 text-[15px] text-ink-secondary">
          Upload a text-based PDF (max 5 MB) or create a resume from scratch. Image-only
          PDFs are rejected cleanly without consuming your free export.
        </p>
      </div>

      {error ? <ErrorAlert error={error} /> : null}

      <div className="grid gap-6 lg:grid-cols-2">
        {/* Upload PDF */}
        <form
          onSubmit={(e) => void handleUpload(e)}
          className="flex flex-col justify-between rounded-2xl border border-line bg-card p-6"
        >
          <div>
            <h2 className="text-[17px] font-semibold text-ink">Upload PDF resume</h2>
            <p className="mt-1 text-[13px] text-ink-secondary">
              Stored privately in backend storage and extracted to editable text.
            </p>

            <label className="mt-5 flex cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed border-line-strong bg-canvas px-4 py-8 text-center transition-colors hover:border-accent">
              <FileTextIcon className="h-6 w-6 text-accent" />
              <span className="mt-2.5 text-[14px] font-medium text-ink">
                {file ? file.name : "Choose a PDF file"}
              </span>
              <span className="mt-1 text-[12px] text-ink-muted">
                {file ? formatBytes(file.size) : "Text-based PDF · Max 5 MB"}
              </span>
              <input
                type="file"
                accept="application/pdf,.pdf"
                onChange={(e) => setFile(e.target.files?.[0] ?? null)}
                className="sr-only"
              />
            </label>
          </div>

          <button
            type="submit"
            disabled={!file || uploading}
            className="mt-5 h-10.5 w-full rounded-lg bg-ink text-[14px] font-medium text-white transition-colors hover:bg-[#1e242c] disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer"
          >
            {uploading ? "Uploading & extracting..." : "Upload PDF"}
          </button>
        </form>

        {/* Create from scratch */}
        <form
          onSubmit={(e) => void handleScratch(e)}
          className="flex flex-col justify-between rounded-2xl border border-line bg-card p-6"
        >
          <div>
            <h2 className="text-[17px] font-semibold text-ink">Build from scratch</h2>
            <p className="mt-1 text-[13px] text-ink-secondary">
              Paste your resume text to start editing, scanning, and exporting right away.
            </p>
            <textarea
              value={scratchText}
              onChange={(e) => setScratchText(e.target.value)}
              rows={7}
              required
              placeholder={`Priya Sharma\npriya@college.edu\n\nEDUCATION\nB.Tech Computer Science, 2027\n\nSKILLS\nTypeScript, React, SQL\n\nPROJECTS\n- Built a student task board with React and PostgreSQL.`}
              className="mt-4 w-full rounded-xl border border-line-strong bg-canvas p-3.5 font-mono text-[12px] leading-[1.55] text-ink outline-none focus:border-accent focus:bg-white"
            />
          </div>

          <button
            type="submit"
            disabled={!scratchText.trim() || creatingScratch}
            className="mt-5 h-10.5 w-full rounded-lg border border-line-strong bg-canvas text-[14px] font-medium text-ink transition-colors hover:bg-stone-soft disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer"
          >
            {creatingScratch ? "Creating draft..." : "Create draft resume"}
          </button>
        </form>
      </div>

      {/* Saved resumes */}
      <section className="space-y-4">
        <h2 className="text-[18px] font-semibold text-ink">Saved resumes</h2>
        {loading ? (
          <LoadingPanel label="Loading saved resumes" />
        ) : resumes.length === 0 ? (
          <EmptyState
            title="No resumes saved yet"
            description="Once you upload a PDF or create a draft above, it will appear here."
          />
        ) : (
          <div className="overflow-hidden rounded-2xl border border-line bg-card">
            <ul className="divide-y divide-line">
              {resumes.map((item) => (
                <li
                  key={item.id}
                  className="flex flex-wrap items-center justify-between gap-4 px-5 py-4 hover:bg-canvas"
                >
                  <div>
                    <p className="text-[14px] font-semibold text-ink">
                      Resume{" "}
                      <span className="font-mono text-[12px] font-normal text-ink-muted">
                        {item.id}
                      </span>
                    </p>
                    <p className="mt-0.5 text-[12px] text-ink-secondary">
                      {item.source_type === "upload" ? "Uploaded PDF" : "Scratch draft"} ·{" "}
                      {item.word_count} words · {formatIstDateTime(item.updated_at)}
                    </p>
                  </div>
                  <Link
                    href={`/student/resume/${item.id}`}
                    className="inline-flex h-9 items-center rounded-lg border border-line-strong bg-card px-3.5 text-[13px] font-medium text-ink hover:bg-stone-soft"
                  >
                    Open workspace
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        )}
      </section>
    </div>
  );
}
