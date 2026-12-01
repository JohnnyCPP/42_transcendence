'use client';

import { cx } from '@/components/ui';
import type { PeopleTab } from './people.types';
import { PEOPLE_TAB_LABELS } from './people.types';

type PeopleTabsProps = {
  active: PeopleTab;
  pendingCount?: number;
  onChange: (tab: PeopleTab) => void;
};

const TABS: PeopleTab[] = ['search', 'friends', 'pending'];

/**
 * Selector de pestaña para la página reciclada de people.
 */
export function PeopleTabs({
  active,
  pendingCount = 0,
  onChange,
}: PeopleTabsProps) {
  return (
    <div
      role="tablist"
      aria-label="Secciones de personas"
      className="flex flex-wrap gap-2"
    >
      {TABS.map((tab) => {
        const isActive = tab === active;
        const label =
          tab === 'pending' && pendingCount > 0
            ? `${PEOPLE_TAB_LABELS[tab]} (${pendingCount})`
            : PEOPLE_TAB_LABELS[tab];

        return (
          <button
            key={tab}
            type="button"
            role="tab"
            aria-selected={isActive}
            onClick={() => onChange(tab)}
            className={cx(
              'rounded-xl px-4 py-2 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30',
              isActive
                ? 'bg-primary text-white'
                : 'border border-outline-variant bg-white text-on-surface hover:bg-surface-container'
            )}
          >
            {label}
          </button>
        );
      })}
    </div>
  );
}
