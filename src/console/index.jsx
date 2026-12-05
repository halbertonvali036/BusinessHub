import React, { useEffect, useRef, useState } from 'react';
import ForgeReconciler, {
  Button, ButtonGroup, DynamicTable, Heading, Inline, Label, Lozenge,
  Modal, ModalBody, ModalFooter, ModalHeader, ModalTitle, ModalTransition,
  SectionMessage, Select, Spinner, Stack, Text, Textfield, User,
} from '@forge/react';
import { invoke, router, rovo } from '@forge/bridge';
import Intelligence from '../intelligence/index.jsx';
import { consoleDate, consoleTranslator, languages } from './i18n.js';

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
  const [locale, setLocale] = useState('en');
  const t = consoleTranslator(locale);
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
    if (version === epoch.current) {
      setModel(result);
      setLocale(result.language ?? 'en');
    }
  }

  useEffect(() => {
    void run(() => load());
    void rovo.isEnabled().then(setEnabled).catch(() => setEnabled(false));
    return () => { epoch.current++; };
  }, []);

  const preview = model?.preview === true;
  const administrator = model?.role === 'admin' && !preview;
  const roleOptions = (model?.roles ?? []).map((item) => ({ ...item, label: t(item.label) }));
  const departmentOptions = (model?.departments ?? []).map((value) => ({ label: t(value), value }));
  const departmentLabel = (value) => t(value ?? 'Unassigned');
  const roleLabel = (value) => roleOptions.find((item) => item.value === value)?.label ?? t(value ?? 'None');
  const assignmentOptions = [...roleOptions, { label: t('Remove workspace access'), value: 'remove' }];

  async function saveLanguage(language) {
    if (!model || preview || language === locale) return;
    const response = await invoke('workspace.mutate', {
      revision: model.revision, requestId: crypto.randomUUID(),
      command: { type: 'UPDATE_SETTINGS', patch: { language } },
    });
    if (!response?.ok) {
      // Keep the current tab and refresh the revision for a retry if someone
      // changed the workspace while the console was open.
      const latest = await call('load');
      setModel(latest);
      setLocale(latest.language);
      throw new Error(response?.message ?? 'The request was not completed.');
    }
    setModel({ ...model, revision: response.data.revision, language });
    setLocale(language);
  }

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
      <Heading as="h1">{t('BusinessHub role console')}</Heading>
      <Text>{t('Workspace-wide access and dashboards. This console is not limited to the Jira project hosting it.')}</Text>
      {model && <Inline space="space.100">
        <Label labelFor="console-language">{t('Language')}</Label>
        <Select inputId="console-language" options={languages} value={languages.find(({ value }) => value === locale)}
          onChange={(item) => item && run(() => saveLanguage(item.value))} isDisabled={busy || preview} />
      </Inline>}
      {error && <SectionMessage appearance="error" title={t('Request not completed')}>
        <Text>{t(error)}</Text>
        {!model && <Button onClick={() => run(() => load())} isDisabled={busy}>{t('Retry')}</Button>}
      </SectionMessage>}
      {notice && <SectionMessage appearance="success"><Text>{t(notice)}</Text></SectionMessage>}
      {busy && <Spinner label={t('Loading role console')} />}
      {model && <>
        <Inline space="space.200">
          <Lozenge>{t(model.permissions.name)}</Lozenge>
          <Text>{t('Revision {revision}', { revision: model.revision })}</Text>
        </Inline>
        {preview && <SectionMessage appearance="warning" title={t('Read-only role preview')}>
          <Text>{t('Previewing {role}. Your real administrator role is unchanged. This is a role projection, not another user’s personal data. Writes, Jira and Rovo launches are disabled.', { role: t(model.permissions.name) })}</Text>
          <Button onClick={() => run(() => load())} isDisabled={busy}>{t('Exit Preview')}</Button>
        </SectionMessage>}
        {model.actualRole === 'admin' && <Inline space="space.200">
          <Label labelFor="preview-role">{t('Preview as Role')}</Label>
          <Select inputId="preview-role" options={roleOptions}
            value={roleOptions.find((item) => item.value === previewRole)}
            onChange={(item) => setPreviewRole(item.value)} isDisabled={busy} />
          <Button onClick={() => run(() => load(previewRole))} isDisabled={busy}>{t('Enter Preview')}</Button>
        </Inline>}
        <ButtonGroup>
          {['Dashboard', 'Permissions', ...(!preview ? ['Intelligence'] : []), ...(administrator ? ['Members', 'History'] : [])].map((name) =>
            <Button key={name} appearance={tab === name ? 'primary' : 'default'}
              onClick={() => run(() => selectTab(name))} isDisabled={busy}>{t(name)}</Button>)}
        </ButtonGroup>
        {tab === 'Intelligence' && !preview && <Intelligence locale={locale} />}

        {tab === 'Dashboard' && <Stack space="space.200">
          <Heading as="h2">{t('{role} dashboard', { role: t(model.permissions.name) })}</Heading>
          <Text>{t(model.dashboard.message)}</Text>
          {model.dashboard.stats.length > 0 && <DynamicTable
            caption={t('Role-specific statistics')}
            head={{ cells: [{ key: 'metric', content: t('Metric') }, { key: 'value', content: t('Value') }] }}
            rows={model.dashboard.stats.map((stat, index) => ({
              key: String(index), cells: [{ key: 'metric', content: t(stat.label) }, { key: 'value', content: Number(stat.value).toLocaleString(locale === 'tr' ? 'tr-TR' : 'en-US', { minimumFractionDigits: stat.value.includes('.') ? 2 : 0 }) }],
            }))} />}
          <Heading as="h3">{t('Available navigation')}</Heading>
          <Text>{t('Department work remains in the existing BusinessHub screens.')}</Text>
          <ButtonGroup>
            {model.permissions.navigation.map((route) =>
              <Button key={route} isDisabled={preview || busy}
                onClick={() => run(() => openWorkspace(route))}>{t(title(route))}</Button>)}
          </ButtonGroup>
          <Button isDisabled={preview || busy || !enabled}
            onClick={() => run(() => rovo.open({
               type: 'forge', agentKey: 'businesshub-ai', agentName: 'BusinessHub AI',
               prompt: `${t('Answer in English.')} ${t('Give me an executive summary of business health.')}`,
            }))}>{t('Open BusinessHub AI in Rovo')}</Button>
          {!enabled && <Text>{t('Rovo enablement could not be confirmed for this view.')}</Text>}
        </Stack>}

        {tab === 'Permissions' && <Stack space="space.200">
          <Heading as="h2">{t('Permissions for {role}', { role: t(model.permissions.name) })}</Heading>
          <Text>{t('Department assignment describes organization membership; it does not grant access. Jira and Rovo always use your actual account permissions outside preview.')}</Text>
          <Heading as="h3">{t('Available operations')}</Heading>
          {model.permissions.commands.map((name) => <Text key={name}>{title(name)}</Text>)}
          <Heading as="h3">{t('Restricted information')}</Heading>
          {model.permissions.restrictions.length === 0 ? <Text>{t('No BusinessHub role restrictions. Jira permissions still apply.')}</Text>
            : model.permissions.restrictions.map((name) => <Text key={name}>{t(name)}</Text>)}
        </Stack>}

        {tab === 'Members' && administrator && <Stack space="space.200">
          <Heading as="h2">{t('Find users and manage assignments')}</Heading>
          <Label labelFor="user-query">{t('Directory name or member account ID')}</Label>
          <Textfield id="user-query" value={query} onChange={(event) => {
            setQuery(event.target.value); setDirectory([]); setNext(null);
          }} isDisabled={busy} />
          <Inline space="space.200">
            <Button onClick={() => run(() => search())} isDisabled={busy || query.trim().length < 2}>{t('Search Atlassian users')}</Button>
            <Button onClick={() => run(async () => setMembers(await call('members', {
              query, ...(filter ? { role: filter } : {}), ...(departmentFilter ? { departmentId: departmentFilter } : {}),
            })))} isDisabled={busy}>{t('Filter members')}</Button>
          </Inline>
          <Label labelFor="role-filter">{t('Role filter')}</Label>
          <Select inputId="role-filter" options={roleOptions} isClearable
            value={roleOptions.find((item) => item.value === filter) ?? null}
            onChange={(item) => setFilter(item?.value ?? null)} />
          <Label labelFor="department-filter">{t('Department filter')}</Label>
          <Select inputId="department-filter" options={departmentOptions} isClearable
            value={departmentOptions.find((item) => item.value === departmentFilter) ?? null}
            onChange={(item) => setDepartmentFilter(item?.value ?? null)} />
          <Text>{t('Directory search requires Jira Browse users permission and returns active Atlassian accounts. Member filtering uses account IDs. Directory results identify people by display name.')}</Text>
          {directory.map((user) => <Inline key={user.accountId} space="space.200">
            <Text>{user.displayName}</Text>
            <User accountId={user.accountId} />
            <Button isDisabled={busy} onClick={() => run(async () => {
              const existing = (await call('members', { query: user.accountId }))
                .find((member) => member.account === user.accountId);
              edit(existing ?? { account: user.accountId, role: 'viewer', departmentId: null });
            })}>{t('Select user')}</Button>
          </Inline>)}
          {next !== null && <Button onClick={() => run(() => search(next))} isDisabled={busy}>{t('More users')}</Button>}
          <DynamicTable caption={t('Workspace members')} rowsPerPage={10}
            head={{ cells: ['User', 'Role', 'Department', 'Permissions', 'Edit'].map((name) => ({ key: name, content: t(name) })) }}
            rows={members.map((member) => ({ key: member.account, cells: [
              { key: 'User', content: <User accountId={member.account} /> },
              { key: 'Role', content: t(member.permissions.name) },
              { key: 'Department', content: departmentLabel(member.departmentId) },
              { key: 'Permissions', content: member.permissions.navigation.map((route) => t(route)).join(', ') },
              { key: 'Edit', content: <Button isDisabled={busy} onClick={() => edit(member)}>{t('Edit assignment')}</Button> },
            ] }))} />
          {target && <Stack space="space.200">
            <Heading as="h3">{t('Assignment')}</Heading>
            <User accountId={target} />
            <Label labelFor="assigned-role">{t('BusinessHub role')}</Label>
            <Select inputId="assigned-role"
              options={assignmentOptions}
              value={assignmentOptions.find((item) => item.value === assignedRole)}
              onChange={(item) => setAssignedRole(item.value)}
              isDisabled={busy || target === model.accountId} />
            <Label labelFor="assigned-department">{t('Department assignment')}</Label>
            <Select inputId="assigned-department" options={departmentOptions} isClearable
              value={departmentOptions.find((item) => item.value === department) ?? null}
              onChange={(item) => setDepartment(item?.value ?? null)} isDisabled={busy} />
            {target === model.accountId && <Text>{t('You can change your own department, but not your own role.')}</Text>}
            <Button onClick={review} isDisabled={busy}>{t('Review assignment')}</Button>
          </Stack>}
        </Stack>}

        {tab === 'History' && administrator && <Stack space="space.200">
          <Heading as="h2">{t('Role assignment history')}</Heading>
          <Text>{t('The latest 250 detailed role and department changes since Phase 5. Earlier operation metadata remains in Settings → Audit trail.')}</Text>
          <DynamicTable rowsPerPage={10}
            head={{ cells: ['Revision', 'By', 'User', 'Role change', 'Department change', 'Time'].map((name) => ({ key: name, content: t(name) })) }}
            rows={history.map((item) => ({ key: String(item.revision), cells: [
              { key: 'Revision', content: item.revision },
              { key: 'By', content: <User accountId={item.actor} /> },
              { key: 'User', content: <User accountId={item.account} /> },
              { key: 'Role change', content: `${roleLabel(item.previousRole)} → ${roleLabel(item.role)}` },
              { key: 'Department change', content: `${departmentLabel(item.previousDepartment)} → ${departmentLabel(item.departmentId)}` },
              { key: 'Time', content: consoleDate(item.at, locale) },
            ] }))} />
        </Stack>}
      </>}
      <ModalTransition>
        {confirmation && administrator && <Modal onClose={() => { if (!busy) setConfirmation(null); }}>
          <ModalHeader><ModalTitle>{t('Confirm assignment')}</ModalTitle></ModalHeader>
          <ModalBody>
            <Stack space="space.200">
              <User accountId={confirmation.command.account} />
              <Text>{t('Role: {role}', { role: confirmation.command.type === 'SET_MEMBER_DEPARTMENT'
                ? t('Unchanged') : confirmation.command.role ? roleLabel(confirmation.command.role) : t('Remove workspace access') })}</Text>
              <Text>{t('Department: {department}', { department: departmentLabel(confirmation.command.departmentId) })}</Text>
              <Text>{t('This changes real workspace access and is recorded in the audit history.')}</Text>
              {error && <SectionMessage appearance="error"><Text>{t(error)}</Text></SectionMessage>}
            </Stack>
          </ModalBody>
          <ModalFooter>
            <Button onClick={() => setConfirmation(null)} isDisabled={busy}>{t('Cancel')}</Button>
            <Button appearance="primary" onClick={() => run(save)} isDisabled={busy}>{t('Confirm assignment')}</Button>
          </ModalFooter>
        </Modal>}
      </ModalTransition>
    </Stack>
  );
}

ForgeReconciler.render(<Console />);
