export type WorkspaceMode = "draw" | "piece" | "layout";

/** Mode is shell state. The document object is returned as the same reference. */
export function switchMode<T>(
  shell: { mode: WorkspaceMode; document: T },
  mode: WorkspaceMode,
): { mode: WorkspaceMode; document: T } {
  return { mode, document: shell.document };
}
