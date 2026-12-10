// The preset editor and the delete confirmation, as App.tsx of dove-conviene
// kept them: opened from any page, shown by the Volantini layout.
import { copyName, EMPTY_DRAFT, type Preset, type PresetDraft } from '@rc/dc/model';
import { useState } from 'react';

export type EditorMode = 'create' | 'duplicate' | 'edit';

/** What the pages call to open the dialogs. */
export interface EditorOpeners {
  openCreate(): void;
  openEdit(id: string): void;
  openDuplicate(id: string): void;
  requestDelete(id: string): void;
}

/** What the layout needs to show the dialogs. */
export interface PresetDialogs {
  /** The editor keeps its last content while it closes (no title flicker). */
  editor: {
    open: boolean;
    mode: EditorMode;
    /** The edited preset, which may keep its own name. */
    editingId?: string | undefined;
    initial: PresetDraft;
  };
  setEditorOpen(open: boolean): void;
  /** Edits the preset, or creates one (a duplicate too). */
  saveEditor(draft: PresetDraft): void;
  /** The name is kept after the delete, so the closing dialog doesn't read «». */
  deleting: { open: boolean; name: string };
  closeDelete(): void;
  confirmDelete(): void;
}

interface PresetActions {
  create(draft: PresetDraft): void;
  update(id: string, draft: PresetDraft): void;
  remove(id: string): void;
}

export function usePresetEditor(
  presets: readonly Preset[],
  actions: PresetActions,
): { editor: EditorOpeners; dialogs: PresetDialogs } {
  const [editor, setEditor] = useState<PresetDialogs['editor']>({
    open: false,
    mode: 'create',
    initial: EMPTY_DRAFT,
  });
  const [deletePresetId, setDeletePresetId] = useState<string | null>(null);
  const [deleteName, setDeleteName] = useState('');

  const draftOf = (id: string): PresetDraft | null => {
    const p = presets.find((x) => x.id === id);
    return p ? { name: p.name, retailers: p.retailers, products: p.products } : null;
  };

  // Opens over the current page: created from Risultati, you stay there,
  // ready to search the new preset.
  const openCreate = () => setEditor({ open: true, mode: 'create', initial: EMPTY_DRAFT });

  const openEdit = (id: string) => {
    const initial = draftOf(id);
    if (!initial) return;
    setEditor({ open: true, mode: 'edit', editingId: id, initial });
  };

  const openDuplicate = (id: string) => {
    const source = draftOf(id);
    if (!source) return;
    setEditor({
      open: true,
      mode: 'duplicate',
      initial: { ...source, name: copyName(presets, source.name) },
    });
  };

  const requestDelete = (id: string) => {
    setDeleteName(presets.find((p) => p.id === id)?.name ?? '');
    setDeletePresetId(id);
  };

  const saveEditor = (draft: PresetDraft) => {
    if (editor.mode === 'edit' && editor.editingId) actions.update(editor.editingId, draft);
    else actions.create(draft);
  };

  const confirmDelete = () => {
    if (!deletePresetId) return;
    actions.remove(deletePresetId);
    setDeletePresetId(null);
  };

  return {
    editor: { openCreate, openEdit, openDuplicate, requestDelete },
    dialogs: {
      editor,
      setEditorOpen: (open) => setEditor((e) => ({ ...e, open })),
      saveEditor,
      deleting: { open: deletePresetId !== null, name: deleteName },
      closeDelete: () => setDeletePresetId(null),
      confirmDelete,
    },
  };
}
