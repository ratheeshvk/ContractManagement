import type { ApprovalStep } from '../../type';
import { formatDateTime, STEP_LABEL } from '../../utils/format';
import { DecisionPill } from '../StatusPill';

export function StepTable({ steps, label }: { steps: ApprovalStep[]; label: string }) {
  return (
    <div className="table-wrap">
      <table className="table" aria-label={label}>
        <thead>
          <tr>
            <th scope="col">Step</th>
            <th scope="col">Decision</th>
            <th scope="col">By</th>
            <th scope="col">When</th>
            <th scope="col">Comment</th>
          </tr>
        </thead>
        <tbody>
          {steps.map((s) => (
            <tr key={`${s.round}-${s.step}`}>
              <td>{STEP_LABEL[s.step]}</td>
              <td>
                <DecisionPill decision={s.decision} />
              </td>
              <td>{s.by ?? '—'}</td>
              <td className="num">{s.at ? formatDateTime(s.at) : '—'}</td>
              <td>{s.comment ?? ''}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
