import type { CommunityCourseDetail } from '../../community/types';
import type {
  CustomItem,
  CustomItemKind,
  CustomLevelDoc,
  CustomPropKind,
  ValidationIssue,
} from '../../sim/custom-level';
import type { AlignMode } from '../operations';
import type { PrefabDef } from '../prefabs';
import type { EditorSelection } from '../selection';
import type { RepeatSettings, SnapSettings } from '../settings';
import type { AutosaveSnapshot, SavedBlueprint } from '../storage';
import type { TerrainBrushSettings } from '../terrain-brush';
import type {
  DocumentLoadRequest,
  EditorMode,
  EditorTool,
  EditorViewportBounds,
  EditorWelcomeState,
  TerrainGenOptions,
  TerrainStampKind,
} from '../types';

export type {
  DocumentLoadOrigin,
  DocumentLoadRequest,
  DocumentLoadSource,
  EditorMode,
  EditorViewportBounds,
  EditorWelcomeState,
  TerrainGenOptions,
  TerrainStampKind,
} from '../types';

export interface EditorUiCallbacks {
  onToolChange: (tool: EditorTool) => void;
  onPlaceKindChange: (kind: CustomItemKind, propKind?: CustomPropKind) => void;
  onMutate: (mutator: (doc: CustomLevelDoc) => void, commitHistory: boolean) => void;
  onUndo: () => void;
  onRedo: () => void;
  onPlaytest: (fromCamera: boolean) => void;
  onStopPlaytest: () => void;
  onStartVerify: () => void;
  onLoadDoc: (doc: CustomLevelDoc, request?: DocumentLoadRequest) => void;
  onSaveBlueprint: () => void;
  onSaveAsNewBlueprint: () => void;
  onDeleteBlueprint: (id: string) => boolean | void;
  onDuplicateItem: (id: string) => void;
  onDeleteItem: (id: string) => void;
  onDeleteNode?: (index: number) => void;
  onDeleteNodes?: (indices: number[]) => void;
  onFocusX: (x: number) => void;
  onPanToX: (x: number) => void;
  onZoomReset: () => void;
  onGenerateTerrain: (opts: TerrainGenOptions) => void;
  onApplyTerrainStamp: (stamp: TerrainStampKind) => void;
  onRandomizeLook: () => void;
  onResetLevel: (kind: 'items' | 'blank') => void;
  onExit: () => void;
  onNewMountain: () => void;
  onContinueEditing: () => void;
  onStartOrientation: () => void;
  onClearSelection: () => void;
  onDropPlace: (kind: CustomItemKind, clientX: number, clientY: number, propKind?: CustomPropKind) => void;
  onCue?: (cue: 'paper' | 'start' | 'stamp' | 'chime') => void;
  onPrefabPlace?: (id: string) => void;
  onSavePrefab?: (name: string, includeTerrain: boolean) => void;
  onRenamePrefab?: (id: string, name: string) => void;
  onDeletePrefab?: (id: string) => void;
  onSnapChange?: (settings: Partial<SnapSettings>) => void;
  onBrushChange?: (settings: Partial<TerrainBrushSettings>) => void;
  onRepeatChange?: (settings: Partial<RepeatSettings>) => void;
  onRepeatSelectedItem?: (id: string) => void;
  onClearRepeatTemplate?: () => void;
  onAlignSelection?: (mode: AlignMode) => void;
  onDistributeSelection?: (axis: 'x' | 'y') => void;
  onSetSelectionLocked?: (locked: boolean) => void;
  onDuplicateSelection?: () => void;
  onDeleteSelection?: () => void;
  onPasteFromClipboard?: () => void;
  onCopySelection?: () => void;
  onCutSelection?: () => void;
  onToggleItemLock?: (id: string, locked: boolean) => void;
  onToggleLinkPick?: (padId: string) => void;
  getLinkingPadId?: () => string | null;
  onPublishCourse?: (opts: {
    title: string;
    author: string;
    description: string;
    allowRemix: boolean;
  }) => Promise<CommunityCourseDetail>;
  onImportCourseById?: (idOrCode: string) => Promise<void>;
}

export interface EditorUiState {
  doc: CustomLevelDoc;
  mode: EditorMode;
  tool: EditorTool;
  placeKind: CustomItemKind;
  placePropKind?: CustomPropKind;
  selection: EditorSelection;
  issues: readonly ValidationIssue[];
  canUndo: boolean;
  canRedo: boolean;
  blueprints: readonly SavedBlueprint[];
  autosaveSnapshots?: readonly AutosaveSnapshot[];
  storageAvailable?: boolean;
  dirty: boolean;
  viewportBounds?: EditorViewportBounds | null;
  statusToast?: string;
  clearCheckResult?: { passed: boolean; clearTimeMs?: number } | null;
  welcome?: EditorWelcomeState;
  prefabs?: readonly PrefabDef[];
  activePrefabId?: string | null;
  snap?: SnapSettings;
  brush?: TerrainBrushSettings;
  repeat?: RepeatSettings;
  repeatTemplate?: CustomItem | null;
  hasClipboard?: boolean;
}
