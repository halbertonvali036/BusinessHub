import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Check,
  CheckCircle2,
  ClipboardList,
  ExternalLink,
  Flag,
  History,
  Link2,
  ListTodo,
  Plus,
  Send,
  Sparkles,
  Trash2,
  UserPlus,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { useBusinessHub } from '../../context/BusinessHubContext';
import type { Navigate } from '../../hooks/useHashRoute';
import { resolvePersonName } from '../../store/reducer';
import {
  campaignBudgetRestricted,
  getCampaign,
  getEmployee,
  getProject,
  tasksForProject,
  workflowProgress,
} from '../../store/selectors';
import type { Workflow } from '../../types';
import { cn, isOverdue, isoOffsetDays } from '../../utils/cn';
import { formatCurrency, formatDate, formatDateTime, relativeTime } from '../../utils/format';
import { Avatar, AvatarStack } from '../ui/Avatar';
import { Badge, StatusBadge, statusDefinition } from '../ui/Badge';
import { Button, IconButton } from '../ui/Button';
import { Card, CardBody, CardHeader } from '../ui/Card';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { Input, Textarea } from '../ui/Input';
import { ProgressBar } from '../ui/ProgressBar';
import { SearchInput } from '../ui/SearchInput';
import { WorkflowTimeline } from './WorkflowTimeline';
import { useI18n } from '../../i18n/I18nProvider';
import { t, tCount } from '../../i18n';

type Decision = 'approved' | 'rejected';

type WorkflowDetailProps = {
  workflow: Workflow;
  navigate: Navigate;
};

/**
 * The operational heart of BusinessHub. Each workflow status renders exactly
 * the action the next department owns, so the hand-off is explicit rather than
 * hidden behind a generic status dropdown.
 */
export function WorkflowDetail({ workflow, navigate }: WorkflowDetailProps) {
  const { state, dispatch, actor, toast, role, busy } = useBusinessHub();
  // Locale is read so memoised insight copy is rebuilt after a language switch.
  const { locale } = useI18n();

  const campaign = getCampaign(state, workflow.campaignId);
  const request = state.budgetRequests.find((item) => item.id === workflow.budgetRequestId);
  const project = getProject(state, workflow.projectId);
  const projectTasks = project ? tasksForProject(state, project.id) : [];
  const owner = getEmployee(state, campaign?.ownerId);
  const teamNames = workflow.assigneeIds
    .map((id) => getEmployee(state, id)?.name)
    .filter((name): name is string => Boolean(name));

  const [decisionNote, setDecisionNote] = useState('');
  const [decisionTarget, setDecisionTarget] = useState<Decision | null>(null);
  const [decisionError, setDecisionError] = useState('');
  const [teamSearch, setTeamSearch] = useState('');
  const [selectedTeam, setSelectedTeam] = useState<string[]>(workflow.assigneeIds);
  const [opsProjectName, setOpsProjectName] = useState(`${workflow.name} Delivery`);
  const [opsDueDate, setOpsDueDate] = useState(campaign?.endDate ?? isoOffsetDays(30));
  const [opsTasks, setOpsTasks] = useState<string[]>([
    'Confirm campaign scope and success metrics',
    'Prepare creative assets and channel approvals',
    'Launch campaign and monitor performance',
    'Report results and spend to Finance',
  ]);
  const [opsError, setOpsError] = useState('');

  // Reset local form state whenever a different workflow is selected.
  useEffect(() => {
    setDecisionNote('');
    setDecisionError('');
    setTeamSearch('');
    setSelectedTeam(workflow.assigneeIds);
    setOpsProjectName(`${workflow.name} Delivery`);
    setOpsDueDate(campaign?.endDate ?? isoOffsetDays(30));
    setOpsTasks([
      'Confirm campaign scope and success metrics',
      'Prepare creative assets and channel approvals',
      'Launch campaign and monitor performance',
      'Report results and spend to Finance',
    ]);
    setOpsError('');
  }, [workflow.id, workflow.assigneeIds, campaign?.endDate, workflow.name]);

  const eligibleEmployees = useMemo(() => {
    const query = teamSearch.trim().toLowerCase();
    return state.employees
      .filter((employee) => employee.status !== 'on-leave')
      .filter((employee) =>
        query ? `${employee.name} ${employee.role}`.toLowerCase().includes(query) : true,
      )
      .sort((a, b) => {
        if (a.departmentId === 'marketing' && b.departmentId !== 'marketing') return -1;
        if (b.departmentId === 'marketing' && a.departmentId !== 'marketing') return 1;
        return a.name.localeCompare(b.name);
      });
  }, [state.employees, teamSearch]);

  const workflowInsight = useMemo(() => {
    if (workflow.status === 'budget-review') {
      return {
        tone: 'warning' as const,
        title: t('Approval is the bottleneck'),
        body: t('{amount} has been waiting {time}. Finance approval unlocks both HR and Operations.', {
          amount: formatCurrency(request?.amount ?? 0),
          time: relativeTime(request?.submittedAt ?? workflow.createdAt),
        }),
      };
    }
    if (workflow.status === 'hr-assignment') {
      return {
        tone: 'neutral' as const,
        title: t('Team assignment unblocks delivery'),
        body: t('The budget is approved but no delivery team is attached. Assign at least two people so Operations can plan realistic capacity.'),
      };
    }
    if (workflow.status === 'ops-planning') {
      return {
        tone: 'neutral' as const,
        title: t('Plan before activation'),
        body: t('Creating the project and tasks moves the campaign to active. Connect the delivery project to create real Jira issues.'),
      };
    }
    if (workflow.status === 'in-flight') {
      const overdue = projectTasks.filter(
        (task) => task.status !== 'done' && isOverdue(task.dueDate),
      ).length;
      return {
        tone: overdue > 0 ? ('warning' as const) : ('positive' as const),
        title: overdue > 0
          ? tCount(overdue, '{count} task overdue', '{count} tasks overdue')
          : t('Delivery is on track'),
        body:
          overdue > 0
            ? t('Rebalance overdue tasks and confirm whether the campaign end date is still achievable.')
            : t('{done} of {total} tasks are complete. Keep the review queue moving to finish on time.', {
                done: projectTasks.filter((task) => task.status === 'done').length,
                total: projectTasks.length,
              }),
      };
    }
    if (workflow.status === 'completed') {
      return {
        tone: 'positive' as const,
        title: t('Closed loop'),
        body: t('All operational tasks are complete. The campaign status, activity feed and Finance view are consistent.'),
      };
    }
    return {
      tone: 'critical' as const,
      title: t('Rejected at Finance review'),
      body: t('No team was assigned and no operational work was created. A replacement campaign can reuse the brief with a smaller budget.'),
    };
  }, [workflow, request, projectTasks, locale]);

  const openDecision = (decision: Decision) => {
    if (decision === 'rejected' && decisionNote.trim().length < 5) {
      setDecisionError('Add a short reason so Marketing understands the rejection.');
      return;
    }
    setDecisionError('');
    setDecisionTarget(decision);
  };

  const confirmDecision = async () => {
    if (!decisionTarget) return;
    if (!await dispatch({
      type: 'DECIDE_BUDGET',
      requestId: workflow.budgetRequestId,
      decision: decisionTarget,
      note: decisionNote.trim(),
      actor,
    })) return;
    toast(
      decisionTarget === 'approved' ? 'Budget approved' : 'Budget rejected',
      decisionTarget === 'approved' ? 'success' : 'warning',
      decisionTarget === 'approved'
        ? 'The workflow moved to HR team assignment.'
        : 'Marketing has been notified with your decision note.',
    );
    setDecisionTarget(null);
    setDecisionNote('');
  };

  const handleAssignTeam = async () => {
    if (selectedTeam.length === 0) return;
    if (!await dispatch({
      type: 'ASSIGN_WORKFLOW_TEAM',
      workflowId: workflow.id,
      employeeIds: selectedTeam,
      actor,
    })) return;
    toast(
      'Team assigned',
      'success',
      tCount(
        selectedTeam.length,
        '{count} person was assigned. Operations can now create the delivery plan.',
        '{count} people were assigned. Operations can now create the delivery plan.',
      ),
    );
  };

  const handleCreatePlan = async () => {
    const cleanTasks = opsTasks.map((title) => title.trim()).filter(Boolean);
    if (opsProjectName.trim().length < 3) {
      setOpsError('Give the project a clear name (3+ characters).');
      return;
    }
    if (!opsDueDate) {
      setOpsError('Choose a delivery due date.');
      return;
    }
    if (cleanTasks.length === 0) {
      setOpsError('Add at least one operational task.');
      return;
    }
    setOpsError('');
    if (!await dispatch({
      type: 'CREATE_OPS_PLAN',
      workflowId: workflow.id,
      projectName: opsProjectName.trim(),
      taskTitles: cleanTasks,
      dueDate: opsDueDate,
      actor,
    })) return;
    toast(
      'Delivery plan created',
      'success',
      tCount(
        cleanTasks.length,
        '{count} task was added to Operations and the campaign is now active.',
        '{count} tasks were added to Operations and the campaign is now active.',
      ),
    );
  };

  const toggleTeamMember = (employeeId: string) => {
    setSelectedTeam((previous) =>
      previous.includes(employeeId)
        ? previous.filter((id) => id !== employeeId)
        : [...previous, employeeId],
    );
  };

  const selectMarketingTeam = () => {
    const marketingIds = state.employees
      .filter((employee) => employee.departmentId === 'marketing' && employee.status === 'active')
      .map((employee) => employee.id);
    setSelectedTeam((previous) => Array.from(new Set([...previous, ...marketingIds])));
  };

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-base font-semibold text-ink">{workflow.name}</h2>
            <StatusBadge status={workflow.status} />
            <Badge tone={workflow.riskLevel === 'high' ? 'danger' : workflow.riskLevel === 'medium' ? 'warning' : 'success'}>
              <Flag size={9} aria-hidden="true" /> {t('{level} risk', { level: statusDefinition(workflow.riskLevel).label })}
            </Badge>
          </div>
          <p className="mt-1 text-xs text-muted">
            {t('{code} · Created {date} · Owner {owner}', {
              code: workflow.code,
              date: formatDate(workflow.createdAt),
              owner: owner?.name ?? t('Unassigned'),
            })}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            size="sm"
            icon={ExternalLink}
            onClick={() => navigate('marketing', { focus: workflow.campaignId })}
          >
            {t("Campaign")}
          </Button>
          {project ? (
            <Button
              size="sm"
              icon={ClipboardList}
              onClick={() => navigate('operations', { focus: project.id })}
            >
              {t("Project")}
            </Button>
          ) : null}
        </div>
      </div>

      {/* Signature cross-department timeline */}
      <div className="rounded-lg border border-line bg-surface p-4">
        <WorkflowTimeline workflow={workflow} state={state} />
      </div>

      {/* Stage action */}
      {workflow.status === 'budget-review' && request && ['admin', 'finance'].includes(role) ? (
        <Card>
          <CardHeader
            title={t("Finance decision")}
            description={t("Approve or reject the campaign budget. This is the only step Finance owns.")}
            icon={Wallet}
            action={<StatusBadge status={request.status} />}
          />
          <CardBody className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-3">
              <div className="rounded-md border border-line bg-raised/60 p-3">
                <p className="text-2xs uppercase tracking-wide text-muted">{t("Requested")}</p>
                <p className="mt-1 text-sm font-semibold text-ink">{formatCurrency(request.amount)}</p>
              </div>
              <div className="rounded-md border border-line bg-raised/60 p-3">
                <p className="text-2xs uppercase tracking-wide text-muted">{t("Requested by")}</p>
                <p className="mt-1 truncate text-sm font-medium text-ink">
                  {resolvePersonName(state, request.requestedById)}
                </p>
              </div>
              <div className="rounded-md border border-line bg-raised/60 p-3">
                <p className="text-2xs uppercase tracking-wide text-muted">{t("Submitted")}</p>
                <p className="mt-1 text-sm font-medium text-ink">{formatDate(request.submittedAt)}</p>
              </div>
            </div>

            <Textarea
              label={t("Decision note")}
              rows={2}
              value={decisionNote}
              onChange={(event) => {
                setDecisionNote(event.target.value);
                setDecisionError('');
              }}
              placeholder={t("Optional for approval — required when rejecting.")}
              hint={t("The note is added to the workflow timeline and the Marketing notification.")}
              error={decisionError}
            />

            <div className="flex flex-wrap items-center gap-2">
              <Button variant="primary" icon={Check} onClick={() => openDecision('approved')}>
                {t("Approve budget")}
              </Button>
              <Button variant="danger" icon={X} onClick={() => openDecision('rejected')}>
                {t("Reject")}
              </Button>
              <span className="text-2xs text-muted">
                {t("Approving moves the workflow to HR team assignment.")}
              </span>
            </div>
          </CardBody>
        </Card>
      ) : null}

      {['hr-assignment', 'ops-planning'].includes(workflow.status) && ['admin', 'hr'].includes(role) ? (
        <Card>
          <CardHeader
            title={t("HR team assignment")}
            description={t("Attach the people who will deliver the campaign. Their names flow into Marketing and Operations.")}
            icon={UserPlus}
            action={<Badge tone="purple">{t('{count} selected', { count: selectedTeam.length })}</Badge>}
          />
          <CardBody className="space-y-3">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
              <SearchInput
                value={teamSearch}
                onChange={setTeamSearch}
                placeholder={t("Search people or roles…")}
                ariaLabel="Search employees for assignment"
                className="sm:max-w-xs"
              />
              <Button size="sm" icon={Users} onClick={selectMarketingTeam}>
                {t("Select Marketing team")}
              </Button>
            </div>

            <div className="max-h-64 space-y-1.5 overflow-y-auto rounded-md border border-line p-2">
              {eligibleEmployees.map((employee) => {
                const checked = selectedTeam.includes(employee.id);
                return (
                  <label
                    key={employee.id}
                    className={cn(
                      'flex cursor-pointer items-center gap-3 rounded-md border px-2.5 py-2 transition-colors',
                      checked ? 'border-brand/30 bg-brand-soft/50' : 'border-transparent hover:bg-raised',
                    )}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleTeamMember(employee.id)}
                      className="h-4 w-4 shrink-0 cursor-pointer rounded accent-brand"
                    />
                    <Avatar name={employee.name} size="xs" status={employee.status} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-xs font-medium text-ink">
                        {employee.name}
                      </span>
                      <span className="block truncate text-2xs text-muted">{employee.role}</span>
                    </span>
                    <span className="hidden shrink-0 text-2xs text-muted sm:block">
                      {employee.departmentId.toUpperCase()} · {employee.utilization}%
                    </span>
                  </label>
                );
              })}
              {eligibleEmployees.length === 0 ? (
                <p className="px-3 py-6 text-center text-xs text-muted">{t("No employees match that search.")}</p>
              ) : null}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-2xs text-muted">
                {t("Assignment updates the campaign team and opens the Operations planning step.")}
              </p>
              <Button
                variant="primary"
                icon={UserPlus}
                disabled={busy || selectedTeam.length === 0}
                onClick={handleAssignTeam}
              >
                {selectedTeam.length > 0
                  ? t('Assign {count} & continue', { count: selectedTeam.length })
                  : t('Assign & continue')}
              </Button>
            </div>
          </CardBody>
        </Card>
      ) : null}

      {workflow.status === 'ops-planning' && ['admin', 'operations'].includes(role) ? (
        <Card>
          <CardHeader
            title={t("Operations delivery plan")}
            description={t("Create the project and tasks that will deliver the campaign.")}
            icon={ClipboardList}
            action={<Badge tone="info">{t("Next: active campaign")}</Badge>}
          />
          <CardBody className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <Input
                label={t("Project name")}
                value={opsProjectName}
                onChange={(event) => setOpsProjectName(event.target.value)}
                error={opsError && opsProjectName.trim().length < 3 ? opsError : undefined}
              />
              <Input
                label={t("Due date")}
                type="date"
                value={opsDueDate}
                onChange={(event) => setOpsDueDate(event.target.value)}
              />
            </div>

            <div>
              <p className="bh-label">{t("Operational tasks")}</p>
              <div className="space-y-2">
                {opsTasks.map((title, index) => (
                  <div key={index} className="flex items-center gap-2">
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-raised text-2xs font-semibold text-muted">
                      {index + 1}
                    </span>
                    <Input
                      value={title}
                      onChange={(event) =>
                        setOpsTasks((previous) =>
                          previous.map((item, itemIndex) =>
                            itemIndex === index ? event.target.value : item,
                          ),
                        )
                      }
                      placeholder={t("Describe a deliverable…")}
                      containerClassName="flex-1"
                      aria-label={t('Task {number}', { number: index + 1 })}
                    />
                    <IconButton
                      label={t('Remove task {number}', { number: index + 1 })}
                      icon={Trash2}
                      disabled={opsTasks.length === 1}
                      onClick={() =>
                        setOpsTasks((previous) => previous.filter((_, itemIndex) => itemIndex !== index))
                      }
                    />
                  </div>
                ))}
              </div>
              <Button
                size="sm"
                icon={Plus}
                className="mt-2"
                onClick={() => setOpsTasks((previous) => [...previous, ''])}
              >
                {t("Add task")}
              </Button>
            </div>

            {opsError ? (
              <p role="alert" className="text-xs text-danger">
                {t(opsError)}
              </p>
            ) : null}

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3">
              <p className="text-2xs text-muted">
                {t('{assignees} assignee(s) will be distributed across {tasks} task(s). Connect the delivery project from Operations to create Jira issues.', {
                  assignees: teamNames.length,
                  tasks: opsTasks.length,
                })}
              </p>
              <Button variant="primary" icon={Send} onClick={handleCreatePlan} loading={busy}>
                {t("Create project & tasks")}
              </Button>
            </div>
          </CardBody>
        </Card>
      ) : null}

      {workflow.status === 'in-flight' && project ? (
        <Card>
          <CardHeader
            title={t("Delivery in flight")}
            description={t("Operational progress is the source of truth for this workflow.")}
            icon={ListTodo}
            action={<StatusBadge status={project.status} />}
          />
          <CardBody className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-sm font-semibold text-ink">{project.name}</p>
                <p className="text-2xs text-muted">
                  {t('{id} · {key} · Due {date}', {
                    id: project.id,
                    key: project.key,
                    date: formatDate(project.dueDate),
                  })}
                </p>
              </div>
              <Button
                size="sm"
                icon={ArrowRight}
                onClick={() => navigate('operations', { focus: project.id })}
              >
                {t("Open board")}
              </Button>
            </div>

            <ProgressBar value={project.progress} showLabel label={t("Task completion")} tone="brand" size="md" />

            <ul className="divide-y divide-line rounded-md border border-line">
              {projectTasks.slice(0, 5).map((task) => (
                <li key={task.id} className="flex items-center gap-3 px-3 py-2.5">
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-xs font-medium text-ink">{task.title}</span>
                    <span className="text-2xs text-muted">{task.key}</span>
                  </span>
                  <StatusBadge status={task.status} />
                </li>
              ))}
              {projectTasks.length === 0 ? (
                <li className="px-3 py-4 text-center text-xs text-muted">
                  {t("No tasks are linked to this workflow yet.")}
                </li>
              ) : null}
            </ul>
          </CardBody>
        </Card>
      ) : null}

      {workflow.status === 'completed' ? (
        <Card>
          <CardBody className="flex flex-col items-start gap-3 sm:flex-row sm:items-center">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-success-soft text-success">
              <CheckCircle2 size={20} aria-hidden="true" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold text-ink">{t("Workflow complete")}</p>
              <p className="mt-0.5 text-xs leading-5 text-muted">
                {tCount(
                  workflow.taskIds.length,
                  'All {count} operational task is done. The campaign is marked complete and Finance has a full audit trail.',
                  'All {count} operational tasks are done. The campaign is marked complete and Finance has a full audit trail.',
                )}
              </p>
            </div>
            <Button
              size="sm"
              icon={ExternalLink}
              onClick={() => navigate('marketing', { focus: workflow.campaignId })}
            >
              {t("View campaign")}
            </Button>
          </CardBody>
        </Card>
      ) : null}

      {workflow.status === 'rejected' ? (
        <Card>
          <CardBody className="flex flex-col items-start gap-3 sm:flex-row sm:items-center">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-danger-soft text-danger">
              <AlertTriangle size={20} aria-hidden="true" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold text-ink">{t("Workflow stopped at Finance review")}</p>
              <p className="mt-0.5 text-xs leading-5 text-muted">
                {workflow.events[workflow.events.length - 1]?.note ??
                  t('The budget request was rejected.')}
              </p>
            </div>
            <Button size="sm" icon={Plus} onClick={() => navigate('marketing')}>
              {t("Start replacement")}
            </Button>
          </CardBody>
        </Card>
      ) : null}

      {/* Timeline + linked records */}
      <div className="grid gap-4 xl:grid-cols-5">
        <Card className="xl:col-span-3">
          <CardHeader title={t("Workflow timeline")} icon={History} description={t("Every hand-off is recorded.")} />
          <div className="max-h-[420px] overflow-y-auto p-5">
            <ol className="relative space-y-4 border-l border-line pl-4">
              {[...workflow.events].reverse().map((event) => (
                <li key={event.id} className="relative">
                  <span
                    className="absolute -left-[21px] top-1 flex h-2.5 w-2.5 items-center justify-center rounded-full border-2 border-surface bg-brand"
                    aria-hidden="true"
                  />
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-xs font-medium text-ink">
                      {t(
                        event.stage
                          .split('-')
                          .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
                          .join(' '),
                      )}
                    </p>
                    <p className="text-2xs text-muted">{formatDateTime(event.at)}</p>
                  </div>
                  <p className="mt-0.5 text-2xs text-muted">
                    {event.byName} · {relativeTime(event.at)}
                  </p>
                   <p className="mt-1 text-xs leading-5 text-muted">
                     {event.systemNote ? t(event.systemNote.source, {
                       ...event.systemNote.params,
                       ...(event.systemNote.amountCents !== undefined
                         ? { amount: formatCurrency(event.systemNote.amountCents / 100, { decimals: event.systemNote.amountCents % 100 !== 0 }) } : {}),
                     }) : event.note}
                   </p>
                </li>
              ))}
            </ol>
          </div>
        </Card>

        <div className="space-y-4 xl:col-span-2">
          <Card>
            <CardHeader title={t("Linked records")} icon={Link2} />
            <CardBody className="space-y-3">
              <LinkedRow
                label={t("Campaign")}
                value={campaign?.name ?? t('Not linked')}
                meta={!campaign
                  ? undefined
                  : campaignBudgetRestricted(campaign)
                    ? t('Budget restricted')
                    : t('{amount} budget', { amount: formatCurrency(campaign.budget, { compact: true }) })}
                onClick={campaign ? () => navigate('marketing', { focus: campaign.id }) : undefined}
              />
              <LinkedRow
                label={t("Budget request")}
                value={request?.id ?? t('Not created')}
                meta={request
                  ? t('{amount} · {status}', {
                      amount: formatCurrency(request.amount),
                      status: statusDefinition(request.status).label,
                    })
                  : undefined}
                onClick={request ? () => navigate('finance') : undefined}
              />
              <LinkedRow
                label={t("Project")}
                value={project?.name ?? t('Not created yet')}
                meta={project
                  ? t('{id} · {percent}% complete', { id: project.id, percent: project.progress })
                  : undefined}
                onClick={project ? () => navigate('operations', { focus: project.id }) : undefined}
              />
              <div className="flex items-center justify-between gap-3 border-t border-line pt-3">
                <p className="text-2xs font-medium uppercase tracking-wide text-muted">{t("Team")}</p>
                <AvatarStack names={teamNames} max={4} emptyLabel={t("Unassigned")} />
              </div>
              <div className="flex items-center justify-between gap-3 border-t border-line pt-3">
                <p className="text-2xs font-medium uppercase tracking-wide text-muted">{t("Progress")}</p>
                <p className="text-xs font-medium text-ink">{workflowProgress(workflow)}%</p>
              </div>
            </CardBody>
          </Card>

          <div
            className={cn(
              'rounded-lg border p-4',
              workflowInsight.tone === 'warning' && 'border-warning/20 bg-warning-soft/50',
              workflowInsight.tone === 'critical' && 'border-danger/20 bg-danger-soft/50',
              workflowInsight.tone === 'positive' && 'border-success/20 bg-success-soft/50',
              workflowInsight.tone === 'neutral' && 'border-info/20 bg-info-soft/50',
            )}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-2xs font-semibold uppercase tracking-wide text-muted">
                <Sparkles size={12} aria-hidden="true" /> {t("Contextual insight")}
              </span>
              <span className="rounded bg-surface/70 px-1.5 py-0.5 text-2xs text-muted">{t("Rule-based")}</span>
            </div>
            <p className="mt-1.5 text-xs font-semibold text-ink">{workflowInsight.title}</p>
            <p className="mt-1 text-xs leading-5 text-muted">{workflowInsight.body}</p>
          </div>
        </div>
      </div>

      <ConfirmDialog
        open={decisionTarget !== null}
        title={t(decisionTarget === 'approved' ? 'Approve this budget?' : 'Reject this budget?')}
        description={
          decisionTarget === 'approved'
            ? t('Approving {amount} moves the workflow to HR team assignment and notifies Marketing.', {
                amount: formatCurrency(request?.amount ?? 0),
              })
            : t('Rejecting stops the workflow. Marketing will see your note and no operational work will be created.')
        }
        confirmLabel={t(decisionTarget === 'approved' ? 'Approve budget' : 'Reject budget')}
        tone={decisionTarget === 'approved' ? 'primary' : 'danger'}
        onConfirm={confirmDecision}
        onCancel={() => setDecisionTarget(null)}
      />
    </div>
  );
}

function LinkedRow({
  label,
  value,
  meta,
  onClick,
}: {
  label: string;
  value: string;
  meta?: string;
  onClick?: () => void;
}) {
  const content = (
    <>
      <span className="min-w-0">
        <span className="block text-2xs font-medium uppercase tracking-wide text-muted">{label}</span>
        <span className="mt-0.5 block truncate text-xs font-medium text-ink">{value}</span>
        {meta ? <span className="block truncate text-2xs text-muted">{meta}</span> : null}
      </span>
      {onClick ? <ArrowRight size={12} className="shrink-0 text-muted" aria-hidden="true" /> : null}
    </>
  );

  if (!onClick) {
    return <div className="flex items-center justify-between gap-3">{content}</div>;
  }

  return (
    <button
      type="button"
      onClick={onClick}
      className="flex w-full items-center justify-between gap-3 rounded-md px-1 py-1 text-left transition-colors hover:bg-raised"
    >
      {content}
    </button>
  );
}
