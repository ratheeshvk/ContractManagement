import type { ReactNode } from 'react';

export type BannerTone = 'info' | 'warning' | 'danger';

const ICON: Record<BannerTone, string> = { info: 'i', warning: '!', danger: '×' };

export interface BannerProps {
  tone: BannerTone;
  children: ReactNode;
  action?: { label: string; onClick: () => void };
}

export function Banner({ tone, children, action }: BannerProps) {
  return (
    <div className={`banner banner-${tone}`} role={tone === 'info' ? 'status' : 'alert'}>
      <span className="banner-icon" aria-hidden="true">
        {ICON[tone]}
      </span>
      <div className="banner-message">{children}</div>
      {action && (
        <button type="button" className="btn btn-secondary" onClick={action.onClick}>
          {action.label}
        </button>
      )}
    </div>
  );
}
