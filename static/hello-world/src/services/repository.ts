import type { BusinessHubAction } from '../store/reducer';
import type { Candidate, Deal, WorkspaceState } from '../types';

export type WorkspaceRole = 'admin' | 'hr' | 'marketing' | 'finance' | 'sales' | 'operations' | 'employee' | 'viewer';
export type WorkspaceSession = { revision: number; role: WorkspaceRole; accountId: string; workspace: WorkspaceState };
export type AuditPage = {
  items: Array<{ revision: number; actor: string; operation: string; subject: string; recorded_at: string }>;
  next: number | null;
};
export type WorkspaceCommand = BusinessHubAction
  | { type: 'SEED_DEMO' }
  | { type: 'MERGE_DEMO' }
  | { type: 'SET_ROLE'; account: string; role: WorkspaceRole | null }
  | { type: 'SET_DEPARTMENT_BUDGET'; departmentId: string; amount: number }
  | { type: 'POST_TRANSACTION'; transactionId: string }
  | { type: 'CREATE_CANDIDATE'; input: Omit<Candidate, 'id' | 'appliedAt'> }
  | { type: 'UPDATE_CANDIDATE'; candidateId: string; patch: Partial<Candidate> }
  | { type: 'DELETE_CANDIDATE'; candidateId: string }
  | { type: 'DELETE_VACANCY'; vacancyId: string }
  | { type: 'DELETE_CUSTOMER'; customerId: string }
  | { type: 'UPDATE_DEAL'; dealId: string; patch: Partial<Deal> }
  | { type: 'DELETE_DEAL'; dealId: string };

type Result<T> = { ok: true; data: T } | { ok: false; message: string; code: string };
export class RepositoryError extends Error {
  constructor(message: string, readonly code: string) { super(message); }
}

export async function invokeWorkspace<T>(method: string, payload?: Record<string, unknown>): Promise<T> {
  if (window.top === window.self) {
    throw new RepositoryError('Open BusinessHub from Jira to access the shared workspace.', 'NOT_IN_JIRA');
  }
  const { invoke } = await import('@forge/bridge');
  const response = await invoke<Result<T>>(method, payload);
  if (!response || typeof response !== 'object' || !('ok' in response)) {
    throw new RepositoryError('The workspace returned an unexpected response.', 'UNAVAILABLE');
  }
  const reply = response;
  if (!reply.ok) throw new RepositoryError(reply.message, reply.code);
  return reply.data;
}

function commandPayload(action: WorkspaceCommand): Record<string, unknown> {
  // Some forms still carry a local actor for presentation. Only the trusted
  // Forge resolver context determines the actual caller.
  const command: Record<string, unknown> = { ...action };
  delete command.actor;
  if (action.type === 'CREATE_EXPENSE_REQUEST') {
    const { departmentId, title, amount, projectId, decisionNote } = action.input;
    command.input = { departmentId, title, amount, projectId, category: decisionNote?.replace(/^Category: /, '') || undefined };
  }
  if (action.type === 'CREATE_LEAVE_REQUEST') {
    const { employeeId, type, startDate, endDate, reason } = action.input;
    command.input = { employeeId, type, startDate, endDate, reason };
  }
  if (action.type === 'UPDATE_TASK') {
    command.patch = { ...action.patch, assigneeId: action.patch.assigneeId ?? null };
  }
  if (action.type === 'UPDATE_EMPLOYEE') {
    const { managerId, phone, ...patch } = action.patch;
    command.patch = { ...patch, managerId: managerId ?? null, phone: phone ?? null };
  }
  return command;
}

export const repository = {
  load: () => invokeWorkspace<WorkspaceSession>('workspace.load'),
  bootstrap: () => invokeWorkspace<WorkspaceSession>('workspace.bootstrap'),
  members: () => invokeWorkspace<Array<{ account: string; role: WorkspaceRole }>>('workspace.members'),
  audit: (before?: number) => invokeWorkspace<AuditPage>('workspace.audit', before === undefined ? {} : { before }),
  async mutate(action: WorkspaceCommand, revision: number) {
    const payload = { requestId: crypto.randomUUID(), revision, command: commandPayload(action) };
    try {
      return await invokeWorkspace<WorkspaceSession>('workspace.mutate', payload);
    } catch (error) {
      // A lost response can be retried using the same idempotency key. A
      // server-side validation, authorization or version conflict is final.
      if (error instanceof RepositoryError && error.code !== 'UNAVAILABLE') throw error;
      return invokeWorkspace<WorkspaceSession>('workspace.mutate', payload);
    }
  },
};
