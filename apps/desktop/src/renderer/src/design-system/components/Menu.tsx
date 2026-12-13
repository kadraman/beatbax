/**
 * Menu — Base UI adapter (FR-017) for dropdown/context menus and the menu bar
 * (component-guidelines.md §1.12). Exposes parts with bb-menu__* classes.
 */
import { Menu as BaseMenu } from '@base-ui-components/react/menu';
import type { ReactNode } from 'react';

import { cx } from '../utils/cx';
import './Menu.css';

export interface MenuRootProps {
  trigger: ReactNode;
  triggerClassName?: string;
  items: ReactNode;
  /** aria-label for the popup (role="menu"). */
  label: string;
  side?: 'bottom' | 'right' | 'top' | 'left';
  align?: 'start' | 'center' | 'end';
}

export function MenuRoot({ trigger, triggerClassName, items, label, side = 'bottom', align = 'start' }: MenuRootProps): React.JSX.Element {
  return (
    <BaseMenu.Root>
      <BaseMenu.Trigger className={cx('bb-menu__trigger', triggerClassName)} data-testid="bb-menu-trigger">
        {trigger}
      </BaseMenu.Trigger>
      <BaseMenu.Portal>
        <BaseMenu.Positioner side={side} align={align} aria-label={label}>
          <BaseMenu.Popup className="bb-menu__popup" data-testid="bb-menu-popup">
            {items}
          </BaseMenu.Popup>
        </BaseMenu.Positioner>
      </BaseMenu.Portal>
    </BaseMenu.Root>
  );
}

export interface MenuItemProps {
  children: ReactNode;
  onClick?: () => void;
  disabled?: boolean;
  checked?: boolean;
  /** Show a trailing accelerator label (right-aligned). */
  shortcut?: string;
  danger?: boolean;
  className?: string;
}

export function MenuItem({ children, onClick, disabled, checked, shortcut, danger, className }: MenuItemProps): React.JSX.Element {
  return (
    <BaseMenu.Item
      className={cx('bb-menu__item', danger && 'bb-menu__item--danger', className)}
      disabled={disabled}
      closeOnClick
      onClick={onClick}
      data-testid="bb-menu-item"
    >
      {checked !== undefined ? (
        <span className="bb-menu__check" aria-hidden="true">{checked ? '✓' : ''}</span>
      ) : null}
      <span className="bb-menu__label">{children}</span>
      {shortcut ? <kbd className="bb-menu__shortcut">{shortcut}</kbd> : null}
    </BaseMenu.Item>
  );
}

export function MenuSeparator(): React.JSX.Element {
  return <BaseMenu.Separator className="bb-menu__separator" />;
}
