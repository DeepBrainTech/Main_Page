import { credentialedFetch, getApiUrl, getAuthHeaders } from "@/services/apiClient";
import { LEARNING_BUNDLE_COMMERCE, type LearningCourseKey } from "@/config/learningCommerce";

export interface CourseBundleAccessData {
  bundle_unlocked: boolean;
  access_badge: "pro" | "premium" | "timed" | "full" | "none";
  days_left: number | null;
  expires_at: string | null;
  diamonds: number;
}

export interface LearningStudyTimeData {
  subject_key: string;
  total_seconds: number;
  total_hours: number;
  last_recorded_at: string | null;
}

export type ProCourseStatus = { available: boolean; selected: LearningCourseKey | null };

export async function proCourseRequest(course: LearningCourseKey, method: "GET" | "POST"): Promise<ProCourseStatus> {
  const res = await credentialedFetch(getApiUrl(`/api/user/learning/pro-course/${course}`), {
    method, headers: getAuthHeaders(), cache: "no-store",
  });
  const json = await res.json();
  if (!res.ok || !json.data) throw new Error(json.detail ?? "course_unlock_failed");
  return json.data;
}

export async function unlockCourseWithDiamonds(
  course: LearningCourseKey,
  tier: "three_month" | "lifetime",
  requestId: string,
): Promise<CourseBundleAccessData> {
  const { slug } = LEARNING_BUNDLE_COMMERCE[course];
  const res = await credentialedFetch(getApiUrl(`/api/user/learning/${slug}/unlock-with-diamonds?request_id=${requestId}`), {
    method: "POST",
    headers: getAuthHeaders(),
    body: JSON.stringify({ tier }),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    const d = json?.detail;
    const msg = typeof d === "string" ? d : Array.isArray(d) ? "validation_error" : "course_unlock_failed";
    throw new Error(msg);
  }
  if (!json?.data?.bundle_unlocked) {
    throw new Error("course_unlock_failed");
  }
  return json.data as CourseBundleAccessData;
}

export async function fetchLearningStudyTime(subjectKey: string): Promise<LearningStudyTimeData> {
  const params = new URLSearchParams({
    subject_key: subjectKey,
  });
  const res = await credentialedFetch(getApiUrl(`/api/user/learning/study-time?${params.toString()}`), {
    headers: getAuthHeaders(),
  });
  if (!res.ok) {
    const j = await res.json().catch(() => ({}));
    throw new Error(j?.detail ?? "fetch_learning_study_time_failed");
  }
  const json = await res.json();
  if (!json?.data) {
    throw new Error("fetch_learning_study_time_failed");
  }
  return json.data as LearningStudyTimeData;
}

export async function recordLearningStudyTime(
  subjectKey: string,
  durationSeconds: number,
  keepalive = false,
): Promise<LearningStudyTimeData> {
  const res = await credentialedFetch(getApiUrl("/api/user/learning/study-time/session"), {
    method: "POST",
    keepalive,
    headers: getAuthHeaders(),
    body: JSON.stringify({
      subject_key: subjectKey,
      duration_seconds: durationSeconds,
    }),
  });
  if (!res.ok) {
    const j = await res.json().catch(() => ({}));
    throw new Error(j?.detail ?? "record_learning_study_time_failed");
  }
  const json = await res.json();
  if (!json?.data) {
    throw new Error("record_learning_study_time_failed");
  }
  return json.data as LearningStudyTimeData;
}
