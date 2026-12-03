import { describe, expect, it } from 'vitest';
import { CreateUserSchema, ImportPasswordSchema, firstInvalid, validateNewUser, type NewUserForm } from '@/lib/users/validation';

const ok: NewUserForm = { email: 'jane.doe@dealer.in', full_name: 'Jane Doe', job_title: '', unit_code: 'DL-S', roles: 'sales_consultant', manager_email: '', password: '' };

describe('Add user validation', () => {
  it('accepts a complete form', () => { expect(validateNewUser(ok)).toEqual({}); });
  it('requires email, full name, unit and role', () => {
    const e = validateNewUser({ ...ok, email: '', full_name: '', unit_code: '', roles: '' });
    expect(e.email).toBe('Email is required.'); expect(e.full_name).toBe('Full name is required.');
    expect(e.unit_code).toBe('Choose a unit.'); expect(e.roles).toBe('Choose a role.');
  });
  it('validates formats', () => {
    expect(validateNewUser({ ...ok, email: 'jane@' }).email).toMatch(/valid email/);
    expect(validateNewUser({ ...ok, full_name: 'J' }).full_name).toMatch(/at least 2/);
    expect(validateNewUser({ ...ok, manager_email: 'not-an-email' }).manager_email).toMatch(/valid email/);
    expect(validateNewUser({ ...ok, password: 'short' }).password).toMatch(/at least 10/);
  });
  it('optional fields can stay empty', () => { expect(validateNewUser({ ...ok, job_title: '', manager_email: '', password: '' })).toEqual({}); });
  it('flags duplicates, self-management and unknown managers', () => {
    const ctx = { existingEmails: ['jane.doe@dealer.in', 'rohit@elevatelms.com'] };
    expect(validateNewUser(ok, ctx).email).toBe('A user with this email already exists.');
    expect(validateNewUser({ ...ok, email: 'new@dealer.in', manager_email: 'new@dealer.in' }, ctx).manager_email).toMatch(/own manager/);
    expect(validateNewUser({ ...ok, email: 'new@dealer.in', manager_email: 'ghost@dealer.in' }, ctx).manager_email).toMatch(/No user/);
    expect(validateNewUser({ ...ok, email: 'new@dealer.in', manager_email: 'Rohit@elevatelms.com' }, ctx)).toEqual({});
  });
  it('focuses the first invalid field in form order', () => { expect(firstInvalid({ roles: 'x', email: 'y' })).toBe('email'); });
  it('the API uses the same schema (server-side)', () => {
    expect(CreateUserSchema.safeParse({ action: 'create', ...ok }).success).toBe(true);
    expect(CreateUserSchema.safeParse({ action: 'create', ...ok, unit_code: '' }).success).toBe(false);
  });
});

describe('Bulk import: optional temporary password', () => {
  it('blank means "send invitations instead"', () => { expect(ImportPasswordSchema.safeParse('').success).toBe(true); expect(ImportPasswordSchema.parse('')).toBeUndefined(); expect(ImportPasswordSchema.parse(undefined)).toBeUndefined(); });
  it('accepts a password of 10 to 72 characters', () => { expect(ImportPasswordSchema.parse('Abcdefghij')).toBe('Abcdefghij'); expect(ImportPasswordSchema.safeParse('x'.repeat(72)).success).toBe(true); });
  it('rejects short and over-long passwords with a clear message', () => {
    const short = ImportPasswordSchema.safeParse('short'); expect(short.success).toBe(false); if (!short.success) expect(short.error.issues[0]!.message).toBe('Password must be at least 10 characters.');
    expect(ImportPasswordSchema.safeParse('x'.repeat(73)).success).toBe(false);
  });
});

