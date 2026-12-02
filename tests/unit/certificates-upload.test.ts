import { describe, expect, it } from 'vitest';
import { CERT_MAX_BYTES, fmtBytes, validateCertFile } from '@/lib/certificates/upload';

describe('certificate template file validation', () => {
  it('requires a file', () => { expect(validateCertFile(null)).toBe('Choose a PDF, PNG or JPG file.'); });
  it('accepts PDF, PNG and JPG up to the limit', () => {
    expect(validateCertFile({ name: 'a.pdf', type: 'application/pdf', size: 1000 })).toBeNull();
    expect(validateCertFile({ name: 'a.PNG', type: 'image/png', size: 1000 })).toBeNull();
    expect(validateCertFile({ name: 'a.jpeg', type: 'image/jpeg', size: CERT_MAX_BYTES })).toBeNull();
    expect(validateCertFile({ name: 'a.pdf', type: '', size: 1000 })).toBeNull();           // some browsers leave type empty
  });
  it('rejects other types, empty and oversized files with a clear message', () => {
    expect(validateCertFile({ name: 'a.gif', type: 'image/gif', size: 10 })).toMatch(/not supported/);
    expect(validateCertFile({ name: 'a.docx', type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', size: 10 })).toMatch(/not supported/);
    expect(validateCertFile({ name: 'a.pdf', type: 'application/pdf', size: 0 })).toMatch(/empty/);
    expect(validateCertFile({ name: 'a.pdf', type: 'application/pdf', size: CERT_MAX_BYTES + 1 })).toMatch(/limit is 4\.0 MB/);
  });
  it('formats sizes', () => { expect(fmtBytes(2048)).toBe('2 KB'); expect(fmtBytes(5 * 1024 * 1024)).toBe('5.0 MB'); });
});
