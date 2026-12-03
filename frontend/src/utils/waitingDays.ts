const DAY_IN_MS = 24 * 60 * 60 * 1000;

export function daysWaiting(createdAt: string): number {
  const createdAtMs = new Date(createdAt).getTime();
  if (!Number.isFinite(createdAtMs)) {
    throw new Error('The approvals queue returned an invalid creation date.');
  }
  return Math.max(0, Math.floor((Date.now() - createdAtMs) / DAY_IN_MS));
}

/** 3–6 days is amber, 7 or more is red (UX design section 5). */
export function waitingClass(days: number): string | undefined {
  if (days >= 7) return 'waiting-red';
  if (days >= 3) return 'waiting-amber';
  return undefined;
}
