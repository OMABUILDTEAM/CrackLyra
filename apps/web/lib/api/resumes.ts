import { apiRequest, apiRequestBlob } from "@/lib/api/client";
import type {
  ExportResponse,
  ResumeDetail,
  ResumeSummary,
  ResumeUpdateRequest,
  ScanRequest,
  ScanResponse,
  ScratchResumeRequest,
} from "@/lib/api/types";

export function listResumes(token: string): Promise<ResumeSummary[]> {
  return apiRequest<ResumeSummary[]>("/api/v1/resumes", { token });
}

export function getResume(token: string, resumeId: string): Promise<ResumeDetail> {
  return apiRequest<ResumeDetail>(`/api/v1/resumes/${encodeURIComponent(resumeId)}`, {
    token,
  });
}

export function uploadResume(token: string, file: File): Promise<ResumeDetail> {
  const formData = new FormData();
  formData.append("file", file);
  return apiRequest<ResumeDetail>("/api/v1/resumes", {
    method: "POST",
    token,
    body: formData,
    timeoutMs: 45_000,
  });
}

export function createScratchResume(
  token: string,
  payload: ScratchResumeRequest
): Promise<ResumeDetail> {
  return apiRequest<ResumeDetail>("/api/v1/resumes/scratch", {
    method: "POST",
    token,
    body: payload,
  });
}

export function updateResume(
  token: string,
  resumeId: string,
  payload: ResumeUpdateRequest
): Promise<ResumeDetail> {
  return apiRequest<ResumeDetail>(`/api/v1/resumes/${encodeURIComponent(resumeId)}`, {
    method: "PATCH",
    token,
    body: payload,
  });
}

export function scanResume(
  token: string,
  resumeId: string,
  payload: ScanRequest
): Promise<ScanResponse> {
  return apiRequest<ScanResponse>(
    `/api/v1/resumes/${encodeURIComponent(resumeId)}/scan`,
    {
      method: "POST",
      token,
      body: payload,
    }
  );
}

export function getLatestScan(token: string, resumeId: string): Promise<ScanResponse> {
  return apiRequest<ScanResponse>(
    `/api/v1/resumes/${encodeURIComponent(resumeId)}/scans/latest`,
    { token }
  );
}

export function exportResume(token: string, resumeId: string): Promise<ExportResponse> {
  return apiRequest<ExportResponse>(
    `/api/v1/resumes/${encodeURIComponent(resumeId)}/export`,
    {
      method: "POST",
      token,
      timeoutMs: 45_000,
    }
  );
}

export async function downloadExportFile(
  token: string,
  resumeId: string,
  exportId: string,
  downloadUrl?: string | null
): Promise<void> {
  if (downloadUrl && /^https?:\/\//i.test(downloadUrl)) {
    window.open(downloadUrl, "_blank", "noopener,noreferrer");
    return;
  }

  const target =
    downloadUrl && downloadUrl.startsWith("/api/")
      ? downloadUrl
      : `/api/v1/resumes/${encodeURIComponent(resumeId)}/exports/${encodeURIComponent(exportId)}/download`;

  const { blob, filename } = await apiRequestBlob(target, { token });
  const objectUrl = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = objectUrl;
  anchor.download = filename || `cracklyra-resume-${resumeId}.pdf`;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
}
