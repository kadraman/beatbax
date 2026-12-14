/**
 * Toast — Base UI adapter (FR-017; guidelines §1.14 + ux-standard.md §3.4):
 * bottom-right viewport, aria-live region, limit 3, 5 s auto-dismiss, pause on
 * hover/focus (Base UI built-ins). `toast()` is the imperative API for features.
 *
 * Mount <ToastProvider> once in the shell layout (DesktopShellLayout).
 */
import { Toast as BaseToast } from '@base-ui-components/react/toast';
import type { ReactNode } from 'react';

import { Icon } from '../icons';
import './Toast.css';

export type ToastSeverity = 'info' | 'success' | 'warning' | 'danger';

interface ToastData {
  severity: ToastSeverity;
  action?: { label: string; onAction: () => void };
}

// Global manager so features can call toast() outside React.
const manager = BaseToast.createToastManager();

export function toast(
  message: string,
  severity: ToastSeverity = 'info',
  action?: { label: string; onAction: () => void },
): void {
  manager.add({
    title: message,
    timeout: 5000,
    data: { severity, action } as ToastData,
  });
}

const SEVERITY_ICON: Record<ToastSeverity, string> = {
  info: 'information-circle',
  success: 'check-circle',
  warning: 'exclamation-triangle',
  danger: 'exclamation-circle',
};

function ToastViewport(): React.JSX.Element {
  const { toasts } = BaseToast.useToastManager();
  return (
    <BaseToast.Viewport className="bb-toast-region" aria-live="polite" aria-label="Notifications" data-testid="bb-toast-region">
      {toasts.map((t) => {
        const data = t.data as ToastData | undefined;
        const severity = data?.severity ?? 'info';
        return (
          <BaseToast.Root key={t.id} toast={t} className={`bb-toast bb-toast--${severity}`} data-testid="bb-toast">
            <span className="bb-toast__icon" aria-hidden="true">
              <Icon name={SEVERITY_ICON[severity]} />
            </span>
            <BaseToast.Title className="bb-toast__message">{t.title}</BaseToast.Title>
            {data?.action ? (
              <BaseToast.Action className="bb-toast__action" onClick={data.action.onAction}>
                {data.action.label}
              </BaseToast.Action>
            ) : null}
            <BaseToast.Close className="bb-toast__dismiss" aria-label={`Dismiss notification: ${String(t.title)}`}>
              <Icon name="x-mark" />
            </BaseToast.Close>
          </BaseToast.Root>
        );
      })}
    </BaseToast.Viewport>
  );
}

export function ToastProvider({ children }: { children?: ReactNode }): React.JSX.Element {
  return (
    <BaseToast.Provider toastManager={manager} limit={3} timeout={5000}>
      {children}
      <ToastViewport />
    </BaseToast.Provider>
  );
}
