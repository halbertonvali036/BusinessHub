import { hash, memberKey, roleOf, allowed, present, roles } from './access.js';
import { requireThat } from './errors.js';
import { parseMutation } from './validation.js';
import { applyBusinessCommand, initialWorkspace, isEmptyWorkspace } from './domain.js';

const eventKey = (account, id) => hash(`${account}\n${id}`);
const timestamp = () => new Date().toISOString();
const subjectOf = (command) => command.campaignId ?? command.requestId ?? command.workflowId ??
  command.projectId ?? command.taskId ?? command.employeeId ?? command.vacancyId ?? command.candidateId ??
  command.customerId ?? command.leadId ?? command.dealId ?? command.transactionId ??
  command.departmentId ?? command.input?.projectId ?? (command.account ? memberKey(command.account) : '');

function apply(entry, account, role, command) {
  const current = entry.state;
  const key = memberKey(account);
  const member = current.members[key];
  const setMember = (record) => ({ ...current, members: { ...current.members, [key]: record } });
  const history = (target, before, after) => [...(current.roleHistory ?? []), {
    revision: entry.revision + 1, actor: account, account: target, at: timestamp(),
    previousRole: before?.role ?? null, role: after?.role ?? null,
    previousDepartment: before?.departmentId ?? null, departmentId: after?.departmentId ?? null,
  }].slice(-250);
  if (command.type === 'SET_ROLE') {
    requireThat(command.account !== account, 'You cannot change your own role.');
    const target = memberKey(command.account);
    const members = { ...current.members };
    if (command.role) {
      requireThat(Object.hasOwn(members, target) || Object.keys(members).length < 250,
        'The workspace membership limit has been reached.', 'CAPACITY');
      members[target] = { ...members[target], account: command.account, role: command.role,
        departmentId: command.departmentId === undefined
          ? members[target]?.departmentId ?? null : command.departmentId };
    } else {
      requireThat(members[target], 'This account is not a workspace member.', 'NOT_FOUND');
      // Deleting membership also removes its stored preferences and read markers.
      delete members[target];
    }
    requireThat(Object.values(members).some((item) => item.role === 'admin'),
      'The last administrator cannot be removed.', 'FORBIDDEN');
    return { ...current, members,
      roleHistory: history(command.account, current.members[target], members[target]) };
  }
  if (command.type === 'SET_MEMBER_DEPARTMENT') {
    const target = memberKey(command.account);
    requireThat(current.members[target], 'This account is not a workspace member.', 'NOT_FOUND');
    const updated = { ...current.members[target], departmentId: command.departmentId };
    return { ...current, members: { ...current.members, [target]: updated },
      roleHistory: history(command.account, current.members[target], updated) };
  }
  if (command.type === 'UPDATE_SETTINGS') {
    const { orgName, currency, ...preferences } = command.patch;
    let workspace = current.workspace;
    if (orgName !== undefined || currency !== undefined) {
      requireThat(role === 'admin', 'Only an administrator can update organization settings.', 'FORBIDDEN');
      workspace = { ...workspace, settings: { ...workspace.settings, orgName: orgName ?? workspace.settings.orgName } };
    }
    return { ...setMember({ ...member, preferences: { ...member.preferences, ...preferences } }), workspace };
  }
  if (['MARK_NOTIFICATION_READ', 'MARK_ALL_NOTIFICATIONS_READ'].includes(command.type)) {
    const visible = present(entry, account).workspace.notifications.map(({ id }) => id);
    if (command.notificationId) requireThat(visible.includes(command.notificationId), 'Notification not found.', 'NOT_FOUND');
    const read = [...new Set([...(member.read ?? []), ...(command.notificationId ? [command.notificationId] : visible)])]
      .filter((id) => visible.includes(id));
    return setMember({ ...member, read });
  }
  // Profile fields are editable and never used as identity, role, or audit subject.
  const actor = { id: account, name: `Jira member (${role})` };
  const workspace = applyBusinessCommand(current.workspace, command, actor);
  return { ...current, workspace };
}

export function createWorkspaceService(repository, { eligibleUser } = {}) {
  async function getEntry() {
    const entry = await repository.load();
    requireThat(entry, 'A Jira administrator must initialize BusinessHub first.', 'NOT_INITIALIZED');
    return entry;
  }

  return {
    async load(account) {
      return present(await getEntry(), account);
    },
    /** Preview is a copy used solely by present(); no role is persisted and
     * no target user is impersonated. All other services still read real roles. */
    async preview(account, role) {
      const entry = await getEntry();
      requireThat(roleOf(entry.state, account) === 'admin', 'Administrator access required.', 'FORBIDDEN');
      requireThat(roles.includes(role), 'Unknown preview role.');
      const key = memberKey(account);
      return { ...present({ ...entry, state: { ...entry.state, members: {
        ...entry.state.members, [key]: { ...entry.state.members[key], role },
      } } }, account), preview: true, actualRole: 'admin', readOnly: true };
    },
    async roleHistory(account) {
      const entry = await getEntry();
      requireThat(roleOf(entry.state, account) === 'admin', 'Administrator access required.', 'FORBIDDEN');
      return [...(entry.state.roleHistory ?? [])].reverse();
    },
    async bootstrap(account, verifyJiraAdmin) {
      requireThat(await verifyJiraAdmin(), 'Only a Jira administrator can initialize BusinessHub.', 'FORBIDDEN');
      const previous = await repository.load();
      if (previous) return present(previous, account);
      const state = {
        workspace: initialWorkspace(),
        members: { [memberKey(account)]: { account, role: 'admin' } },
      };
      try {
        const revision = await repository.commit(null, state, {
          key: eventKey(account, 'bootstrap'), fingerprint: hash('bootstrap'),
          actor: account, operation: 'BOOTSTRAP', subject: '', timestamp: timestamp(),
        });
        return present({ revision, state }, account);
      } catch (error) {
        // Two Jira admins may open setup together; only revision 1 can win.
        const existing = await repository.load();
        if (existing) return present(existing, account);
        throw error;
      }
    },
    /**
     * Apply a validated workspace command.
     *
     * `options.operation` lets a trusted server-side caller record a more
     * specific audit operation (for example AI_CREATE_TASK) while still using
     * exactly the same validation, authorization, idempotency and projection
     * path as the browser. It is never read from the request payload.
     */
    async mutate(account, payload, options = {}) {
      const { command, requestId, revision, owner } = parseMutation(payload);
      const auditOperation = typeof options.operation === 'string' && /^[A-Z_]{3,40}$/.test(options.operation)
        ? options.operation : command.type;
      const key = eventKey(account, requestId);
      const fingerprint = hash(JSON.stringify(command));
      function verifyReplay(previous) {
        requireThat(previous.fingerprint === fingerprint, 'A request ID cannot be reused for a different action.', 'CONFLICT');
      }
      // Look up the idempotency key first, then load once. A retry therefore
      // performs one state read instead of loading, looking up and loading again.
      const previous = await repository.findRequest(key);
      const initial = await getEntry();
      const role = roleOf(initial.state, account);
      requireThat(allowed(role, owner), 'Your BusinessHub role does not permit this action.', 'FORBIDDEN');
      if (previous) {
        verifyReplay(previous);
        // `initial` was read after the saved request was found, so it already
        // includes that commit; a retry returns current state without a second read.
        return present(initial, account);
      }
      if (command.type === 'SEED_DEMO' && initial.state.workspace.meta.dataSource === 'demo') {
        return present(initial, account);
      }
      // Merging is idempotent. Once the marker is stored (or the workspace is
      // already a pure demo), a retry returns the current revision without
      // writing duplicate records or creating an empty audit revision. An
      // emptied workspace is excluded so the same button can repopulate it.
      if (command.type === 'MERGE_DEMO' && !isEmptyWorkspace(initial.state.workspace) &&
        (initial.state.workspace.meta.dataSource === 'demo' ||
          initial.state.workspace.meta.demoMergedAt)) {
        return present(initial, account);
      }
      requireThat(revision === initial.revision,
        'The workspace changed. Review the latest records before retrying.', 'CONFLICT');
      // Eligibility is checked for every assignment through the shared write
      // service, including calls from the original Settings resolver.
      if (command.type === 'SET_ROLE' && command.role) {
        requireThat(eligibleUser && await eligibleUser(command.account),
          'Choose an active Atlassian user visible in the Jira directory.', 'FORBIDDEN');
      }
      const state = apply(initial, account, role, command);
      try {
        const next = await repository.commit(initial, state, {
          key, fingerprint, actor: account, operation: auditOperation, subject: subjectOf(command), timestamp: timestamp(),
        });
        return present({ revision: next, state }, account);
      } catch (error) {
        const saved = await repository.findRequest(key);
        const current = await getEntry();
        if (saved) {
          verifyReplay(saved);
          return present(current, account);
        }
        requireThat(current.revision === initial.revision,
          'Another user changed the workspace. Review the latest records before retrying.', 'CONFLICT');
        throw error;
      }
    },
    async members(account) {
      const entry = await getEntry();
      requireThat(roleOf(entry.state, account) === 'admin', 'Administrator access required.', 'FORBIDDEN');
      return Object.values(entry.state.members).map(({ account, role, departmentId }) =>
        ({ account, role, departmentId: departmentId ?? null }));
    },
    async audit(account, before = 4_294_967_296) {
      const entry = await getEntry();
      requireThat(roleOf(entry.state, account) === 'admin', 'Administrator access required.', 'FORBIDDEN');
      requireThat(Number.isSafeInteger(before) && before > 0 && before <= 4_294_967_296, 'Invalid audit cursor.');
      return repository.audit(before);
    },
  };
}
