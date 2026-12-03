import { z } from 'zod';

export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const optionalEmail = (label: string) => z.string().trim().max(254, `${label} is too long.`).optional().refine((v) => !v || EMAIL_RE.test(v), `${label} must be a valid email address.`);

/** Shared by the Add user form (client) and POST /api/admin/users (server): required fields and formats. */
export const CreateUserSchema = z.object({
  action: z.literal('create'),
  email: z.string().trim().min(1, 'Email is required.').max(254, 'Email is too long.').regex(EMAIL_RE, 'Enter a valid email address, like name@company.com.'),
  full_name: z.string().trim().min(1, 'Full name is required.').min(2, 'Full name must be at least 2 characters.').max(100, 'Full name must be 100 characters or fewer.'),
  job_title: z.string().trim().max(100, 'Job title must be 100 characters or fewer.').optional(),
  unit_code: z.string().trim().min(1, 'Choose a unit.'),
  roles: z.string().trim().min(1, 'Choose a role.'),
  manager_email: optionalEmail('Manager email'),
  second_manager_email: optionalEmail('Second manager email'),
  // an empty password means "send an invitation email instead"
  password: z.preprocess((v) => (v === '' ? undefined : v), z.string().min(10, 'Password must be at least 10 characters.').max(72, 'Password must be 72 characters or fewer.').optional()),
});

export type NewUserForm = { email: string; full_name: string; job_title: string; unit_code: string; roles: string; manager_email: string; password: string };
export type NewUserErrors = Partial<Record<keyof NewUserForm, string>>;
export const NEW_USER_FIELD_ORDER: (keyof NewUserForm)[] = ['email', 'full_name', 'job_title', 'unit_code', 'roles', 'manager_email', 'password'];

/** Client-side validation: the shared schema plus checks that need the existing user list. */
export function validateNewUser(f: NewUserForm, ctx: { existingEmails?: string[] } = {}): NewUserErrors {
  const errors: NewUserErrors = {};
  const parsed = CreateUserSchema.safeParse({ action: 'create', ...f, password: f.password || undefined });
  if (!parsed.success) for (const i of parsed.error.issues) { const k = i.path[0] as keyof NewUserForm; if (k && !errors[k]) errors[k] = i.message; }
  const email = f.email.trim().toLowerCase(); const mgr = f.manager_email.trim().toLowerCase();
  const known = new Set((ctx.existingEmails ?? []).map((e) => e.toLowerCase()));
  if (!errors.email && known.has(email)) errors.email = 'A user with this email already exists.';
  if (!errors.manager_email && mgr) {
    if (mgr === email) errors.manager_email = 'A person cannot be their own manager.';
    else if (ctx.existingEmails && !known.has(mgr)) errors.manager_email = 'No user with this email. Add the manager first, or leave this blank.';
  }
  return errors;
}
export const firstInvalid = (e: NewUserErrors) => NEW_USER_FIELD_ORDER.find((k) => e[k]);

/** Bulk import: an optional shared temporary password for the NEW users it creates (blank = send invitation emails instead). */
export const ImportPasswordSchema = z.preprocess((v) => (v === '' || v === null ? undefined : v),
  z.string().min(10, 'Password must be at least 10 characters.').max(72, 'Password must be 72 characters or fewer.').optional());
