import type { ApprovalStep, ContractStatus, Tracker } from '../../type';
import { ApprovalStepper } from './ApprovalStepper';
import { StepTable } from './StepTable';

function byRoundNewestFirst(history: ApprovalStep[]): [number, ApprovalStep[]][] {
  const rounds = new Map<number, ApprovalStep[]>();
  for (const step of history) rounds.set(step.round, [...(rounds.get(step.round) ?? []), step]);
  return [...rounds.entries()].sort(([a], [b]) => b - a);
}

export function TrackerTab({ status, tracker }: { status: ContractStatus; tracker: Tracker | null }) {
  const approvals = tracker?.approvals ?? [];
  const history = tracker?.history ?? [];

  return (
    <div className="stack" style={{ gap: 'var(--space-4)' }}>
      <ApprovalStepper status={status} approvals={approvals} />
      {approvals.length === 0 ? (
        <p className="muted">
          {status === 'DRAFT' ? 'Not submitted yet, so there are no approval steps.' : 'No approval steps in this round.'}
        </p>
      ) : (
        <StepTable steps={approvals} label="Approval steps" />
      )}
      {history.length > 0 && (
        <details className="earlier-rounds">
          <summary>Earlier rounds</summary>
          {byRoundNewestFirst(history).map(([round, steps]) => (
            <section key={round} className="stack" aria-label={`Round ${round}`}>
              <h3 className="subtle">Round {round}</h3>
              <StepTable steps={steps} label={`Round ${round} steps`} />
            </section>
          ))}
        </details>
      )}
    </div>
  );
}
