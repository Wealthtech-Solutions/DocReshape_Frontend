import axios from "axios";
import { apiOrigin } from "./apiOrigin";

export type FeedbackType = "complaint" | "suggestion";
export type FeedbackEntry = {
  id: string;
  name: string;
  email: string;
  type: FeedbackType;
  message: string;
  createdAt: string;
};

export async function sendFeedback(type: FeedbackType, message: string) {
  const token = localStorage.getItem("token");
  if (!token) throw new Error("Sign in to send feedback.");
  try {
    await axios.post(apiOrigin + "/ducconverter/support/feedback", { type, message }, {
      headers: { Authorization: `Bearer ${token}` },
      timeout: 15_000,
    });
  } catch (error) {
    if (axios.isAxiosError(error)) {
      const body = error.response?.data;
      throw new Error(body?.error || body?.message || "Couldn’t send your message. Try again.");
    }
    throw error;
  }
}
