// Shared (client + server) rules for certificate template files — one place so the modal, the editor and the API agree.
export const CERT_MAX_BYTES = 4 * 1024 * 1024;               // the limit the editor's Upload button has always had
export const CERT_ACCEPT = 'application/pdf,image/png,image/jpeg,.pdf,.png,.jpg,.jpeg';
export const CERT_TYPES = ['application/pdf', 'image/png', 'image/jpeg'] as const;
export const CERT_HELP = "Upload a PDF (first page is used) or PNG/JPG, up to 4 MB. You'll place merge fields next.";

export const fmtBytes = (n: number) => (n >= 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);

/** Client-side check on a chosen file; returns an error message or null. (The server re-checks the real file signature.) */
export function validateCertFile(f: { name: string; type: string; size: number } | null | undefined): string | null {
  if (!f) return 'Choose a PDF, PNG or JPG file.';
  const ext = f.name.toLowerCase().split('.').pop() ?? '';
  const typeOk = (CERT_TYPES as readonly string[]).includes(f.type) || (f.type === '' && ['pdf', 'png', 'jpg', 'jpeg'].includes(ext));
  if (!typeOk || !['pdf', 'png', 'jpg', 'jpeg'].includes(ext)) return 'That file type is not supported. Upload a PDF, PNG or JPG.';
  if (f.size === 0) return 'That file is empty.';
  if (f.size > CERT_MAX_BYTES) return `That file is ${fmtBytes(f.size)}. The limit is ${fmtBytes(CERT_MAX_BYTES)}. Use a smaller file.`;
  return null;
}
