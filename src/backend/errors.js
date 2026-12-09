export class WorkspaceError extends Error {
  constructor(code, message) {
    super(message);
    this.code = code;
  }
}

export function requireThat(condition, message, code = 'INVALID') {
  if (!condition) throw new WorkspaceError(code, message);
}

/**
 * Turn zod validation issues into diagnostics that can be logged and returned to
 * a Rovo model: the field names that need correcting and up to three hints.
 *
 * Unknown-object-key issues carry their names in `issue.keys` rather than
 * `issue.path`, so both shapes are read. The generic `request` fallback keeps the
 * list non-empty for cross-field refinements.
 */
export function describeIssues(error) {
  const fields = new Set();
  const hints = new Set();
  for (const issue of error?.issues ?? []) {
    const path = Array.isArray(issue.path) ? issue.path.join('.') : '';
    if (path) fields.add(path);
    if (Array.isArray(issue.keys)) issue.keys.forEach((key) => fields.add(String(key)));
    if (typeof issue.message === 'string' && issue.message.length > 0) hints.add(issue.message);
  }
  if (fields.size === 0) fields.add('request');
  return { fields: [...fields], hints: [...hints].slice(0, 3) };
}
