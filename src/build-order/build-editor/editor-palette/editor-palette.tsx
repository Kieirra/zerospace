import { useState } from 'react';
import { ActionPalette } from '../../action-palette/action-palette.tsx';
import { INITIAL_EDITOR_STATE, editorReducer } from '../build-editor.reducer.ts';
import { readAutoRequires, saveAutoRequires } from '../build-editor.storage.ts';
import { toAddAction } from './editor-palette.helpers.ts';
import type { Dispatch, ReactNode } from 'react';
import type { Build, BuildEntity } from '../../build-order.types.ts';
import type { SimulationContext, SimulationResult } from '../../engine/engine.types.ts';
import type { EditorAction } from '../build-editor.reducer.ts';

interface EditorPaletteProps {
  build: Build;
  // Chip selected on the timeline: a unit added goes on its lane when that building can make it.
  selectedStepUid: string | null;
  context: SimulationContext;
  // Simulation of `build`: when a place for a turret is free.
  result: SimulationResult;
  // Top right of the panel header (the fold button).
  headerAction?: ReactNode;
  dispatch: Dispatch<EditorAction>;
  // The steps a Requires click added: they become the selection.
  onChainAdded: (uids: string[]) => void;
}

// 'Add step' of the editor: a click adds the step of `toAddAction`, a turret where a place is free in `result`
// (Mazar 2026-11-21); the steps a chain of Add requirements adds become the selection (US-010).
export const EditorPalette = ({ build, selectedStepUid, context, result, headerAction, dispatch, onChainAdded }: EditorPaletteProps) => {
  const [isAutoRequires, setIsAutoRequires] = useState(readAutoRequires);
  const changeAutoRequires = (isChecked: boolean) => {
    setIsAutoRequires(isChecked);
    saveAutoRequires(isChecked);
  };
  const add = (entity: BuildEntity) => {
    const action = toAddAction(entity, build, context, selectedStepUid, isAutoRequires, result);
    if (!action) return;
    dispatch(action);
    if (action.type === 'add-chain') onChainAdded(editorReducer({ ...INITIAL_EDITOR_STATE, build }, action).lastAddedUids);
  };
  return (
    <ActionPalette
      key={build.factionId}
      build={build}
      context={{ ...context, lanes: result.lanes }}
      selectedStepUid={selectedStepUid}
      headerAction={headerAction}
      isAutoRequires={isAutoRequires}
      onAutoRequiresChange={changeAutoRequires}
      onAdd={add}
    />
  );
};
