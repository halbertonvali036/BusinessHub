import { useEffect, useState } from 'react';
import { Save, UserPlus } from 'lucide-react';
import { useBusinessHub } from '../../context/BusinessHubContext';
import type { DepartmentId, Employee, EmployeeStatus } from '../../types';
import { isoOffsetDays } from '../../utils/cn';
import { Button } from '../ui/Button';
import { Input, Select } from '../ui/Input';
import { Modal } from '../ui/Modal';
import { t } from '../../i18n';

type EmployeeFormModalProps = {
  open: boolean;
  employee?: Employee;
  onClose: () => void;
};

type EmployeeForm = {
  name: string;
  email: string;
  role: string;
  departmentId: DepartmentId;
  location: string;
  status: EmployeeStatus;
  startDate: string;
  utilization: string;
  skills: string;
  managerId: string;
  phone: string;
};

const DEPARTMENTS: Array<{ value: DepartmentId; label: string }> = [
  { value: 'hr', label: 'People & Culture' },
  { value: 'marketing', label: 'Marketing' },
  { value: 'sales', label: 'Sales & CRM' },
  { value: 'finance', label: 'Finance' },
  { value: 'operations', label: 'Business Operations' },
];

const STATUSES: Array<{ value: EmployeeStatus; label: string }> = [
  { value: 'active', label: 'Active' },
  { value: 'onboarding', label: 'Onboarding' },
  { value: 'on-leave', label: 'On leave' },
];

const EMPTY_FORM: EmployeeForm = {
  name: '',
  email: '',
  role: '',
  departmentId: 'operations',
  location: 'London, UK',
  status: 'active',
  startDate: isoOffsetDays(0),
  utilization: '70',
  skills: '',
  managerId: '',
  phone: '',
};

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Create or edit an employee. Validation is intentionally explicit. */
export function EmployeeFormModal({ open, employee, onClose }: EmployeeFormModalProps) {
  const { state, dispatch, actor, toast } = useBusinessHub();
  const [form, setForm] = useState<EmployeeForm>(EMPTY_FORM);
  const [errors, setErrors] = useState<Partial<Record<keyof EmployeeForm, string>>>({});

  useEffect(() => {
    if (!open) return;
    if (employee) {
      setForm({
        name: employee.name,
        email: employee.email,
        role: employee.role,
        departmentId: employee.departmentId,
        location: employee.location,
        status: employee.status,
        startDate: employee.startDate,
        utilization: String(employee.utilization),
        skills: employee.skills.join(', '),
        managerId: employee.managerId ?? '',
        phone: employee.phone ?? '',
      });
    } else {
      setForm(EMPTY_FORM);
    }
    setErrors({});
  }, [open, employee]);

  const update = <K extends keyof EmployeeForm>(key: K, value: EmployeeForm[K]) => {
    setForm((previous) => ({ ...previous, [key]: value }));
    setErrors((previous) => ({ ...previous, [key]: undefined }));
  };

  const validate = (): boolean => {
    const next: Partial<Record<keyof EmployeeForm, string>> = {};
    const utilization = Number(form.utilization);

    if (form.name.trim().length < 2) next.name = 'Enter the employee’s full name.';
    if (!EMAIL_PATTERN.test(form.email.trim())) next.email = 'Enter a valid work email address.';
    if (form.role.trim().length < 2) next.role = 'Enter a job title.';
    if (!form.startDate) next.startDate = 'Choose a start date.';
    if (!Number.isFinite(utilization) || utilization < 0 || utilization > 100) {
      next.utilization = 'Utilisation must be between 0 and 100.';
    }
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const handleSubmit = async () => {
    if (!validate()) return;

    const payload = {
      name: form.name.trim(),
      email: form.email.trim().toLowerCase(),
      role: form.role.trim(),
      departmentId: form.departmentId,
      location: form.location.trim() || 'Unassigned',
      status: form.status,
      startDate: form.startDate,
      utilization: Number(form.utilization),
      skills: form.skills
        .split(',')
        .map((skill) => skill.trim())
        .filter(Boolean),
      managerId: form.managerId || undefined,
      phone: form.phone.trim() || undefined,
    };

    if (employee) {
      if (!await dispatch({ type: 'UPDATE_EMPLOYEE', employeeId: employee.id, patch: payload, actor })) return;
      toast('Employee updated', 'success', t("{name}'s profile has been saved.", { name: payload.name }));
    } else {
      if (!await dispatch({ type: 'CREATE_EMPLOYEE', input: payload, actor })) return;
      toast('Employee added', 'success', t('{name} was added to the directory.', { name: payload.name }));
    }
    onClose();
  };

  const managerOptions = state.employees
    .filter((candidate) => candidate.id !== employee?.id)
    .map((candidate) => ({
      value: candidate.id,
      label: `${candidate.name} — ${candidate.role}`,
    }));

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={employee ? 'Edit employee' : 'Add employee'}
      description={
        employee
          ? 'Update role, department, availability and reporting line.'
          : 'Create a directory record. Onboarding can be tracked from the People page.'
      }
      size="lg"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            {t("Cancel")}
          </Button>
          <Button
            variant="primary"
            icon={employee ? Save : UserPlus}
            onClick={handleSubmit}
          >
            {employee ? t("Save changes") : t("Add employee")}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <Input
            label={t("Full name")}
            required
            value={form.name}
            onChange={(event) => update('name', event.target.value)}
            error={errors.name}
            placeholder={t("e.g. Jordan Lee")}
          />
          <Input
            label={t("Work email")}
            type="email"
            required
            value={form.email}
            onChange={(event) => update('email', event.target.value)}
            error={errors.email}
            placeholder={t("jordan.lee@inception.example")}
          />
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <Input
            label={t("Job title")}
            required
            value={form.role}
            onChange={(event) => update('role', event.target.value)}
            error={errors.role}
            placeholder={t("e.g. Campaign Manager")}
          />
          <Select
            label={t("Department")}
            value={form.departmentId}
            onChange={(event) => update('departmentId', event.target.value as DepartmentId)}
            options={DEPARTMENTS}
          />
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <Input
            label={t("Location")}
            value={form.location}
            onChange={(event) => update('location', event.target.value)}
            placeholder={t("City, Country")}
          />
          <Select
            label={t("Status")}
            value={form.status}
            onChange={(event) => update('status', event.target.value as EmployeeStatus)}
            options={STATUSES}
          />
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <Input
            label={t("Start date")}
            type="date"
            required
            value={form.startDate}
            onChange={(event) => update('startDate', event.target.value)}
            error={errors.startDate}
          />
          <Input
            label={t("Utilisation (%)")}
            type="number"
            min={0}
            max={100}
            value={form.utilization}
            onChange={(event) => update('utilization', event.target.value)}
            error={errors.utilization}
            hint={t("Share of capacity allocated to delivery.")}
          />
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <Select
            label={t("Manager")}
            value={form.managerId}
            onChange={(event) => update('managerId', event.target.value)}
            options={[{ value: '', label: 'No manager' }, ...managerOptions]}
          />
          <Input
            label={t("Phone")}
            value={form.phone}
            onChange={(event) => update('phone', event.target.value)}
            placeholder={t("+44 …")}
          />
        </div>

        <Input
          label={t("Skills")}
          value={form.skills}
          onChange={(event) => update('skills', event.target.value)}
          placeholder={t("Comma separated, e.g. Recruiting, Onboarding, HRIS")}
          hint={t("Skills are shown on the employee profile and used for team assignment.")}
        />
      </div>
    </Modal>
  );
}
