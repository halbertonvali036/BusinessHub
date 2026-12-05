import { useEffect, useMemo, useState } from 'react';
import { CalendarPlus } from 'lucide-react';
import { useBusinessHub } from '../../context/BusinessHubContext';
import type { LeaveType } from '../../types';
import { isoOffsetDays } from '../../utils/cn';
import { Button } from '../ui/Button';
import { Input, Select, Textarea } from '../ui/Input';
import { Modal } from '../ui/Modal';
import { t, tCount } from '../../i18n';

type LeaveRequestModalProps = {
  open: boolean;
  onClose: () => void;
  preselectedEmployeeId?: string;
};

const LEAVE_TYPES: Array<{ value: LeaveType; label: string }> = [
  { value: 'annual', label: 'Annual leave' },
  { value: 'sick', label: 'Sick leave' },
  { value: 'parental', label: 'Parental leave' },
  { value: 'unpaid', label: 'Unpaid leave' },
];

/** Inclusive calendar-day count; weekends are included for simplicity. */
function countDays(start: string, end: string): number {
  if (!start || !end) return 0;
  const startDate = new Date(`${start}T00:00:00`);
  const endDate = new Date(`${end}T00:00:00`);
  if (Number.isNaN(startDate.getTime()) || Number.isNaN(endDate.getTime())) return 0;
  if (endDate < startDate) return 0;
  return Math.round((endDate.getTime() - startDate.getTime()) / 86_400_000) + 1;
}

export function LeaveRequestModal({
  open,
  onClose,
  preselectedEmployeeId,
}: LeaveRequestModalProps) {
  const { state, dispatch, actor, toast } = useBusinessHub();
  const [employeeId, setEmployeeId] = useState(preselectedEmployeeId ?? '');
  const [type, setType] = useState<LeaveType>('annual');
  const [startDate, setStartDate] = useState(isoOffsetDays(7));
  const [endDate, setEndDate] = useState(isoOffsetDays(11));
  const [reason, setReason] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});

  const days = useMemo(() => countDays(startDate, endDate), [startDate, endDate]);

  useEffect(() => {
    if (!open) return;
    setEmployeeId(preselectedEmployeeId ?? '');
    setType('annual');
    setStartDate(isoOffsetDays(7));
    setEndDate(isoOffsetDays(11));
    setReason('');
    setErrors({});
  }, [open, preselectedEmployeeId]);

  const handleSubmit = async () => {
    const next: Record<string, string> = {};
    if (!employeeId) next.employeeId = 'Select an employee.';
    if (!startDate) next.startDate = 'Choose a start date.';
    if (!endDate) next.endDate = 'Choose an end date.';
    else if (days <= 0) next.endDate = 'The end date must be on or after the start date.';
    if (reason.trim().length < 5) next.reason = 'Add a short reason (5+ characters).';
    setErrors(next);
    if (Object.keys(next).length > 0) return;

    if (!await dispatch({
      type: 'CREATE_LEAVE_REQUEST',
      input: {
        employeeId,
        type,
        startDate,
        endDate,
        days,
        reason: reason.trim(),
      },
      actor,
    })) return;
    toast('Leave request submitted', 'success', 'The People team has been notified for approval.');
    onClose();
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={t("New leave request")}
      description={t("Requests are routed to the People team for a decision.")}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            {t("Cancel")}
          </Button>
          <Button variant="primary" icon={CalendarPlus} onClick={handleSubmit}>
            {t("Submit request")}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <Select
          label={t("Employee")}
          required
          value={employeeId}
          onChange={(event) => setEmployeeId(event.target.value)}
          options={state.employees.map((employee) => ({
            value: employee.id,
            label: `${employee.name} — ${employee.role}`,
          }))}
          placeholder={t("Select an employee")}
          error={errors.employeeId}
        />

        <div className="grid gap-4 sm:grid-cols-2">
          <Select
            label={t("Leave type")}
            value={type}
            onChange={(event) => setType(event.target.value as LeaveType)}
            options={LEAVE_TYPES}
          />
          <Input
            label={t("Days requested")}
            value={days > 0 ? tCount(days, '{count} day', '{count} days') : '—'}
            readOnly
            hint={t("Calculated from the dates below.")}
          />
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <Input
            label={t("Start date")}
            type="date"
            required
            value={startDate}
            onChange={(event) => setStartDate(event.target.value)}
            error={errors.startDate}
          />
          <Input
            label={t("End date")}
            type="date"
            required
            value={endDate}
            onChange={(event) => setEndDate(event.target.value)}
            error={errors.endDate}
          />
        </div>

        <Textarea
          label={t("Reason")}
          required
          rows={3}
          value={reason}
          onChange={(event) => setReason(event.target.value)}
          placeholder={t("Share context for the approver…")}
          error={errors.reason}
        />
      </div>
    </Modal>
  );
}
