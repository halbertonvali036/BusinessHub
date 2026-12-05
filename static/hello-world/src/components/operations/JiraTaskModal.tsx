import { useEffect, useRef, useState } from 'react';
import { ExternalLink, RefreshCw } from 'lucide-react';
import { useBusinessHub } from '../../context/BusinessHubContext';
import { jira } from '../../services/jira';
import type { JiraCreateOptions, JiraInspection } from '../../services/jira';
import type { Task } from '../../types';
import { StatusBadge } from '../ui/Badge';
import { Button } from '../ui/Button';
import { Input, Select } from '../ui/Input';
import { Modal } from '../ui/Modal';
import { t } from '../../i18n';

type JiraAssignee = { accountId: string; name: string };
const priorityNames = { urgent: 'highest', high: 'high', medium: 'medium', low: 'low' };

export function JiraTaskModal({ task, onClose }: { task: Task; onClose: () => void }) {
  const { refreshWorkspace, toast } = useBusinessHub();
  const mode = task.jiraState ?? 'unlinked';
  const working = useRef(false);
  const [loading, setLoading] = useState(mode !== 'pending');
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const [inspection, setInspection] = useState<JiraInspection | null>(null);
  const [options, setOptions] = useState<JiraCreateOptions | null>(null);
  const [priority, setPriority] = useState('');
  const [query, setQuery] = useState('');
  const [assignees, setAssignees] = useState<JiraAssignee[]>([]);
  const [assignee, setAssignee] = useState('');
  const [transition, setTransition] = useState('');

  useEffect(() => {
    let cancelled = false;
    setOptions(null);
    setInspection(null);
    if (mode === 'pending') { setLoading(false); return; }
    setLoading(true);
    const request = mode === 'linked'
      ? jira.inspect(task.id).then((data) => { if (!cancelled) setInspection(data); })
      : jira.options(task.id).then((data) => {
        if (!cancelled) {
          setOptions(data);
          setPriority(data.priorities.find((item) => item.name.toLowerCase() === priorityNames[task.priority])?.id ?? '');
        }
      });
    request.catch((reason: unknown) => {
      if (!cancelled) setError(reason instanceof Error ? reason.message : 'Could not load Jira details.');
    }).finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [mode, task.id, task.priority]);

  async function run(action: () => Promise<void>, refreshOnError = false) {
    if (working.current) return;
    working.current = true;
    setPending(true);
    setError('');
    try { await action(); }
    catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Could not confirm the Jira operation.');
      if (refreshOnError) {
        // A timed-out create can still have left a durable, recoverable intent.
        try { await refreshWorkspace(); } catch { /* Keep the original error. */ }
      }
    } finally {
      working.current = false;
      setPending(false);
    }
  }

  async function refreshJira() {
    setTransition('');
    setInspection(null);
    setInspection(await jira.inspect(task.id));
  }

  function create() {
    return run(async () => {
      const linked = await jira.create(task.id, priority || undefined, assignee || undefined);
      await refreshWorkspace();
      toast('Jira issue created or already linked', 'success', linked.key);
    }, true);
  }

  function recover() {
    return run(async () => {
      const linked = await jira.recover(task.id);
      await refreshWorkspace();
      toast('Jira issue linked', 'success', linked.key);
    }, true);
  }

  function synchronize(applyTransition: boolean) {
    if (applyTransition && (!inspection || !transition)) return;
    return run(async () => {
      const selected = inspection?.link;
      setInspection(null);
      setTransition('');
      if (applyTransition && selected) await jira.transition(task.id, transition, selected);
      else await jira.sync(task.id);
      await refreshWorkspace();
      toast('Jira status synchronized');
      await refreshJira();
    }, true);
  }

  return <Modal open title={t("Jira issue")} onClose={onClose}
    description={`${task.key} · ${task.title}`}
    footer={<Button onClick={onClose}>{t("Close")}</Button>}>
    <div className="space-y-4">
      {loading && <p role="status" className="text-xs text-muted">{t("Reading Jira…")}</p>}
      {error && <p role="alert" className="rounded-md border border-danger/30 p-3 text-xs text-danger">{t(error)}</p>}
      {mode === 'pending' && <>
        <p className="text-sm text-muted">{t("An earlier request wasn’t fully confirmed. Search for the created issue instead of creating a duplicate.")}</p>
        <Button icon={RefreshCw} loading={pending} onClick={() => void recover()}>{t("Find created issue")}</Button>
      </>}
      {mode === 'linked' && !loading && <>
        {inspection && <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <Button icon={ExternalLink} onClick={() => void run(() => jira.open(inspection.link.key))}>
              {t('Open {key} in Jira', { key: inspection.link.key })}
            </Button>
            <span className="text-xs font-semibold text-ink">{t('Jira: {status}', { status: inspection.link.statusName })}</span>
            <StatusBadge status={task.status} />
          </div>
          <p className="text-xs text-muted">{inspection.inSync
            ? t('BusinessHub status is in sync with Jira.')
            : t('Jira has changed. Sync to update the task, project and workflow.')}</p>
          {inspection.transitions.length > 0
            ? <Select label={t("Apply a Jira transition")} value={transition}
              placeholder={t("Choose an available transition")}
              options={inspection.transitions.map(({ id, name, statusName }) => ({ value: id, label: `${name} → ${statusName}` }))}
              onChange={(event) => setTransition(event.currentTarget.value)} disabled={pending} />
            : <p className="text-xs text-muted">{t("No transitions you can apply here. Some transitions require additional fields in Jira.")}</p>}
        </div>}
        <div className="flex flex-wrap gap-2">
          <Button icon={RefreshCw} disabled={pending} onClick={() => void synchronize(false)}>{t("Sync status from Jira")}</Button>
          {inspection && <Button variant="primary" disabled={pending || !transition}
            onClick={() => void synchronize(true)}>{t("Apply transition")}</Button>}
        </div>
      </>}
      {mode === 'unlinked' && options && <>
        <p className="text-sm text-muted">
          {t('This creates a real issue in')} <strong>{options.project.key} — {options.project.name}</strong>{' '}
          {t('Jira will determine its initial status. Only the task’s issue fields are sent.')}
        </p>
        <div className="space-y-1 rounded-md border border-line p-3 text-xs text-muted">
          <p>{t('Summary: {title}', { title: task.title })}</p>
          <p>{options.dueDate
            ? t('Deadline: {date}', { date: task.dueDate })
            : t('Deadline: Not sent — field or permission unavailable')}</p>
          {!options.description && task.description && <p>{t("Description is not enabled on this Jira create screen.")}</p>}
        </div>
        {options.priorities.length > 0 && <Select label={t("Jira priority")} value={priority}
          placeholder={t("Use Jira default")} required={options.priorityRequired} disabled={pending}
           options={options.priorities.map(({ id, name }) => ({ value: id, label: name, record: true }))}
          onChange={(event) => setPriority(event.currentTarget.value)} />}
        {options.assignee && <div className="space-y-2">
          <form className="flex flex-wrap items-end gap-2" onSubmit={(event) => {
            event.preventDefault();
            void run(async () => {
              setAssignee('');
              setAssignees(await jira.assignees(task.id, query.trim()));
            });
          }}>
            <Input label={t("Find an eligible Jira assignee")} value={query} maxLength={100}
              onChange={(event) => setQuery(event.currentTarget.value)} />
            <Button type="submit" disabled={pending || query.trim().length < 2}>{t("Search users")}</Button>
          </form>
          <Select label={t("Jira assignee")} value={assignee} placeholder={t("Use Jira default")}
            required={options.assigneeRequired} disabled={pending}
             options={assignees.map((item) => ({ value: item.accountId, label: item.name, record: true }))}
            onChange={(event) => setAssignee(event.currentTarget.value)} />
        </div>}
        <Button variant="primary" loading={pending}
          disabled={(options.assigneeRequired && !assignee) || (options.priorityRequired && !priority)}
          onClick={() => void create()}>{t("Create Jira issue")}</Button>
      </>}
    </div>
  </Modal>;
}
