"use client";

import Link from "next/link";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import {
  cancelBooking,
  createBooking,
  getBooking,
  getSlot,
  listEntitlements,
  listMyBookings,
  listSlots,
  redeemInvite,
  simulateCapture,
  type BookingResponse,
  type EntitlementSummary,
  type Funding,
  type SlotResponse,
} from "@/lib/api";
import { useAuth } from "@/lib/auth/AuthProvider";
import { formatInrFromPaise, formatIstDateTime, humanizeSnake } from "@/lib/format";
import { EmptyState, ErrorAlert, LoadingPanel } from "@/components/portal/FeedbackStates";
import { CalendarIcon, CheckIcon } from "@/components/ui/Icons";

function createIdempotencyKey(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `book_${crypto.randomUUID()}`;
  }
  return `book_${Date.now()}`;
}

export default function StudentInterviewsPage() {
  const { token } = useAuth();
  const [slots, setSlots] = useState<SlotResponse[]>([]);
  const [bookings, setBookings] = useState<BookingResponse[]>([]);
  const [entitlements, setEntitlements] = useState<EntitlementSummary | null>(null);
  const [selectedSlot, setSelectedSlot] = useState<SlotResponse | null>(null);
  const [selectedBooking, setSelectedBooking] = useState<BookingResponse | null>(null);

  const [funding, setFunding] = useState<Funding>("payment");
  const [seatId, setSeatId] = useState("");
  const [inviteCode, setInviteCode] = useState("");
  const [redeeming, setRedeeming] = useState(false);

  const [loading, setLoading] = useState(Boolean(token));
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const loadAll = useCallback(async () => {
    if (!token) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const [openSlots, myBookings, ent] = await Promise.all([
        listSlots(token, { limit: 50 }),
        listMyBookings(token),
        listEntitlements(token),
      ]);
      setSlots(openSlots.items);
      setBookings(myBookings.items);
      setEntitlements(ent);
      if (ent.available > 0) setFunding("entitlement");
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    if (!token) return;
    let cancelled = false;
    Promise.all([
      listSlots(token, { limit: 50 }),
      listMyBookings(token),
      listEntitlements(token),
    ])
      .then(([openSlots, myBookings, ent]) => {
        if (cancelled) return;
        setSlots(openSlots.items);
        setBookings(myBookings.items);
        setEntitlements(ent);
        if (ent.available > 0) setFunding("entitlement");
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

  const handleRedeemInvite = async (e: FormEvent) => {
    e.preventDefault();
    if (!token || !inviteCode.trim()) return;
    setRedeeming(true);
    setError(null);
    setNotice(null);
    try {
      const seat = await redeemInvite(token, { code: inviteCode.trim() });
      setSeatId(seat.id);
      setFunding("seat");
      setInviteCode("");
      setNotice(`College invite redeemed! Sponsored seat ${seat.id.slice(0, 8)} ready to use.`);
    } catch (err) {
      setError(err);
    } finally {
      setRedeeming(false);
    }
  };

  const handleInspectSlot = async (slotId: string) => {
    if (!token) return;
    setError(null);
    try {
      setSelectedSlot(await getSlot(token, slotId));
    } catch (err) {
      setError(err);
    }
  };

  const handleBookSlot = async (slotId: string) => {
    if (!token) return;
    setBusyId(slotId);
    setError(null);
    setNotice(null);
    try {
      const payload =
        funding === "seat"
          ? { slot_id: slotId, funding, seat_id: seatId.trim() }
          : { slot_id: slotId, funding };
      const created = await createBooking(token, payload, createIdempotencyKey());
      setSelectedBooking(created);
      setNotice(
        created.status === "confirmed"
          ? "Interview booked and confirmed."
          : "Slot held! Complete payment capture below to confirm."
      );
      await loadAll();
    } catch (err) {
      setError(err);
    } finally {
      setBusyId(null);
    }
  };

  const handleInspectBooking = async (bookingId: string) => {
    if (!token) return;
    setError(null);
    try {
      setSelectedBooking(await getBooking(token, bookingId));
    } catch (err) {
      setError(err);
    }
  };

  const handleSimulateCapture = async (orderId: string) => {
    if (!token) return;
    setBusyId(orderId);
    setError(null);
    setNotice(null);
    try {
      const res = await simulateCapture(token, orderId);
      setNotice(
        `Local capture simulated: order ${res.order_status}${res.booking_status ? `, booking ${res.booking_status}` : ""}.`
      );
      await loadAll();
    } catch (err) {
      setError(err);
    } finally {
      setBusyId(null);
    }
  };

  const handleCancelBooking = async (bookingId: string) => {
    if (!token) return;
    setBusyId(bookingId);
    setError(null);
    setNotice(null);
    try {
      await cancelBooking(token, bookingId);
      setNotice("Booking cancelled. Any funded credit has been returned.");
      setSelectedBooking(null);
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
            Interviews & Scheduling
          </p>
          <h1 className="mt-2 text-3xl font-semibold tracking-[-0.03em] text-ink">
            Book a Live Interview
          </h1>
          <p className="mt-1.5 max-w-2xl text-[15px] text-ink-secondary">
            Connected to <code className="font-mono">/slots</code>,{" "}
            <code className="font-mono">/bookings</code>,{" "}
            <code className="font-mono">/entitlements</code>, and{" "}
            <code className="font-mono">/invites/redeem</code>. All times in IST.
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
          Auth guard is paused for local testing. Sign in with a student token on{" "}
          <Link href="/login" className="font-medium underline">
            /login
          </Link>{" "}
          to load live slots, credits, invite redemption, and bookings.
        </div>
      ) : null}

      {error ? <ErrorAlert error={error} onRetry={() => void loadAll()} /> : null}
      {notice ? (
        <div className="flex items-center gap-2 rounded-xl border border-accent-border bg-accent-soft px-4 py-3 text-[13px] font-medium text-accent">
          <CheckIcon className="h-4 w-4 shrink-0" />
          <span>{notice}</span>
        </div>
      ) : null}

      {/* Credits + Funding + College Invite Redeem */}
      <div className="grid gap-4 lg:grid-cols-12">
        <div className="rounded-2xl border border-line bg-card p-5 lg:col-span-3">
          <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-ink-muted">
            Available credits
          </p>
          <p className="mt-2 font-mono text-3xl font-semibold tabular-nums text-ink">
            {entitlements ? entitlements.available : "—"}
          </p>
          <p className="mt-1 text-[12px] text-ink-secondary">
            From <code className="font-mono">/entitlements</code>
          </p>
        </div>

        <div className="rounded-2xl border border-line bg-card p-5 lg:col-span-5">
          <p className="text-[13px] font-semibold text-ink">Funding method</p>
          <div className="mt-3 flex flex-wrap gap-2">
            {(
              [
                { id: "payment", label: "Razorpay (INR)" },
                { id: "entitlement", label: "Use credit" },
                { id: "seat", label: "College seat" },
              ] as { id: Funding; label: string }[]
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setFunding(opt.id)}
                className={`h-9 rounded-lg border px-3 text-[13px] font-medium transition-colors cursor-pointer ${
                  funding === opt.id
                    ? "border-ink bg-ink text-white"
                    : "border-line-strong bg-canvas text-ink-secondary hover:text-ink"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
          {funding === "seat" ? (
            <input
              type="text"
              value={seatId}
              onChange={(e) => setSeatId(e.target.value)}
              placeholder="Sponsored seat UUID"
              className="mt-3 h-9.5 w-full rounded-lg border border-line-strong bg-canvas px-3 font-mono text-[12px] text-ink outline-none focus:border-accent focus:bg-white"
            />
          ) : null}
        </div>

        <form
          onSubmit={(e) => void handleRedeemInvite(e)}
          className="rounded-2xl border border-line bg-card p-5 lg:col-span-4"
        >
          <p className="text-[13px] font-semibold text-ink">Redeem college invite</p>
          <div className="mt-3 flex gap-2">
            <input
              type="text"
              required
              value={inviteCode}
              onChange={(e) => setInviteCode(e.target.value)}
              placeholder="Paste invite code"
              className="h-9.5 flex-1 rounded-lg border border-line-strong bg-canvas px-3 font-mono text-[12px] text-ink outline-none focus:border-accent focus:bg-white"
            />
            <button
              type="submit"
              disabled={!token || redeeming || !inviteCode.trim()}
              className="h-9.5 rounded-lg bg-accent px-3.5 text-[12px] font-medium text-white hover:bg-accent-hover disabled:opacity-55 cursor-pointer"
            >
              {redeeming ? "..." : "Redeem"}
            </button>
          </div>
        </form>
      </div>

      {/* Open slots */}
      <section className="space-y-4">
        <h2 className="text-[18px] font-semibold text-ink">Open interview slots (IST)</h2>
        {loading ? (
          <LoadingPanel label="Loading open slots" />
        ) : slots.length === 0 ? (
          <EmptyState
            icon={<CalendarIcon className="h-5 w-5" />}
            title="No open slots right now"
            description="Once an interviewer publishes availability on /interviewer, open slots will appear here in IST."
          />
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {slots.map((slot) => (
              <div
                key={slot.id}
                className="flex flex-col justify-between rounded-2xl border border-line bg-card p-5"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[11px] uppercase tracking-[0.08em] text-accent">
                      {slot.duration_minutes} min · {humanizeSnake(slot.status)}
                    </span>
                    <button
                      type="button"
                      onClick={() => void handleInspectSlot(slot.id)}
                      className="text-[12px] font-medium text-ink-muted hover:text-ink cursor-pointer"
                    >
                      Details
                    </button>
                  </div>
                  <p className="mt-2 text-[15px] font-semibold text-ink">
                    {formatIstDateTime(slot.start_at_utc)}
                  </p>
                  <p className="mt-0.5 text-[13px] text-ink-secondary">
                    Interviewer: {slot.interviewer_name || slot.interviewer_id.slice(0, 8)}
                  </p>
                </div>

                <div className="mt-4 flex gap-2 border-t border-line pt-4">
                  <button
                    type="button"
                    disabled={
                      !token ||
                      busyId === slot.id ||
                      (funding === "seat" && !seatId.trim())
                    }
                    onClick={() => void handleBookSlot(slot.id)}
                    className="h-9.5 flex-1 rounded-lg bg-ink px-4 text-[13px] font-medium text-white hover:bg-[#1e242c] disabled:opacity-50 cursor-pointer"
                  >
                    {busyId === slot.id ? "Booking..." : "Book slot"}
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {selectedSlot ? (
        <section className="rounded-2xl border border-accent-border bg-accent-soft/40 p-5 text-[13px]">
          <div className="flex items-center justify-between">
            <p className="font-semibold text-ink">Slot detail ({selectedSlot.id})</p>
            <button
              type="button"
              onClick={() => setSelectedSlot(null)}
              className="text-[12px] text-ink-secondary hover:text-ink cursor-pointer"
            >
              Close
            </button>
          </div>
          <p className="mt-2 text-ink-secondary">
            IST: <strong className="text-ink">{selectedSlot.start_at_ist}</strong> →{" "}
            {selectedSlot.end_at_ist} · UTC: {selectedSlot.start_at_utc}
          </p>
        </section>
      ) : null}

      {/* My bookings */}
      <section className="space-y-4">
        <h2 className="text-[18px] font-semibold text-ink">Your bookings</h2>
        {bookings.length === 0 ? (
          <EmptyState
            title="No bookings yet"
            description="Bookings you create will appear here with room entry, payment, and cancellation actions."
          />
        ) : (
          <div className="space-y-3">
            {bookings.map((booking) => (
              <div
                key={booking.id}
                className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-line bg-card p-5"
              >
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-[15px] font-semibold text-ink">
                      {formatIstDateTime(booking.start_at_utc)}
                    </p>
                    <span className="rounded-full bg-accent-soft px-2.5 py-0.5 text-[11px] font-medium text-accent">
                      {humanizeSnake(booking.status)}
                    </span>
                    <span className="rounded-full border border-line bg-canvas px-2 py-0.5 font-mono text-[10px] uppercase text-ink-muted">
                      {booking.funding}
                    </span>
                  </div>
                  <p className="mt-1 font-mono text-[12px] text-ink-muted">
                    Booking {booking.id.slice(0, 8)}
                    {booking.payment
                      ? ` · ${formatInrFromPaise(booking.payment.amount_paise)} (${booking.payment.status})`
                      : ""}
                  </p>
                </div>

                <div className="flex flex-wrap gap-2">
                  {booking.status === "confirmed" ? (
                    <Link
                      href={`/student/room/${booking.id}`}
                      className="inline-flex h-9 items-center rounded-lg bg-accent px-3 text-[12px] font-medium text-white hover:bg-accent-hover"
                    >
                      Open room
                    </Link>
                  ) : null}
                  <button
                    type="button"
                    onClick={() => void handleInspectBooking(booking.id)}
                    className="h-9 rounded-lg border border-line-strong bg-canvas px-3 text-[12px] font-medium text-ink hover:bg-stone-soft cursor-pointer"
                  >
                    Details
                  </button>
                  {booking.payment &&
                  booking.payment.stub &&
                  booking.payment.status === "pending" ? (
                    <button
                      type="button"
                      disabled={busyId === booking.payment.order_id}
                      onClick={() => void handleSimulateCapture(booking.payment!.order_id)}
                      className="h-9 rounded-lg bg-ink px-3 text-[12px] font-medium text-white hover:bg-[#1e242c] disabled:opacity-55 cursor-pointer"
                    >
                      {busyId === booking.payment.order_id
                        ? "Capturing..."
                        : "Simulate capture"}
                    </button>
                  ) : null}
                  {booking.status !== "cancelled" && booking.status !== "completed" ? (
                    <button
                      type="button"
                      disabled={busyId === booking.id}
                      onClick={() => void handleCancelBooking(booking.id)}
                      className="h-9 rounded-lg border border-[#e7c5bd] bg-[#fdf5f3] px-3 text-[12px] font-medium text-[#b42318] hover:bg-[#fbe9e5] disabled:opacity-55 cursor-pointer"
                    >
                      Cancel
                    </button>
                  ) : null}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {selectedBooking ? (
        <section className="rounded-2xl border border-line bg-card p-5 text-[13px]">
          <div className="flex items-center justify-between">
            <p className="font-semibold text-ink">Booking detail ({selectedBooking.id})</p>
            <button
              type="button"
              onClick={() => setSelectedBooking(null)}
              className="text-[12px] text-ink-secondary hover:text-ink cursor-pointer"
            >
              Close
            </button>
          </div>
          <p className="mt-2 font-mono text-[12px] text-ink-secondary">
            status={selectedBooking.status} · funding={selectedBooking.funding} · slot=
            {selectedBooking.slot_id}
          </p>
          {selectedBooking.hold_expires_at ? (
            <p className="mt-1 text-[12px] text-[#b45309]">
              Hold expires: {formatIstDateTime(selectedBooking.hold_expires_at)}
            </p>
          ) : null}
        </section>
      ) : null}
    </div>
  );
}
