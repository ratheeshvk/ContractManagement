import type { AccessRole } from '../../type';

export const ALLOWED_EXTENSIONS = ['.pdf', '.doc', '.docx'];
export const MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB
export const DOCUMENT_ACCEPT =
  '.pdf,.doc,.docx,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document';

export const ACCESS_LABELS: Record<AccessRole, string> = {
  ALL: 'All',
  LEGAL: 'Legal only',
  FINANCE: 'Finance only',
};

export function hasAllowedExtension(fileName: string): boolean {
  const lower = fileName.toLowerCase();
  return ALLOWED_EXTENSIONS.some((ext) => lower.endsWith(ext));
}

/** The reason a file can't be uploaded, or null when it can. Mirrors the server's checks. */
export function documentFileError(file: File): string | null {
  if (!hasAllowedExtension(file.name)) return 'Only PDF, DOC and DOCX files can be uploaded';
  if (file.size === 0) return 'The file is empty';
  if (file.size > MAX_FILE_SIZE_BYTES) return 'The file is larger than 10 MB';
  return null;
}
