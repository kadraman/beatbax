/**
 * Toast region + toast primitive (specs/global/ux/ux-standard.md §3.4,
 * component-guidelines.md §1.14, feature 122 P2).
 *
 * Bottom-right stack above the status bar, max 3 visible, auto-dismiss 5 s,
 * pause on hover/focus, `aria-live="polite"` region. Severity icon + message +
 * optional action + dismiss. Reduced-motion safe (no animation tokens needed
 * beyond opacity, which data-reduce-motion zeroes via --bb-duration-*).
 */
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';

import { icon } from '../../utils/icons';

export type ToastSeverity = 'info' | 'success' | 'warning' | 'danger';

export interface ToastItem {
  id: number;
  severity: ToastSeverity;
  message: string;
  actionLabel?: string;
  onAction?: () => void;
}

let nextId = 1;
const listeners = new Set<(items: ToastItem[]) => void>();
let current: ToastItem[] = [];

function emit(items: ToastItem[]): void {
  current = items;
  for (const l of listeners) l(items);
}

/** Show a toast. Returns a dismiss function. */
export function toast(
  message: string,
  severity: ToastSeverity = 'info',
  action?: { label: string; onAction: () => void },
): () => void {
  const item: ToastItem = { id: nextId++, severity, message, actionLabel: action?.label, onAction: action?.onAction };
  emit([...current, item].slice(-3));
  const dismiss = (): void => {
    emit(current.filter((t) => t.id !== item.id));
  };
  return dismiss;
}

const SEVERITY_ICON: Record<ToastSeverity, string> = {
  info: 'information-circle',
  success: 'check-circle',
  warning: 'exclamation-triangle',
  danger: 'exclamation-circle',
};

const AUTO_DISMISS_MS = 5000;

export function ToastRegion(): React.JSX.Element {
  const [items, setItems] = useState<ToastItem[]>(current);
  const timers = useRef(new Map<number, ReturnType<typeof setTimeout>>());

  useEffect(() => {
    const sub = (items: ToastItem[]): void => setItems(items);
    listeners.add(sub);
    return () => {
      listeners.delete(sub);
      for (const t of timers.current.values()) clearTimeout(t);
    };
  }, []);

  useEffect(() => {
    for (const item of items) {
      if (timers.current.has(item.id)) continue;
      timers.current.set(
        item.id,
        setTimeout(() => {
          emit(current.filter((t) => t.id !== item.id));
        }, AUTO_DISMISS_MS),
      );
    }
    for (const [id, t] of timers.current) {
      if (!items.some((i) => i.id === id)) {
        clearTimeout(t);
        timers.current.delete(id);
      }
    }
  }, [items]);

  const pause = useCallback(() => {
    for (const t of timers.current.values()) clearTimeout(t);
    timers.current.clear();
  }, []);
  const resume = useCallback(() => {
    for (const item of current) {
      if (timers.current.has(item.id)) continue;
      timers.current.set(
        item.id,
        setTimeout(() => emit(current.filter((t) => t.id !== item.id)), AUTO_DISMISS_MS),
      );
    }
  }, []);

  if (items.length === 0) return <div className="bb-toast-region" role="status" aria-live="polite" aria-label="Notifications" />;

  return (
    <div
      className="bb-toast-region"
      role="status"
      aria-live="polite"
      aria-label="Notifications"
      onMouseEnter={pause}
      onMouseLeave={resume}
      onFocus={pause}
      onBlur={resume}
    >
      {items.map((item) => (
        <div key={item.id} className={`bb-toast bb-toast--${item.severity}`} data-testid="bb-toast">
          <span className="bb-toast__icon" aria-hidden="true" dangerouslySetInnerHTML={{ __html: icon(SEVERITY_ICON[item.severity]) }} />
          <span className="bb-toast__message">{item.message}</span>
          {item.actionLabel ? (
            <button
              type="button"
              className="bb-toast__action"
              onClick={() => {
                item.onAction?.();
                emit(current.filter((t) => t.id !== item.id));
              }}
            >
              {item.actionLabel}
            </button>
          ) : null}
          <button
            type="button"
            className="bb-toast__dismiss"
            aria-label={`Dismiss notification: ${item.message}`}
            onClick={() => emit(current.filter((t) => t.id !== item.id))}
          >
            <span aria-hidden="true" dangerouslySetInnerHTML={{ __html: icon('x-mark') }} />
          </button>
        </div>
      ))}
    </div>
  );
}

export type { ReactNode };
