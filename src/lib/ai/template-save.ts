import { HttpError } from '../session';

/** A database error from saving a template, as a plain message for the admin. Anything unexpected is logged and not shown. */
export function saveError(error: { code?: string; message?: string }): HttpError {
  if (error.code === '23505') return new HttpError(409, 'You already have a template with that name. Choose a different name.');
  if (error.code === '23514') return new HttpError(400, /at most 30/.test(error.message ?? '') ? 'You can have at most 30 templates. Delete one first.' : 'The template is not valid. Check the name, the scenes and the text lengths.');
  if (error.code === '42501') return new HttpError(403, 'You do not have permission to change templates.');
  if (error.code === '42P01' || error.code === 'PGRST205') return new HttpError(503, 'Templates are not set up on this server yet.');
  console.error('[ai] could not save the template:', error.message);
  return new HttpError(500, 'The template could not be saved. Please try again.');
}
