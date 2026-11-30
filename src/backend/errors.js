export class WorkspaceError extends Error {
  constructor(code, message) {
    super(message);
    this.code = code;
  }
}

export function requireThat(condition, message, code = 'INVALID') {
  if (!condition) throw new WorkspaceError(code, message);
}
