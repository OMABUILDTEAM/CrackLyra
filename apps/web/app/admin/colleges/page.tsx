"use client";

import Link from "next/link";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import {
  createAdminCohort,
  createAdminCollege,
  createAdminInvites,
  listAdminCohorts,
  listAdminCohortSeats,
  listAdminColleges,
  revokeSeat,
  type CohortResponse,
  type CollegeResponse,
  type InviteCodeItem,
  type SeatResponse,
} from "@/lib/api";
import { useAuth } from "@/lib/auth/AuthProvider";
import { humanizeSnake } from "@/lib/format";
import { ErrorAlert, LoadingPanel } from "@/components/portal/FeedbackStates";
import { PageHeader } from "@/components/ui/PageHeader";
import { CheckIcon } from "@/components/ui/Icons";

export default function AdminCollegesPage() {
  const { token } = useAuth();
  const [colleges, setColleges] = useState<CollegeResponse[]>([]);
  const [cohorts, setCohorts] = useState<CohortResponse[]>([]);
  const [selectedCohortId, setSelectedCohortId] = useState("");
  const [seats, setSeats] = useState<SeatResponse[]>([]);
  const [generatedCodes, setGeneratedCodes] = useState<InviteCodeItem[]>([]);

  const [collegeName, setCollegeName] = useState("");
  const [collegeDomain, setCollegeDomain] = useState("");
  const [cohortCollegeId, setCohortCollegeId] = useState("");
  const [cohortName, setCohortName] = useState("");
  const [inviteCount, setInviteCount] = useState(5);

  const [loading, setLoading] = useState(Boolean(token));
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    setError(null);
    try {
      const [colList, cohList] = await Promise.all([
        listAdminColleges(token),
        listAdminCohorts(token),
      ]);
      setColleges(colList.items);
      setCohorts(cohList.items);
      if (colList.items.length > 0) setCohortCollegeId((p) => p || colList.items[0].id);
      if (cohList.items.length > 0) setSelectedCohortId((p) => p || cohList.items[0].id);
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    if (!token) return;
    let cancelled = false;
    Promise.all([listAdminColleges(token), listAdminCohorts(token)])
      .then(([colList, cohList]) => {
        if (cancelled) return;
        setColleges(colList.items);
        setCohorts(cohList.items);
        if (colList.items.length > 0) setCohortCollegeId((p) => p || colList.items[0].id);
        if (cohList.items.length > 0) setSelectedCohortId((p) => p || cohList.items[0].id);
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

  useEffect(() => {
    if (!token || !selectedCohortId) return;
    let cancelled = false;
    listAdminCohortSeats(token, selectedCohortId)
      .then((res) => {
        if (!cancelled) setSeats(res.items);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [selectedCohortId, token]);

  const handleCreateCollege = async (e: FormEvent) => {
    e.preventDefault();
    if (!token || !collegeName.trim()) return;
    setBusy("college");
    setError(null);
    setNotice(null);
    try {
      const created = await createAdminCollege(token, {
        name: collegeName.trim(),
        domain: collegeDomain.trim() || null,
      });
      setCollegeName("");
      setCollegeDomain("");
      setNotice(`College "${created.name}" created.`);
      await load();
    } catch (err) {
      setError(err);
    } finally {
      setBusy(null);
    }
  };

  const handleCreateCohort = async (e: FormEvent) => {
    e.preventDefault();
    if (!token || !cohortCollegeId || !cohortName.trim()) return;
    setBusy("cohort");
    setError(null);
    setNotice(null);
    try {
      const created = await createAdminCohort(token, {
        college_id: cohortCollegeId,
        name: cohortName.trim(),
      });
      setCohortName("");
      setSelectedCohortId(created.id);
      setNotice(`Cohort "${created.name}" created.`);
      await load();
    } catch (err) {
      setError(err);
    } finally {
      setBusy(null);
    }
  };

  const handleGenerate = async () => {
    if (!token || !selectedCohortId) return;
    setBusy("invites");
    setError(null);
    setNotice(null);
    try {
      const res = await createAdminInvites(token, selectedCohortId, { count: inviteCount });
      setGeneratedCodes(res.items);
      setNotice(`Generated ${res.count} one-time invite code(s).`);
      setSeats((await listAdminCohortSeats(token, selectedCohortId)).items);
    } catch (err) {
      setError(err);
    } finally {
      setBusy(null);
    }
  };

  const handleRevoke = async (seatId: string) => {
    if (!token) return;
    setBusy(seatId);
    setError(null);
    setNotice(null);
    try {
      await revokeSeat(token, seatId);
      setNotice(`Seat ${seatId.slice(0, 8)} revoked.`);
      if (selectedCohortId) {
        setSeats((await listAdminCohortSeats(token, selectedCohortId)).items);
      }
    } catch (err) {
      setError(err);
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Admin · Partner Colleges"
        title="Colleges, Cohorts & Sponsored Seats"
        description="Provision colleges, create cohorts, mint one-time crk_ invite codes (stored only as hashes), and revoke unused seats."
      />

      {!token ? (
        <div className="rounded-xl border border-[#e5d1a8] bg-[#fefaf1] px-4 py-3 text-[13px] text-[#78350f]">
          Sign in with an admin token on{" "}
          <Link href="/login" className="font-medium underline">
            /login
          </Link>{" "}
          to manage colleges and seats.
        </div>
      ) : null}

      {error ? <ErrorAlert error={error} onRetry={() => void load()} /> : null}
      {notice ? (
        <div className="flex items-center gap-2 rounded-xl border border-accent-border bg-accent-soft px-4 py-3 text-[13px] font-medium text-accent">
          <CheckIcon className="h-4 w-4 shrink-0" />
          <span>{notice}</span>
        </div>
      ) : null}

      <div className="grid gap-4 lg:grid-cols-2">
        <form
          onSubmit={(e) => void handleCreateCollege(e)}
          className="space-y-3 rounded-xl border border-line bg-card p-5"
        >
          <p className="text-[14px] font-semibold text-ink">Add college</p>
          <div className="grid gap-2 sm:grid-cols-2">
            <input
              type="text"
              required
              value={collegeName}
              onChange={(e) => setCollegeName(e.target.value)}
              placeholder="College name"
              className="h-9.5 rounded-lg border border-line-strong bg-canvas px-3 text-[13px] outline-none focus:border-accent focus:bg-white"
            />
            <input
              type="text"
              value={collegeDomain}
              onChange={(e) => setCollegeDomain(e.target.value)}
              placeholder="domain.edu (optional)"
              className="h-9.5 rounded-lg border border-line-strong bg-canvas px-3 text-[13px] outline-none focus:border-accent focus:bg-white"
            />
          </div>
          <button
            type="submit"
            disabled={!token || busy === "college"}
            className="h-9 rounded-lg bg-ink px-4 text-[12px] font-medium text-white hover:bg-[#1e242c] disabled:opacity-55 cursor-pointer"
          >
            Create college
          </button>
        </form>

        <form
          onSubmit={(e) => void handleCreateCohort(e)}
          className="space-y-3 rounded-xl border border-line bg-card p-5"
        >
          <p className="text-[14px] font-semibold text-ink">Add cohort</p>
          <div className="grid gap-2 sm:grid-cols-2">
            <select
              required
              value={cohortCollegeId}
              onChange={(e) => setCohortCollegeId(e.target.value)}
              className="h-9.5 rounded-lg border border-line-strong bg-canvas px-3 text-[13px]"
            >
              <option value="">Select college</option>
              {colleges.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
            <input
              type="text"
              required
              value={cohortName}
              onChange={(e) => setCohortName(e.target.value)}
              placeholder="Class of 2027"
              className="h-9.5 rounded-lg border border-line-strong bg-canvas px-3 text-[13px] outline-none focus:border-accent focus:bg-white"
            />
          </div>
          <button
            type="submit"
            disabled={!token || !cohortCollegeId || busy === "cohort"}
            className="h-9 rounded-lg bg-ink px-4 text-[12px] font-medium text-white hover:bg-[#1e242c] disabled:opacity-55 cursor-pointer"
          >
            Create cohort
          </button>
        </form>
      </div>

      {loading ? (
        <LoadingPanel label="Loading cohorts & seats" />
      ) : cohorts.length > 0 ? (
        <div className="space-y-4 rounded-xl border border-line bg-card p-5">
          <div className="flex flex-wrap items-center gap-3">
            <select
              value={selectedCohortId}
              onChange={(e) => {
                setSelectedCohortId(e.target.value);
                setGeneratedCodes([]);
              }}
              className="h-9.5 rounded-lg border border-line-strong bg-canvas px-3 text-[13px]"
            >
              {cohorts.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.college_name} — {c.name}
                </option>
              ))}
            </select>
            <input
              type="number"
              min={1}
              max={200}
              value={inviteCount}
              onChange={(e) => setInviteCount(Number(e.target.value) || 1)}
              className="h-9.5 w-24 rounded-lg border border-line-strong bg-canvas px-3 font-mono text-[13px]"
            />
            <button
              type="button"
              disabled={!token || busy === "invites"}
              onClick={() => void handleGenerate()}
              className="h-9.5 rounded-lg bg-accent px-4 text-[12px] font-medium text-white hover:bg-accent-hover disabled:opacity-55 cursor-pointer"
            >
              Generate invites
            </button>
          </div>

          {generatedCodes.length > 0 ? (
            <div className="rounded-lg border border-accent-border bg-accent-soft/60 p-4">
              <p className="text-[12px] font-semibold text-accent">
                One-time invite codes (save now — shown once):
              </p>
              <div className="mt-2 flex flex-wrap gap-2">
                {generatedCodes.map((c) => (
                  <code
                    key={c.seat_id}
                    className="rounded border border-accent-border bg-card px-2 py-1 font-mono text-[11px] text-ink"
                  >
                    {c.invite_code}
                  </code>
                ))}
              </div>
            </div>
          ) : null}

          <div className="overflow-hidden rounded-lg border border-line">
            <table className="w-full text-left text-[13px]">
              <thead className="border-b border-line bg-canvas font-mono text-[10px] uppercase tracking-[0.1em] text-ink-muted">
                <tr>
                  <th className="px-4 py-2.5 font-medium">Seat ID</th>
                  <th className="px-4 py-2.5 font-medium">Status</th>
                  <th className="px-4 py-2.5 text-right font-medium">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {seats.map((seat) => (
                  <tr key={seat.id}>
                    <td className="px-4 py-2.5 font-mono text-[12px] text-ink">
                      {seat.id.slice(0, 12)}
                    </td>
                    <td className="px-4 py-2.5 text-ink-secondary">
                      {humanizeSnake(seat.status)}
                    </td>
                    <td className="px-4 py-2.5 text-right">
                      {seat.status !== "revoked" && seat.status !== "used" ? (
                        <button
                          type="button"
                          disabled={busy === seat.id}
                          onClick={() => void handleRevoke(seat.id)}
                          className="rounded border border-[#e7c5bd] bg-[#fdf5f3] px-2.5 py-1 text-[11px] font-medium text-[#b42318] hover:bg-[#fbe9e5] cursor-pointer"
                        >
                          Revoke
                        </button>
                      ) : (
                        <span className="text-[12px] text-ink-muted">—</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : null}
    </div>
  );
}
