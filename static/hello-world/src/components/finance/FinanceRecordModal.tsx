import { useState } from 'react';
import type { FormEvent } from 'react';
import { useBusinessHub } from '../../context/BusinessHubContext';
import type { Department, DepartmentId } from '../../types';
import { isoOffsetDays } from '../../utils/cn';
import { Button } from '../ui/Button';
import { Input, Select } from '../ui/Input';
import { Modal } from '../ui/Modal';
import { t } from '../../i18n';

export function FinanceRecordModal({ department, onClose }: { department?: Department; onClose: () => void }) {
  const { state, dispatch, actor, toast, busy } = useBusinessHub();
  const [entryType, setEntryType] = useState<'revenue' | 'expense'>('revenue');
  const title = department
    ? t('Edit {name} budget', { name: department.name })
    : t('Record a transaction');
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const val = (key: string) => String(data.get(key) ?? '').trim();
    const amount = Number(val('amount'));
    if (department) {
      if (!await dispatch({ type: 'SET_DEPARTMENT_BUDGET', departmentId: department.id, amount })) return;
    } else {
      if (!await dispatch({
        type: 'CREATE_TRANSACTION',
        input: {
          date: val('date'), departmentId: val('department') as DepartmentId, description: val('description'),
          reference: val('reference'), category: val('category'), type: entryType, amount, status: 'pending',
        },
        actor,
      })) return;
    }
    toast(department ? 'Department envelope saved' : 'Transaction recorded');
    onClose();
  }
  return (
    <Modal open onClose={onClose} title={title}
      description={department ? 'The new amount must cover all existing commitments.' : 'New transactions stay pending until Finance posts them.'}>
      <form onSubmit={submit} className="space-y-3">
        {!department && <>
          <div className="grid gap-3 sm:grid-cols-2">
            <Select label={t("Type")} value={entryType} onChange={(event) => setEntryType(event.currentTarget.value as typeof entryType)}
              options={[{ value: 'revenue', label: 'Revenue' }, { value: 'expense', label: 'Expense' }]} />
            <Select name="department" label={t("Department")} required placeholder={t("Choose department")}
              options={state.departments.map(({ id, name }) => ({ value: id, label: name }))} />
          </div>
          <Input name="description" label={t("Description")} maxLength={400} required />
          <div className="grid gap-3 sm:grid-cols-2">
            <Input name="reference" label={t("Unique reference")} maxLength={120} required />
            <Input name="category" label={t("Category")} maxLength={120} required />
            <Input name="date" label={t("Transaction date")} type="date" defaultValue={isoOffsetDays(0)} required />
          </div>
        </>}
        <Input name="amount" label={department ? 'Annual budget (USD)' : 'Amount (USD)'} type="number"
          step="0.01" min={department ? '0' : '0.01'} max="100000000" defaultValue={department?.budget} required />
        <div className="flex justify-end gap-2">
          <Button onClick={onClose}>{t("Cancel")}</Button><Button type="submit" variant="primary" loading={busy}>{t("Save")}</Button>
        </div>
      </form>
    </Modal>
  );
}
