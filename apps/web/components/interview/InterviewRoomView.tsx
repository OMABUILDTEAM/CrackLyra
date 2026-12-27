"use client";

import Link from "next/link";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import {
  getInterview,
  joinInterviewRoom,
  recordConsent,
  recordTechnicalEvent,
  submitInterviewContext,
  type InterviewOverviewResponse,
  type JoinResponse,
  type TechnicalEventResponse,
} from "@/lib/api";
import { useAuth } from "@/lib/auth/AuthProvider";
import { formatIstDateTime, humanizeSnake } from "@/lib/format";
import { ErrorAlert, LoadingPanel } from "@/components/portal/FeedbackStates";
import { CheckIcon, ShieldCheckIcon, VideoOffIcon } from "@/components/ui/Icons";

const EVENT_TYPES = [
  { value: "connection_lost", label: "Connection lost" },
  { value: "mic_muted", label: "Microphone muted / issue" },
  { value: "tab_hidden", label: "Tab switched / hidden" },
  { value: "device_error", label: "Camera / device error" },
  { value: "reconnected", label: "Reconnected" },
] as const;

interface InterviewRoomViewProps {
  bookingId: string;
  backHref: string;
  backLabel: string;
}

export function InterviewRoomView({
  bookingId,
  backHref,
  backLabel,
}: InterviewRoomViewProps) {
  const { token } = useAuth();
  const [overview, setOverview] = useState<InterviewOverviewResponse | null>(null);
  const [joined, setJoined] = useState<JoinResponse | null>(null);
  const [lastEvent, setLastEvent] = useState<TechnicalEventResponse | null>(null);

  const [eventType, setEventType] = useState<string>("connection_lost");
  const [contextNote, setContextNote] = useState("");

  const [loading, setLoading] = useState(Boolean(token));
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const loadOverview = useCallback(async () => {
    if (!token) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const data = await getInterview(token, bookingId);
      setOverview(data);
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }, [bookingId, token]);

  useEffect(() => {
    if (!token) return;
    let cancelled = false;
    getInterview(token, bookingId)
      .then((data) => {
        if (!cancelled) {
          setOverview(data);
          setError(null);
        }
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
  }, [bookingId, token]);

  const handleConsent = async () => {
    if (!token) return;
    setBusy("consent");
    setError(null);
    setNotice(null);
    try {
      await recordConsent(token, bookingId, {
        kind: "no_recording",
        version: overview?.consent_version || "release-1",
      });
      setNotice("No-recording consent recorded.");
      await loadOverview();
    } catch (err) {
      setError(err);
    } finally {
      setBusy(null);
    }
  };

  const handleJoin = async () => {
    if (!token) return;
    setBusy("join");
    setError(null);
    setNotice(null);
    try {
      const result = await joinInterviewRoom(token, bookingId);
      setJoined(result);
      setNotice("Room credentials issued. Video recording is off.");
      await loadOverview();
    } catch (err) {
      setError(err);
    } finally {
      setBusy(null);
    }
  };

  const handleRecordEvent = async () => {
    if (!token) return;
    setBusy("event");
    setError(null);
    setNotice(null);
    try {
      const created = await recordTechnicalEvent(token, bookingId, {
        type: eventType,
        occurred_at: new Date().toISOString(),
        metadata: { source: "web_room" },
      });
      setLastEvent(created);
      setNotice(`Logged technical event: ${humanizeSnake(created.type)}.`);
    } catch (err) {
      setError(err);
    } finally {
      setBusy(null);
    }
  };

  const handleSubmitContext = async (e: FormEvent) => {
    e.preventDefault();
    if (!token || !contextNote.trim()) return;
    setBusy("context");
    setError(null);
    setNotice(null);
    try {
      const updated = await submitInterviewContext(token, bookingId, {
        event_id: lastEvent?.id ?? null,
        context_note: contextNote.trim(),
      });
      setLastEvent(updated);
      setContextNote("");
      setNotice("Context note submitted for Admin/Support review.");
    } catch (err) {
      setError(err);
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="border-b border-line pb-5">
        <Link href={backHref} className="text-[13px] font-medium text-ink-muted hover:text-ink">
          ← {backLabel}
        </Link>
        <div className="mt-2 flex flex-wrap items-center gap-3">
          <h1 className="text-2xl font-semibold tracking-[-0.025em] text-ink">
            Live Interview Room
          </h1>
          <span className="inline-flex items-center gap-1 rounded-full border border-accent-border bg-accent-soft px-2.5 py-0.5 text-[11px] font-medium text-accent">
            <VideoOffIcon className="h-3.5 w-3.5" />
            Recording off
          </span>
        </div>
        <p className="mt-1 font-mono text-[12px] text-ink-muted">Booking ID: {bookingId}</p>
      </div>

      {!token ? (
        <div className="rounded-xl border border-[#e5d1a8] bg-[#fefaf1] px-4 py-3 text-[13px] text-[#78350f]">
          Auth guard is paused for local testing. Sign in on{" "}
          <Link href="/login" className="font-medium underline">
            /login
          </Link>{" "}
          to access interview room details and join credentials.
        </div>
      ) : null}

      {error ? <ErrorAlert error={error} onRetry={() => void loadOverview()} /> : null}
      {notice ? (
        <div className="flex items-center gap-2 rounded-xl border border-accent-border bg-accent-soft px-4 py-3 text-[13px] font-medium text-accent">
          <CheckIcon className="h-4 w-4 shrink-0" />
          <span>{notice}</span>
        </div>
      ) : null}

      {loading ? (
        <LoadingPanel label="Loading interview room" />
      ) : overview ? (
        <div className="grid gap-6 lg:grid-cols-12">
          {/* Room & Consent */}
          <div className="space-y-5 lg:col-span-7">
            <section className="rounded-2xl border border-line bg-card p-6">
              <h2 className="text-[16px] font-semibold text-ink">Session details</h2>
              <dl className="mt-4 grid gap-3 text-[13px] sm:grid-cols-2">
                <div className="rounded-xl border border-line bg-canvas p-3.5">
                  <dt className="text-ink-muted">Scheduled (IST)</dt>
                  <dd className="mt-1 font-medium text-ink">
                    {formatIstDateTime(overview.start_at_utc)}
                  </dd>
                </div>
                <div className="rounded-xl border border-line bg-canvas p-3.5">
                  <dt className="text-ink-muted">Booking status</dt>
                  <dd className="mt-1 font-medium text-ink">
                    {humanizeSnake(overview.status)}
                  </dd>
                </div>
              </dl>

              {/* Step 1: Consent */}
              <div className="mt-5 rounded-xl border border-line bg-canvas p-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-start gap-2.5">
                    <ShieldCheckIcon className="mt-0.5 h-5 w-5 shrink-0 text-accent" />
                    <div>
                      <p className="text-[14px] font-medium text-ink">
                        No-recording consent ({overview.consent_version})
                      </p>
                      <p className="mt-0.5 text-[12px] text-ink-secondary">
                        Video recording is turned off in Release 1. Both participants must
                        acknowledge before joining.
                      </p>
                    </div>
                  </div>
                  {overview.consent_accepted ? (
                    <span className="rounded-full bg-[#ecfdf5] px-2.5 py-1 text-[11px] font-medium text-[#047857]">
                      Accepted
                    </span>
                  ) : (
                    <button
                      type="button"
                      disabled={busy === "consent"}
                      onClick={() => void handleConsent()}
                      className="h-9 rounded-lg bg-ink px-3.5 text-[12px] font-medium text-white hover:bg-[#1e242c] disabled:opacity-55 cursor-pointer"
                    >
                      {busy === "consent" ? "Saving..." : "Accept & continue"}
                    </button>
                  )}
                </div>
              </div>

              {/* Step 2: Join */}
              <div className="mt-4 flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  disabled={!overview.consent_accepted || busy === "join"}
                  onClick={() => void handleJoin()}
                  className="h-10.5 rounded-lg bg-accent px-5 text-[14px] font-medium text-white hover:bg-accent-hover disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer"
                >
                  {busy === "join" ? "Preparing room..." : "Join interview room"}
                </button>
                {!overview.consent_accepted ? (
                  <span className="text-[12px] text-ink-muted">
                    Accept consent first to unlock room join.
                  </span>
                ) : null}
              </div>

              {joined ? (
                <div className="mt-5 rounded-xl border border-accent-border bg-accent-soft/50 p-4 text-[13px]">
                  <p className="font-semibold text-ink">
                    Room ready ({joined.provider}) · {joined.room_name}
                  </p>
                  <p className="mt-1 break-all font-mono text-[12px] text-ink-secondary">
                    URL: {joined.room_url}
                  </p>
                  <p className="mt-1 text-[12px] text-ink-muted">
                    Expires: {formatIstDateTime(joined.expires_at_utc)} · Recording:{" "}
                    {joined.recording_enabled ? "On" : "Off"}
                  </p>
                  <a
                    href={joined.room_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mt-3 inline-flex h-9 items-center rounded-lg bg-ink px-4 text-[12px] font-medium text-white hover:bg-[#1e242c]"
                  >
                    Open video room ↗
                  </a>
                </div>
              ) : null}
            </section>
          </div>

          {/* Technical Events & Context */}
          <div className="space-y-5 lg:col-span-5">
            <section className="rounded-2xl border border-line bg-card p-6">
              <h2 className="text-[16px] font-semibold text-ink">
                Report a technical issue
              </h2>
              <p className="mt-1 text-[12px] leading-[1.55] text-ink-secondary">
                Network or mic hiccups log timestamped technical events — never automatic
                cheating scores.
              </p>

              <div className="mt-4 flex gap-2">
                <select
                  value={eventType}
                  onChange={(e) => setEventType(e.target.value)}
                  className="h-10 flex-1 rounded-lg border border-line-strong bg-canvas px-3 text-[13px] text-ink outline-none focus:border-accent"
                >
                  {EVENT_TYPES.map((t) => (
                    <option key={t.value} value={t.value}>
                      {t.label}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  disabled={busy === "event"}
                  onClick={() => void handleRecordEvent()}
                  className="h-10 rounded-lg border border-line-strong bg-card px-3.5 text-[13px] font-medium text-ink hover:bg-stone-soft disabled:opacity-55 cursor-pointer"
                >
                  {busy === "event" ? "Logging..." : "Log event"}
                </button>
              </div>

              <form
                onSubmit={(e) => void handleSubmitContext(e)}
                className="mt-5 space-y-3 border-t border-line pt-4"
              >
                <label
                  htmlFor="contextNote"
                  className="block text-[13px] font-medium text-ink"
                >
                  Explain what happened (for Support/Admin review)
                </label>
                <textarea
                  id="contextNote"
                  rows={4}
                  required
                  value={contextNote}
                  onChange={(e) => setContextNote(e.target.value)}
                  placeholder="Example: My Wi-Fi dropped for 3 minutes during the coding question."
                  className="w-full rounded-xl border border-line-strong bg-canvas p-3 text-[13px] text-ink outline-none focus:border-accent focus:bg-white"
                />
                <button
                  type="submit"
                  disabled={busy === "context" || !contextNote.trim()}
                  className="h-9.5 w-full rounded-lg bg-ink text-[13px] font-medium text-white hover:bg-[#1e242c] disabled:opacity-55 cursor-pointer"
                >
                  {busy === "context" ? "Submitting..." : "Submit context note"}
                </button>
              </form>

              {lastEvent ? (
                <div className="mt-4 rounded-xl border border-line bg-canvas p-3 text-[12px] text-ink-secondary">
                  <p className="font-medium text-ink">
                    Last logged: {humanizeSnake(lastEvent.type)} (
                    {humanizeSnake(lastEvent.resolution_status)})
                  </p>
                  {lastEvent.context_note ? (
                    <p className="mt-1">Note: {lastEvent.context_note}</p>
                  ) : null}
                </div>
              ) : null}
            </section>
          </div>
        </div>
      ) : null}
    </div>
  );
}
