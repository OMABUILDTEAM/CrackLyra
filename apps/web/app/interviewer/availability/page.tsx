"use client";

import Link from "next/link";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import {
  cancelSlot,
  createSlot,
  listMySlots,
  updateSlot,
  type SlotResponse,
} from "@/lib/api";
import { useAuth } from "@/lib/auth/AuthProvider";
import { formatIstDateTime, humanizeSnake } from "@/lib/format";
import { EmptyState, ErrorAlert, LoadingPanel } from "@/components/portal/FeedbackStates";
import { PageHeader } from "@/components/ui/PageHeader";
import { CalendarIcon, CheckIcon } from "@/components/ui/Icons";

export default function InterviewerAvailabilityPage() {
  const { token } = useAuth();
  const [slots, setSlots] = useState<SlotResponse[]>([]);
  const [loading, setLoading] = useState(Boolean(token));
  const [startAt, setStartAt] = useState("");
  const [endAt, setEndAt] = useState("");
  const [creating, setCreating] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    setError(null);
    try {
      setSlots((await listMySlots(token)).items);
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    if (!token) return;
    let cancelled = false;
    listMySlots(token)
      .then((res) => {
        if (!cancelled) {
          setSlots(res.items);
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
  }, [token]);

  const handleCreate = async (e: FormEvent) => {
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
      setNotice("Availability window published.");
      await load();
    } catch (err) {
      setError(err);
    } finally {
      setCreating(false);
    }
  };

  const handleExtend = async (slot: SlotResponse) => {
    if (!token) return;
    setBusyId(slot.id);
    setError(null);
    setNotice(null);
    try {
      const nextEnd = new Date(new Date(slot.end_at_utc).getTime() + 15 * 60_000);
      await updateSlot(token, slot.id, { end_at: nextEnd.toISOString() });
      setNotice("Slot extended by 15 minutes.");
      await load();
    } catch (err) {
      setError(err);
    } finally {
      setBusyId(null);
    }
  };

  const handleCancel = async (slotId: string) => {
    if (!token) return;
    setBusyId(slotId);
    setError(null);
    setNotice(null);
    try {
      await cancelSlot(token, slotId);
      setNotice("Slot cancelled.");
      await load();
    } catch (err) {
      setError(err);
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Interviewer Schedule"
        title="Availability"
        description="Publish and manage open 1-on-1 interview windows in IST. Overlaps are prevented by the database."
        actions={
          <button
            type="button"
            disabled={!token || loading}
            onClick={() => void load()}
            className="h-9.5 rounded-lg border border-line-strong bg-card px-4 text-[13px] font-medium text-ink hover:bg-stone-soft disabled:opacity-55 cursor-pointer"
          >
            Refresh
          </button>
        }
      />

      {!token ? (
        <div className="rounded-xl border border-[#e5d1a8] bg-[#fefaf1] px-4 py-3 text-[13px] text-[#78350f]">
          Sign in with an interviewer token on{" "}
          <Link href="/login" className="font-medium underline">
            /login
          </Link>{" "}
          to manage live availability.
        </div>
      ) : null}

      {error ? <ErrorAlert error={error} onRetry={() => void load()} /> : null}
      {notice ? (
        <div className="flex items-center gap-2 rounded-xl border border-accent-border bg-accent-soft px-4 py-3 text-[13px] font-medium text-accent">
          <CheckIcon className="h-4 w-4 shrink-0" />
          <span>{notice}</span>
        </div>
      ) : null}

      <form
        onSubmit={(e) => void handleCreate(e)}
        className="rounded-xl border border-line bg-card p-6"
      >
        <h2 className="text-[15px] font-semibold text-ink">Publish new slot</h2>
        <div className="mt-4 grid gap-4 sm:grid-cols-3">
          <div>
            <label htmlFor="avStart" className="block text-[12px] font-medium text-ink-secondary">
              Start time
            </label>
            <input
              id="avStart"
              type="datetime-local"
              required
              value={startAt}
              onChange={(e) => setStartAt(e.target.value)}
              className="mt-1 h-10 w-full rounded-lg border border-line-strong bg-canvas px-3 text-[13px] text-ink outline-none focus:border-accent focus:bg-white"
            />
          </div>
          <div>
            <label htmlFor="avEnd" className="block text-[12px] font-medium text-ink-secondary">
              End time
            </label>
            <input
              id="avEnd"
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

      {loading ? (
        <LoadingPanel label="Loading availability" />
      ) : slots.length === 0 ? (
        <EmptyState
          icon={<CalendarIcon className="h-5 w-5" />}
          title="No slots published yet"
          description="Publish a slot above so students can book your time in IST."
        />
      ) : (
        <div className="overflow-hidden rounded-xl border border-line bg-card">
          <table className="w-full text-left text-[13px]">
            <thead className="border-b border-line bg-canvas font-mono text-[10px] uppercase tracking-[0.1em] text-ink-muted">
              <tr>
                <th className="px-5 py-3 font-medium">Start (IST)</th>
                <th className="px-5 py-3 font-medium">Duration</th>
                <th className="px-5 py-3 font-medium">Status</th>
                <th className="px-5 py-3 text-right font-medium">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {slots.map((slot) => (
                <tr key={slot.id} className="hover:bg-canvas/70">
                  <td className="px-5 py-3.5 font-medium text-ink">
                    {formatIstDateTime(slot.start_at_utc)}
                  </td>
                  <td className="px-5 py-3.5 text-ink-secondary">
                    {slot.duration_minutes} min
                  </td>
                  <td className="px-5 py-3.5">
                    <span className="rounded-full border border-line bg-canvas px-2.5 py-0.5 text-[11px] font-medium text-ink-secondary">
                      {humanizeSnake(slot.status)}
                    </span>
                  </td>
                  <td className="px-5 py-3.5 text-right">
                    {slot.status === "open" ? (
                      <div className="inline-flex gap-2">
                        <button
                          type="button"
                          disabled={busyId === slot.id}
                          onClick={() => void handleExtend(slot)}
                          className="h-8 rounded-lg border border-line-strong bg-canvas px-2.5 text-[12px] font-medium text-ink hover:bg-stone-soft cursor-pointer"
                        >
                          +15 min
                        </button>
                        <button
                          type="button"
                          disabled={busyId === slot.id}
                          onClick={() => void handleCancel(slot.id)}
                          className="h-8 rounded-lg border border-[#e7c5bd] bg-[#fdf5f3] px-2.5 text-[12px] font-medium text-[#b42318] hover:bg-[#fbe9e5] cursor-pointer"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <span className="text-[12px] text-ink-muted">—</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
