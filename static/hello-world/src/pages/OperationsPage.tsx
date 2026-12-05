import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CalendarDays,
  CheckCircle2,
  Filter,
  FolderKanban,
  ListTodo,
  Link2,
  Plus,
  Save,
  Trash2,
  Users,
} from 'lucide-react';
import { useBusinessHub } from '../context/BusinessHubContext';
import type { Navigate } from '../hooks/useHashRoute';
import type { DepartmentId, Priority, Project, ProjectStatus, Task, TaskStatus } from '../types';
import { isOverdue, isoOffsetDays } from '../utils/cn';
import { cn } from '../utils/cn';
import { formatCurrency, formatDate, relativeTime } from '../utils/format';
import { Avatar } from '../components/ui/Avatar';
import { Badge, StatusBadge } from '../components/ui/Badge';
import { Button, IconButton } from '../components/ui/Button';
import { Card, CardBody, CardHeader } from '../components/ui/Card';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { Dropdown } from '../components/ui/Dropdown';
import { EmptyState } from '../components/ui/EmptyState';
import { Input, Select, Textarea } from '../components/ui/Input';
import { Modal } from '../components/ui/Modal';
import { PageHeader } from '../components/ui/PageHeader';
import { ProgressBar } from '../components/ui/ProgressBar';
import { SearchInput } from '../components/ui/SearchInput';
import { StatCard } from '../components/ui/StatCard';
import { Tabs } from '../components/ui/Tabs';
import { JiraConnectModal } from '../components/operations/JiraConnectModal';
import { JiraTaskModal } from '../components/operations/JiraTaskModal';
import { t } from '../i18n';

type OperationsPageProps = {
  navigate: Navigate;
  focusId?: string;
};

const BOARD_COLUMNS: Array<{ id: TaskStatus; label: string }> = [
  { id: 'backlog', label: 'Backlog' },
  { id: 'todo', label: 'To do' },
  { id: 'in-progress', label: 'In progress' },
  { id: 'review', label: 'In review' },
  { id: 'done', label: 'Done' },
];

const PRIORITIES: Priority[] = ['low', 'medium', 'high', 'urgent'];
const jiraLocked = (task: Task) => task.jiraState === 'linked' || task.jiraState === 'pending';

const DEPARTMENTS: Array<{ value: DepartmentId; label: string }> = [
  { value: 'hr', label: 'People & Culture' },
  { value: 'marketing', label: 'Marketing' },
  { value: 'sales', label: 'Sales & CRM' },
  { value: 'finance', label: 'Finance' },
  { value: 'operations', label: 'Business Operations' },
];

export function OperationsPage({ navigate, focusId }: OperationsPageProps) {
  const { state, dispatch, actor, toast } = useBusinessHub();
  const [tab, setTab] = useState<'projects' | 'board'>('projects');
  const [selectedProjectId, setSelectedProjectId] = useState<string | null>(focusId ?? null);
  const [query, setQuery] = useState('');
  const [projectStatus, setProjectStatus] = useState<ProjectStatus | 'all'>('all');
  const [projectFormOpen, setProjectFormOpen] = useState(false);
  const [editingProject, setEditingProject] = useState<Project | undefined>(undefined);
  const [deleteProject, setDeleteProject] = useState<Project | null>(null);
  const [taskFormOpen, setTaskFormOpen] = useState(false);
  const [editingTask, setEditingTask] = useState<Task | undefined>(undefined);
  const [deleteTask, setDeleteTask] = useState<Task | null>(null);
  const [connectProject, setConnectProject] = useState<Project | null>(null);
  const [jiraTaskId, setJiraTask] = useState<string | null>(null);
  const jiraTask = state.tasks.find((task) => task.id === jiraTaskId);

  const selectedProject =
    state.projects.find((project) => project.id === selectedProjectId) ??
    state.projects[0] ??
    null;

  const hasFocusedProject = state.projects.some((project) => project.id === focusId);
  useEffect(() => {
    if (focusId && hasFocusedProject) {
      setSelectedProjectId(focusId);
      setTab('board');
    }
  }, [focusId, hasFocusedProject]);

  const filteredProjects = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    return state.projects.filter((project) => {
      if (projectStatus !== 'all' && project.status !== projectStatus) return false;
      if (!normalized) return true;
      return `${project.name} ${project.id} ${project.key} ${project.description}`
        .toLowerCase()
        .includes(normalized);
    });
  }, [state.projects, query, projectStatus]);

  const projectTasks = selectedProject
    ? state.tasks.filter((task) => task.projectId === selectedProject.id)
    : [];

  const openTasks = state.tasks.filter((task) => task.status !== 'done');
  const overdueTasks = openTasks.filter((task) => isOverdue(task.dueDate));
  const reviewTasks = state.tasks.filter((task) => task.status === 'review');
  const syncedTasks = state.tasks.filter((task) => task.jiraState === 'linked');
  const pendingJira = state.tasks.filter((task) => task.jiraState === 'pending').length;

  const openBoard = (project: Project) => {
    setSelectedProjectId(project.id);
    setTab('board');
  };

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={t("Business Operations")}
        title={t("Projects, tasks and delivery")}
        description={t("Connect existing Jira projects, create issues from tasks, and synchronize delivery status.")}
        actions={
          <>
            <Button icon={ListTodo} onClick={() => setTab('board')}>
              {t("Task board")}
            </Button>
            <Button
              variant="primary"
              icon={Plus}
              onClick={() => {
                setEditingProject(undefined);
                setProjectFormOpen(true);
              }}
            >
              {t("New project")}
            </Button>
          </>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label={t("Active projects")}
          value={String(state.projects.filter((project) => project.status === 'active').length)}
          icon={FolderKanban}
          tone="brand"
          hint={`${state.projects.filter((project) => project.status === 'blocked').length} blocked`}
        />
        <StatCard
          label={t("Open tasks")}
          value={String(openTasks.length)}
          icon={ListTodo}
          tone="info"
          hint={`${reviewTasks.length} waiting in review`}
        />
        <StatCard
          label={t("Overdue")}
          value={String(overdueTasks.length)}
          icon={AlertTriangle}
          tone={overdueTasks.length > 0 ? 'danger' : 'success'}
          hint={overdueTasks.length > 0 ? overdueTasks[0]?.key : 'Nothing overdue'}
        />
        <StatCard
          label={t("Jira-linked tasks")}
          value={`${syncedTasks.length}/${state.tasks.length}`}
          icon={CheckCircle2}
          tone="purple"
          hint={pendingJira ? `${pendingJira} awaiting creation confirmation` : 'Manual status sync'}
        />
      </div>

      <Tabs
        items={[
          { id: 'projects', label: 'Projects', count: state.projects.length },
          { id: 'board', label: 'Task board', count: selectedProject ? projectTasks.length : 0 },
        ]}
        value={tab}
        onChange={(id) => setTab(id as 'projects' | 'board')}
        ariaLabel="Operations sections"
      />

      {tab === 'projects' ? (
        <Card>
          <CardHeader
            title={t("Delivery projects")}
            description={t("Every project links back to a campaign and a cross-department workflow.")}
            icon={FolderKanban}
            action={
              <div className="flex flex-wrap items-center gap-2">
                <SearchInput
                  value={query}
                  onChange={setQuery}
                  placeholder={t("Search projects…")}
                  ariaLabel="Search projects"
                  className="w-full sm:w-52"
                />
                <select
                  value={projectStatus}
                  onChange={(event) =>
                    setProjectStatus(event.target.value as ProjectStatus | 'all')
                  }
                  aria-label={t("Filter projects by status")}
                  className="bh-input h-9 w-full cursor-pointer text-xs sm:w-36"
                >
                  <option value="all">{t("Any status")}</option>
                  <option value="planning">{t("Planning")}</option>
                  <option value="active">{t("Active")}</option>
                  <option value="blocked">{t("Blocked")}</option>
                  <option value="completed">{t("Completed")}</option>
                </select>
              </div>
            }
          />
          {filteredProjects.length === 0 ? (
            <EmptyState
              icon={FolderKanban}
              title={t("No projects match")}
              description={t("Adjust the search or status filter, or create a project from a workflow.")}
            />
          ) : (
            <div className="grid gap-3 p-4 sm:grid-cols-2 xl:grid-cols-3">
              {filteredProjects.map((project) => {
                const tasks = state.tasks.filter((task) => task.projectId === project.id);
                const done = tasks.filter((task) => task.status === 'done').length;
                const overdue = tasks.filter(
                  (task) => task.status !== 'done' && isOverdue(task.dueDate),
                ).length;
                const owner = state.employees.find((employee) => employee.id === project.ownerId);

                return (
                  <div
                    key={project.id}
                    className="group rounded-lg border border-line bg-surface p-4 transition-colors hover:border-brand/25"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-ink">{project.name}</p>
                        <p className="text-2xs text-muted">
                          {project.id} · {project.key}
                        </p>
                      </div>
                      <Dropdown
                        items={[
                          {
                            label: 'Open board',
                            icon: ListTodo,
                            onSelect: () => openBoard(project),
                          },
                          {
                            label: 'Edit project',
                            icon: Save,
                            onSelect: () => {
                              setEditingProject(project);
                              setProjectFormOpen(true);
                            },
                          },
                          {
                            label: 'Delete project',
                            icon: Trash2,
                            danger: true,
                            separatorBefore: true,
                            onSelect: () => setDeleteProject(project),
                          },
                        ]}
                      />
                    </div>

                    <div className="mt-2 flex flex-wrap items-center gap-1.5">
                      <StatusBadge status={project.status} />
                      {overdue > 0 ? <Badge tone="danger">{overdue} {t("overdue")}</Badge> : null}
                    </div>

                    <p className="mt-2 line-clamp-2 text-2xs leading-4 text-muted">
                      {project.description}
                    </p>

                    <div className="mt-3">
                      <ProgressBar
                        value={project.progress}
                        tone={
                          project.status === 'blocked'
                            ? 'danger'
                            : project.progress === 100
                              ? 'success'
                              : 'brand'
                        }
                      />
                      <div className="mt-1.5 flex items-center justify-between text-2xs text-muted">
                        <span>
                          {done}/{tasks.length} {t("tasks")}
                        </span>
                        <span>{project.progress}%</span>
                      </div>
                    </div>

                    <div className="mt-3 flex items-center justify-between gap-2 border-t border-line pt-3">
                      <div className="flex min-w-0 items-center gap-2">
                        {owner ? <Avatar name={owner.name} size="xs" /> : null}
                        <span className="truncate text-2xs text-muted">
                          {owner?.name ?? 'Unassigned'}
                        </span>
                      </div>
                      <Button size="xs" variant="ghost" iconRight={ArrowRight} onClick={() => openBoard(project)}>
                        {t("Board")}
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </Card>
      ) : null}

      {tab === 'board' ? (
        <div className="space-y-4">
          <Card>
            <CardHeader
              title={selectedProject ? <>{selectedProject.name}</> : t('Select a project')}
              description={
                selectedProject
                  ? `${selectedProject.id} · ${selectedProject.key} · due ${formatDate(selectedProject.dueDate)} · ${formatCurrency(selectedProject.spent, { compact: true })} of ${formatCurrency(selectedProject.budget, { compact: true })} spent`
                  : 'Choose a project to open its task board.'
              }
              icon={FolderKanban}
              action={
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    value={selectedProject?.id ?? ''}
                    onChange={(event) => setSelectedProjectId(event.target.value)}
                    aria-label={t("Select project")}
                    className="bh-input h-9 w-full cursor-pointer text-xs sm:w-56"
                  >
                    {state.projects.map((project) => (
                      <option key={project.id} value={project.id}>
                        {project.id} — {project.name}
                      </option>
                    ))}
                  </select>
                  <Button
                    size="sm"
                    variant="primary"
                    icon={Plus}
                    disabled={!selectedProject}
                    onClick={() => {
                      setEditingTask(undefined);
                      setTaskFormOpen(true);
                    }}
                  >
                    {t("New task")}
                  </Button>
                </div>
              }
            />
            {selectedProject ? (
              <CardBody className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <StatusBadge status={selectedProject.status} />
                    <Badge tone={selectedProject.jiraConnected ? 'success' : 'neutral'}>
                      {selectedProject.jiraConnected ? 'Jira connected' : 'Jira not connected'}
                    </Badge>
                    {(!selectedProject.jiraConnected || !projectTasks.some(jiraLocked)) &&
                      <Button size="xs" icon={Link2} onClick={() => setConnectProject(selectedProject)}>
                        {selectedProject.jiraConnected ? 'Change Jira connection' : 'Connect Jira project'}
                      </Button>}
                    <Badge tone="neutral">
                      <Users size={10} aria-hidden="true" />
                      {selectedProject.ownerId
                        ? state.employees.find((employee) => employee.id === selectedProject.ownerId)
                            ?.name ?? 'Unassigned'
                        : 'Unassigned'}
                    </Badge>
                    <Badge tone="info">
                      <CalendarDays size={10} aria-hidden="true" />
                      {formatDate(selectedProject.dueDate, 'short')}
                    </Badge>
                    {selectedProject.campaignId ? (
                      <button
                        type="button"
                        onClick={() =>
                          selectedProject.campaignId &&
                          navigate('marketing', { focus: selectedProject.campaignId })
                        }
                        className="text-2xs font-medium text-brand hover:underline"
                      >
                        {t("View campaign")}
                      </button>
                    ) : null}
                  </div>
                  <select
                    value={selectedProject.status}
                    aria-label={t("Update project status")}
                    onChange={async (event) => {
                      const status = event.currentTarget.value as ProjectStatus;
                      if (!await dispatch({
                        type: 'UPDATE_PROJECT',
                        projectId: selectedProject.id,
                        patch: { status },
                        actor,
                      })) return;
                      toast('Project updated', 'info', t('Status set to {status}.', { status: t(status) }));
                    }}
                    className="bh-input h-8 w-36 cursor-pointer px-2 text-xs"
                  >
                    <option value="planning">{t("Planning")}</option>
                    <option value="active">{t("Active")}</option>
                    <option value="blocked">{t("Blocked")}</option>
                    <option value="completed">{t("Completed")}</option>
                  </select>
                </div>

                <ProgressBar
                  value={selectedProject.progress}
                  showLabel
                  label={t("Delivery progress")}
                  tone={
                    selectedProject.status === 'blocked'
                      ? 'danger'
                      : selectedProject.progress === 100
                        ? 'success'
                        : 'brand'
                  }
                  size="md"
                />

                {projectTasks.length === 0 ? (
                  <EmptyState
                    icon={ListTodo}
                    title={t("No tasks yet")}
                    description={t("Create the first task for this project.")}
                    action={
                      <Button
                        size="sm"
                        variant="primary"
                        icon={Plus}
                        onClick={() => {
                          setEditingTask(undefined);
                          setTaskFormOpen(true);
                        }}
                      >
                        {t("New task")}
                      </Button>
                    }
                  />
                ) : (
                  <div className="grid gap-3 lg:grid-cols-5">
                    {BOARD_COLUMNS.map((column) => {
                      const tasks = projectTasks.filter((task) => task.status === column.id);
                      return (
                        <div key={column.id} className="rounded-lg border border-line bg-raised/40">
                          <div className="flex items-center justify-between gap-2 border-b border-line px-2.5 py-2">
                            <div className="flex items-center gap-1.5">
                              <StatusBadge status={column.id} dot={false} />
                            </div>
                            <span className="text-2xs font-medium text-muted">{tasks.length}</span>
                          </div>
                          <div className="space-y-2 p-2">
                            {tasks.length === 0 ? (
                              <p className="rounded border border-dashed border-line px-2 py-3 text-center text-2xs text-muted">
                                {t("Empty")}
                              </p>
                            ) : (
                              tasks.map((task) => {
                                const assignee = state.employees.find(
                                  (employee) => employee.id === task.assigneeId,
                                );
                                const overdue = task.status !== 'done' && isOverdue(task.dueDate);
                                return (
                                  <div
                                    key={task.id}
                                    className="rounded-md border border-line bg-surface p-2.5"
                                  >
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setEditingTask(task);
                                        setTaskFormOpen(true);
                                      }}
                                      className="w-full text-left"
                                    >
                                      <div className="flex items-start justify-between gap-1.5">
                                        <p className="text-2xs font-semibold text-muted">
                                          {task.key}
                                        </p>
                                        {jiraLocked(task) ? (
                                          <span
                                            className="rounded bg-info-soft px-1 py-0.5 text-[9px] font-semibold uppercase tracking-wide text-info"
                                            title={t(task.jiraState === 'linked' ? 'Linked to Jira' : 'Jira creation pending')}
                                          >
                                            {task.jiraState === 'linked' ? 'Jira' : 'Jira pending'}
                                          </span>
                                        ) : null}
                                      </div>
                                      <p className="mt-1 text-xs font-medium leading-4 text-ink">
                                        {task.title}
                                      </p>
                                      <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                                        <StatusBadge status={task.priority} dot={false} />
                                        <span
                                          className={cn(
                                            'text-2xs',
                                            overdue ? 'font-medium text-danger' : 'text-muted',
                                          )}
                                        >
                                          {formatDate(task.dueDate, 'short')}
                                        </span>
                                      </div>
                                    </button>
                                    <div className="mt-2 flex items-center justify-between gap-1 border-t border-line pt-2">
                                      {assignee ? (
                                        <Avatar name={assignee.name} size="xs" />
                                      ) : (
                                        <span className="text-2xs text-muted">{t("Unassigned")}</span>
                                      )}
                                      {jiraLocked(task)
                                        ? <Button size="xs" aria-label={`Jira for ${task.key}`} onClick={() => setJiraTask(task.id)}>{t("Jira")}</Button>
                                        : <select
                                        value={task.status}
                                        aria-label={`Move ${task.key}`}
                                        onChange={async (event) => {
                                          const status = event.currentTarget.value as TaskStatus;
                                          if (!await dispatch({
                                            type: 'MOVE_TASK',
                                            taskId: task.id,
                                            status,
                                            actor,
                                          })) return;
                                          toast(
                                            'Task moved',
                                            'info',
                                            `${task.key} moved to ${status}.`,
                                          );
                                        }}
                                        className="h-6 w-[92px] cursor-pointer rounded border border-line bg-surface px-1 text-2xs text-ink"
                                      >
                                        {BOARD_COLUMNS.map((option) => (
                                          <option key={option.id} value={option.id}>
                                            {option.label}
                                          </option>
                                        ))}
                                      </select>}
                                    </div>
                                    {selectedProject.jiraConnected && !jiraLocked(task) && <Button size="xs" variant="ghost"
                                      aria-label={`Create Jira issue for ${task.key}`}
                                      onClick={() => setJiraTask(task.id)}>{t("Create Jira issue")}</Button>}
                                  </div>
                                );
                              })
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </CardBody>
            ) : (
              <EmptyState
                icon={FolderKanban}
                title={t("No project selected")}
                description={t("Create a project or open one from the projects tab.")}
              />
            )}
          </Card>

          {selectedProject ? (
            <Card>
              <CardHeader
                title={t("All tasks")}
                description={t("Sortable view across the selected project.")}
                icon={Filter}
              />
              <div className="divide-y divide-line">
                {projectTasks.length === 0 ? (
                  <p className="px-5 py-6 text-center text-xs text-muted">{t("No tasks in this project.")}</p>
                ) : (
                  projectTasks
                    .slice()
                    .sort((a, b) => new Date(a.dueDate).getTime() - new Date(b.dueDate).getTime())
                    .map((task) => {
                      const assignee = state.employees.find(
                        (employee) => employee.id === task.assigneeId,
                      );
                      return (
                        <div
                          key={task.id}
                          className="flex flex-col gap-2 px-5 py-3 sm:flex-row sm:items-center"
                        >
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-xs font-medium text-ink">{task.title}</p>
                            <p className="text-2xs text-muted">
                              {task.key} {t("· due")} {formatDate(task.dueDate, 'short')} ·{' '}
                              {relativeTime(task.dueDate)}
                            </p>
                          </div>
                          <div className="flex flex-wrap items-center gap-2">
                            <StatusBadge status={task.priority} dot={false} />
                            <StatusBadge status={task.status} />
                            {selectedProject.jiraConnected && <Button size="xs"
                              aria-label={`Jira controls for ${task.key}`} onClick={() => setJiraTask(task.id)}>
                              {task.jiraState === 'linked' ? 'Jira issue' : task.jiraState === 'pending' ? 'Recover Jira issue' : 'Create Jira issue'}
                            </Button>}
                            <span className="w-24 truncate text-2xs text-muted">
                              {assignee?.name ?? 'Unassigned'}
                            </span>
                            <IconButton
                              label={`Edit ${task.key}`}
                              icon={Save}
                              size="xs"
                              onClick={() => {
                                setEditingTask(task);
                                setTaskFormOpen(true);
                              }}
                            />
                            <IconButton
                              label={`Delete ${task.key}`}
                              disabled={jiraLocked(task)}
                              icon={Trash2}
                              size="xs"
                              onClick={() => setDeleteTask(task)}
                            />
                          </div>
                        </div>
                      );
                    })
                )}
              </div>
            </Card>
          ) : null}
        </div>
      ) : null}

      <ProjectFormModal
        open={projectFormOpen}
        project={editingProject}
        onClose={() => {
          setProjectFormOpen(false);
          setEditingProject(undefined);
        }}
      />
      {connectProject && <JiraConnectModal project={connectProject} onClose={() => setConnectProject(null)} />}
      {jiraTask && <JiraTaskModal key={jiraTask.id} task={jiraTask} onClose={() => setJiraTask(null)} />}

      <TaskFormModal
        open={taskFormOpen}
        task={editingTask}
        projectId={selectedProject?.id ?? ''}
        onClose={() => {
          setTaskFormOpen(false);
          setEditingTask(undefined);
        }}
      />

      <ConfirmDialog
        open={Boolean(deleteProject)}
        title={t("Delete this project?")}
        description={`${deleteProject?.name ?? 'This project'} and all of its tasks will be deleted. Linked workflows will lose their delivery project.`}
        confirmLabel={t("Delete project")}
        onConfirm={async () => {
          if (!deleteProject) return;
          if (!await dispatch({ type: 'DELETE_PROJECT', projectId: deleteProject.id, actor })) return;
          toast('Project deleted', 'warning', t('{name} and its tasks were removed.', { name: deleteProject.name }));
          if (selectedProjectId === deleteProject.id) setSelectedProjectId(null);
          setDeleteProject(null);
        }}
        onCancel={() => setDeleteProject(null)}
      />

      <ConfirmDialog
        open={Boolean(deleteTask)}
        title={t("Delete this task?")}
        description={`${deleteTask?.key ?? 'This task'} will be removed from the board and from its workflow.`}
        confirmLabel={t("Delete task")}
        onConfirm={async () => {
          if (!deleteTask) return;
          if (!await dispatch({ type: 'DELETE_TASK', taskId: deleteTask.id, actor })) return;
          toast('Task deleted', 'warning', t('{name} was removed.', { name: deleteTask.key }));
          setDeleteTask(null);
        }}
        onCancel={() => setDeleteTask(null)}
      />
    </div>
  );
}

type ProjectFormModalProps = {
  open: boolean;
  project?: Project;
  onClose: () => void;
};

function ProjectFormModal({ open, project, onClose }: ProjectFormModalProps) {
  const { state, dispatch, actor, toast } = useBusinessHub();
  const [name, setName] = useState('');
  const [departmentId, setDepartmentId] = useState<DepartmentId>('operations');
  const [ownerId, setOwnerId] = useState('');
  const [status, setStatus] = useState<ProjectStatus>('planning');
  const [budget, setBudget] = useState('20000');
  const [startDate, setStartDate] = useState(isoOffsetDays(0));
  const [dueDate, setDueDate] = useState(isoOffsetDays(45));
  const [description, setDescription] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});

  const projectId = project?.id;
  useEffect(() => {
    if (!open) return;
    if (project) {
      setName(project.name);
      setDepartmentId(project.departmentId);
      setOwnerId(project.ownerId);
      setStatus(project.status);
      setBudget(String(project.budget));
      setStartDate(project.startDate);
      setDueDate(project.dueDate);
      setDescription(project.description);
    } else {
      setName('');
      setDepartmentId('operations');
      setOwnerId(
        state.employees.find((employee) => employee.departmentId === 'operations')?.id ?? '',
      );
      setStatus('planning');
      setBudget('20000');
      setStartDate(isoOffsetDays(0));
      setDueDate(isoOffsetDays(45));
      setDescription('');
    }
    setErrors({});
    // Only reset when the dialog opens or the target project changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, projectId]);

  const ownerOptions = state.employees
    .filter((employee) => employee.departmentId === departmentId)
    .map((employee) => ({ value: employee.id, label: employee.name, record: true }));

  const handleSubmit = async () => {
    const next: Record<string, string> = {};
    const budgetValue = Number(budget);
    if (name.trim().length < 3) next.name = 'Enter a project name (3+ characters).';
    if (!ownerId) next.ownerId = 'Choose a project owner.';
    if (!Number.isFinite(budgetValue) || budgetValue <= 0) next.budget = 'Enter a budget above zero.';
    if (!dueDate) next.dueDate = 'Choose a due date.';
    else if (startDate && new Date(dueDate) <= new Date(startDate)) {
      next.dueDate = 'The due date must be after the start date.';
    }
    setErrors(next);
    if (Object.keys(next).length > 0) return;

    if (project) {
      if (!await dispatch({
        type: 'UPDATE_PROJECT',
        projectId: project.id,
        patch: {
          name: name.trim(),
          departmentId,
          ownerId,
          status,
          budget: budgetValue,
          startDate,
          dueDate,
          description: description.trim(),
        },
        actor,
      })) return;
      toast('Project updated', 'success', t('{name} has been saved.', { name: name.trim() }));
    } else {
      if (!await dispatch({
        type: 'CREATE_PROJECT',
        input: {
          key: name
            .replace(/[^a-zA-Z0-9\s]/g, '')
            .split(/\s+/)
            .filter(Boolean)
            .map((word) => word.charAt(0).toUpperCase())
            .join('')
            .slice(0, 5) || 'PRJ',
          name: name.trim(),
          departmentId,
          status,
          budget: budgetValue,
          startDate,
          dueDate,
          ownerId,
          description: description.trim() || 'Project created in BusinessHub.',
        },
        actor,
      })) return;
      toast('Project created', 'success', t('{name} is ready for tasks.', { name: name.trim() }));
    }
    onClose();
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={project ? 'Edit project' : 'New project'}
      description={t("Projects group the operational tasks created by a workflow or by the delivery team.")}
      size="lg"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            {t("Cancel")}
          </Button>
          <Button variant="primary" icon={project ? Save : Plus} onClick={handleSubmit}>
            {project ? t("Save project") : t("Create project")}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <Input
          label={t("Project name")}
          required
          value={name}
          onChange={(event) => setName(event.target.value)}
          error={errors.name}
          placeholder={t("e.g. Q1 Partner Enablement")}
        />

        <div className="grid gap-4 sm:grid-cols-2">
          <Select
            label={t("Department")}
            value={departmentId}
            onChange={(event) => {
              setDepartmentId(event.target.value as DepartmentId);
              setOwnerId('');
            }}
            options={DEPARTMENTS}
          />
          <Select
            label={t("Owner")}
            required
            value={ownerId}
            onChange={(event) => setOwnerId(event.target.value)}
            options={ownerOptions}
            placeholder={t("Select an owner")}
            error={errors.ownerId}
          />
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <Select
            label={t("Status")}
            value={status}
            onChange={(event) => setStatus(event.target.value as ProjectStatus)}
            options={[
              { value: 'planning', label: 'Planning' },
              { value: 'active', label: 'Active' },
              { value: 'blocked', label: 'Blocked' },
              { value: 'completed', label: 'Completed' },
            ]}
          />
          <Input
            label={t("Budget (USD)")}
            type="number"
            min={1000}
            step={1000}
            value={budget}
            onChange={(event) => setBudget(event.target.value)}
            error={errors.budget}
          />
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <Input
            label={t("Start date")}
            type="date"
            value={startDate}
            onChange={(event) => setStartDate(event.target.value)}
          />
          <Input
            label={t("Due date")}
            type="date"
            required
            value={dueDate}
            onChange={(event) => setDueDate(event.target.value)}
            error={errors.dueDate}
          />
        </div>

        <Textarea
          label={t("Description")}
          rows={3}
          value={description}
          onChange={(event) => setDescription(event.target.value)}
          placeholder={t("What will this project deliver?")}
        />
      </div>
    </Modal>
  );
}

type TaskFormModalProps = {
  open: boolean;
  task?: Task;
  projectId: string;
  onClose: () => void;
};

function TaskFormModal({ open, task, projectId, onClose }: TaskFormModalProps) {
  const { state, dispatch, actor, toast } = useBusinessHub();
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [assigneeId, setAssigneeId] = useState('');
  const [status, setStatus] = useState<TaskStatus>('todo');
  const [priority, setPriority] = useState<Priority>('medium');
  const [dueDate, setDueDate] = useState(isoOffsetDays(14));
  const [labels, setLabels] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});

  const taskId = task?.id;
  useEffect(() => {
    if (!open) return;
    if (task) {
      setTitle(task.title);
      setDescription(task.description ?? '');
      setAssigneeId(task.assigneeId ?? '');
      setStatus(task.status);
      setPriority(task.priority);
      setDueDate(task.dueDate);
      setLabels(task.labels.join(', '));
    } else {
      setTitle('');
      setDescription('');
      setAssigneeId('');
      setStatus('todo');
      setPriority('medium');
      setDueDate(isoOffsetDays(14));
      setLabels('');
    }
    setErrors({});
    // Only reset when the dialog opens or the edited task changes; including the
    // task object would reset the form on unrelated workspace updates.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, taskId]);

  const handleSubmit = async () => {
    const next: Record<string, string> = {};
    if (title.trim().length < 3) next.title = 'Enter a task title (3+ characters).';
    if (!dueDate) next.dueDate = 'Choose a due date.';
    setErrors(next);
    if (Object.keys(next).length > 0) return;

    const labelList = labels
      .split(',')
      .map((label) => label.trim())
      .filter(Boolean);

    if (task) {
      if (!await dispatch({
        type: 'UPDATE_TASK',
        taskId: task.id,
        patch: {
          title: title.trim(),
          description: description.trim() || undefined,
          assigneeId: assigneeId || undefined,
          status,
          priority,
          dueDate,
          labels: labelList,
        },
        actor,
      })) return;
      toast('Task updated', 'success', t('{name} has been saved.', { name: task.key }));
    } else {
      if (!await dispatch({
        type: 'CREATE_TASK',
        input: {
          title: title.trim(),
          projectId,
          assigneeId: assigneeId || undefined,
          status,
          priority,
          dueDate,
          labels: labelList,
          description: description.trim() || undefined,
        },
        actor,
      })) return;
      toast('Task created', 'success', t('{name} was added to the board.', { name: title.trim() }));
    }
    onClose();
  };

  const assigneeOptions = state.employees.map((employee) => ({
    value: employee.id,
    label: `${employee.name} — ${employee.role}`,
  }));

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={task ? t('Edit {name}', { name: task.key }) : t('New task')}
      description={
        task
          ? 'Update the task. Moving every task to Done closes the linked workflow.'
          : 'Create an operational task on the selected project.'
      }
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            {t("Cancel")}
          </Button>
          <Button variant="primary" icon={task ? Save : Plus} onClick={handleSubmit}>
            {task ? t("Save task") : t("Create task")}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <Input
          label={t("Task title")}
          required
          value={title}
          onChange={(event) => setTitle(event.target.value)}
          error={errors.title}
          placeholder={t("e.g. Confirm creative assets with brand")}
        />

        <Textarea
          label={t("Description")}
          rows={3}
          value={description}
          onChange={(event) => setDescription(event.target.value)}
          placeholder={t("Acceptance criteria and context…")}
        />

        <div className="grid gap-4 sm:grid-cols-2">
          <Select
            label={t("Assignee")}
            value={assigneeId}
            onChange={(event) => setAssigneeId(event.target.value)}
            options={assigneeOptions}
            placeholder={t("Unassigned")}
          />
          <Input
            label={t("Due date")}
            type="date"
            required
            value={dueDate}
            onChange={(event) => setDueDate(event.target.value)}
            error={errors.dueDate}
          />
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <Select
            label={t("Status")}
            value={status}
            disabled={Boolean(task && jiraLocked(task))}
            onChange={(event) => setStatus(event.target.value as TaskStatus)}
            options={BOARD_COLUMNS.map((column) => ({ value: column.id, label: column.label }))}
          />
          <Select
            label={t("Priority")}
            value={priority}
            onChange={(event) => setPriority(event.target.value as Priority)}
            options={PRIORITIES.map((option) => ({
              value: option,
              label: option.charAt(0).toUpperCase() + option.slice(1),
            }))}
          />
        </div>

        <Input
          label={t("Labels")}
          value={labels}
          onChange={(event) => setLabels(event.target.value)}
          placeholder={t("Comma separated, e.g. creative, launch")}
          hint={t("BusinessHub task labels are local. Jira gets a separate creation marker for recovery.")}
        />
      </div>
    </Modal>
  );
}
