"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { listResumes, type ResumeSummary } from "@/lib/api";
import { useAuth } from "@/lib/auth/AuthProvider";
import { ResumeWorkspace } from "@/components/student/ResumeWorkspace";
import { EmptyState, ErrorAlert, LoadingPanel } from "@/components/portal/FeedbackStates";
import { FileTextIcon } from "@/components/ui/Icons";

export default function StudentAtsPage() {
  const { token } = useAuth();
  const [resumes, setResumes] = useState<ResumeSummary[]>([]);
  const [selectedId, setSelectedId] = useState<string>("");
  const [loading, setLoading] = useState(Boolean(token));
  const [error, setError] = useState<unknown>(null);

  const load = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    setError(null);
    try {
      const items = await listResumes(token);
      setResumes(items);
      if (items.length > 0) {
        setSelectedId((prev) => prev || items[0].id);
      }
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    if (!token) return;
    let cancelled = false;
    listResumes(token)
      .then((items) => {
        if (cancelled) return;
        setResumes(items);
        if (items.length > 0) {
          setSelectedId((prev) => prev || items[0].id);
        }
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

  if (loading) {
    return <LoadingPanel label="Loading ATS review" />;
  }

  if (error) {
    return <ErrorAlert error={error} onRetry={() => void load()} />;
  }

  if (resumes.length === 0) {
    return (
      <div className="space-y-6">
        <div className="border-b border-line pb-6">
          <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-accent">
            ATS Review
          </p>
          <h1 className="mt-2 text-3xl font-semibold tracking-[-0.03em] text-ink">
            ATS Analysis & Grounded Suggestions
          </h1>
        </div>
        <EmptyState
          icon={<FileTextIcon className="h-5 w-5" />}
          title="Upload a resume to run an ATS scan"
          description="Readability, section presence, and job-description keyword match are evaluated separately with every score labeled as an estimate."
          action={
            <Link
              href="/student/resume"
              className="inline-flex h-10 items-center rounded-lg bg-ink px-4 text-sm font-medium text-white hover:bg-[#1e242c]"
            >
              Go to resumes
            </Link>
          }
        />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-line bg-card px-5 py-4">
        <div>
          <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-ink-muted">
            Selected resume
          </p>
          <p className="mt-0.5 text-[14px] font-medium text-ink">
            Choose which saved resume to scan and review
          </p>
        </div>
        <select
          value={selectedId}
          onChange={(e) => setSelectedId(e.target.value)}
          className="h-10 rounded-lg border border-line-strong bg-canvas px-3 text-[13px] font-medium text-ink outline-none focus:border-accent"
        >
          {resumes.map((item) => (
            <option key={item.id} value={item.id}>
              {item.source_type === "upload" ? "PDF" : "Draft"} · {item.id.slice(0, 8)} (
              {item.word_count} words)
            </option>
          ))}
        </select>
      </div>

      {selectedId ? (
        <ResumeWorkspace key={selectedId} resumeId={selectedId} initialTab="scan" />
      ) : null}
    </div>
  );
}
