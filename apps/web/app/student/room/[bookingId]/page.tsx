"use client";

import { Suspense } from "react";
import { useParams } from "next/navigation";
import { InterviewRoomView } from "@/components/interview/InterviewRoomView";
import { LoadingPanel } from "@/components/portal/FeedbackStates";

function StudentRoomContent() {
  const params = useParams<{ bookingId: string }>();
  const bookingId = typeof params?.bookingId === "string" ? params.bookingId : "";
  if (!bookingId) return null;
  return (
    <InterviewRoomView
      bookingId={bookingId}
      backHref="/student/interviews"
      backLabel="Back to interviews"
    />
  );
}

export default function StudentRoomPage() {
  return (
    <Suspense fallback={<LoadingPanel label="Loading interview room" />}>
      <StudentRoomContent />
    </Suspense>
  );
}
