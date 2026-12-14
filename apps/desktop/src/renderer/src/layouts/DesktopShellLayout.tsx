/**
 * DesktopShellLayout — the normative 4-row application shell
 * (specs/global/ux/ux-standard.md §3.1, feature 122 P2):
 *
 *   row 1  title bar (32 px, frameless chrome / macOS hiddenInset)
 *   row 2  app bar host  (#bb-toolbar-host — app bar incl. transport strip)
 *   row 3  workspace host (.desktop-workspace-host) + toast region overlay
 *   row 4  status bar host (#bb-status-bar-host, role="status")
 *
 * The workspace itself is mounted imperatively by DesktopWorkspaceShell into the
 * hosts below; this component owns only the shell structure.
 */
import type { RefObject } from 'react';

import { DesktopTitleBar } from '../components/DesktopTitleBar';
import { ToastProvider } from '../design-system/components/Toast';

export interface DesktopShellLayoutProps {
  menuBarHostRef: RefObject<HTMLDivElement | null>;
  toolbarHostRef: RefObject<HTMLDivElement | null>;
  workspaceHostRef: RefObject<HTMLDivElement | null>;
  statusBarHostRef: RefObject<HTMLDivElement | null>;
  children?: React.ReactNode;
}

export function DesktopShellLayout({
  menuBarHostRef,
  toolbarHostRef,
  workspaceHostRef,
  statusBarHostRef,
  children,
}: DesktopShellLayoutProps): React.JSX.Element {
  return (
    <div className="desktop-shell">
      <DesktopTitleBar menuHostRef={menuBarHostRef} />
      <div ref={toolbarHostRef} id="bb-toolbar-host" />
      <div ref={workspaceHostRef} className="desktop-workspace-host">
        {children}
        <ToastProvider />
      </div>
      <div ref={statusBarHostRef} id="bb-status-bar-host" className="desktop-status-bar-host" />
    </div>
  );
}
