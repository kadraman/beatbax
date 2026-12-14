/**
 * Tabs — Base UI adapter (FR-017; component-guidelines.md §1.9: tablist/tab/
 * tabpanel ARIA + roving tabindex from the library).
 */
import { Tabs as BaseTabs } from '@base-ui-components/react/tabs';
import type { ReactNode } from 'react';

import { cx } from '../utils/cx';
import './Tabs.css';

export interface TabDef {
  value: string;
  label: ReactNode;
  disabled?: boolean;
}

export interface TabsProps {
  value: string;
  onValueChange: (value: string) => void;
  tabs: TabDef[];
  children: ReactNode;
  className?: string;
  listClassName?: string;
  /** aria-label for the tablist. */
  label: string;
}

export function Tabs({ value, onValueChange, tabs, children, className, listClassName, label }: TabsProps): React.JSX.Element {
  return (
    <BaseTabs.Root value={value} onValueChange={(v) => onValueChange(String(v))} className={cx('bb-tabs', className)}>
      <BaseTabs.List className={cx('bb-tabs__list', listClassName)} aria-label={label} data-testid="bb-tabs-list">
        {tabs.map((t) => (
          <BaseTabs.Tab key={t.value} value={t.value} disabled={t.disabled} className="bb-tabs__tab" data-testid={`bb-tab-${t.value}`}>
            {t.label}
          </BaseTabs.Tab>
        ))}
      </BaseTabs.List>
      {children}
    </BaseTabs.Root>
  );
}

export function TabPanel({ value, children, className }: { value: string; children: ReactNode; className?: string }): React.JSX.Element {
  return (
    <BaseTabs.Panel value={value} className={cx('bb-tabs__panel', className)} data-testid={`bb-tabpanel-${value}`}>
      {children}
    </BaseTabs.Panel>
  );
}
