/**
 * Glass built-in Select Model (`openModelPicker`).
 *
 * Default ⌘' is Toggle Line Comment while the prompt has editorTextFocus.
 * F6 (`workbench.action.focusNextPart`, VS Code key 64) has no when-clause,
 * so it can clear that focus; then ⌘' (VS Code key 2138) is Select Model.
 */

export const SELECT_MODEL_COMMAND = "openModelPicker";

export const FOCUS_NEXT_PART_SHORTCUT = {
  key: "f6",
  modifiers: [] as const,
};

export const SELECT_MODEL_SHORTCUT = {
  key: "'",
  modifiers: ["command"] as const,
};
