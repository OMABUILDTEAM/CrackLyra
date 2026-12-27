"use client";

import { useEffect, useRef, useState } from "react";
import { getHealth } from "@/lib/api";
import { PageHeader } from "@/components/ui/PageHeader";
import { CheckIcon, AlertDotIcon } from "@/components/ui/Icons";

type CheckStatus = "idle" | "checking" | "pass" | "fail";

export default function DeviceCheckPage() {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const [camStatus, setCamStatus] = useState<CheckStatus>("idle");
  const [micStatus, setMicStatus] = useState<CheckStatus>("idle");
  const [netStatus, setNetStatus] = useState<CheckStatus>("idle");
  const [latencyMs, setLatencyMs] = useState<number | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const stopTracks = () => {
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCamStatus("idle");
    setMicStatus("idle");
  };

  useEffect(() => {
    return () => {
      stopTracks();
    };
  }, []);

  const runMediaCheck = async () => {
    stopTracks();
    setErrorMsg(null);
    setCamStatus("checking");
    setMicStatus("checking");

    if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
      setCamStatus("fail");
      setMicStatus("fail");
      setErrorMsg("Your browser does not support camera/microphone access.");
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: true,
        audio: true,
      });
      streamRef.current = stream;
      setCamStatus(stream.getVideoTracks().length > 0 ? "pass" : "fail");
      setMicStatus(stream.getAudioTracks().length > 0 ? "pass" : "fail");
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
      }
    } catch (err) {
      setCamStatus("fail");
      setMicStatus("fail");
      setErrorMsg(
        err instanceof Error
          ? err.message
          : "Permission denied. Allow camera and microphone access in your browser."
      );
    }
  };

  const runNetworkCheck = async () => {
    setNetStatus("checking");
    setLatencyMs(null);
    const start = performance.now();
    try {
      await getHealth();
      setLatencyMs(Math.round(performance.now() - start));
      setNetStatus("pass");
    } catch {
      setNetStatus("fail");
    }
  };

  const statusBadge = (status: CheckStatus, okLabel: string, failLabel: string) => {
    if (status === "pass") {
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-[#ecfdf5] px-2.5 py-0.5 text-[11px] font-medium text-[#047857]">
          <CheckIcon className="h-3 w-3" />
          {okLabel}
        </span>
      );
    }
    if (status === "fail") {
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-[#fdf2f0] px-2.5 py-0.5 text-[11px] font-medium text-[#b42318]">
          <AlertDotIcon className="h-3 w-3" />
          {failLabel}
        </span>
      );
    }
    if (status === "checking") {
      return (
        <span className="rounded-full bg-stone-soft px-2.5 py-0.5 text-[11px] font-medium text-ink-secondary">
          Checking...
        </span>
      );
    }
    return (
      <span className="rounded-full border border-line bg-canvas px-2.5 py-0.5 text-[11px] font-medium text-ink-muted">
        Not tested
      </span>
    );
  };

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Pre-Interview Check"
        title="Device & Network Check"
        description="Verify your camera, microphone, and connection to the CrackLyra API before joining a live human interview. No media is recorded or uploaded."
        actions={
          <>
            <button
              type="button"
              onClick={() => void runMediaCheck()}
              className="h-9.5 rounded-lg bg-ink px-4 text-[13px] font-medium text-white hover:bg-[#1e242c] cursor-pointer"
            >
              Test camera & mic
            </button>
            <button
              type="button"
              onClick={() => void runNetworkCheck()}
              className="h-9.5 rounded-lg border border-line-strong bg-card px-4 text-[13px] font-medium text-ink hover:bg-stone-soft cursor-pointer"
            >
              Test API latency
            </button>
          </>
        }
      />

      {errorMsg ? (
        <div className="rounded-xl border border-[#e7c5bd] bg-[#fdf5f3] px-4 py-3 text-[13px] text-[#912018]">
          {errorMsg}
        </div>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-12">
        <div className="overflow-hidden rounded-xl border border-line bg-card lg:col-span-7">
          <div className="flex items-center justify-between border-b border-line px-5 py-3.5">
            <span className="text-[13px] font-semibold text-ink">Camera preview</span>
            {camStatus === "pass" ? (
              <button
                type="button"
                onClick={stopTracks}
                className="text-[12px] font-medium text-ink-muted hover:text-ink cursor-pointer"
              >
                Stop preview
              </button>
            ) : null}
          </div>
          <div className="flex aspect-video items-center justify-center bg-[#101418]">
            <video
              ref={videoRef}
              autoPlay
              muted
              playsInline
              className={`h-full w-full object-cover ${camStatus === "pass" ? "block" : "hidden"}`}
            />
            {camStatus !== "pass" ? (
              <p className="px-6 text-center text-[13px] text-[#a1a8b3]">
                Click “Test camera & mic” to preview your device locally in the browser.
              </p>
            ) : null}
          </div>
        </div>

        <div className="space-y-3 lg:col-span-5">
          <div className="flex items-center justify-between rounded-xl border border-line bg-card p-5">
            <div>
              <p className="text-[14px] font-semibold text-ink">Camera</p>
              <p className="mt-0.5 text-[12px] text-ink-muted">Browser video permission</p>
            </div>
            {statusBadge(camStatus, "Ready", "Blocked")}
          </div>

          <div className="flex items-center justify-between rounded-xl border border-line bg-card p-5">
            <div>
              <p className="text-[14px] font-semibold text-ink">Microphone</p>
              <p className="mt-0.5 text-[12px] text-ink-muted">Browser audio permission</p>
            </div>
            {statusBadge(micStatus, "Ready", "Blocked")}
          </div>

          <div className="flex items-center justify-between rounded-xl border border-line bg-card p-5">
            <div>
              <p className="text-[14px] font-semibold text-ink">API reachability</p>
              <p className="mt-0.5 text-[12px] text-ink-muted">
                {latencyMs !== null ? `Round-trip: ${latencyMs} ms` : "GET /healthz ping"}
              </p>
            </div>
            {statusBadge(netStatus, "Connected", "Offline")}
          </div>
        </div>
      </div>
    </div>
  );
}
