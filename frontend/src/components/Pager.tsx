export interface PagerProps {
  offset: number;
  limit: number;
  /** Number of rows the current page returned. */
  count: number;
  onChange: (offset: number) => void;
}

export function Pager({ offset, limit, count, onChange }: PagerProps) {
  const range = count === 0 ? '0' : `${offset + 1}–${offset + count}`;
  return (
    <nav className="pager" aria-label="Pagination">
      <button
        type="button"
        className="btn btn-secondary"
        disabled={offset === 0}
        onClick={() => onChange(Math.max(0, offset - limit))}
      >
        ‹ Prev
      </button>
      <span className="muted num">{range}</span>
      <button
        type="button"
        className="btn btn-secondary"
        disabled={count < limit}
        onClick={() => onChange(offset + limit)}
      >
        Next ›
      </button>
    </nav>
  );
}
