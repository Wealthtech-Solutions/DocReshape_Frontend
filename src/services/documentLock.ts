export const maxLockBytes = 25 * 1024 * 1024;

export const isPdf = (file: File) => /\.pdf$/i.test(file.name);

export function lockPasswordError(password: string) {
  if (Array.from(password.trim()).length < 8) return "Use at least 8 characters, excluding spaces at the ends.";
  if (new TextEncoder().encode(password).length > 64) return "Use a shorter password. The limit is 64 UTF-8 bytes.";
  if (/[\u0000-\u001f\u007f]/.test(password)) return "Use a password without control characters.";
  return "";
}

export interface LockRequest {
  file: File;
  password: string;
}

export type LockReply = { file: Blob; name: string } | { error: string };
