import axios from "axios";
import type { ConversionHistory } from "../types";
import { apiOrigin } from "./apiOrigin";

export const ConvertService = axios.create({
  baseURL: apiOrigin + "/duc/conversion",
});

ConvertService.interceptors.request.use((config) => {
  const token = localStorage.getItem("token");
  if (token) config.headers.Authorization = "Bearer " + token;
  return config;
});

export const historyQueryKey = (userId: string) => ["conversion-history", userId] as const;

export type ConversionResult = { conversion: ConversionHistory; file: Blob; name: string; historySaved?: boolean; historyError?: string };

export function downloadBlob(data: Blob, fileName: string) {
  const url = URL.createObjectURL(data);
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

interface HistoryPage {
  items: ConversionHistory[];
  nextCursor: string | null;
}

function errorMessage(error: unknown, fallback: string) {
  return axios.isAxiosError(error) && typeof error.response?.data?.error === "string"
    ? error.response.data.error
    : fallback;
}

export const ConversionService = {
  async getUserConversions(options: { cursor?: string; search: string; format: string; signal: AbortSignal }) {
    try {
      const { data } = await ConvertService.get<HistoryPage | ConversionHistory[]>("/history", {
        params: { limit: 20, cursor: options.cursor, search: options.search || undefined, format: options.format || undefined },
        signal: options.signal,
      });
      return Array.isArray(data) ? { items: data, nextCursor: null } : data;
    } catch (error) {
      if (axios.isCancel(error)) throw error;
      throw new Error(errorMessage(error, "Failed to load conversion history."));
    }
  },

  async getConvertedFile(id: string) {
    const { data } = await ConvertService.get<Blob>("/download/id/" + encodeURIComponent(id), {
      responseType: "blob",
    });
    return data;
  },

  async downloadConvertedFile(id: string, fileName: string) {
    downloadBlob(await this.getConvertedFile(id), fileName);
  },

  async deleteConversion(id: string) {
    try {
      await ConvertService.delete("/delete/" + encodeURIComponent(id));
    } catch (error) {
      throw new Error(errorMessage(error, "Failed to delete the conversion."));
    }
  },
};
