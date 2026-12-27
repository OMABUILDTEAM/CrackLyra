"use client";

import { Suspense } from "react";
import { useParams } from "next/navigation";
import { InterviewRoomView } from "@/components/interview/InterviewRoomView";
import { LoadingPanel } from "@/components/portal/FeedbackStates";

function InterviewerRoomContent() {
  const params = useParams<{ bookingId: string }>();
  const bookingId = typeof params?.bookingId === "string" ? params.bookingId : "";
  if (!bookingId) return null;
  return (
    <InterviewRoomView
      bookingId={bookingId}
      backHref="/interviewer"
      backLabel="Back to slots & sessions"
    />
  );
}

export default function InterviewerRoomPage() {
  return (
    <Suspense fallback={<LoadingPanel label="Loading interview room" />}>
      <InterviewerRoomContent />
    </Suspense>
  );
}
