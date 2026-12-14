/**
 * Menu — Base UI adapter (FR-017) for dropdown/context menus and the menu bar
 * (component-guidelines.md §1.12). Exposes parts with bb-menu__* classes.
 */
import { Menu as BaseMenu } from '@base-ui-components/react/menu';
import type { ButtonHTMLAttributes, ReactNode } from 'react';

import { cx } from '../utils/cx';
import './Menu.css';

export interface MenuRootProps {
  trigger: ReactNode;
  triggerClassName?: string;
  /** Extra props forwarded to the trigger button (id, title, disabled, data-*). */
  triggerProps?: ButtonHTMLAttributes<HTMLButtonElement>;
  /** Extra class on the popup (e.g. a legacy layout class during migration). */
  popupClassName?: string;
  items: ReactNode;
  /** aria-label for the popup (role="menu"). */
  label: string;
  side?: 'bottom' | 'right' | 'top' | 'left';
  align?: 'start' | 'center' | 'end';
}

export function MenuRoot({ trigger, triggerClassName, triggerProps, popupClassName, items, label, side = 'bottom', align = 'start' }: MenuRootProps): React.JSX.Element {
  const { className: triggerPropClass, ...restTriggerProps } = triggerProps ?? {};
  return (
    <BaseMenu.Root>
      <BaseMenu.Trigger
        className={cx('bb-menu__trigger', triggerClassName, triggerPropClass)}
        data-testid="bb-menu-trigger"
        {...restTriggerProps}
      >
        {trigger}
      </BaseMenu.Trigger>
      <BaseMenu.Portal>
        <BaseMenu.Positioner side={side} align={align}>
          <BaseMenu.Popup aria-label={label} aria-labelledby={undefined} className={cx('bb-menu__popup', popupClassName)} data-testid="bb-menu-popup">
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
  /** Extra props forwarded to the item element (data-*, aria-*). */
  [key: `data-${string}`]: string | undefined;
}

export function MenuItem({ children, onClick, disabled, checked, shortcut, danger, className, ...rest }: MenuItemProps): React.JSX.Element {
  return (
    <BaseMenu.Item
      className={cx('bb-menu__item', danger && 'bb-menu__item--danger', className)}
      disabled={disabled}
      closeOnClick
      onClick={onClick}
      data-testid="bb-menu-item"
      {...rest}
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
