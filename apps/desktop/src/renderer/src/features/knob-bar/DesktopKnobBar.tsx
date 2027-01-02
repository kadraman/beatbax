/**
 * DesktopKnobBar — contextual groovebox knob bar attached to the step editor
 * (117 US6 / 118 T041-T043). Four knobs per page from the pure knob model,
 * page tabs, drag + keyboard via RotaryKnob, detents, and one undo per
 * completed drag (changes accumulate during a gesture and commit once on
 * release). Note/effect writes go through the tracker's shared-edit gate;
 * named presets ask "this note only / all ×N" (T042); instrument knobs
 * patch the shared instrument session (T043a), honouring Live/Apply (099).
 * Shrinking a note's length follows the "Shrink" option in the bar (release the
 * freed cells to rests, or delete them), persisted in settings.
 *
 * Layout per mockup 06 / 01 (vocab.css .knobbar): tabs and the "Writes to ..."
 * target caption stacked above the knobs, and each knob shows its current value
 * between label and target — never tabs beside the knobs, which shifted the
 * row every time the page changed.
 */

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from 'react';

import type { AST } from '@beatbax/engine';

import type { KnobPage, KnobParam } from '@beatbax/app-core/editor/knob-model';
import { knobPagesForSelection } from '@beatbax/app-core/editor/knob-model';
import {
  applyKnobParam,
  effectOwnerHead,
  knobNamedEffectInfo,
  knobPercentToParam,
  paramToKnobPercent,
  readKnobParam,
  semitoneToToken,
  type KnobWriteContext,
} from '@beatbax/app-core/editor/knob-writes';
import {
  resolveTrackerInstrumentAtStep,
  type PatternEditResult,
  type PatternEditorModel,
} from '@beatbax/app-core/editor/pattern-editor-model';
import { findChannelForNamedItem } from '@beatbax/app-core/editor/preview-channel-resolve';

import type { EventBus } from '@beatbax/app-core/utils/event-bus';
import { instrumentSessionSelected } from '@beatbax/app-core/stores/instrument-session.store';
import { settingTrackerLengthShrink } from '@beatbax/app-core/stores/settings.store';

import { useStoreValue } from '../../hooks/useStoreValue';
import { RotaryKnob } from '../../features/transport/rotary-knob';

export interface DesktopKnobBarProps {
  chip: string;
  ast: AST | null;
  source: string;
  model: PatternEditorModel | null;
  selectedStep: number;
  /** Spec 134 FR-007: multi-selection with mixed cell values — knobs show indeterminate and block writes. */
  indeterminate?: boolean;
  /** Spec 134: how many cells the current selection spans (caption only). */
  selectedCount?: number;
  eventBus: EventBus;
  /** Commit a pattern edit (previous-source gate + local state). */
  commitEdit: (res: PatternEditResult) => void;
  /** Shared-edit gate ("Edit all ×N" / clone unique) around a commit. */
  gateSharedEdit: (
    res: PatternEditResult,
    replay: (source: string, model: PatternEditorModel) => PatternEditResult,
  ) => void;
}

/** A confirmation is bound to the selection + source revision it was opened for. */
interface PromptTarget {
  source: string;
  stepIndex: number;
  pattern: string | null;
}
type NamedPrompt = PromptTarget & { presetName: string; count: number; knobId: string; percent: number };
type TruncatePrompt = PromptTarget & { knobId: string; percent: number; currentLength: number; nextLength: number };

/** The knob's current value, in the vocabulary the mockups show under the dial. */
function displayKnobValue(ctx: KnobWriteContext, knob: KnobParam): string {
  const current = readKnobParam(ctx, knob);
  if (current == null) return '—';
  if (knob.id === 'note.pitch') {
    const semi = Number(current);
    return Number.isFinite(semi) ? semitoneToToken(semi) : current;
  }
  return current;
}

function instrumentKind(type: string | undefined): 'pulse' | 'wave' | 'noise' {
  if (type === 'wave') return 'wave';
  if (type === 'noise') return 'noise';
  return 'pulse';
}

export function DesktopKnobBar({
  chip,
  ast,
  source,
  model,
  selectedStep,
  indeterminate = false,
  selectedCount = 1,
  eventBus,
  commitEdit,
  gateSharedEdit,
}: DesktopKnobBarProps): React.JSX.Element | null {
  const sessionInst = useStoreValue(instrumentSessionSelected);
  const shrink = useStoreValue(settingTrackerLengthShrink);

  const instName = useMemo(
    () => (model && ast ? resolveTrackerInstrumentAtStep(model, selectedStep, ast) : null),
    [model, ast, selectedStep],
  );
  const instKind = instrumentKind(instName ? (ast?.insts as Record<string, { type?: string }> | undefined)?.[instName]?.type : undefined);
  const hasNote = useMemo(
    () => Boolean(model && effectOwnerHead(model, selectedStep)),
    [model, selectedStep],
  );

  // Note-level and pattern-level knobs only; instrument sound is owned by the
  // Instrument Editor, reachable from the INST lane / header inst tag (spec 121).
  const pages = useMemo<KnobPage[]>(() => {
    if (!model) return [];
    if (!hasNote) return knobPagesForSelection('pattern', chip);
    return knobPagesForSelection(`${instKind}-note` as Parameters<typeof knobPagesForSelection>[0], chip);
  }, [model, hasNote, instKind, chip]);

  const [pageId, setPageId] = useState<string>('NOTE');
  const page = pages.find((p) => p.id === pageId) ?? pages[0] ?? null;
  useEffect(() => {
    if (page && !pages.some((p) => p.id === pageId)) setPageId(page.id);
  }, [pages, pageId, page]);

  // Keep the shared instrument session on the selected note's instrument.
  // Gate on step-selection transitions (spec 128 amendment 2027-01-01): the
  // previous condition also fired when sessionInst changed from another
  // surface — a Banks drawer pick on the Instrument page was immediately
  // reverted because this panel stays mounted while the tracker is hidden
  // on other Visual pages. Only a new selection may pull the session — and
  // the selection's identity is the pattern + channel + step index together,
  // so a pattern or channel change at the same step index still counts.
  const channelId = useMemo(
    () => (model && ast ? findChannelForNamedItem(ast, model.patternName)?.id ?? null : null),
    [model, ast],
  );
  const selectionKey = `${model?.patternName ?? ''}|${channelId ?? ''}|${selectedStep}`;
  const prevSelectionRef = useRef(selectionKey);
  useEffect(() => {
    const selectionChanged = prevSelectionRef.current !== selectionKey;
    prevSelectionRef.current = selectionKey;
    if (selectionChanged && instName && instName !== sessionInst) {
      eventBus.emit('instrument-editor:select', { name: instName });
    }
  }, [selectionKey, instName, sessionInst, eventBus]);

  const knobsRef = useRef<Map<string, RotaryKnob>>(new Map());
  const hostsRef = useRef<Map<string, HTMLDivElement>>(new Map());
  const draggingRef = useRef(false);
  const pendingRef = useRef<Map<string, number>>(new Map());
  const namedChoiceRef = useRef<'note' | 'all' | null>(null);
  const [namedPrompt, setNamedPrompt] = useState<NamedPrompt | null>(null);
  const [truncatePrompt, setTruncatePrompt] = useState<TruncatePrompt | null>(null);
  const ctxRef = useRef<KnobWriteContext | null>(null);
  ctxRef.current = model && ast ? { source, ast, model, stepIndex: selectedStep } : null;

  const commitKnob = useCallback((knob: KnobParam, percent: number) => {
    const ctx = ctxRef.current;
    if (!ctx || indeterminate) return; // mixed multi-selection: knobs are read-only indeterminate
    const target: PromptTarget = { source: ctx.source, stepIndex: ctx.stepIndex, pattern: ctx.model.patternName ?? null };
    const value = knobPercentToParam(knob, percent);
    // T042: named preset shared by ×N — ask once per gesture.
    if (knob.target === 'effect' && namedChoiceRef.current === null) {
      const info = knobNamedEffectInfo(ctx, knob);
      if (info && info.count > 1) {
        setNamedPrompt({ ...target, presetName: info.presetName, count: info.count, knobId: knob.id, percent });
        return;
      }
    }
    const res = applyKnobParam(ctx, knob, value, {
      namedScope: namedChoiceRef.current ?? 'note',
      truncateConfirmed: false,
      shrink,
    });
    if (res.kind === 'needs-truncate-confirm') {
      setTruncatePrompt({ ...target, knobId: knob.id, percent, currentLength: res.currentLength, nextLength: res.nextLength });
      return;
    }
    if (res.kind === 'edit' || res.kind === 'named-effect-all') {
      const editResult = res.result;
      const replay = (src: string, mdl: PatternEditorModel): PatternEditResult => {
        const r = applyKnobParam({ ...ctx, source: src, model: mdl }, knob, value, {
          namedScope: namedChoiceRef.current ?? 'note',
          shrink,
        });
        return r.kind === 'edit' || r.kind === 'named-effect-all' ? r.result : editResult;
      };
      if (res.kind === 'edit') gateSharedEdit(editResult, replay);
      else commitEdit(editResult);
    } else if (res.kind === 'instrument') {
      // T043/T043a: route through the shared session (Live/Apply in 099).
      eventBus.emit('instrument-editor:patch', { patch: { [res.property]: res.value } });
    }
    // no-target / unsupported: knob just doesn't move the model
  }, [commitEdit, gateSharedEdit, eventBus, shrink, indeterminate]);

  // Widgets are created once per page and keep their own onChange closure, so
  // they must call through a ref to see the latest settings (e.g. the shrink
  // choice) rather than the ones captured when they were built.
  const commitKnobRef = useRef(commitKnob);
  commitKnobRef.current = commitKnob;

  const commitTruncate = useCallback((confirmed: boolean) => {
    const prompt = truncatePrompt;
    setTruncatePrompt(null);
    if (!prompt || !confirmed) return;
    const ctx = ctxRef.current;
    const knob = page?.knobs.find((k) => k.id === prompt.knobId);
    if (!ctx || !knob) return;
    if (ctx.source !== prompt.source || ctx.stepIndex !== prompt.stepIndex || (ctx.model.patternName ?? null) !== prompt.pattern) {
      return; // opened for another selection/revision — dropped, not applied elsewhere
    }
    const res = applyKnobParam(ctx, knob, knobPercentToParam(knob, prompt.percent), { truncateConfirmed: true, shrink });
    if (res.kind === 'edit') {
      const editResult = res.result;
      gateSharedEdit(editResult, (src, mdl) => {
        const r = applyKnobParam({ ...ctx, source: src, model: mdl }, knob, knobPercentToParam(knob, prompt.percent), { truncateConfirmed: true, shrink });
        return r.kind === 'edit' ? r.result : editResult;
      });
    }
  }, [truncatePrompt, page, gateSharedEdit, shrink]);

  const commitNamed = useCallback((scope: 'note' | 'all') => {
    const prompt = namedPrompt;
    setNamedPrompt(null);
    if (!prompt) return;
    namedChoiceRef.current = scope;
    const ctx = ctxRef.current;
    const knob = page?.knobs.find((k) => k.id === prompt.knobId);
    if (!ctx || !knob) return;
    if (ctx.source !== prompt.source || ctx.stepIndex !== prompt.stepIndex || (ctx.model.patternName ?? null) !== prompt.pattern) {
      return; // opened for another selection/revision — dropped, not applied elsewhere
    }
    const res = applyKnobParam(ctx, knob, knobPercentToParam(knob, prompt.percent), { namedScope: scope, shrink });
    if (res.kind === 'edit' || res.kind === 'named-effect-all') {
      const editResult = res.result;
      const replay = (src: string, mdl: PatternEditorModel): PatternEditResult => {
        const r = applyKnobParam({ ...ctx, source: src, model: mdl }, knob, knobPercentToParam(knob, prompt.percent), { namedScope: scope, shrink });
        return r.kind === 'edit' || r.kind === 'named-effect-all' ? r.result : editResult;
      };
      if (res.kind === 'edit') gateSharedEdit(editResult, replay);
      else commitEdit(editResult);
    }
  }, [namedPrompt, page, commitEdit, gateSharedEdit, shrink]);

  // A confirmation is bound to the selection and source revision it was opened
  // for: if either changes while it is open, drop it instead of applying the
  // confirmed edit to a different target.
  useEffect(() => {
    setNamedPrompt((p) => (p ? null : p));
    setTruncatePrompt((p) => (p ? null : p));
  }, [source, selectedStep, model?.patternName]);

  // (Re)create knob widgets for the current page and set their positions.
  useEffect(() => {
    if (!page) return;
    const ctx = ctxRef.current;
    for (const knob of page.knobs.slice(0, 4)) {
      const host = hostsRef.current.get(knob.id);
      if (!host) continue;
      let widget = knobsRef.current.get(knob.id);
      if (!widget) {
        widget = new RotaryKnob(44);
        widget.el.setAttribute('aria-label', knob.label);
        widget.onChange((percent) => {
          if (draggingRef.current) {
            // Queue only during a drag; the gesture commits once on release.
            pendingRef.current.set(knob.id, percent);
          } else {
            // Keyboard/wheel turn: commit now and keep it out of the pending
            // map, or a later pointer release would reapply this value to
            // whatever is selected by then (extra undo, wrong target).
            pendingRef.current.delete(knob.id);
            commitKnobRef.current(knob, percent);
          }
        });
        host.appendChild(widget.el);
        knobsRef.current.set(knob.id, widget);
      }
      const current = ctx ? readKnobParam(ctx, knob) : null;
      widget.setValue(paramToKnobPercent(knob, current));
    }
    // Remove widgets for knobs no longer on this page.
    for (const [id, widget] of knobsRef.current) {
      if (!page.knobs.slice(0, 4).some((k) => k.id === id)) {
        widget.el.remove();
        knobsRef.current.delete(id);
      }
    }
    namedChoiceRef.current = null;
    pendingRef.current.clear();
    draggingRef.current = false;
  }, [page, model, selectedStep, source, ast, commitKnob]);

  // One undo per completed drag: commit the pending value on release.
  useEffect(() => {
    const onUp = () => {
      if (!draggingRef.current) return;
      draggingRef.current = false;
      const pending = [...pendingRef.current.entries()];
      pendingRef.current.clear();
      for (const [knobId, percent] of pending) {
        const knob = page?.knobs.find((k) => k.id === knobId);
        if (knob) commitKnob(knob, percent);
      }
    };
    window.addEventListener('pointerup', onUp);
    return () => window.removeEventListener('pointerup', onUp);
  }, [page, commitKnob]);

  const onKnobPointerDown = useCallback((event: ReactPointerEvent<HTMLDivElement>) => {
    if ((event.button ?? 0) !== 0 || indeterminate) return;
    draggingRef.current = true;
  }, [indeterminate]);

  if (!model || !page) return null;

  const ctx = ctxRef.current;
  const targetCaption = (): string => (hasNote ? 'this note' : 'pattern');
  // "Writes to this note (step 7, G5)" / "Writes to this pattern (melody · 16 steps)".
  const head = ctx ? effectOwnerHead(model, selectedStep) : null;
  const targetDetail = indeterminate
    ? `${selectedCount} steps selected (mixed)`
    : hasNote
      ? (head ? `step ${head.stepIndex + 1}, ${head.token}` : 'no note')
      : `pattern ${model.patternName} · ${model.steps.length} steps`;
  // The length knob is the only knob a shrink choice applies to.
  const showShrinkToggle = page.knobs.some((k) => k.id === 'note.length');

  return (
    <div className="bb-knobbar" data-testid="knob-bar" data-page={page.id}
      data-indeterminate={indeterminate ? 'true' : undefined}>
      <div className="bb-knobbar__head">
      <div className="bb-knobbar__tabs" role="tablist" aria-label="Knob pages">
        {pages.map((p) => (
          <button
            key={p.id}
            type="button"
            role="tab"
            aria-selected={p.id === page.id}
            className={`bb-knobbar__tab${p.id === page.id ? ' bb-knobbar__tab--active' : ''}`}
            onClick={() => setPageId(p.id)}
          >
            {p.id}
          </button>
        ))}
      </div>
      <div className="bb-knobbar__target-caption" data-testid="knob-target-caption">
        Writes to <strong>{targetCaption()}</strong>{targetDetail && ` (${targetDetail})`}
      </div>
      </div>
      <div className="bb-knobbar__knobs" onPointerDown={onKnobPointerDown}>
        {page.knobs.slice(0, 4).map((knob) => (
          <div
            key={knob.id}
            className="bb-knobbar__knob"
            data-knob={knob.id}
            data-target={knob.target}
            title={knob.unsupported ?? `${knob.label} — ${targetCaption()}`}
          >
            <div
              className="bb-knobbar__host"
              ref={(el) => {
                if (el) hostsRef.current.set(knob.id, el);
                else hostsRef.current.delete(knob.id);
              }}
            />
            <span className="bb-knobbar__label">{knob.label}</span>
            <span className="bb-knobbar__value" data-testid={`knob-value-${knob.id}`}>
              {ctx && !knob.unsupported && !indeterminate ? displayKnobValue(ctx, knob) : '—'}
            </span>
            <span className="bb-knobbar__target">{knob.unsupported ? 'unsupported' : targetCaption()}</span>
          </div>
        ))}
      </div>
      {showShrinkToggle && (
        <div className="bb-knobbar__shrink" data-testid="knob-length-shrink">
          <span className="bb-knobbar__shrink-label">Shrink</span>
          <div className="bb-knobbar__opts" role="group" aria-label="What a shorter note does with its freed cells">
            <button
              type="button"
              className={`bb-knobbar__opt${shrink === 'rests' ? ' bb-knobbar__opt--active' : ''}`}
              aria-pressed={shrink === 'rests'}
              title="Shorter notes release their freed cells back to rests; the pattern keeps its length"
              onClick={() => settingTrackerLengthShrink.set('rests')}
            >
              Rests
            </button>
            <button
              type="button"
              className={`bb-knobbar__opt${shrink === 'delete' ? ' bb-knobbar__opt--active' : ''}`}
              aria-pressed={shrink === 'delete'}
              title="Shorter notes delete their freed cells; later cells shift left and the pattern gets shorter"
              onClick={() => settingTrackerLengthShrink.set('delete')}
            >
              Delete
            </button>
          </div>
        </div>
      )}
      {namedPrompt && (
        <div className="bb-knobbar__prompt" role="alertdialog" data-testid="knob-named-prompt"
          aria-label={`Named effect ${namedPrompt.presetName} is used ×${namedPrompt.count}`}>
          <span><strong>{namedPrompt.presetName}</strong> is used ×{namedPrompt.count}. Edit this note only, or all uses?</span>
          <button type="button" className="bb-tracker-panel__btn" onClick={() => commitNamed('note')}>This note only</button>
          <button type="button" className="bb-tracker-panel__btn" onClick={() => commitNamed('all')}>All ×{namedPrompt.count}</button>
          <button type="button" className="bb-tracker-panel__btn" onClick={() => setNamedPrompt(null)}>Cancel</button>
        </div>
      )}
      {truncatePrompt && (
        <div className="bb-knobbar__prompt" role="alertdialog" data-testid="knob-truncate-prompt"
          aria-label="Shrink pattern">
          <span>Shorten pattern from {truncatePrompt.currentLength} to {truncatePrompt.nextLength} steps? Trailing steps are dropped.</span>
          <button type="button" className="bb-tracker-panel__btn" onClick={() => commitTruncate(true)}>Drop steps</button>
          <button type="button" className="bb-tracker-panel__btn" onClick={() => commitTruncate(false)}>Cancel</button>
        </div>
      )}
    </div>
  );
}
