import type { ApprovalStep, ContractStatus } from '../../type';
import { STEP_LABEL } from '../../utils/format';

type NodeState = 'done' | 'current' | 'rejected' | 'upcoming';

const NODES = ['Draft', 'Procurement', 'Legal & Finance', 'Approved', 'Active'] as const;

const STATUS_INDEX: Record<Exclude<ContractStatus, 'REJECTED'>, number> = {
  DRAFT: 0,
  PROCUREMENT_REVIEW: 1,
  LEGAL_FINANCE_REVIEW: 2,
  APPROVED: 3,
  ACTIVE: 4,
};

const STATE_TEXT: Record<NodeState, string> = {
  done: 'completed',
  current: 'current step',
  rejected: 'rejected',
  upcoming: 'not started',
};

const GLYPH: Record<NodeState, string> = { done: '✓', current: '●', rejected: '×', upcoming: '' };

function activeIndex(status: ContractStatus, approvals: ApprovalStep[]): number {
  if (status !== 'REJECTED') return STATUS_INDEX[status];
  const rejected = approvals.find((a) => a.decision === 'REJECTED');
  return rejected && rejected.step !== 'PROCUREMENT' ? 2 : 1;
}

function stateOf(index: number, active: number, status: ContractStatus): NodeState {
  if (index < active) return 'done';
  if (index > active) return 'upcoming';
  if (status === 'REJECTED') return 'rejected';
  return status === 'ACTIVE' ? 'done' : 'current';
}

export function ApprovalStepper({ status, approvals }: { status: ContractStatus; approvals: ApprovalStep[] }) {
  const active = activeIndex(status, approvals);
  const parallel = approvals.filter((a) => a.step !== 'PROCUREMENT');

  return (
    <ol className="stepper" aria-label="Approval progress">
      {NODES.map((label, index) => {
        const state = stateOf(index, active, status);
        return (
          <li
            key={label}
            className={`stepper-node stepper-${state}`}
            aria-current={state === 'current' ? 'step' : undefined}
          >
            <span className="stepper-dot" aria-hidden="true">
              {GLYPH[state]}
            </span>
            <span className="stepper-label">
              {label}
              <span className="visually-hidden"> ({STATE_TEXT[state]})</span>
            </span>
            {index === 2 && parallel.length > 0 && (
              <span className="stepper-sub">
                {parallel.map((a) => `${STEP_LABEL[a.step]} ${a.decision.toLowerCase()}`).join(' · ')}
              </span>
            )}
          </li>
        );
      })}
    </ol>
  );
}
