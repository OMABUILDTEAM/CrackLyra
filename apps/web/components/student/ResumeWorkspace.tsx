"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import {
  downloadExportFile,
  exportResume,
  generateSuggestions,
  getLatestScan,
  getLatestSuggestions,
  getResume,
  isApiError,
  scanResume,
  sendSuggestionFeedback,
  updateResume,
  type ExportResponse,
  type GroundedSuggestion,
  type ResumeDetail,
  type ScanResponse,
  type SuggestionFeedbackStatus,
  type SuggestionsResponse,
} from "@/lib/api";
import { useAuth } from "@/lib/auth/AuthProvider";
import { formatIstDateTime, humanizeSnake } from "@/lib/format";
import { ErrorAlert, LoadingPanel } from "@/components/portal/FeedbackStates";
import {
  AlertDotIcon,
  CheckIcon,
  FileTextIcon,
  ShieldCheckIcon,
  SparkIcon,
} from "@/components/ui/Icons";

type WorkspaceTab = "editor" | "scan" | "suggestions" | "export";

interface ResumeWorkspaceProps {
  resumeId: string;
  initialTab?: WorkspaceTab;
}

export function ResumeWorkspace({
  resumeId,
  initialTab = "editor",
}: ResumeWorkspaceProps) {
  const { token } = useAuth();
  const [tab, setTab] = useState<WorkspaceTab>(initialTab);
  const [resume, setResume] = useState<ResumeDetail | null>(null);
  const [draftText, setDraftText] = useState("");
  const [jdText, setJdText] = useState("");

  const [scan, setScan] = useState<ScanResponse | null>(null);
  const [suggestions, setSuggestions] = useState<SuggestionsResponse | null>(null);
  const [lastExport, setLastExport] = useState<ExportResponse | null>(null);
  const [feedbackMap, setFeedbackMap] = useState<
    Record<string, SuggestionFeedbackStatus>
  >({});

  const [loading, setLoading] = useState(Boolean(token));
  const [saving, setSaving] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [downloading, setDownloading] = useState(false);

  const [error, setError] = useState<unknown>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const loadAll = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    setError(null);
    try {
      const detail = await getResume(token, resumeId);
      setResume(detail);
      setDraftText(detail.extracted_text);

      try {
        const latestScan = await getLatestScan(token, resumeId);
        setScan(latestScan);
      } catch (err) {
        if (!isApiError(err) || err.status !== 404) {
          throw err;
        }
        setScan(null);
      }

      try {
        const latestSug = await getLatestSuggestions(token, resumeId);
        setSuggestions(latestSug);
      } catch (err) {
        if (!isApiError(err) || err.status !== 404) {
          throw err;
        }
        setSuggestions(null);
      }
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }, [resumeId, token]);

  useEffect(() => {
    if (!token) return;
    let cancelled = false;
    const run = async () => {
      try {
        const detail = await getResume(token, resumeId);
        if (cancelled) return;
        setResume(detail);
        setDraftText(detail.extracted_text);

        try {
          const latestScan = await getLatestScan(token, resumeId);
          if (!cancelled) setScan(latestScan);
        } catch (err) {
          if (!isApiError(err) || err.status !== 404) throw err;
          if (!cancelled) setScan(null);
        }

        try {
          const latestSug = await getLatestSuggestions(token, resumeId);
          if (!cancelled) setSuggestions(latestSug);
        } catch (err) {
          if (!isApiError(err) || err.status !== 404) throw err;
          if (!cancelled) setSuggestions(null);
        }
        if (!cancelled) setError(null);
      } catch (err) {
        if (!cancelled) setError(err);
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    void run();
    return () => {
      cancelled = true;
    };
  }, [resumeId, token]);

  const handleSaveText = async () => {
    if (!token || !resume) return;
    setSaving(true);
    setError(null);
    setStatusMessage(null);
    try {
      const updated = await updateResume(token, resume.id, {
        extracted_text: draftText,
      });
      setResume(updated);
      setStatusMessage("Resume content saved.");
    } catch (err) {
      setError(err);
    } finally {
      setSaving(false);
    }
  };

  const handleRunScan = async () => {
    if (!token || !resume) return;
    setScanning(true);
    setError(null);
    setStatusMessage(null);
    try {
      const result = await scanResume(token, resume.id, { jd_text: jdText });
      setScan(result);
      setTab("scan");
      setStatusMessage("ATS readability and JD match scan completed.");
    } catch (err) {
      setError(err);
    } finally {
      setScanning(false);
    }
  };

  const handleGenerateSuggestions = async () => {
    if (!token || !resume) return;
    setGenerating(true);
    setError(null);
    setStatusMessage(null);
    try {
      const result = await generateSuggestions(token, resume.id);
      setSuggestions(result);
      setFeedbackMap({});
      setTab("suggestions");
      setStatusMessage(
        result.fallback
          ? "Rule-based suggestions generated."
          : "Grounded AI suggestions generated."
      );
    } catch (err) {
      setError(err);
    } finally {
      setGenerating(false);
    }
  };

  const handleFeedback = async (
    item: GroundedSuggestion,
    status: SuggestionFeedbackStatus
  ) => {
    if (!token || !resume || !suggestions) return;
    setError(null);
    try {
      const res = await sendSuggestionFeedback(token, resume.id, suggestions.id, {
        suggestion_key: item.key,
        status,
      });
      setFeedbackMap((prev) => ({ ...prev, [item.key]: res.status }));

      if (status === "applied" && item.original && draftText.includes(item.original)) {
        setDraftText((prev) => prev.replace(item.original, item.proposed));
        setStatusMessage(
          "Suggestion applied to your draft editor. Remember to click Save changes."
        );
      }
    } catch (err) {
      setError(err);
    }
  };

  const handleExport = async () => {
    if (!token || !resume) return;
    setExporting(true);
    setError(null);
    setStatusMessage(null);
    try {
      const res = await exportResume(token, resume.id);
      setLastExport(res);
      setStatusMessage(
        res.charged
          ? "PDF exported. Your 1 free export allowance is now locked to this resume (repeat downloads remain free)."
          : "PDF exported with no extra charge."
      );
    } catch (err) {
      setError(err);
    } finally {
      setExporting(false);
    }
  };

  const handleDownload = async () => {
    if (!token || !resume || !lastExport) return;
    setDownloading(true);
    setError(null);
    try {
      await downloadExportFile(
        token,
        resume.id,
        lastExport.export_id,
        lastExport.download_url
      );
    } catch (err) {
      setError(err);
    } finally {
      setDownloading(false);
    }
  };

  if (loading) {
    return <LoadingPanel label="Loading resume workspace" />;
  }

  if (!resume) {
    return (
      <div className="space-y-4">
        <ErrorAlert title="Resume unavailable" error={error} onRetry={() => void loadAll()} />
        <Link
          href="/student/resume"
          className="inline-flex h-10 items-center rounded-lg border border-line-strong bg-card px-4 text-sm font-medium text-ink hover:bg-stone-soft"
        >
          Back to resumes
        </Link>
      </div>
    );
  }

  const isDirty = draftText !== resume.extracted_text;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-line pb-5">
        <div>
          <Link
            href="/student/resume"
            className="text-[13px] font-medium text-ink-muted hover:text-ink"
          >
            ← All resumes
          </Link>
          <div className="mt-2 flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl font-semibold tracking-[-0.025em] text-ink">
              Resume Workspace
            </h1>
            <span className="rounded-full border border-line bg-card px-2.5 py-0.5 font-mono text-[10px] uppercase tracking-[0.1em] text-ink-muted">
              {resume.source_type}
            </span>
          </div>
          <p className="mt-1 text-[13px] text-ink-muted">
            Updated {formatIstDateTime(resume.updated_at)} · {resume.word_count} words ·
            ID <span className="font-mono text-[12px]">{resume.id.slice(0, 8)}</span>
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => void handleRunScan()}
            disabled={scanning}
            className="h-9.5 rounded-lg border border-line-strong bg-card px-3.5 text-[13px] font-medium text-ink transition-colors hover:bg-stone-soft disabled:opacity-55 cursor-pointer"
          >
            {scanning ? "Scanning..." : "Run ATS Scan"}
          </button>
          <button
            type="button"
            onClick={() => void handleGenerateSuggestions()}
            disabled={generating}
            className="h-9.5 rounded-lg bg-accent px-3.5 text-[13px] font-medium text-white transition-colors hover:bg-accent-hover disabled:opacity-55 cursor-pointer"
          >
            {generating ? "Generating..." : "Get Suggestions"}
          </button>
        </div>
      </div>

      {error ? <ErrorAlert error={error} /> : null}
      {statusMessage ? (
        <div className="flex items-center gap-2 rounded-xl border border-accent-border bg-accent-soft px-4 py-3 text-[13px] font-medium text-accent">
          <CheckIcon className="h-4 w-4 shrink-0" />
          <span>{statusMessage}</span>
        </div>
      ) : null}

      {/* Tabs */}
      <div
        className="flex gap-1 overflow-x-auto border-b border-line"
        role="tablist"
        aria-label="Resume workspace tabs"
      >
        {(
          [
            { id: "editor", label: "Edit Content" },
            { id: "scan", label: scan ? `ATS Scan (${scan.estimated_score} est.)` : "ATS Scan" },
            {
              id: "suggestions",
              label: suggestions
                ? `Suggestions (${suggestions.suggestions.length})`
                : "Suggestions",
            },
            { id: "export", label: "Export PDF" },
          ] as { id: WorkspaceTab; label: string }[]
        ).map((item) => {
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setTab(item.id)}
              className={`relative whitespace-nowrap px-4 py-3 text-[14px] font-medium transition-colors cursor-pointer ${
                active ? "text-ink" : "text-ink-muted hover:text-ink-secondary"
              }`}
            >
              {item.label}
              {active ? (
                <span className="absolute inset-x-0 bottom-0 h-[2px] bg-accent" />
              ) : null}
            </button>
          );
        })}
      </div>

      {/* Editor Tab */}
      {tab === "editor" ? (
        <div className="grid gap-6 lg:grid-cols-12">
          <div className="lg:col-span-8">
            <div className="rounded-2xl border border-line bg-card p-5 sm:p-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <label
                  htmlFor="resume-text-editor"
                  className="text-[14px] font-semibold text-ink"
                >
                  Extracted resume text (source of truth for scan & PDF export)
                </label>
                {isDirty ? (
                  <span className="font-mono text-[11px] uppercase tracking-[0.08em] text-[#b45309]">
                    Unsaved changes
                  </span>
                ) : null}
              </div>

              <textarea
                id="resume-text-editor"
                value={draftText}
                onChange={(e) => setDraftText(e.target.value)}
                rows={18}
                placeholder={`Priya Sharma\npriya@college.edu | +91 98765 43210\n\nEDUCATION\nB.Tech Computer Science, 2027\n\nSKILLS\nTypeScript, React, Python, PostgreSQL\n\nPROJECTS\n- Built a task board with React and PostgreSQL.`}
                className="mt-4 w-full rounded-xl border border-line-strong bg-canvas p-4 font-mono text-[13px] leading-[1.6] text-ink outline-none focus:border-accent focus:bg-white"
              />

              <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                <p className="text-[12px] text-ink-muted">
                  Put your name on line 1 and use plain headings (EDUCATION, SKILLS,
                  PROJECTS, EXPERIENCE) for clean PDF export.
                </p>
                <button
                  type="button"
                  onClick={() => void handleSaveText()}
                  disabled={saving || !isDirty}
                  className="h-10 rounded-lg bg-ink px-5 text-[13px] font-medium text-white transition-colors hover:bg-[#1e242c] disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer"
                >
                  {saving ? "Saving..." : "Save changes"}
                </button>
              </div>
            </div>
          </div>

          <div className="space-y-4 lg:col-span-4">
            <div className="rounded-2xl border border-line bg-card p-5">
              <label
                htmlFor="jd-input"
                className="text-[14px] font-semibold text-ink"
              >
                Optional Job Description (JD)
              </label>
              <p className="mt-1 text-[12px] leading-[1.5] text-ink-secondary">
                Paste a JD to check keyword overlap separately from document readability.
              </p>
              <textarea
                id="jd-input"
                value={jdText}
                onChange={(e) => setJdText(e.target.value)}
                rows={9}
                maxLength={20000}
                placeholder="Paste target job description here..."
                className="mt-3 w-full rounded-xl border border-line-strong bg-canvas p-3 text-[13px] leading-[1.55] text-ink outline-none focus:border-accent focus:bg-white"
              />
              <button
                type="button"
                onClick={() => void handleRunScan()}
                disabled={scanning}
                className="mt-3 h-10 w-full rounded-lg bg-ink text-[13px] font-medium text-white transition-colors hover:bg-[#1e242c] disabled:opacity-55 cursor-pointer"
              >
                {scanning ? "Scanning..." : "Scan with this JD"}
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {/* Scan Tab */}
      {tab === "scan" ? (
        scan ? (
          <div className="space-y-6">
            <div className="grid gap-4 sm:grid-cols-3">
              <div className="rounded-2xl border border-line bg-card p-5">
                <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-ink-muted">
                  Overall score ({scan.score_label})
                </p>
                <p className="mt-2 font-mono text-3xl font-semibold tabular-nums text-ink">
                  {scan.estimated_score}
                  <span className="ml-1 text-base font-normal text-ink-muted">/100</span>
                </p>
                <p className="mt-1.5 text-[12px] text-ink-secondary">
                  Labeled as an estimate · Engine {scan.engine_version}
                </p>
              </div>
              <div className="rounded-2xl border border-line bg-card p-5">
                <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-ink-muted">
                  Readability
                </p>
                <p className="mt-2 font-mono text-3xl font-semibold tabular-nums text-ink">
                  {scan.readability.score}
                  <span className="ml-1 text-base font-normal text-ink-muted">/100</span>
                </p>
                <p className="mt-1.5 text-[12px] text-ink-secondary">
                  {scan.readability.word_count} words · {scan.readability.bullet_count}{" "}
                  bullets · {scan.readability.metric_count} metrics
                </p>
              </div>
              <div className="rounded-2xl border border-line bg-card p-5">
                <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-ink-muted">
                  JD match
                </p>
                <p className="mt-2 font-mono text-3xl font-semibold tabular-nums text-ink">
                  {scan.jd_match.provided && scan.jd_match.score !== null
                    ? `${scan.jd_match.score}%`
                    : "—"}
                </p>
                <p className="mt-1.5 text-[12px] text-ink-secondary">
                  {scan.jd_match.provided
                    ? `${scan.jd_match.matched.length} matched · ${scan.jd_match.missing.length} missing`
                    : "Paste a JD in Edit Content and re-scan."}
                </p>
              </div>
            </div>

            <div className="grid gap-6 lg:grid-cols-2">
              {/* Sections */}
              <div className="rounded-2xl border border-line bg-card p-6">
                <h2 className="text-[16px] font-semibold text-ink">
                  Detected sections ({scan.sections.count})
                </h2>
                <div className="mt-4 flex flex-wrap gap-2">
                  {Object.entries(scan.sections.present).map(([name, ok]) => (
                    <span
                      key={name}
                      className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-[13px] font-medium ${
                        ok
                          ? "border-accent-border bg-accent-soft text-accent"
                          : "border-dashed border-[#d9c19c] bg-[#fefaf1] text-[#92400e]"
                      }`}
                    >
                      {ok ? (
                        <CheckIcon className="h-3.5 w-3.5" />
                      ) : (
                        <AlertDotIcon className="h-3.5 w-3.5" />
                      )}
                      {humanizeSnake(name)}
                    </span>
                  ))}
                </div>

                {scan.readability.findings.length > 0 ? (
                  <div className="mt-6 border-t border-line pt-5">
                    <h3 className="text-[13px] font-semibold text-ink">
                      Readability findings
                    </h3>
                    <ul className="mt-3 space-y-2.5">
                      {scan.readability.findings.map((finding, idx) => (
                        <li
                          key={`${finding.code}-${idx}`}
                          className="rounded-xl border border-line bg-canvas p-3.5 text-[13px] text-ink-secondary"
                        >
                          <span className="font-mono text-[10px] uppercase tracking-[0.08em] text-ink-muted">
                            {finding.severity} · {finding.code}
                          </span>
                          <p className="mt-1 text-ink">{finding.message}</p>
                        </li>
                      ))}
                    </ul>
                  </div>
                ) : null}
              </div>

              {/* JD Match */}
              <div className="rounded-2xl border border-line bg-card p-6">
                <h2 className="text-[16px] font-semibold text-ink">
                  Job description keyword match
                </h2>
                {scan.jd_match.provided ? (
                  <div className="mt-4 space-y-5">
                    <div>
                      <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-accent">
                        Matched ({scan.jd_match.matched.length})
                      </p>
                      <div className="mt-2 flex flex-wrap gap-2">
                        {scan.jd_match.matched.length > 0 ? (
                          scan.jd_match.matched.map((term) => (
                            <span
                              key={term}
                              className="rounded-lg border border-accent-border bg-accent-soft px-2.5 py-1 text-[12px] font-medium text-accent"
                            >
                              {term}
                            </span>
                          ))
                        ) : (
                          <span className="text-[13px] text-ink-muted">
                            No direct keyword overlaps found.
                          </span>
                        )}
                      </div>
                    </div>

                    <div>
                      <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#b45309]">
                        Missing ({scan.jd_match.missing.length})
                      </p>
                      <div className="mt-2 flex flex-wrap gap-2">
                        {scan.jd_match.missing.length > 0 ? (
                          scan.jd_match.missing.map((term) => (
                            <span
                              key={term}
                              className="rounded-lg border border-dashed border-[#d9c19c] bg-[#fefaf1] px-2.5 py-1 text-[12px] font-medium text-[#92400e]"
                            >
                              {term}
                            </span>
                          ))
                        ) : (
                          <span className="text-[13px] text-ink-muted">
                            All extracted JD terms appear in your resume.
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                ) : (
                  <p className="mt-3 text-[14px] leading-[1.6] text-ink-secondary">
                    No job description was included in the last scan. Paste one in the{" "}
                    <button
                      type="button"
                      onClick={() => setTab("editor")}
                      className="font-medium text-accent hover:underline cursor-pointer"
                    >
                      Edit Content
                    </button>{" "}
                    tab to run a separate keyword-overlap check.
                  </p>
                )}
              </div>
            </div>
          </div>
        ) : (
          <div className="rounded-2xl border border-dashed border-line-strong bg-card p-10 text-center">
            <h2 className="text-[17px] font-semibold text-ink">No scan run yet</h2>
            <p className="mx-auto mt-2 max-w-md text-[14px] text-ink-secondary">
              Run a scan to inspect readability, detected sections, and optional
              job-description keyword overlap.
            </p>
            <button
              type="button"
              onClick={() => void handleRunScan()}
              disabled={scanning}
              className="mt-5 h-10 rounded-lg bg-ink px-5 text-sm font-medium text-white hover:bg-[#1e242c] cursor-pointer"
            >
              {scanning ? "Scanning..." : "Run first scan"}
            </button>
          </div>
        )
      ) : null}

      {/* Suggestions Tab */}
      {tab === "suggestions" ? (
        suggestions ? (
          <div className="space-y-5">
            {suggestions.fallback && suggestions.notice ? (
              <div className="rounded-xl border border-[#d9c19c] bg-[#fefaf1] px-4 py-3 text-[13px] leading-[1.55] text-[#78350f]">
                {suggestions.notice}
              </div>
            ) : null}

            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-card px-5 py-4">
              <div className="flex items-center gap-2.5 text-[13px] text-ink-secondary">
                <SparkIcon className="h-4 w-4 text-accent" />
                <span>
                  Source:{" "}
                  <strong className="font-medium text-ink">
                    {suggestions.source === "ai" ? "Gemini AI" : "Deterministic rules"}
                  </strong>{" "}
                  · Grounding:{" "}
                  <strong className="font-medium text-ink">
                    {humanizeSnake(suggestions.grounding_status)}
                  </strong>
                </span>
              </div>
              <span className="font-mono text-[11px] text-ink-muted">
                {formatIstDateTime(suggestions.created_at)}
              </span>
            </div>

            {suggestions.suggestions.length === 0 ? (
              <div className="rounded-2xl border border-line bg-card p-8 text-center text-[14px] text-ink-secondary">
                No suggestions returned for this resume snapshot.
              </div>
            ) : (
              <div className="space-y-4">
                {suggestions.suggestions.map((item) => {
                  const chosen = feedbackMap[item.key];
                  return (
                    <article
                      key={item.key || item.proposed}
                      className="rounded-2xl border border-line bg-card p-5 sm:p-6"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="rounded-md bg-stone-soft px-2 py-0.5 font-mono text-[10px] uppercase tracking-[0.08em] text-ink-secondary">
                            {humanizeSnake(item.kind)}
                          </span>
                          <span className="text-[13px] font-medium text-ink">
                            {item.section}
                          </span>
                        </div>
                        <span
                          className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-medium ${
                            item.status === "grounded"
                              ? "bg-[#ecfdf5] text-[#047857]"
                              : item.status === "partially_grounded"
                                ? "bg-[#fef3c7] text-[#b45309]"
                                : "bg-[#fdf2f0] text-[#b42318]"
                          }`}
                        >
                          <ShieldCheckIcon className="h-3 w-3" />
                          {humanizeSnake(item.status)}
                        </span>
                      </div>

                      {item.original ? (
                        <div className="mt-4 rounded-xl border border-line bg-canvas p-3.5">
                          <p className="font-mono text-[10px] uppercase tracking-[0.1em] text-ink-muted">
                            Original
                          </p>
                          <p className="mt-1 text-[13px] leading-[1.55] text-ink-secondary">
                            {item.original}
                          </p>
                        </div>
                      ) : null}

                      <div className="mt-3 rounded-xl border border-accent-border bg-accent-soft/60 p-3.5">
                        <p className="font-mono text-[10px] uppercase tracking-[0.1em] text-accent">
                          Proposed
                        </p>
                        <p className="mt-1 text-[14px] leading-[1.6] text-ink">
                          {item.proposed}
                        </p>
                      </div>

                      {item.rationale ? (
                        <p className="mt-3 text-[13px] text-ink-secondary">
                          {item.rationale}
                        </p>
                      ) : null}

                      {item.key ? (
                        <div className="mt-4 flex flex-wrap items-center justify-end gap-2 border-t border-line pt-4">
                          <button
                            type="button"
                            onClick={() => void handleFeedback(item, "dismissed")}
                            className={`h-9 rounded-lg border px-3.5 text-[13px] font-medium transition-colors cursor-pointer ${
                              chosen === "dismissed"
                                ? "border-ink bg-stone-soft text-ink"
                                : "border-line-strong bg-card text-ink-secondary hover:bg-stone-soft hover:text-ink"
                            }`}
                          >
                            {chosen === "dismissed" ? "Dismissed" : "Dismiss"}
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleFeedback(item, "applied")}
                            className={`h-9 rounded-lg px-3.5 text-[13px] font-medium transition-colors cursor-pointer ${
                              chosen === "applied"
                                ? "bg-accent text-white"
                                : "bg-ink text-white hover:bg-[#1e242c]"
                            }`}
                          >
                            {chosen === "applied" ? "Marked applied" : "Apply / mark applied"}
                          </button>
                        </div>
                      ) : null}
                    </article>
                  );
                })}
              </div>
            )}
          </div>
        ) : (
          <div className="rounded-2xl border border-dashed border-line-strong bg-card p-10 text-center">
            <h2 className="text-[17px] font-semibold text-ink">No suggestions yet</h2>
            <p className="mx-auto mt-2 max-w-md text-[14px] text-ink-secondary">
              Generate grounded suggestions using your resume text and latest scan. When
              AI is unavailable, CrackLyra falls back to deterministic rules and displays
              the notice verbatim.
            </p>
            <button
              type="button"
              onClick={() => void handleGenerateSuggestions()}
              disabled={generating}
              className="mt-5 h-10 rounded-lg bg-accent px-5 text-sm font-medium text-white hover:bg-accent-hover cursor-pointer"
            >
              {generating ? "Generating..." : "Generate suggestions"}
            </button>
          </div>
        )
      ) : null}

      {/* Export Tab */}
      {tab === "export" ? (
        <div className="max-w-2xl rounded-2xl border border-line bg-card p-6 sm:p-8">
          <div className="flex items-start gap-4">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-accent-border bg-accent-soft text-accent">
              <FileTextIcon className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-[18px] font-semibold text-ink">
                Export single-column ATS-friendly PDF
              </h2>
              <p className="mt-1.5 text-[14px] leading-[1.6] text-ink-secondary">
                Every student receives 1 free resume export. Repeat exports and
                re-downloads of the same resume remain free, and failed exports never
                consume your allowance.
              </p>
            </div>
          </div>

          <div className="mt-6 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => void handleExport()}
              disabled={exporting}
              className="h-10.5 rounded-lg bg-ink px-5 text-[14px] font-medium text-white hover:bg-[#1e242c] disabled:opacity-55 cursor-pointer"
            >
              {exporting ? "Building PDF..." : "Export PDF"}
            </button>

            {lastExport ? (
              <button
                type="button"
                onClick={() => void handleDownload()}
                disabled={downloading}
                className="h-10.5 rounded-lg border border-accent-border bg-accent-soft px-5 text-[14px] font-medium text-accent hover:bg-[#dff1ee] disabled:opacity-55 cursor-pointer"
              >
                {downloading ? "Downloading..." : "Download exported PDF"}
              </button>
            ) : null}
          </div>

          {lastExport ? (
            <div className="mt-5 grid gap-3 rounded-xl border border-line bg-canvas p-4 text-[13px] sm:grid-cols-3">
              <div>
                <p className="font-mono text-[10px] uppercase text-ink-muted">Status</p>
                <p className="mt-1 font-medium text-ink">{humanizeSnake(lastExport.status)}</p>
              </div>
              <div>
                <p className="font-mono text-[10px] uppercase text-ink-muted">
                  Allowance left
                </p>
                <p className="mt-1 font-mono font-semibold text-ink">
                  {lastExport.allowance_remaining}
                </p>
              </div>
              <div>
                <p className="font-mono text-[10px] uppercase text-ink-muted">Charged</p>
                <p className="mt-1 font-medium text-ink">
                  {lastExport.charged ? "Used free slot" : "No charge (repeat)"}
                </p>
              </div>
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
