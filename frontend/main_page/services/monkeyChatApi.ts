import { apiFetch } from "@/services/apiClient";

export interface MonkeyChatMessage {
  role: "user" | "assistant";
  content: string;
}

export interface MonkeyChatResponse {
  answer: string;
  in_scope: boolean;
}

export async function sendMonkeyChatMessage(payload: {
  message: string;
  locale: "zh" | "en";
  history: MonkeyChatMessage[];
}): Promise<MonkeyChatResponse> {
  const res = await apiFetch("/api/monkey-chat", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });

  const json = await res.json().catch(() => ({}));
  const answer = json?.data?.answer;
  if (!res.ok || typeof answer !== "string") {
    throw new Error(json?.message || "monkey_chat_failed");
  }

  return {
    answer,
    in_scope: Boolean(json?.data?.in_scope),
  };
}
