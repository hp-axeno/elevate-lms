import 'server-only';
import { PDFDocument } from 'pdf-lib';
import { HttpError } from '@/lib/session';
import { CERT_MAX_BYTES } from './upload';

/** Validate an uploaded template file by size and real signature (not the client's claimed type) and return its bytes + mime. */
export async function readCertificateFile(file: unknown): Promise<{ bytes: Uint8Array; mime: 'application/pdf' | 'image/png' | 'image/jpeg' }> {
  if (!(file instanceof File)) throw new HttpError(400, 'Choose a file');
  if (file.size > CERT_MAX_BYTES) throw new HttpError(413, 'Files up to 4 MB are supported');
  const bytes = new Uint8Array(await file.arrayBuffer());
  const sig = Buffer.from(bytes.slice(0, 8)).toString('hex');
  const mime = sig.startsWith('25504446') ? 'application/pdf' : sig.startsWith('89504e47') ? 'image/png' : sig.startsWith('ffd8ff') ? 'image/jpeg' : null;
  if (!mime) throw new HttpError(415, 'Upload a PDF, PNG or JPG');
  if (mime === 'application/pdf') { try { const d = await PDFDocument.load(bytes, { ignoreEncryption: true }); if (!d.getPageCount()) throw new Error(); } catch { throw new HttpError(422, 'That PDF could not be read'); } }
  return { bytes, mime };
}
