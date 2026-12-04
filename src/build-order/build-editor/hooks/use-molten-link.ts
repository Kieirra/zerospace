import { useMemo, useState } from 'react';
import { INITIAL_EDITOR_STATE, editorReducer } from '../build-editor.reducer.ts';
import { hasMoltenCore, hasMoltenForms, toMoltenPick } from '../build-editor.molten.ts';
import type { Dispatch } from 'react';
import type { Build, BuildCatalog } from '../../build-order.types.ts';
import type { TimelineEditing } from '../../timeline/timeline-editing.ts';
import type { EditorAction } from '../build-editor.reducer.ts';
import type { MoltenPick } from '../build-editor.molten.ts';

interface MoltenLinkOptions {
  build: Build;
  catalog: BuildCatalog;
  // The editing of the timeline, outside the mode.
  editing: TimelineEditing;
  dispatch: Dispatch<EditorAction>;
  // The form made or moved, selected once linked.
  onLinked: (formUid: string) => void;
}

const INACTIVE = { isActive: false, picked: null } as const;

// Molten button (Mazar 2026-12-02): once pressed, a click on a unit that can turn molten and a click on a Molten Core, in
// either order, link them with a molten form; the mode then ends. Escape or the button again leaves it; a click on any
// other mark does nothing. Off without a Molten Core in the build.
export const useMoltenLink = ({ build, catalog, editing, dispatch, onLinked }: MoltenLinkOptions) => {
  const [state, setState] = useState<{ isActive: boolean; picked: MoltenPick }>(INACTIVE);
  const canLink = hasMoltenCore(build, catalog);
  // The last Molten Core gone (removed, undone, another faction): the mode ends, it never comes back on its own.
  if (state.isActive && !canLink) setState(INACTIVE);
  const isActive = state.isActive && canLink;
  // A step picked then removed is forgotten.
  const picked = state.picked && toMoltenPick(build, state.picked.uid, catalog) ? state.picked : null;
  const cancel = () => setState(INACTIVE);

  const pick = (uid: string) => {
    const clicked = toMoltenPick(build, uid, catalog);
    if (clicked === null) return;
    if (picked === null || picked.kind === clicked.kind) {
      setState({ isActive: true, picked: clicked });
      return;
    }
    const unitUid = clicked.kind === 'unit' ? clicked.uid : picked.uid;
    const coreUid = clicked.kind === 'core' ? clicked.uid : picked.uid;
    const action = { type: 'link-molten' as const, unitUid, coreUid, catalog };
    const next = editorReducer({ ...INITIAL_EDITOR_STATE, build }, action).build;
    dispatch(action);
    setState(INACTIVE);
    const form = next?.queued.findLast((step) => step.unitUid === unitUid && step.producerUid === coreUid);
    if (form) onLinked(form.uid);
  };

  // The timeline while the mode is on: a click picks, nothing is dragged nor selected by a rectangle. Memoized: the
  // timeline redraws only when the build, the selection or the mode change.
  const isAvailable = hasMoltenForms(catalog);
  const linking = useMemo<TimelineEditing>(() => {
    // Xol only: no button for a faction without molten forms.
    if (!isAvailable) return editing;
    const onToggle = () => setState((current) => (current.isActive ? INACTIVE : { isActive: true, picked: null }));
    const moltenLink = { isActive, isDisabled: !canLink, onToggle };
    if (!isActive) return { ...editing, moltenLink };
    return {
      ...editing,
      moltenLink,
      selectedUids: new Set(picked ? [picked.uid] : []),
      onSelect: pick,
      onToggle: pick,
      onSelectRect: () => undefined,
      canDrag: () => false,
      // A molten chip or a click handle is pressed without asking canDrag: their drop does nothing either.
      previewDrop: () => null,
      onDrop: () => undefined,
    };
  }, [editing, isAvailable, isActive, canLink, picked, build, catalog]);

  return { isActive, cancel, editing: linking };
};
