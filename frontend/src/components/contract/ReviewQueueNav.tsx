import { useState } from 'react';
import { Link } from 'react-router-dom';
import { usePendingApprovals } from '../../hooks/usePendingApprovals';
import type { PendingApproval } from '../../type';

export interface ReviewQueueNavProps {
  contractId: string;
  /** Opened from the queue (My approvals, Review next or these arrows): show the bar even if it already left. */
  fromQueue: boolean;
}

/** One entry per contract, oldest first, the same order as My approvals. */
function queueOf(pending: PendingApproval[]): PendingApproval[] {
  const seen = new Set<string>();
  return [...pending]
    .sort((a, b) => a.created_at.localeCompare(b.created_at))
    .filter((item) => {
      if (seen.has(item.contract_id)) return false;
      seen.add(item.contract_id);
      return true;
    });
}

function QueueLink({ item, direction }: { item: PendingApproval | undefined; direction: 'previous' | 'next' }) {
  const label = direction === 'previous' ? '‹ Previous' : 'Next ›';
  if (!item) {
    return <button type="button" className="btn btn-secondary" disabled>{label}</button>;
  }
  return (
    <Link
      to={`/contracts/${item.contract_id}`}
      state={{ from: '/approvals' }}
      className="btn btn-secondary"
      aria-label={`${direction === 'previous' ? 'Previous' : 'Next'} in queue: ${item.contract_number}`}
      title={`${item.contract_number} · ${item.title}`}
    >
      {label}
    </Link>
  );
}

/** Steps a reviewer through every contract waiting for them without going back to the list. */
export function ReviewQueueNav({ contractId, fromQueue }: ReviewQueueNavProps) {
  const { pending } = usePendingApprovals();
  // Once shown for this contract, the bar stays after a decision takes it out of the queue.
  const [shownFor, setShownFor] = useState<string | null>(null);

  const queue = pending ? queueOf(pending) : [];
  const index = queue.findIndex((item) => item.contract_id === contractId);
  const inQueue = index !== -1;
  if (inQueue && shownFor !== contractId) setShownFor(contractId);

  if (!pending || (!inQueue && !fromQueue && shownFor !== contractId)) return null;

  const previous = inQueue ? queue[index - 1] : undefined;
  const next = inQueue ? queue[index + 1] : queue[0];
  const position = inQueue
    ? `${index + 1} of ${queue.length} in your queue`
    : queue.length > 0
      ? `Done here · ${queue.length} left in your queue`
      : 'You’re all caught up';

  return (
    <nav className="review-queue card" aria-label="Review queue">
      <Link to="/approvals" className="btn btn-ghost">My approvals</Link>
      <span className="spacer" />
      <div className="review-queue-steps">
        <QueueLink item={previous} direction="previous" />
        <span className="review-queue-position" role="status">{position}</span>
        <QueueLink item={next} direction="next" />
      </div>
    </nav>
  );
}
