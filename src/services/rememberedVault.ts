import type { VaultState } from "./privateVault";

export type VaultCredential = { revision: number; salt: string };
export type VaultUnlock = VaultCredential & { key: CryptoKey; remembered?: boolean };
type Vault = NonNullable<VaultState["vault"]>;

export const vaultCredential = (vault: Vault): VaultCredential => ({
  revision: vault.revision, salt: vault.password.salt,
});

export function matchesVault(unlock: VaultCredential, vault: Vault | null | undefined) {
  return Boolean(vault && unlock.revision === vault.revision && unlock.salt === vault.password.salt);
}

const databaseName = "docconvert-private-history";
const storeName = "remembered-vaults";
const forgetting = new Set<string>();

function openStore() {
  return new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(databaseName, 1);
    request.onupgradeneeded = () => { request.result.createObjectStore(storeName); };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function withStore<T>(mode: IDBTransactionMode, run: (store: IDBObjectStore) => IDBRequest<T>) {
  const db = await openStore();
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = db.transaction(storeName, mode);
      const request = run(tx.objectStore(storeName));
      tx.oncomplete = () => resolve(request.result);
      tx.onabort = () => reject(tx.error ?? request.error);
    });
  } finally {
    db.close();
  }
}

function isBrowserVaultKey(key: unknown): key is CryptoKey {
  return key instanceof CryptoKey && !key.extractable && key.algorithm.name === "AES-GCM" &&
    key.usages.includes("decrypt") && key.usages.includes("encrypt");
}

export async function rememberVault(userId: string, unlock: VaultUnlock) {
  if (!isBrowserVaultKey(unlock.key)) throw new Error("This browser couldn’t remember the vault key.");
  const { key, revision, salt } = unlock;
  await withStore("readwrite", (store) => store.put({ key, revision, salt }, userId));
  forgetting.delete(userId);
}

export async function forgetVault(userId: string) {
  forgetting.add(userId);
  await withStore("readwrite", (store) => store.delete(userId));
}

export async function readRememberedVault(userId: string, vault: Vault): Promise<VaultUnlock | undefined> {
  if (forgetting.has(userId)) return undefined;
  const saved = await withStore("readonly", (store) => store.get(userId)) as VaultUnlock | undefined;
  if (forgetting.has(userId) || !saved || !isBrowserVaultKey(saved.key) || !matchesVault(saved, vault)) return undefined;
  return { ...saved, remembered: true };
}
