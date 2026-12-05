import { useEffect, useMemo, useState } from 'react';
import {
  CalendarDays,
  Check,
  Download,
  Pencil,
  Plus,
  Trash2,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { useBusinessHub } from '../context/BusinessHubContext';
import type { Candidate, CandidateStage, DepartmentId, Employee, JobVacancy } from '../types';
import { vacancyStatusLabels } from '../data/mockData';
import type { Column } from '../components/ui/DataTable';
import { DataTable } from '../components/ui/DataTable';
import { Avatar } from '../components/ui/Avatar';
import { Badge, StatusBadge } from '../components/ui/Badge';
import { Button, IconButton } from '../components/ui/Button';
import { Card, CardBody, CardHeader } from '../components/ui/Card';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { EmptyState } from '../components/ui/EmptyState';
import { PageHeader } from '../components/ui/PageHeader';
import { SearchInput } from '../components/ui/SearchInput';
import { StatCard } from '../components/ui/StatCard';
import { Tabs } from '../components/ui/Tabs';
import { EmployeeFormModal } from '../components/hr/EmployeeFormModal';
import { EmployeeProfileModal } from '../components/hr/EmployeeProfileModal';
import { LeaveRequestModal } from '../components/hr/LeaveRequestModal';
import { VacancyFormModal } from '../components/hr/VacancyFormModal';
import { CandidateFormModal } from '../components/hr/CandidateFormModal';
import { downloadCsv, formatDate, formatPercent, relativeTime } from '../utils/format';
import { cn } from '../utils/cn';
import { t, tCount } from '../i18n';

type HrTab = 'directory' | 'recruitment' | 'leave';

const DEPARTMENT_FILTERS: Array<{ value: DepartmentId | 'all'; label: string }> = [
  { value: 'all', label: 'All departments' },
  { value: 'hr', label: 'People & Culture' },
  { value: 'marketing', label: 'Marketing' },
  { value: 'sales', label: 'Sales & CRM' },
  { value: 'finance', label: 'Finance' },
  { value: 'operations', label: 'Business Operations' },
];

const CANDIDATE_STAGES: CandidateStage[] = [
  'applied',
  'screening',
  'interview',
  'offer',
  'hired',
  'rejected',
];

export function HrPage() {
  const { state, dispatch, actor, toast } = useBusinessHub();
  const [tab, setTab] = useState<HrTab>('directory');
  const [query, setQuery] = useState('');
  const [department, setDepartment] = useState<DepartmentId | 'all'>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | Employee['status']>('all');

  const [profileId, setProfileId] = useState<string | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [editingEmployee, setEditingEmployee] = useState<Employee | undefined>(undefined);
  const [deleteTarget, setDeleteTarget] = useState<Employee | null>(null);
  const [leaveOpen, setLeaveOpen] = useState(false);
  const [vacancyOpen, setVacancyOpen] = useState(false);
  const [vacancy, setVacancy] = useState<JobVacancy>();
  const [candidate, setCandidate] = useState<Candidate | 'new' | null>(null);
  const [recruitmentRemoval, setRecruitmentRemoval] = useState<
    { type: 'DELETE_CANDIDATE'; candidateId: string } | { type: 'DELETE_VACANCY'; vacancyId: string } | null
  >(null);

  // Reset the directory search when switching tabs so filters never look stuck.
  useEffect(() => {
    setQuery('');
  }, [tab]);

  const profile = state.employees.find((employee) => employee.id === profileId) ?? null;

  const filteredEmployees = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    return state.employees.filter((employee) => {
      if (department !== 'all' && employee.departmentId !== department) return false;
      if (statusFilter !== 'all' && employee.status !== statusFilter) return false;
      if (!normalized) return true;
      return `${employee.name} ${employee.role} ${employee.email} ${employee.location}`
        .toLowerCase()
        .includes(normalized);
    });
  }, [state.employees, query, department, statusFilter]);

  const pendingLeave = state.leaveRequests.filter((request) => request.status === 'pending');
  const openVacancies = state.vacancies.filter((vacancy) => vacancy.status === 'open');
  const onboarding = state.employees.filter((employee) => employee.status === 'onboarding');

  const employeeColumns: Array<Column<Employee>> = [
    {
      key: 'name',
      header: 'Employee',
      sortValue: (employee) => employee.name,
      render: (employee) => (
        <div className="flex items-center gap-2.5">
          <Avatar name={employee.name} size="sm" status={employee.status} />
          <div className="min-w-0">
            <p className="truncate text-xs font-semibold text-ink">{employee.name}</p>
            <p className="truncate text-2xs text-muted">{employee.email}</p>
          </div>
        </div>
      ),
    },
    {
      key: 'role',
      header: 'Role',
      sortValue: (employee) => employee.role,
      hideBelow: 'sm',
      render: (employee) => (
        <div className="min-w-0">
          <p className="truncate text-xs text-ink">{employee.role}</p>
          <p className="truncate text-2xs text-muted">{employee.location}</p>
        </div>
      ),
    },
    {
      key: 'department',
      header: 'Department',
      sortValue: (employee) => employee.departmentId,
      hideBelow: 'md',
      render: (employee) => {
        const dept = state.departments.find((item) => item.id === employee.departmentId);
        return (
          <span className="inline-flex items-center gap-1.5 text-xs text-muted">
            <span
              className="h-2 w-2 rounded-full"
              style={{ backgroundColor: dept?.color ?? '#64748b' }}
              aria-hidden="true"
            />
            {dept?.shortName ?? employee.departmentId}
          </span>
        );
      },
    },
    {
      key: 'utilization',
      header: 'Capacity',
      align: 'right',
      sortValue: (employee) => employee.utilization,
      hideBelow: 'lg',
      render: (employee) => (
        <span
          className={cn(
            'text-xs font-medium',
            employee.utilization > 90 ? 'text-warning' : 'text-ink',
          )}
        >
          {formatPercent(employee.utilization)}
        </span>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      sortValue: (employee) => employee.status,
      render: (employee) => <StatusBadge status={employee.status} />,
    },
    {
      key: 'actions',
      header: '',
      align: 'right',
      render: (employee) => (
        <div className="flex items-center justify-end gap-0.5">
          <IconButton
            label={t('Edit {name}', { name: employee.name })}
            icon={Pencil}
            size="xs"
            onClick={(event) => {
              event.stopPropagation();
              setEditingEmployee(employee);
              setFormOpen(true);
            }}
          />
          <IconButton
            label={t('Remove {name}', { name: employee.name })}
            icon={Trash2}
            size="xs"
            onClick={(event) => {
              event.stopPropagation();
              setDeleteTarget(employee);
            }}
          />
        </div>
      ),
    },
  ];

  const handleDelete = async () => {
    if (!deleteTarget) return;
    if (!await dispatch({ type: 'DELETE_EMPLOYEE', employeeId: deleteTarget.id, actor })) return;
    toast(
      'Employee removed',
      'warning',
      t('{name} was removed and unassigned from campaigns, workflows and tasks.', { name: deleteTarget.name }),
    );
    setDeleteTarget(null);
    setProfileId(null);
  };

  const decideLeave = async (requestId: string, decision: 'approved' | 'rejected') => {
    if (!await dispatch({ type: 'DECIDE_LEAVE', requestId, decision, actor })) return;
    toast(
      decision === 'approved' ? 'Leave approved' : 'Leave rejected',
      decision === 'approved' ? 'success' : 'warning',
      'The employee record and activity feed have been updated.',
    );
  };

  const exportDirectory = () => {
    downloadCsv(
      'businesshub-employees.csv',
      filteredEmployees.map((employee) => ({
        name: employee.name,
        role: employee.role,
        department: employee.departmentId,
        email: employee.email,
        location: employee.location,
        status: employee.status,
        utilisation: employee.utilization,
        startDate: employee.startDate,
      })),
    );
    toast('Directory exported', 'success', tCount(filteredEmployees.length, '{count} record downloaded as CSV.', '{count} records downloaded as CSV.'));
  };

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={t("People & Culture")}
        title={t("People & Culture")}
        description={t("The people data behind every cross-department workflow — directory, hiring funnel, onboarding and leave.")}
        actions={
          <>
            <Button icon={Download} onClick={exportDirectory}>
              {t("Export")}
            </Button>
            <Button icon={CalendarDays} onClick={() => setLeaveOpen(true)}>
              {t("Leave request")}
            </Button>
            <Button
              variant="primary"
              icon={UserPlus}
              onClick={() => {
                setEditingEmployee(undefined);
                setFormOpen(true);
              }}
            >
              {t("Add employee")}
            </Button>
          </>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label={t("Headcount")}
          value={String(state.employees.length)}
          icon={Users}
          tone="info"
          hint={tCount(onboarding.length, '{count} onboarding', '{count} onboarding')}
        />
        <StatCard
          label={t("Open vacancies")}
          value={String(openVacancies.length)}
          icon={UserPlus}
          tone="purple"
          hint={tCount(state.candidates.length, '{count} candidate in funnel', '{count} candidates in funnel')}
        />
        <StatCard
          label={t("Pending leave")}
          value={String(pendingLeave.length)}
          icon={CalendarDays}
          tone="warning"
          hint={t("Awaiting a People team decision")}
        />
        <StatCard
          label={t("Avg. utilisation")}
          value={formatPercent(
            Math.round(
              state.employees.reduce((total, employee) => total + employee.utilization, 0) /
                Math.max(state.employees.length, 1),
            ),
          )}
          icon={Check}
          tone="success"
          hint={t("Across all departments")}
        />
      </div>

      <Tabs
        items={[
          { id: 'directory', label: 'Directory', count: state.employees.length },
          { id: 'recruitment', label: 'Recruitment', count: state.candidates.length },
          { id: 'leave', label: 'Leave', count: pendingLeave.length },
        ]}
        value={tab}
        onChange={(id) => setTab(id as HrTab)}
        ariaLabel="People and Culture sections"
      />

      {tab === 'directory' ? (
        <Card>
          <CardHeader
            title={t("Employee directory")}
            description={t("Select a person to see their assignments, capacity and leave history.")}
            icon={Users}
            action={
              <div className="flex flex-wrap items-center gap-2">
                <SearchInput
                  value={query}
                  onChange={setQuery}
                  placeholder={t("Search people…")}
                  ariaLabel="Search employees"
                  className="w-full sm:w-56"
                />
                <select
                  value={department}
                  onChange={(event) => setDepartment(event.target.value as DepartmentId | 'all')}
                  aria-label={t("Filter by department")}
                  className="bh-input h-9 w-full cursor-pointer text-xs sm:w-44"
                >
                  {DEPARTMENT_FILTERS.map((option) => (
                    <option key={option.value} value={option.value}>
                      {t(option.label)}
                    </option>
                  ))}
                </select>
                <select
                  value={statusFilter}
                  onChange={(event) =>
                    setStatusFilter(event.target.value as 'all' | Employee['status'])
                  }
                  aria-label={t("Filter by status")}
                  className="bh-input h-9 w-full cursor-pointer text-xs sm:w-32"
                >
                  <option value="all">{t("Any status")}</option>
                  <option value="active">{t("Active")}</option>
                  <option value="onboarding">{t("Onboarding")}</option>
                  <option value="on-leave">{t("On leave")}</option>
                </select>
              </div>
            }
          />
          <DataTable
            columns={employeeColumns}
            rows={filteredEmployees}
            onRowClick={(employee) => setProfileId(employee.id)}
            emptyTitle="No employees match"
            emptyDescription="Adjust the search or department filter to see more people."
            emptyAction={
              <Button
                size="sm"
                variant="primary"
                icon={UserPlus}
                onClick={() => {
                  setEditingEmployee(undefined);
                  setFormOpen(true);
                }}
              >
                {t("Add employee")}
              </Button>
            }
          />
        </Card>
      ) : null}

      {tab === 'recruitment' ? (
        <div className="space-y-4">
          <Card>
            <CardHeader
              title={t("Open vacancies")}
              description={t("Hiring demand raised by department heads.")}
              icon={UserPlus}
              action={
                <Button size="sm" variant="primary" icon={Plus} onClick={() => {
                  setVacancy(undefined);
                  setVacancyOpen(true);
                }}>
                  {t("Open vacancy")}
                </Button>
              }
            />
            <DataTable
              columns={[
                {
                  key: 'title',
                  header: 'Role',
                  sortValue: (vacancy) => vacancy.title,
                  render: (vacancy) => (
                    <div>
                      <p className="text-xs font-semibold text-ink">{vacancy.title}</p>
                      <p className="text-2xs text-muted">
                        {vacancy.location} · {vacancy.type}
                      </p>
                    </div>
                  ),
                },
                {
                  key: 'department',
                  header: 'Department',
                  sortValue: (vacancy) => vacancy.departmentId,
                  hideBelow: 'sm',
                  render: (vacancy) => (
                    <span className="text-xs text-muted">
                      {state.departments.find((item) => item.id === vacancy.departmentId)?.name ??
                        vacancy.departmentId}
                    </span>
                  ),
                },
                {
                  key: 'manager',
                  header: 'Hiring manager',
                  hideBelow: 'md',
                  render: (vacancy) => (
                    <span className="text-xs text-muted">
                      {state.employees.find((item) => item.id === vacancy.hiringManagerId)?.name ??
                        '—'}
                    </span>
                  ),
                },
                {
                  key: 'applicants',
                  header: 'Applicants',
                  align: 'right',
                  sortValue: (vacancy) => vacancy.applicants,
                  render: (vacancy) => (
                    <span className="text-xs font-medium text-ink">{vacancy.applicants}</span>
                  ),
                },
                {
                  key: 'posted',
                  header: 'Posted',
                  hideBelow: 'lg',
                  sortValue: (vacancy) => vacancy.postedAt,
                  render: (vacancy) => (
                    <span className="text-2xs text-muted">{relativeTime(vacancy.postedAt)}</span>
                  ),
                },
                {
                  key: 'status',
                  header: 'Status',
                  render: (vacancy) => (
                    <Badge tone={vacancy.status === 'open' ? 'success' : 'neutral'}>
                      {vacancyStatusLabels[vacancy.status]}
                    </Badge>
                  ),
                },
                {
                  key: 'actions', header: '', align: 'right',
                  render: (row) => <div className="flex justify-end gap-1">
                    <IconButton size="xs" label={t('Edit {title}', { title: row.title })} icon={Pencil} onClick={() => {
                      setVacancy(row);
                      setVacancyOpen(true);
                    }} />
                    <IconButton size="xs" label={t('Delete {title}', { title: row.title })} icon={Trash2}
                      onClick={() => setRecruitmentRemoval({ type: 'DELETE_VACANCY', vacancyId: row.id })} />
                  </div>,
                },
              ]}
              rows={state.vacancies}
              emptyTitle="No vacancies"
              emptyDescription="Open a vacancy to start building the hiring funnel."
            />
          </Card>

          <Card>
            <CardHeader
              title={t("Candidate pipeline")}
              description={t("Review applications and move candidates through the hiring funnel.")}
              icon={Users}
              action={<Button size="sm" icon={Plus}
                disabled={!openVacancies.length} onClick={() => setCandidate('new')}>{t("Add candidate")}</Button>}
            />
            <CardBody className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {CANDIDATE_STAGES.map((stage) => {
                const candidates = state.candidates.filter((candidate) => candidate.stage === stage);
                return (
                  <div key={stage} className="rounded-lg border border-line bg-raised/40 p-3">
                    <div className="mb-2 flex items-center justify-between gap-2">
                      <StatusBadge status={stage} />
                      <span className="text-2xs font-medium text-muted">{candidates.length}</span>
                    </div>
                    <div className="space-y-2">
                      {candidates.length === 0 ? (
                        <p className="rounded-md border border-dashed border-line px-2 py-3 text-center text-2xs text-muted">
                          {t("No candidates")}
                        </p>
                      ) : (
                        candidates.map((candidate) => (
                          <div
                            key={candidate.id}
                            className="rounded-md border border-line bg-surface p-2.5"
                          >
                            <div className="flex items-center gap-2">
                              <Avatar name={candidate.name} size="xs" />
                              <div className="min-w-0 flex-1">
                                <p className="truncate text-xs font-medium text-ink">
                                  {candidate.name}
                                </p>
                                <p className="truncate text-2xs text-muted">{candidate.role}</p>
                              </div>
                              <span className="shrink-0 text-2xs font-semibold text-brand">
                                {candidate.score}
                              </span>
                              <IconButton size="xs" label={t('Edit {name}', { name: candidate.name })} icon={Pencil}
                                onClick={() => setCandidate(candidate)} />
                              <IconButton size="xs" label={t('Delete {name}', { name: candidate.name })} icon={Trash2}
                                onClick={() => setRecruitmentRemoval({ type: 'DELETE_CANDIDATE', candidateId: candidate.id })} />
                            </div>
                            <select
                              value={candidate.stage}
                              aria-label={t('Move {name} to another stage', { name: candidate.name })}
                              onChange={async (event) => {
                                const stage = event.currentTarget.value as CandidateStage;
                                if (!await dispatch({
                                  type: 'MOVE_CANDIDATE',
                                  candidateId: candidate.id,
                                  stage,
                                  actor,
                                })) return;
                                toast(
                                  'Candidate moved',
                                  'info',
                                  t('{name} moved to {stage}.', {
                                    name: candidate.name,
                                    stage: t(stage.charAt(0).toUpperCase() + stage.slice(1)),
                                  }),
                                );
                              }}
                              className="bh-input mt-2 h-7 cursor-pointer px-1.5 text-2xs"
                            >
                              {CANDIDATE_STAGES.map((option) => (
                                <option key={option} value={option}>
                                  {t(option.charAt(0).toUpperCase() + option.slice(1))}
                                </option>
                              ))}
                            </select>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                );
              })}
            </CardBody>
          </Card>
        </div>
      ) : null}

      {tab === 'leave' ? (
        <Card>
          <CardHeader
            title={t("Leave requests")}
            description={t("Decisions update the employee status when leave starts.")}
            icon={CalendarDays}
            action={
              <Button size="sm" variant="primary" icon={Plus} onClick={() => setLeaveOpen(true)}>
                {t("New request")}
              </Button>
            }
          />
          {state.leaveRequests.length === 0 ? (
            <EmptyState
              icon={CalendarDays}
              title={t("No leave requests")}
              description={t("Requests submitted by employees will appear here.")}
            />
          ) : (
            <DataTable
              columns={[
                {
                  key: 'employee',
                  header: 'Employee',
                  sortValue: (request) =>
                    state.employees.find((employee) => employee.id === request.employeeId)?.name ??
                    '',
                  render: (request) => {
                    const employee = state.employees.find(
                      (item) => item.id === request.employeeId,
                    );
                    return (
                      <div className="flex items-center gap-2.5">
                        <Avatar name={employee?.name ?? t('Unknown')} size="sm" />
                        <div className="min-w-0">
                          <p className="truncate text-xs font-medium text-ink">
                            {employee?.name ?? t('Unknown employee')}
                          </p>
                          <p className="truncate text-2xs text-muted">{employee?.role}</p>
                        </div>
                      </div>
                    );
                  },
                },
                {
                  key: 'type',
                  header: 'Type',
                  hideBelow: 'sm',
                  render: (request) => <StatusBadge status={request.type} />,
                },
                {
                  key: 'dates',
                  header: 'Dates',
                  sortValue: (request) => request.startDate,
                  render: (request) => (
                    <div>
                      <p className="text-xs text-ink">
                        {formatDate(request.startDate, 'short')} –{' '}
                        {formatDate(request.endDate, 'short')}
                      </p>
                      <p className="text-2xs text-muted">
                        {tCount(request.days, '{count} day', '{count} days')}
                      </p>
                    </div>
                  ),
                },
                {
                  key: 'reason',
                  header: 'Reason',
                  hideBelow: 'lg',
                  render: (request) => (
                    <span className="line-clamp-2 text-2xs text-muted">{request.reason}</span>
                  ),
                },
                {
                  key: 'status',
                  header: 'Status',
                  render: (request) => <StatusBadge status={request.status} />,
                },
                {
                  key: 'actions',
                  header: '',
                  align: 'right',
                  render: (request) =>
                    request.status === 'pending' ? (
                      <div className="flex items-center justify-end gap-1">
                        <Button
                          size="xs"
                          variant="primary"
                          icon={Check}
                          onClick={() => decideLeave(request.id, 'approved')}
                        >
                          {t("Approve")}
                        </Button>
                        <Button
                          size="xs"
                          variant="secondary"
                          icon={X}
                          onClick={() => decideLeave(request.id, 'rejected')}
                        >
                          {t("Reject")}
                        </Button>
                      </div>
                    ) : (
                      <span className="text-2xs text-muted">
                        {request.decidedById ? t('Decided') : '—'}
                      </span>
                    ),
                },
              ]}
              rows={[...state.leaveRequests].sort(
                (a, b) =>
                  new Date(b.submittedAt).getTime() - new Date(a.submittedAt).getTime(),
              )}
              initialSort={null}
              emptyTitle="No leave requests"
            />
          )}
        </Card>
      ) : null}

      <EmployeeProfileModal
        open={Boolean(profile)}
        employee={profile}
        onClose={() => setProfileId(null)}
        onEdit={() => {
          if (!profile) return;
          setEditingEmployee(profile);
          setFormOpen(true);
          setProfileId(null);
        }}
        onDelete={() => {
          if (!profile) return;
          setDeleteTarget(profile);
        }}
      />

      <EmployeeFormModal
        open={formOpen}
        employee={editingEmployee}
        onClose={() => {
          setFormOpen(false);
          setEditingEmployee(undefined);
        }}
      />

      <LeaveRequestModal open={leaveOpen} onClose={() => setLeaveOpen(false)} />

      <VacancyFormModal open={vacancyOpen} vacancy={vacancy} onClose={() => setVacancyOpen(false)} />
      {candidate && <CandidateFormModal candidate={candidate === 'new' ? undefined : candidate}
        onClose={() => setCandidate(null)} />}
      <ConfirmDialog open={Boolean(recruitmentRemoval)} title={t("Delete this recruitment record?")}
        description={t("Vacancies with linked applications cannot be deleted.")}
        confirmLabel={t("Delete record")} onCancel={() => setRecruitmentRemoval(null)}
        onConfirm={async () => {
          if (!recruitmentRemoval || !await dispatch(recruitmentRemoval)) return;
          setRecruitmentRemoval(null);
          toast('Recruitment record removed');
        }} />

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title={t("Remove this employee?")}
        description={t('{name} will be removed from the directory and unassigned from campaigns, workflows and tasks. This cannot be undone.', { name: deleteTarget?.name ?? t('This employee') })}
        confirmLabel={t("Remove employee")}
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
