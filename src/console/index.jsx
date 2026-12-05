import React, { useEffect, useRef, useState } from 'react';
import ForgeReconciler, {
  Button, ButtonGroup, DynamicTable, Heading, Inline, Label, Lozenge,
  Modal, ModalBody, ModalFooter, ModalHeader, ModalTitle, ModalTransition,
  SectionMessage, Select, Spinner, Stack, Text, Textfield, User,
} from '@forge/react';
import { invoke, router, rovo } from '@forge/bridge';
import Intelligence from '../intelligence/index.jsx';

/** This scoped UI Kit resource is separate from the existing Custom UI app.
 * Every screen is backed by a role-checked resolver. UI state never establishes
 * an identity, grants a role, or authorizes a preview write. */
async function call(method, payload = {}) {
  const response = await invoke(`roles.${method}`, payload);
  if (!response || typeof response !== 'object' || !('ok' in response)) {
    throw new Error('The server returned an unexpected response.');
  }
  if (response.ok !== true || !('data' in response)) {
    throw new Error('message' in response && typeof response.message === 'string'
      ? response.message : 'The request was not completed.');
  }
  return response.data;
}
const option = (value) => ({ label: value, value });
const title = (value) => value.replaceAll('_', ' ').replaceAll('-', ' ');

function Console() {
  const [model, setModel] = useState(null);
  const [previewRole, setPreviewRole] = useState('employee');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [tab, setTab] = useState('Dashboard');
  const [members, setMembers] = useState([]);
  const [history, setHistory] = useState([]);
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState(null);
  const [departmentFilter, setDepartmentFilter] = useState(null);
  const [directory, setDirectory] = useState([]);
  const [next, setNext] = useState(null);
  const [target, setTarget] = useState(null);
  const [assignedRole, setAssignedRole] = useState('viewer');
  const [department, setDepartment] = useState(null);
  const [confirmation, setConfirmation] = useState(null);
  const [enabled, setEnabled] = useState(false);
  // An epoch prevents late requests from restoring a more privileged screen
  // after a user enters preview or exits the view.
  const epoch = useRef(0);
  const inFlight = useRef(false);

  async function run(operation) {
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    setError('');
    try { await operation(); }
    catch (reason) { setError(reason.message); }
    finally { inFlight.current = false; setBusy(false); }
  }

  async function load(role) {
    const version = ++epoch.current;
    setModel(null);
    setMembers([]);
    setHistory([]);
    setDirectory([]);
    setTarget(null);
    setConfirmation(null);
    setTab('Dashboard');
    const result = await call('load', role ? { previewRole: role } : {});
    if (version === epoch.current) setModel(result);
  }

  useEffect(() => {
    void run(() => load());
    void rovo.isEnabled().then(setEnabled).catch(() => setEnabled(false));
    return () => { epoch.current++; };
  }, []);

  const preview = model?.preview === true;
  const administrator = model?.role === 'admin' && !preview;
  const roleOptions = model?.roles ?? [];
  const departmentOptions = (model?.departments ?? []).map(option);

  async function openWorkspace(route) {
    if (preview) return;
    const url = await router.getUrl({ target: 'module', moduleKey: 'businesshub-hello-world-page' });
    if (!url) throw new Error('Open BusinessHub from Jira Apps navigation.');
    url.hash = `/${route}`;
    await router.navigate(url.toString());
  }

  async function selectTab(name) {
    setTab(name);
    if (name === 'Members') setMembers(await call('members'));
    if (name === 'History') setHistory(await call('history'));
  }

  function edit(member) {
    if (!administrator) return;
    setTarget(member.account);
    setAssignedRole(member.role);
    setDepartment(member.departmentId);
    setConfirmation(null);
  }

  async function search(startAt = 0) {
    if (!administrator) return;
    const result = await call('search', { query, startAt });
    setDirectory(startAt ? [...directory, ...result.users] : result.users);
    setNext(result.next);
  }

  function review() {
    if (!administrator || !target) return;
    const self = target === model.accountId;
    // The stable UUID is created when reviewing, not on every retry. Losing a
    // response must not create another audit event or replay a different edit.
    setConfirmation({
      requestId: crypto.randomUUID(), revision: model.revision,
      command: self
        ? { type: 'SET_MEMBER_DEPARTMENT', account: target, departmentId: department }
        : { type: 'SET_ROLE', account: target,
          role: assignedRole === 'remove' ? null : assignedRole, departmentId: department },
    });
  }

  async function save() {
    if (!administrator || !confirmation) return;
    await call('save', confirmation);
    setNotice('Assignment saved. Role changes apply on the next authorized request.');
    await load();
  }

  return (
    <Stack space="space.300">
      <Heading as="h1">BusinessHub role console</Heading>
      <Text>Workspace-wide access and dashboards. This console is not limited to the Jira project hosting it.</Text>
      {error && <SectionMessage appearance="error" title="Request not completed">
        <Text>{error}</Text>
        {!model && <Button onClick={() => run(() => load())} isDisabled={busy}>Retry</Button>}
      </SectionMessage>}
      {notice && <SectionMessage appearance="success"><Text>{notice}</Text></SectionMessage>}
      {busy && <Spinner label="Loading role console" />}
      {model && <>
        <Inline space="space.200">
          <Lozenge>{model.permissions.name}</Lozenge>
          <Text>Revision {model.revision}</Text>
        </Inline>
        {preview && <SectionMessage appearance="warning" title="Read-only role preview">
          <Text>Previewing {model.permissions.name}. Your real administrator role is unchanged.
            This is a role projection, not another user's personal data. Writes, Jira and Rovo launches are disabled.</Text>
          <Button onClick={() => run(() => load())} isDisabled={busy}>Exit Preview</Button>
        </SectionMessage>}
        {model.actualRole === 'admin' && <Inline space="space.200">
          <Label labelFor="preview-role">Preview as Role</Label>
          <Select inputId="preview-role" options={roleOptions}
            value={roleOptions.find((item) => item.value === previewRole)}
            onChange={(item) => setPreviewRole(item.value)} isDisabled={busy} />
          <Button onClick={() => run(() => load(previewRole))} isDisabled={busy}>Enter Preview</Button>
        </Inline>}
        <ButtonGroup>
          {['Dashboard', 'Permissions', ...(!preview ? ['Intelligence'] : []), ...(administrator ? ['Members', 'History'] : [])].map((name) =>
            <Button key={name} appearance={tab === name ? 'primary' : 'default'}
              onClick={() => run(() => selectTab(name))} isDisabled={busy}>{name}</Button>)}
        </ButtonGroup>
        {tab === 'Intelligence' && !preview && <Intelligence />}

        {tab === 'Dashboard' && <Stack space="space.200">
          <Heading as="h2">{model.dashboard.title}</Heading>
          <Text>{model.dashboard.message}</Text>
          {model.dashboard.stats.length > 0 && <DynamicTable
            caption="Role-specific statistics"
            head={{ cells: [{ key: 'metric', content: 'Metric' }, { key: 'value', content: 'Value' }] }}
            rows={model.dashboard.stats.map((stat, index) => ({
              key: String(index), cells: [{ key: 'metric', content: stat.label }, { key: 'value', content: stat.value }],
            }))} />}
          <Heading as="h3">Available navigation</Heading>
          <Text>Department work remains in the existing BusinessHub screens.</Text>
          <ButtonGroup>
            {model.permissions.navigation.map((route) =>
              <Button key={route} isDisabled={preview || busy}
                onClick={() => run(() => openWorkspace(route))}>{title(route)}</Button>)}
          </ButtonGroup>
          <Button isDisabled={preview || busy || !enabled}
            onClick={() => run(() => rovo.open({
              type: 'forge', agentKey: 'businesshub-ai', agentName: 'BusinessHub AI',
            }))}>Open BusinessHub AI in Rovo</Button>
          {!enabled && <Text>Rovo enablement could not be confirmed for this view.</Text>}
        </Stack>}

        {tab === 'Permissions' && <Stack space="space.200">
          <Heading as="h2">Permissions for {model.permissions.name}</Heading>
          <Text>Department assignment describes organization membership; it does not grant access.
            Jira and Rovo always use your actual account permissions outside preview.</Text>
          <Heading as="h3">Available operations</Heading>
          {model.permissions.commands.map((name) => <Text key={name}>{title(name)}</Text>)}
          <Heading as="h3">Restricted information</Heading>
          {model.permissions.restrictions.length === 0 ? <Text>No BusinessHub role restrictions. Jira permissions still apply.</Text>
            : model.permissions.restrictions.map((name) => <Text key={name}>{name}</Text>)}
        </Stack>}

        {tab === 'Members' && administrator && <Stack space="space.200">
          <Heading as="h2">Find users and manage assignments</Heading>
          <Label labelFor="user-query">Directory name or member account ID</Label>
          <Textfield id="user-query" value={query} onChange={(event) => {
            setQuery(event.target.value); setDirectory([]); setNext(null);
          }} isDisabled={busy} />
          <Inline space="space.200">
            <Button onClick={() => run(() => search())} isDisabled={busy || query.trim().length < 2}>Search Atlassian users</Button>
            <Button onClick={() => run(async () => setMembers(await call('members', {
              query, ...(filter ? { role: filter } : {}), ...(departmentFilter ? { departmentId: departmentFilter } : {}),
            })))} isDisabled={busy}>Filter members</Button>
          </Inline>
          <Label labelFor="role-filter">Role filter</Label>
          <Select inputId="role-filter" options={roleOptions} isClearable
            value={roleOptions.find((item) => item.value === filter) ?? null}
            onChange={(item) => setFilter(item?.value ?? null)} />
          <Label labelFor="department-filter">Department filter</Label>
          <Select inputId="department-filter" options={departmentOptions} isClearable
            value={departmentOptions.find((item) => item.value === departmentFilter) ?? null}
            onChange={(item) => setDepartmentFilter(item?.value ?? null)} />
          <Text>Directory search requires Jira Browse users permission and returns active Atlassian accounts.
            Member filtering uses account IDs. Directory results identify people by display name.</Text>
          {directory.map((user) => <Inline key={user.accountId} space="space.200">
            <Text>{user.displayName}</Text>
            <User accountId={user.accountId} />
            <Button isDisabled={busy} onClick={() => run(async () => {
              const existing = (await call('members', { query: user.accountId }))
                .find((member) => member.account === user.accountId);
              edit(existing ?? { account: user.accountId, role: 'viewer', departmentId: null });
            })}>Select user</Button>
          </Inline>)}
          {next !== null && <Button onClick={() => run(() => search(next))} isDisabled={busy}>More users</Button>}
          <DynamicTable caption="Workspace members" rowsPerPage={10}
            head={{ cells: ['User', 'Role', 'Department', 'Permissions', 'Edit'].map((name) => ({ key: name, content: name })) }}
            rows={members.map((member) => ({ key: member.account, cells: [
              { key: 'User', content: <User accountId={member.account} /> },
              { key: 'Role', content: member.permissions.name },
              { key: 'Department', content: member.departmentId ?? 'Unassigned' },
              { key: 'Permissions', content: member.permissions.navigation.join(', ') },
              { key: 'Edit', content: <Button isDisabled={busy} onClick={() => edit(member)}>Edit assignment</Button> },
            ] }))} />
          {target && <Stack space="space.200">
            <Heading as="h3">Assignment</Heading>
            <User accountId={target} />
            <Label labelFor="assigned-role">BusinessHub role</Label>
            <Select inputId="assigned-role"
              options={[...roleOptions, { label: 'Remove workspace access', value: 'remove' }]}
              value={[...roleOptions, { label: 'Remove workspace access', value: 'remove' }].find((item) => item.value === assignedRole)}
              onChange={(item) => setAssignedRole(item.value)}
              isDisabled={busy || target === model.accountId} />
            <Label labelFor="assigned-department">Department assignment</Label>
            <Select inputId="assigned-department" options={departmentOptions} isClearable
              value={departmentOptions.find((item) => item.value === department) ?? null}
              onChange={(item) => setDepartment(item?.value ?? null)} isDisabled={busy} />
            {target === model.accountId && <Text>You can change your own department, but not your own role.</Text>}
            <Button onClick={review} isDisabled={busy}>Review assignment</Button>
          </Stack>}
        </Stack>}

        {tab === 'History' && administrator && <Stack space="space.200">
          <Heading as="h2">Role assignment history</Heading>
          <Text>The latest 250 detailed role and department changes since Phase 5. Earlier operation metadata
            remains in Settings → Audit trail.</Text>
          <DynamicTable rowsPerPage={10}
            head={{ cells: ['Revision', 'By', 'User', 'Role change', 'Department change', 'Time'].map((name) => ({ key: name, content: name })) }}
            rows={history.map((item) => ({ key: String(item.revision), cells: [
              { key: 'Revision', content: item.revision },
              { key: 'By', content: <User accountId={item.actor} /> },
              { key: 'User', content: <User accountId={item.account} /> },
              { key: 'Role change', content: `${item.previousRole ?? 'None'} → ${item.role ?? 'None'}` },
              { key: 'Department change', content: `${item.previousDepartment ?? 'None'} → ${item.departmentId ?? 'None'}` },
              { key: 'Time', content: item.at },
            ] }))} />
        </Stack>}
      </>}
      <ModalTransition>
        {confirmation && administrator && <Modal onClose={() => { if (!busy) setConfirmation(null); }}>
          <ModalHeader><ModalTitle>Confirm assignment</ModalTitle></ModalHeader>
          <ModalBody>
            <Stack space="space.200">
              <User accountId={confirmation.command.account} />
              <Text>Role: {confirmation.command.type === 'SET_MEMBER_DEPARTMENT'
                ? 'Unchanged' : confirmation.command.role ?? 'Remove workspace access'}</Text>
              <Text>Department: {confirmation.command.departmentId ?? 'Unassigned'}</Text>
              <Text>This changes real workspace access and is recorded in the audit history.</Text>
              {error && <SectionMessage appearance="error"><Text>{error}</Text></SectionMessage>}
            </Stack>
          </ModalBody>
          <ModalFooter>
            <Button onClick={() => setConfirmation(null)} isDisabled={busy}>Cancel</Button>
            <Button appearance="primary" onClick={() => run(save)} isDisabled={busy}>Confirm assignment</Button>
          </ModalFooter>
        </Modal>}
      </ModalTransition>
    </Stack>
  );
}

ForgeReconciler.render(<Console />);
