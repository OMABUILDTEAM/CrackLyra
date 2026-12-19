"use client";

import { Suspense } from "react";
import { useParams } from "next/navigation";
import { LoadingPanel } from "@/components/portal/FeedbackStates";
import { ResumeWorkspace } from "@/components/student/ResumeWorkspace";

function ResumeDetailContent() {
  const params = useParams<{ id: string }>();
  const resumeId = typeof params?.id === "string" ? params.id : "";

  if (!resumeId) {
    return null;
  }

  return <ResumeWorkspace resumeId={resumeId} initialTab="editor" />;
}

export default function StudentResumeDetailPage() {
  return (
    <Suspense fallback={<LoadingPanel label="Loading resume workspace" />}>
      <ResumeDetailContent />
    </Suspense>
  );
}
