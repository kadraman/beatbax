/**
 * Popover — Base UI adapter (FR-017; used for combobox-style search popups
 * like the bank drawer filter).
 */
import { Popover as BasePopover } from '@base-ui-components/react/popover';
import type { ReactElement, ReactNode } from 'react';

import { cx } from '../utils/cx';
import './Popover.css';

export interface PopoverProps {
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  trigger: ReactElement;
  children: ReactNode;
  className?: string;
  side?: 'top' | 'bottom' | 'left' | 'right';
  align?: 'start' | 'center' | 'end';
}

export function Popover({ open, onOpenChange, trigger, children, className, side = 'bottom', align = 'start' }: PopoverProps): React.JSX.Element {
  return (
    <BasePopover.Root open={open} onOpenChange={(o) => onOpenChange?.(o)}>
      <BasePopover.Trigger render={trigger as ReactElement<Record<string, unknown>>} className="bb-popover__trigger" data-testid="bb-popover-trigger" />
      <BasePopover.Portal>
        <BasePopover.Positioner side={side} align={align}>
          <BasePopover.Popup className={cx('bb-popover', className)} data-testid="bb-popover">
            {children}
          </BasePopover.Popup>
        </BasePopover.Positioner>
      </BasePopover.Portal>
    </BasePopover.Root>
  );
}
