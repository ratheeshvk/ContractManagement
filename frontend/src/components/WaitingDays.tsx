import { waitingClass } from '../utils/waitingDays';

export function WaitingDays({ days }: { days: number | null | undefined }) {
  if (days === null || days === undefined) return <span className="muted">—</span>;
  return <span className={['num', waitingClass(days)].filter(Boolean).join(' ')}>{days} d</span>;
}
