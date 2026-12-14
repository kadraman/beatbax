/**
 * Dialog — Base UI adapter (FR-017): focus trap / Esc / focus restore / ARIA
 * come from the library; styling is token-only (component-guidelines.md §1.3).
 */
import { Dialog as BaseDialog } from '@base-ui-components/react/dialog';
import type { ReactNode } from 'react';

import { cx } from '../utils/cx';
import { Icon } from '../icons';
import './Dialog.css';

export interface DialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: ReactNode;
  description?: ReactNode;
  children?: ReactNode;
  /** Footer actions, right-aligned, primary last (guidelines §1.3). */
  footer?: ReactNode;
  className?: string;
}

export function Dialog({ open, onOpenChange, title, description, children, footer, className }: DialogProps): React.JSX.Element {
  return (
    <BaseDialog.Root open={open} onOpenChange={(next) => onOpenChange(next)}>
      <BaseDialog.Portal>
        <BaseDialog.Backdrop className="bb-dialog__backdrop" />
        <BaseDialog.Popup className={cx('bb-dialog', className)} data-testid="bb-dialog" aria-modal="true">
          <BaseDialog.Title className="bb-dialog__title">{title}</BaseDialog.Title>
          {description ? <BaseDialog.Description className="bb-dialog__description">{description}</BaseDialog.Description> : null}
          <div className="bb-dialog__body">{children}</div>
          {footer ? <div className="bb-dialog__footer">{footer}</div> : null}
          <BaseDialog.Close className="bb-dialog__close" aria-label="Close dialog" data-testid="bb-dialog-close">
            <Icon name="x-mark" />
          </BaseDialog.Close>
        </BaseDialog.Popup>
      </BaseDialog.Portal>
    </BaseDialog.Root>
  );
}
