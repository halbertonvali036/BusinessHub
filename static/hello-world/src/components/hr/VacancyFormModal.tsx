import { useEffect, useState } from 'react';
import { BriefcaseBusiness } from 'lucide-react';
import { useBusinessHub } from '../../context/BusinessHubContext';
import type { DepartmentId, JobVacancy } from '../../types';
import { Button } from '../ui/Button';
import { Input, Select } from '../ui/Input';
import { Modal } from '../ui/Modal';

type VacancyFormModalProps = {
  open: boolean;
  vacancy?: JobVacancy;
  onClose: () => void;
};

const DEPARTMENTS: Array<{ value: DepartmentId; label: string }> = [
  { value: 'hr', label: 'People & Culture' },
  { value: 'marketing', label: 'Marketing' },
  { value: 'sales', label: 'Sales & CRM' },
  { value: 'finance', label: 'Finance' },
  { value: 'operations', label: 'Business Operations' },
];

export function VacancyFormModal({ open, vacancy, onClose }: VacancyFormModalProps) {
  const { state, dispatch, actor, toast } = useBusinessHub();
  const [title, setTitle] = useState('');
  const [departmentId, setDepartmentId] = useState<DepartmentId>('marketing');
  const [location, setLocation] = useState('London, UK');
  const [type, setType] = useState<JobVacancy['type']>('Full-time');
  const [hiringManagerId, setHiringManagerId] = useState('');
  const [status, setStatus] = useState<JobVacancy['status']>('open');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    setTitle(vacancy?.title ?? '');
    setDepartmentId(vacancy?.departmentId ?? 'marketing');
    setLocation(vacancy?.location ?? '');
    setType(vacancy?.type ?? 'Full-time');
    setHiringManagerId(vacancy?.hiringManagerId ?? '');
    setStatus(vacancy?.status ?? 'open');
    setError('');
  }, [open, vacancy]);

  const managerOptions = state.employees
    .filter((employee) => employee.departmentId === departmentId)
    .map((employee) => ({ value: employee.id, label: employee.name }));

  const handleSubmit = async () => {
    if (title.trim().length < 3) {
      setError('Enter a role title (3+ characters).');
      return;
    }
    if (!hiringManagerId) {
      setError('Choose a hiring manager.');
      return;
    }
    const fields = {
        title: title.trim(),
        departmentId,
        location: location.trim() || 'Unassigned',
        type,
        status,
        hiringManagerId,
    };
    if (!await dispatch(vacancy
      ? { type: 'UPDATE_VACANCY', vacancyId: vacancy.id, patch: fields, actor }
      : { type: 'CREATE_VACANCY', input: fields, actor })) return;
    toast('Vacancy saved', 'success', `${title.trim()} was saved to the recruitment pipeline.`);
    onClose();
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={vacancy ? 'Edit vacancy' : 'Open a vacancy'}
      description="Vacancies feed the recruitment pipeline and applicant counts."
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="primary" icon={BriefcaseBusiness} onClick={handleSubmit}>
            Save vacancy
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        {vacancy && <Select label="Status" value={status}
          onChange={(event) => setStatus(event.currentTarget.value as JobVacancy['status'])}
          options={[{ value: 'open', label: 'Open' }, { value: 'paused', label: 'Paused' }, { value: 'closed', label: 'Closed' }]} />}
        <Input
          label="Role title"
          required
          value={title}
          onChange={(event) => {
            setTitle(event.target.value);
            setError('');
          }}
          placeholder="e.g. Senior Campaign Manager"
          error={error}
        />
        <div className="grid gap-4 sm:grid-cols-2">
          <Select
            label="Department"
            value={departmentId}
            onChange={(event) => {
              setDepartmentId(event.target.value as DepartmentId);
              setHiringManagerId('');
            }}
            options={DEPARTMENTS}
          />
          <Select
            label="Employment type"
            value={type}
            onChange={(event) => setType(event.target.value as JobVacancy['type'])}
            options={[
              { value: 'Full-time', label: 'Full-time' },
              { value: 'Contract', label: 'Contract' },
              { value: 'Part-time', label: 'Part-time' },
            ]}
          />
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Input
            label="Location"
            value={location}
            onChange={(event) => setLocation(event.target.value)}
            placeholder="City, Country"
          />
          <Select
            label="Hiring manager"
            required
            value={hiringManagerId}
            onChange={(event) => setHiringManagerId(event.target.value)}
            options={managerOptions}
            placeholder="Select a manager"
          />
        </div>
      </div>
    </Modal>
  );
}
