export interface ConversionHistory {
  _id: string;
  fileName: string;
  fromFormat: string;
  toFormat: string;
  downloadUrl: string;
  createdAt: string;
  convertedAt?: string;
  size: number;
  formattingFallback?: boolean;
  pageImages?: boolean;
  recognizedScans?: boolean;
  status: "completed" | "processing" | "failed";
}

export interface User {
  name: string;
  email: string;
  avatar: string;
  plan: "free" | "pro" | "enterprise";
  conversionsThisMonth: number;
  totalConversions: number;
  joinDate: string;
}
