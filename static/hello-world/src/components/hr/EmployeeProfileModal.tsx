import { Mail, MapPin, Pencil, Phone, Trash2, UserRound } from 'lucide-react';
import { useBusinessHub } from '../../context/BusinessHubContext';
import type { Employee } from '../../types';
import { cn } from '../../utils/cn';
import { formatDate, formatPercent } from '../../utils/format';
import { Avatar } from '../ui/Avatar';
import { Badge, StatusBadge } from '../ui/Badge';
import { Button } from '../ui/Button';
import { Modal } from '../ui/Modal';
import { ProgressBar } from '../ui/ProgressBar';
import { t, tCount } from '../../i18n';

type EmployeeProfileModalProps = {
  open: boolean;
  employee: Employee | null;
  onClose: () => void;
  onEdit: () => void;
  onDelete: () => void;
};

export function EmployeeProfileModal({
  open,
  employee,
  onClose,
  onEdit,
  onDelete,
}: EmployeeProfileModalProps) {
  const { state } = useBusinessHub();

  if (!employee) return null;

  const department = state.departments.find((item) => item.id === employee.departmentId);
  const manager = state.employees.find((item) => item.id === employee.managerId);
  const campaigns = state.campaigns.filter((campaign) => campaign.teamIds.includes(employee.id));
  const tasks = state.tasks.filter(
    (task) => task.assigneeId === employee.id && task.status !== 'done',
  );
  const leave = state.leaveRequests.filter((request) => request.employeeId === employee.id);

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={t("Employee profile")}
      size="lg"
      footer={
        <>
          <Button variant="ghost" icon={Trash2} className="mr-auto text-danger" onClick={onDelete}>
            {t("Remove")}
          </Button>
          <Button variant="secondary" onClick={onClose}>
            {t("Close")}
          </Button>
          <Button variant="primary" icon={Pencil} onClick={onEdit}>
            {t("Edit profile")}
          </Button>
        </>
      }
    >
      <div className="space-y-5">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
          <Avatar name={employee.name} size="xl" status={employee.status} />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-lg font-semibold text-ink">{employee.name}</h3>
              <StatusBadge status={employee.status} />
            </div>
            <p className="mt-0.5 text-sm text-muted">{employee.role}</p>
            <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-2xs text-muted">
              {department ? (
                <span className="inline-flex items-center gap-1">
                  <span
                    className="h-2 w-2 rounded-full"
                    style={{ backgroundColor: department.color }}
                    aria-hidden="true"
                  />
                  {department.name}
                </span>
              ) : null}
              <span className="inline-flex items-center gap-1">
                <MapPin size={11} aria-hidden="true" /> {employee.location}
              </span>
              <span className="inline-flex items-center gap-1">
                <UserRound size={11} aria-hidden="true" /> {t('Manager: {name}', { name: manager?.name ?? '—' })}
              </span>
            </div>
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <a
            href={`mailto:${employee.email}`}
            className="flex items-center gap-2 rounded-md border border-line bg-raised/50 px-3 py-2 text-xs text-ink transition-colors hover:bg-raised"
          >
            <Mail size={13} className="text-muted" aria-hidden="true" />
            <span className="truncate">{employee.email}</span>
          </a>
          <div className="flex items-center gap-2 rounded-md border border-line bg-raised/50 px-3 py-2 text-xs text-ink">
            <Phone size={13} className="text-muted" aria-hidden="true" />
            <span className="truncate">{employee.phone ?? t("No phone on file")}</span>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Metric label={t("Utilisation")} value={formatPercent(employee.utilization)} />
          <Metric label={t("Joined")} value={formatDate(employee.startDate, 'short')} />
          <Metric label={t("Campaigns")} value={String(campaigns.length)} />
          <Metric label={t("Open tasks")} value={String(tasks.length)} />
        </div>

        <div>
          <p className="mb-1.5 text-2xs font-semibold uppercase tracking-wide text-muted">
            {t("Capacity")}
          </p>
          <ProgressBar
            value={employee.utilization}
            showLabel
            label={t("Allocated across active work")}
            tone={employee.utilization > 90 ? 'warning' : 'brand'}
          />
        </div>

        <div>
          <p className="mb-2 text-2xs font-semibold uppercase tracking-wide text-muted">{t("Skills")}</p>
          <div className="flex flex-wrap gap-1.5">
            {employee.skills.length > 0 ? (
              employee.skills.map((skill) => (
                <span
                  key={skill}
                  className="rounded-md border border-line bg-raised px-2 py-0.5 text-2xs font-medium text-muted"
                >
                  {skill}
                </span>
              ))
            ) : (
              <span className="text-xs text-muted">{t("No skills recorded.")}</span>
            )}
          </div>
        </div>

        <div>
          <p className="mb-2 text-2xs font-semibold uppercase tracking-wide text-muted">
            {t("Current assignments")}
          </p>
          {campaigns.length === 0 && tasks.length === 0 ? (
            <p className="text-xs text-muted">{t("Not assigned to any campaign or task.")}</p>
          ) : (
            <div className="space-y-2">
              {campaigns.map((campaign) => (
                <div
                  key={campaign.id}
                  className="flex items-center justify-between gap-3 rounded-md border border-line px-3 py-2"
                >
                  <div className="min-w-0">
                    <p className="truncate text-xs font-medium text-ink">{campaign.name}</p>
                    <p className="text-2xs text-muted">
                      {campaign.id} · {campaign.channel}
                    </p>
                  </div>
                  <StatusBadge status={campaign.status} />
                </div>
              ))}
              {tasks.slice(0, 3).map((task) => (
                <div
                  key={task.id}
                  className="flex items-center justify-between gap-3 rounded-md border border-line px-3 py-2"
                >
                  <div className="min-w-0">
                    <p className="truncate text-xs font-medium text-ink">{task.title}</p>
                    <p className="text-2xs text-muted">{task.key}</p>
                  </div>
                  <StatusBadge status={task.status} />
                </div>
              ))}
            </div>
          )}
        </div>

        <div>
          <p className="mb-2 text-2xs font-semibold uppercase tracking-wide text-muted">
            {t("Leave history")}
          </p>
          {leave.length === 0 ? (
            <p className="text-xs text-muted">{t("No leave requests on record.")}</p>
          ) : (
            <div className="space-y-2">
              {leave.map((request) => (
                <div
                  key={request.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-line px-3 py-2"
                >
                  <div>
                    <p className="text-xs font-medium text-ink">
                      {tCount(request.days, '{count} day · {type}', '{count} days · {type}', { type: request.type })}
                    </p>
                    <p className="text-2xs text-muted">
                      {formatDate(request.startDate, 'short')} – {formatDate(request.endDate, 'short')}
                    </p>
                  </div>
                  <Badge tone={request.status === 'approved' ? 'success' : request.status === 'rejected' ? 'danger' : 'warning'}>
                    {request.status}
                  </Badge>
                </div>
              ))}
            </div>
          )}
        </div>

        <p className={cn('rounded-md border border-line bg-raised/50 px-3 py-2 text-2xs text-muted')}>
          {t("Contact details and leave records are visible only to HR and administrators. Other roles see the name, department and status needed for workflow staffing.")}
        </p>
      </div>
    </Modal>
  );
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-md border border-line bg-raised/50 p-3">
      <p className="text-2xs uppercase tracking-wide text-muted">{label}</p>
      <p className="mt-1 text-sm font-semibold text-ink">{value}</p>
    </div>
  );
}
