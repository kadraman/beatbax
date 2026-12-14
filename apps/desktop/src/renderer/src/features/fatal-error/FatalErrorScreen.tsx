import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { ElectronAPI } from '../../../../shared/electron-api';

import { Button } from '../../design-system';

import './FatalErrorScreen.css';

const DEVTOOLS_LAUNCH_FLAG_HINT = 'To inspect this further, restart BeatBax with the --devtools launch flag.';

function getElectronApi(): Partial<ElectronAPI> | undefined {
  return (window as unknown as { electronAPI?: Partial<ElectronAPI> }).electronAPI;
}

export function FatalErrorScreen({ error }: { error: Error }): ReactNode {
  const [devToolsAllowed, setDevToolsAllowed] = useState(false);

  useEffect(() => {
    let active = true;
    getElectronApi()?.getDevToolsState?.()
      .then((state) => {
        if (active) setDevToolsAllowed(state.allowed);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);

  const headingRef = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    headingRef.current?.focus();
  }, []);

  return (
    <div className="bb-fatal" role="alert">
      <h1 className="bb-fatal__heading" ref={headingRef} tabIndex={-1}>
        BeatBax Desktop failed to start
      </h1>
      <pre className="bb-fatal__message">{error.message}</pre>
      <div className="bb-fatal__actions">
        <Button variant="primary" onClick={() => void getElectronApi()?.openLogsFolder?.()}>
          Open logs folder
        </Button>
        {devToolsAllowed && (
          <Button variant="secondary" onClick={() => void getElectronApi()?.toggleDevTools?.()}>
            Open developer tools
          </Button>
        )}
      </div>
      {!devToolsAllowed && <p className="bb-fatal__hint">{DEVTOOLS_LAUNCH_FLAG_HINT}</p>}
    </div>
  );
}
