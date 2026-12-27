"use client";

import Link from "next/link";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import {
  cancelSlot,
  createSlot,
  listInterviewerBookings,
  listMySlots,
  updateSlot,
  type BookingResponse,
  type SlotResponse,
} from "@/lib/api";
import { useAuth } from "@/lib/auth/AuthProvider";
import { formatIstDateTime, humanizeSnake } from "@/lib/format";
import { EmptyState, ErrorAlert, LoadingPanel } from "@/components/portal/FeedbackStates";
import { CalendarIcon, CheckIcon } from "@/components/ui/Icons";

export default function InterviewerDashboardPage() {
  const { user, token } = useAuth();
  const [slots, setSlots] = useState<SlotResponse[]>([]);
  const [bookings, setBookings] = useState<BookingResponse[]>([]);
  const [loading, setLoading] = useState(Boolean(token));
  const [error, setError] = useState<unknown>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [startAt, setStartAt] = useState("");
  const [endAt, setEndAt] = useState("");
  const [creating, setCreating] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);

  const loadAll = useCallback(async () => {
    if (!token) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const [mySlots, myBookings] = await Promise.all([
        listMySlots(token),
        listInterviewerBookings(token),
      ]);
      setSlots(mySlots.items);
      setBookings(myBookings.items);
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    if (!token) return;
    let cancelled = false;
    Promise.all([listMySlots(token), listInterviewerBookings(token)])
      .then(([mySlots, myBookings]) => {
        if (cancelled) return;
        setSlots(mySlots.items);
        setBookings(myBookings.items);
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

  const handleCreateSlot = async (e: FormEvent) => {
    e.preventDefault();
    if (!token || !startAt || !endAt) return;
    setCreating(true);
    setError(null);
    setNotice(null);
    try {
      await createSlot(token, {
        start_at: new Date(startAt).toISOString(),
        end_at: new Date(endAt).toISOString(),
        timezone: "Asia/Kolkata",
      });
      setStartAt("");
      setEndAt("");
      setNotice("Availability slot published.");
      await loadAll();
    } catch (err) {
      setError(err);
    } finally {
      setCreating(false);
    }
  };

  const handleExtendSlot = async (slot: SlotResponse) => {
    if (!token) return;
    setBusyId(slot.id);
    setError(null);
    setNotice(null);
    try {
      const nextEnd = new Date(new Date(slot.end_at_utc).getTime() + 15 * 60_000);
      await updateSlot(token, slot.id, { end_at: nextEnd.toISOString() });
      setNotice("Slot extended by 15 minutes.");
      await loadAll();
    } catch (err) {
      setError(err);
    } finally {
      setBusyId(null);
    }
  };

  const handleCancelSlot = async (slotId: string) => {
    if (!token) return;
    setBusyId(slotId);
    setError(null);
    setNotice(null);
    try {
      await cancelSlot(token, slotId);
      setNotice("Slot cancelled.");
      await loadAll();
    } catch (err) {
      setError(err);
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-line pb-6">
        <div>
          <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-accent">
            Interviewer Portal
          </p>
          <h1 className="mt-2 text-3xl font-semibold tracking-[-0.03em] text-ink">
            Welcome, {user?.full_name || "Interviewer"}
          </h1>
          <p className="mt-1.5 text-[15px] text-ink-secondary">
            Manage availability via <code className="font-mono">/slots</code>, view
            booked sessions, and join live rooms.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadAll()}
          disabled={!token || loading}
          className="h-9.5 rounded-lg border border-line-strong bg-card px-4 text-[13px] font-medium text-ink hover:bg-stone-soft disabled:opacity-55 cursor-pointer"
        >
          Refresh
        </button>
      </div>

      {!token ? (
        <div className="rounded-xl border border-[#e5d1a8] bg-[#fefaf1] px-4 py-3 text-[13px] text-[#78350f]">
          Auth guard is paused for local testing. Sign in with an interviewer token on{" "}
          <Link href="/login" className="font-medium underline">
            /login
          </Link>{" "}
          to manage live slots and sessions.
        </div>
      ) : null}

      {error ? <ErrorAlert error={error} onRetry={() => void loadAll()} /> : null}
      {notice ? (
        <div className="flex items-center gap-2 rounded-xl border border-accent-border bg-accent-soft px-4 py-3 text-[13px] font-medium text-accent">
          <CheckIcon className="h-4 w-4 shrink-0" />
          <span>{notice}</span>
        </div>
      ) : null}

      {/* Publish slot */}
      <form
        onSubmit={(e) => void handleCreateSlot(e)}
        className="rounded-2xl border border-line bg-card p-6"
      >
        <h2 className="text-[17px] font-semibold text-ink">Publish availability slot</h2>
        <div className="mt-4 grid gap-4 sm:grid-cols-3">
          <div>
            <label htmlFor="startAt" className="block text-[12px] font-medium text-ink-secondary">
              Start time
            </label>
            <input
              id="startAt"
              type="datetime-local"
              required
              value={startAt}
              onChange={(e) => setStartAt(e.target.value)}
              className="mt-1 h-10 w-full rounded-lg border border-line-strong bg-canvas px-3 text-[13px] text-ink outline-none focus:border-accent focus:bg-white"
            />
          </div>
          <div>
            <label htmlFor="endAt" className="block text-[12px] font-medium text-ink-secondary">
              End time
            </label>
            <input
              id="endAt"
              type="datetime-local"
              required
              value={endAt}
              onChange={(e) => setEndAt(e.target.value)}
              className="mt-1 h-10 w-full rounded-lg border border-line-strong bg-canvas px-3 text-[13px] text-ink outline-none focus:border-accent focus:bg-white"
            />
          </div>
          <div className="flex items-end">
            <button
              type="submit"
              disabled={!token || creating}
              className="h-10 w-full rounded-lg bg-ink px-4 text-[13px] font-medium text-white hover:bg-[#1e242c] disabled:opacity-55 cursor-pointer"
            >
              {creating ? "Publishing..." : "Publish slot"}
            </button>
          </div>
        </div>
      </form>

      {/* My slots */}
      <section className="space-y-4">
        <h2 className="text-[18px] font-semibold text-ink">Your slots</h2>
        {loading ? (
          <LoadingPanel label="Loading slots" />
        ) : slots.length === 0 ? (
          <EmptyState
            icon={<CalendarIcon className="h-5 w-5" />}
            title="No slots published yet"
            description="Create a window above to let students book a 1-on-1 interview with you."
          />
        ) : (
          <div className="space-y-3">
            {slots.map((slot) => (
              <div
                key={slot.id}
                className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-line bg-card p-5"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <p className="text-[15px] font-semibold text-ink">
                      {formatIstDateTime(slot.start_at_utc)}
                    </p>
                    <span className="rounded-full border border-line bg-canvas px-2.5 py-0.5 text-[11px] font-medium text-ink-secondary">
                      {humanizeSnake(slot.status)}
                    </span>
                  </div>
                  <p className="mt-0.5 text-[12px] text-ink-muted">
                    {slot.duration_minutes} min · Ends {slot.end_at_ist}
                  </p>
                </div>

                {slot.status === "open" ? (
                  <div className="flex gap-2">
                    <button
                      type="button"
                      disabled={busyId === slot.id}
                      onClick={() => void handleExtendSlot(slot)}
                      className="h-9 rounded-lg border border-line-strong bg-canvas px-3 text-[12px] font-medium text-ink hover:bg-stone-soft disabled:opacity-55 cursor-pointer"
                    >
                      +15 min
                    </button>
                    <button
                      type="button"
                      disabled={busyId === slot.id}
                      onClick={() => void handleCancelSlot(slot.id)}
                      className="h-9 rounded-lg border border-[#e7c5bd] bg-[#fdf5f3] px-3 text-[12px] font-medium text-[#b42318] hover:bg-[#fbe9e5] disabled:opacity-55 cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>
                ) : null}
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Assigned bookings */}
      <section className="space-y-4">
        <h2 className="text-[18px] font-semibold text-ink">Assigned interviews</h2>
        {bookings.length === 0 ? (
          <EmptyState
            title="No booked interviews yet"
            description="Students who book your open slots will show up here with live room access."
          />
        ) : (
          <div className="overflow-hidden rounded-2xl border border-line bg-card">
            <ul className="divide-y divide-line">
              {bookings.map((b) => (
                <li
                  key={b.id}
                  className="flex flex-wrap items-center justify-between gap-3 px-5 py-4"
                >
                  <div>
                    <p className="text-[14px] font-semibold text-ink">
                      {formatIstDateTime(b.start_at_utc)}
                    </p>
                    <p className="mt-0.5 font-mono text-[12px] text-ink-muted">
                      Booking {b.id.slice(0, 8)} · Student {b.student_id.slice(0, 8)}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="rounded-full bg-accent-soft px-2.5 py-0.5 text-[11px] font-medium text-accent">
                      {humanizeSnake(b.status)}
                    </span>
                    {b.status === "confirmed" ? (
                      <Link
                        href={`/interviewer/room/${b.id}`}
                        className="inline-flex h-8.5 items-center rounded-lg bg-ink px-3 text-[12px] font-medium text-white hover:bg-[#1e242c]"
                      >
                        Open room
                      </Link>
                    ) : null}
                  </div>
                </li>
              ))}
            </ul>
          </div>
        )}
      </section>
    </div>
  );
}
