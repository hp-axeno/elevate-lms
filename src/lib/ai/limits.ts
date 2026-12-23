// Upload limits, kept in a tiny file with no dependencies so the browser form can use them too.
export const MAX_BYTES = 25 * 1024 * 1024; // per file
export const ACCEPTED = ['.pdf', '.docx', '.pptx', '.txt', '.md'];
export const MAX_FILES = 5;
export const MAX_TOTAL_BYTES = 40 * 1024 * 1024;
