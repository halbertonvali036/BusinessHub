import type { FormEvent } from 'react';
import { useBusinessHub } from '../../context/BusinessHubContext';
import type { Candidate } from '../../types';
import { Button } from '../ui/Button';
import { Input, Select } from '../ui/Input';
import { Modal } from '../ui/Modal';
import { t } from '../../i18n';

export function CandidateFormModal({ candidate, onClose }: { candidate?: Candidate; onClose: () => void }) {
  const { state, dispatch, busy, toast } = useBusinessHub();
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const field = (name: string) => String(form.get(name) ?? '').trim();
    const fields = {
      name: field('name'), email: field('email'), role: field('role'), vacancyId: field('vacancy'),
      score: Number(field('score')), stage: candidate?.stage ?? 'applied' as const,
    };
    if (!await dispatch(candidate
      ? { type: 'UPDATE_CANDIDATE', candidateId: candidate.id, patch: fields }
      : { type: 'CREATE_CANDIDATE', input: fields })) return;
    toast('Application saved');
    onClose();
  }
  return (
    <Modal open onClose={onClose} title={candidate ? 'Edit candidate' : 'Add candidate'}>
      <form onSubmit={submit} className="space-y-3">
        <Input label={t("Name")} name="name" defaultValue={candidate?.name} maxLength={120} required />
        <Input label={t("Email")} name="email" type="email" defaultValue={candidate?.email} maxLength={254} required />
        <Input label={t("Role")} name="role" defaultValue={candidate?.role} maxLength={120} required />
        <Select label={t("Vacancy")} name="vacancy" required placeholder={t("Choose a vacancy")}
          defaultValue={candidate?.vacancyId}
          options={state.vacancies.filter((vacancy) => vacancy.status === 'open' || vacancy.id === candidate?.vacancyId)
             .map((vacancy) => ({ value: vacancy.id, label: vacancy.title, record: true }))} />
        <Input label={t("Score")} name="score" type="number" min={0} max={100} step={1}
          defaultValue={candidate?.score ?? 0} required />
        <div className="flex justify-end gap-2">
          <Button onClick={onClose}>{t("Cancel")}</Button>
          <Button type="submit" variant="primary" loading={busy}>{t("Save candidate")}</Button>
        </div>
      </form>
    </Modal>
  );
}
