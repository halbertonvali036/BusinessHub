import { useEffect, useState } from 'react';
import { useBusinessHub } from '../../context/BusinessHubContext';
import { jira } from '../../services/jira';
import type { JiraChoice, JiraProject } from '../../services/jira';
import type { Project } from '../../types';
import { Button } from '../ui/Button';
import { Input, Select } from '../ui/Input';
import { Modal } from '../ui/Modal';
import { t } from '../../i18n';

export function JiraConnectModal({ project, onClose }: { project: Project; onClose: () => void }) {
  const { refreshWorkspace, toast } = useBusinessHub();
  const [query, setQuery] = useState('');
  const [activeQuery, setActiveQuery] = useState('');
  const [projects, setProjects] = useState<JiraProject[]>([]);
  const [types, setTypes] = useState<JiraChoice[]>([]);
  const [projectNext, setProjectNext] = useState<number | null>(null);
  const [typeNext, setTypeNext] = useState<number | null>(null);
  const [jiraProjectId, setJiraProject] = useState('');
  const [typeId, setType] = useState('');
  const [pending, setPending] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;
    jira.projects('').then((result) => {
      if (!cancelled) {
        setProjects(result.projects);
        setProjectNext(result.next);
      }
    }).catch((cause: unknown) => {
      if (!cancelled) setError(cause instanceof Error ? cause.message : 'Could not list Jira projects.');
    }).finally(() => { if (!cancelled) setPending(false); });
    return () => { cancelled = true; };
  }, []);

  async function run(action: () => Promise<void>) {
    setError('');
    setPending(true);
    try { await action(); }
    catch (cause) { setError(cause instanceof Error ? cause.message : 'Could not update the Jira connection.'); }
    finally { setPending(false); }
  }

  function search(nextQuery: string, startAt = 0) {
    return run(async () => {
      if (!startAt) {
        setJiraProject('');
        setType('');
        setTypes([]);
        setTypeNext(null);
      }
      const result = await jira.projects(nextQuery, startAt);
      setProjects((prior) => startAt ? [...prior, ...result.projects] : result.projects);
      setActiveQuery(nextQuery);
      setProjectNext(result.next);
    });
  }

  function loadTypes(selected: string, startAt = 0) {
    return run(async () => {
      if (!startAt) {
        setJiraProject(selected);
        setType('');
        setTypes([]);
        setTypeNext(null);
      }
      if (!selected) return;
      const result = await jira.types(selected, startAt);
      setTypes((prior) => startAt ? [...prior, ...result.types] : result.types);
      setTypeNext(result.next);
    });
  }

  async function save() {
    const result = await jira.connect(project.id, jiraProjectId, typeId);
    await refreshWorkspace();
    toast('Jira project connected', 'success', `${result.project.key} · ${result.project.name}`);
    onClose();
  }

  return <Modal open title={t("Connect a Jira project")} onClose={onClose}
    description={t('Choose an existing Jira project and issue type for tasks from {project}. No Jira project is created.', { project: project.name })}
    footer={<>
      <Button onClick={onClose}>{t("Close")}</Button>
      <Button variant="primary" loading={pending} disabled={!typeId || !jiraProjectId}
        onClick={() => void run(save)}>{t("Connect project")}</Button>
    </>}>
    <div className="space-y-4">
      <form className="flex flex-wrap items-end gap-2" onSubmit={(event) => {
        event.preventDefault();
        void search(query);
      }}>
        <Input label={t("Search Jira projects")} value={query} maxLength={100}
          onChange={(event) => setQuery(event.currentTarget.value)} />
        <Button type="submit" disabled={pending}>{t("Search projects")}</Button>
      </form>
      <Select label={t("Existing Jira project")} value={jiraProjectId} disabled={pending}
        placeholder={t("Select a project")} options={projects.map(({ id, key, name }) => ({ value: id, label: `${key} — ${name}` }))}
        onChange={(event) => void loadTypes(event.currentTarget.value)} />
      {projectNext !== null && <Button size="sm" disabled={pending}
        onClick={() => void search(activeQuery, projectNext)}>{t("Load more projects")}</Button>}
      <Select label={t("Jira issue type")} value={typeId} disabled={pending || !jiraProjectId}
        placeholder={t("Select a standard issue type")} options={types.map(({ id, name }) => ({ value: id, label: name, record: true }))}
        onChange={(event) => setType(event.currentTarget.value)} />
      {typeNext !== null && <Button size="sm" disabled={pending}
        onClick={() => void loadTypes(jiraProjectId, typeNext)}>{t("Load more issue types")}</Button>}
      {error && <p role="alert" className="text-xs text-danger">{t(error)}</p>}
      {!pending && !error && !projects.length && <p className="text-xs text-muted">{t("No matching Jira projects.")}</p>}
    </div>
  </Modal>;
}
