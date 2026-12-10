import { privateVault, type PasswordEnvelope, type Sealed, type VaultEnvelope } from "./privateVault";
import type { PrivateDetails } from "./privateConversion";
import { matchesVault, type VaultCredential } from "./rememberedVault";

const encoder = new TextEncoder();
const decoder = new TextDecoder();
const cipher = "AES-GCM";
export const minVaultPassphraseLength = 10;

function base64(bytes: Uint8Array) {
  let binary = "";
  for (let i = 0; i < bytes.length; i += 16_384) binary += String.fromCharCode(...bytes.subarray(i, i + 16_384));
  return btoa(binary);
}

function bytes(value: string) {
  return Uint8Array.from(atob(value), (character) => character.charCodeAt(0));
}

function algorithm(context: string, iv: Uint8Array<ArrayBuffer>) {
  // This is part of the vault format. Changing it would make existing files unreadable.
  return { name: cipher, iv, additionalData: encoder.encode(`DocConvert vault v1|${context}`), tagLength: 128 };
}

export async function seal(key: CryptoKey, content: BufferSource, context: string): Promise<Sealed> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const encrypted = await crypto.subtle.encrypt(algorithm(context, iv), key, content);
  return { iv: base64(iv), data: base64(new Uint8Array(encrypted)) };
}

export async function unseal(key: CryptoKey, box: Sealed, context: string) {
  return crypto.subtle.decrypt(algorithm(context, bytes(box.iv)), key, bytes(box.data));
}

export const sealDetails = (key: CryptoKey, value: unknown, context: string) => seal(key, encoder.encode(JSON.stringify(value)), context);
export const unsealDetails = async (key: CryptoKey, value: Sealed, context: string): Promise<unknown> =>
  JSON.parse(decoder.decode(await unseal(key, value, context)));

function importKey(raw: BufferSource) {
  return crypto.subtle.importKey("raw", raw, cipher, false, ["encrypt", "decrypt"]);
}

async function passwordKey(passphrase: string, salt: Uint8Array<ArrayBuffer>) {
  const material = await crypto.subtle.importKey("raw", encoder.encode(passphrase), "PBKDF2", false, ["deriveKey"]);
  return crypto.subtle.deriveKey({ name: "PBKDF2", salt, iterations: 600_000, hash: "SHA-256" }, material,
    { name: cipher, length: 256 }, false, ["encrypt", "decrypt"]);
}

export function passphraseError(passphrase: string) {
  if (Array.from(passphrase.trim()).length < minVaultPassphraseLength) return `Use a vault passphrase of at least ${minVaultPassphraseLength} characters. A few unrelated words work well.`;
  if (encoder.encode(passphrase).length > 256) return "Use a passphrase no longer than 256 UTF-8 bytes.";
  return "";
}

async function wrapPassword(raw: BufferSource, passphrase: string, account: string): Promise<PasswordEnvelope> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  return { ...await seal(await passwordKey(passphrase, salt), raw, `${account}|password`), salt: base64(salt) };
}

export async function createVault(passphrase: string, account: string) {
  const raw = crypto.getRandomValues(new Uint8Array(32));
  const recoveryRaw = crypto.getRandomValues(new Uint8Array(32));
  try {
    const [key, password, recovery] = await Promise.all([
      importKey(raw), wrapPassword(raw, passphrase, account),
      importKey(recoveryRaw).then((wrappingKey) => seal(wrappingKey, raw, `${account}|recovery`)),
    ]);
    const envelope: VaultEnvelope = { version: 1, password, recovery };
    const recoveryCode = base64(recoveryRaw).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
    return { key, envelope, recoveryCode };
  } finally {
    raw.fill(0);
    recoveryRaw.fill(0);
  }
}

export async function unlockVault(box: PasswordEnvelope, passphrase: string, account: string) {
  const raw = new Uint8Array(await unseal(await passwordKey(passphrase, bytes(box.salt)), box, `${account}|password`));
  try { return await importKey(raw); } finally { raw.fill(0); }
}

export async function changeVaultPassphrase(box: PasswordEnvelope, current: string, next: string, account: string) {
  const raw = new Uint8Array(await unseal(await passwordKey(current, bytes(box.salt)), box, `${account}|password`));
  try {
    const [key, password] = await Promise.all([importKey(raw), wrapPassword(raw, next, account)]);
    return { key, password };
  } finally { raw.fill(0); }
}

export async function recoverVault(box: Sealed, code: string, passphrase: string, account: string) {
  const trimmed = code.trim();
  if (!/^[a-z0-9_-]{43}$/i.test(trimmed)) throw new Error("Enter your 43-character recovery key.");
  const recoveryRaw = bytes(trimmed.replace(/-/g, "+").replace(/_/g, "/") + "=");
  try {
    const raw = new Uint8Array(await unseal(await importKey(recoveryRaw), box, `${account}|recovery`));
    try {
      const [key, password] = await Promise.all([importKey(raw), wrapPassword(raw, passphrase, account)]);
      return { key, password };
    } finally { raw.fill(0); }
  } finally { recoveryRaw.fill(0); }
}

export const newVaultFileId = () => Array.from(crypto.getRandomValues(new Uint8Array(16)), (byte) => byte.toString(16).padStart(2, "0")).join("");

export async function saveVaultResult(account: string, key: CryptoKey, id: string, details: PrivateDetails, file: Blob, verify: boolean, credential: VaultCredential) {
  const token = localStorage.getItem("token");
  const state = await privateVault.state();
  if (!matchesVault(credential, state.vault)) {
    throw new Error("Your vault changed. Open History to unlock it again.");
  }
  if (file.size > state.limits.fileBytes) throw new Error(`This result exceeds the ${state.limits.fileBytes / (1024 * 1024)} MB encrypted history file limit.`);
  const content = await file.arrayBuffer();
  const [sealedDetails, sealedFile] = await Promise.all([
    sealDetails(key, details, `${account}|${id}|details`),
    seal(key, content, `${account}|${id}|file`),
  ]);
  if (!token || localStorage.getItem("token") !== token) throw new Error("Your session changed. Sign in and try again.");
  await privateVault.putFile(id, sealedDetails, sealedFile, credential.salt);
  if (verify) {
    const readback = new Uint8Array(await unseal(key, await privateVault.file(id), `${account}|${id}|file`));
    const original = new Uint8Array(content);
    if (readback.length !== original.length || !readback.every((byte, index) => byte === original[index])) {
      throw new Error("The encrypted copy could not be verified. Your older file was kept.");
    }
  }
}
