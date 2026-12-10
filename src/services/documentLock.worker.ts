import { isPdf, lockPasswordError, maxLockBytes, type LockReply, type LockRequest } from "./documentLock";

async function lockPdf(file: File, password: string) {
  const [{ default: createQpdf }, { default: wasmUrl }] = await Promise.all([
    import("@neslinesli93/qpdf-wasm"),
    import("@neslinesli93/qpdf-wasm/dist/qpdf.wasm?url"),
  ]);
  const qpdf = await createQpdf({ locateFile: () => new URL(wasmUrl, self.location.href).href });
  qpdf.FS.mkdir("/source");
  qpdf.FS.mount(qpdf.WORKERFS, { blobs: [{ name: "input.pdf", data: file }] }, "/source");
  const ownerPassword = Array.from(crypto.getRandomValues(new Uint8Array(24)), (value) => value.toString(16).padStart(2, "0")).join("");
  const exit = qpdf.callMain([
    "/source/input.pdf", "--encrypt", "--user-password=" + password, "--owner-password=" + ownerPassword,
    "--bits=256", "--", "/locked.pdf",
  ]);
  // qpdf returns 3 for a completed job with warnings.
  if (exit !== 0 && exit !== 3) throw new Error("This PDF could not be protected. Check that it opens and is already unlocked.");
  const bytes = new Uint8Array(qpdf.FS.readFile("/locked.pdf"));
  if (!bytes.length) throw new Error("This PDF could not be protected.");
  return new Blob([bytes], { type: "application/pdf" });
}

async function lockArchive(file: File, password: string) {
  const { BlobReader, BlobWriter, ZipWriter } = await import("@zip.js/zip.js");
  const zip = new ZipWriter(new BlobWriter("application/zip"));
  const entryName = file.name.split(/[\\/]/).pop()?.replace(/[:\x00-\x1f]/g, "_") || "document";
  await zip.add(entryName === "." || entryName === ".." ? "document" : entryName, new BlobReader(file), {
    password, encryptionStrength: 3, level: 0, useWebWorkers: false,
  });
  return zip.close();
}

self.onmessage = async ({ data }: MessageEvent<LockRequest>) => {
  let reply: LockReply;
  try {
    const { file, password } = data;
    if (!file.size || file.size > maxLockBytes) throw new Error("Choose a file between 1 byte and 25 MB.");
    const passwordError = lockPasswordError(password);
    if (passwordError) throw new Error(passwordError);
    try {
      reply = isPdf(file)
        ? { file: await lockPdf(file, password), name: file.name.slice(0, -4) + "-locked.pdf" }
        : { file: await lockArchive(file, password), name: file.name + "-locked.zip" };
    } catch {
      reply = { error: isPdf(file)
        ? "Could not lock this PDF. Check that it opens without a password, then try again."
        : "Could not create a protected ZIP. Try the file again." };
    }
  } catch (error) {
    reply = { error: error instanceof Error ? error.message : "Could not lock this file." };
  }
  self.postMessage(reply);
};
