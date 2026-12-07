import { useCallback, useImperativeHandle, useRef, useState, type Ref } from 'react';
import { parse } from '@beatbax/engine/parser';
import { createFirstSectionScaffold } from '@beatbax/app-core/editor/section-form-writeback';
import { mountReactRoot, unmountReactRoot } from '../../utils/react-root';

export interface DesktopSongPageHandle {
  update: (source: string, ast: unknown) => void;
  dispose: () => void;
}

interface DesktopSongPageProps {
  songRef: Ref<DesktopSongPageHandle>;
  onApplySource: (next: string, previous: string) => boolean | void;
}

function SectionRoleList({ items }: { items: { name: string; modifiers: string[] }[] }) {
  return <span className="bb-song-page__role-items">{items.map((item) => item.name).join('  ')}</span>;
}

function DesktopSongPage({ songRef, onApplySource }: DesktopSongPageProps): React.JSX.Element {
  const [source, setSource] = useState('');
  const [ast, setAst] = useState<any>(null);
  const [selectedSection, setSelectedSection] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const sourceRef = useRef(source);
  sourceRef.current = source;

  const update = useCallback((nextSource: string, nextAst: unknown) => {
    let effective = nextAst as any;
    const hasSections = effective && effective.sections && Object.keys(effective.sections).length > 0;
    // Playback emits a resolved SongModel (no `sections`). Recover the authored
    // parse AST from source when the text declares sections/forms.
    if (!hasSections && nextSource && /^\s*(section|form)\s+\S/m.test(nextSource)) {
      try {
        effective = parse(nextSource);
      } catch {
        effective = null;
      }
    }
    setSource(nextSource);
    setAst(effective ?? null);
    if (selectedSection && effective?.sections?.[selectedSection] == null) {
      setSelectedSection(null);
    }
  }, [selectedSection]);

  useImperativeHandle(songRef, () => ({ update, dispose: () => undefined }), [update]);

  const sections = ast?.sections ?? {};
  const sectionNames: string[] = Object.keys(sections).sort();
  const formName = Object.keys(ast?.forms ?? {})[0] ?? null;
  const formSections: string[] = formName ? (ast.forms[formName].sectionNames ?? []) : [];

  const createFirstSection = () => {
    const res = createFirstSectionScaffold(sourceRef.current, ast);
    if (!res.ok) {
      setNotice(res.reason ?? 'Could not create a section.');
      return;
    }
    const applied = onApplySource(res.nextSource, sourceRef.current);
    if (applied === false) {
      setNotice('The text changed; parse and try again.');
      return;
    }
    try {
      setAst(parse(res.nextSource));
    } catch {
      /* parent parse will refresh */
    }
    setSelectedSection(res.sectionName ?? null);
    setNotice(null);
  };

  if (sectionNames.length === 0) {
    return (
      <div className="bb-song-page">
        <div className="bb-song-page__empty">
          <p>This song has no sections. Sections group per-role sequences and are ordered by a form.</p>
          <button type="button" onClick={createFirstSection}>Create first section</button>
          {notice ? <p className="bb-song-page__notice">{notice}</p> : null}
        </div>
      </div>
    );
  }

  return (
    <div className="bb-song-page">
      <div className="bb-song-page__sections" role="tablist" aria-label="Sections">
        {sectionNames.map((name) => (
          <button
            key={name}
            type="button"
            role="tab"
            aria-selected={selectedSection === name}
            className={`bb-song-page__section${selectedSection === name ? ' bb-song-page__section--active' : ''}`}
            onClick={() => setSelectedSection(name)}
          >
            {name}
          </button>
        ))}
      </div>
      {formName ? (
        <div className="bb-song-page__form">form {formName}: {formSections.join('  >  ')}</div>
      ) : null}
      {selectedSection && sections[selectedSection] ? (
        <div className="bb-song-page__roles">
          {(sections[selectedSection].roles ?? []).map((role: any) => (
            <div key={role.role} className="bb-song-page__role">
              <span className="bb-song-page__role-name">{role.role}</span>
              <SectionRoleList items={(role.items ?? []).map((item: any) => ({ name: item.name, modifiers: [] }))} />
            </div>
          ))}
        </div>
      ) : null}
    </div>
  );
}

export function createDesktopSongPage(
  container: HTMLElement,
  options: { onApplySource: (next: string, previous: string) => boolean | void },
): DesktopSongPageHandle {
  const handleRef: { current: DesktopSongPageHandle | null } = { current: null };
  const root = mountReactRoot(container);
  root.render(
    <DesktopSongPage
      songRef={(handle) => { handleRef.current = handle; }}
      onApplySource={options.onApplySource}
    />,
  );
  return {
    update: (source, ast) => handleRef.current?.update(source, ast),
    dispose: () => unmountReactRoot(container, root),
  };
}
