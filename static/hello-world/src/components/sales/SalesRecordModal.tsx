import { useState } from 'react';
import type { FormEvent } from 'react';
import { useBusinessHub } from '../../context/BusinessHubContext';
import type { Customer, Deal } from '../../types';
import { formatCurrency, formatDate } from '../../utils/format';
import { Button } from '../ui/Button';
import { statusDefinition } from '../ui/Badge';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { Input, Select } from '../ui/Input';
import { Modal } from '../ui/Modal';
import { t } from '../../i18n';

type Props = {
  kind: 'deal' | 'customer';
  customer?: Customer;
  deal?: Deal;
  defaultCloseDate: string;
  onClose: () => void;
};

export function SalesRecordModal({ kind, customer, deal, defaultCloseDate, onClose }: Props) {
  const { state, dispatch, actor, toast, busy } = useBusinessHub();
  const [error, setError] = useState('');
  const [remove, setRemove] = useState(false);
  const isDeal = kind === 'deal';
  const title = isDeal
    ? deal?.name ?? t('New deal')
    : customer
      ? customer.name
      : t('New customer');
  const customerOptions = state.customers.map(({ id, name }) => ({ value: id, label: name, record: true }));

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const text = (key: string) => String(form.get(key) ?? '').trim();
    const name = text('name');
    const ownerId = text('ownerId');
    const value = Number(text('value'));
    if (!name || !state.employees.some((employee) => employee.id === ownerId) ||
        !Number.isFinite(value) || value < 0) {
      setError('Enter a name, a valid amount and an account owner.');
      return;
    }

    if (isDeal) {
      const customerId = text('customerId');
      const closeDate = text('closeDate');
      if (!state.customers.some((item) => item.id === customerId) || !closeDate || value <= 0) {
        setError('Choose a customer and close date, and enter a positive deal value.');
        return;
      }
      const probability = Number(text('probability'));
      const patch = { name, customerId, value, ownerId, closeDate, probability };
      if (!await dispatch(deal
        ? { type: 'UPDATE_DEAL', dealId: deal.id, patch }
        : { type: 'CREATE_DEAL', input: { ...patch, stage: 'new' }, actor })) return;
    } else {
      const patch = {
        name, ownerId, arr: value, industry: text('industry'), contactName: text('contact'),
        email: text('email'), location: text('location'),
      };
      if (!patch.contactName || !patch.industry) {
        setError('Enter an industry and primary contact.');
        return;
      }
      if (!await dispatch(customer
        ? { type: 'UPDATE_CUSTOMER', customerId: customer.id, patch, actor }
        : { type: 'CREATE_CUSTOMER', input: { ...patch, health: 'healthy' }, actor })) return;
    }
    toast(t(isDeal ? 'Deal saved' : 'Customer saved'), 'success', name);
    onClose();
  }

  return (
    <>
    <Modal open={!remove} onClose={onClose} title={title} description={customer
      ? t('{health} · {amount} ARR · Customer since {date}', {
          health: statusDefinition(customer.health).label,
          amount: formatCurrency(customer.arr),
          date: formatDate(customer.since),
        })
      : undefined}>
      <form className="space-y-4" onSubmit={submit}>
        <Input label={isDeal ? 'Deal name' : 'Company name'} name="name" defaultValue={deal?.name ?? customer?.name} required />
        {isDeal ? (
          <div className="grid gap-3 sm:grid-cols-2">
            <Select label={t("Customer")} name="customerId" options={customerOptions}
              defaultValue={deal?.customerId} placeholder={t("Choose customer")} required />
            <Input label={t("Close date")} name="closeDate" type="date" defaultValue={deal?.closeDate ?? defaultCloseDate} required />
            <Input label={t("Probability (%)")} name="probability" type="number" min={0} max={100}
              defaultValue={deal?.probability ?? 10} step={1} required />
          </div>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2">
            <Input label={t("Industry")} name="industry" defaultValue={customer?.industry} required />
            <Input label={t("Location")} name="location" defaultValue={customer?.location} />
            <Input label={t("Primary contact")} name="contact" defaultValue={customer?.contactName} required />
            <Input label={t("Contact email")} name="email" type="email" defaultValue={customer?.email} required />
          </div>
        )}
        <div className="grid gap-3 sm:grid-cols-2">
          <Input label={isDeal ? 'Deal value (USD)' : 'ARR (USD)'} name="value"
            type="number" min={isDeal ? 0.01 : 0} step="0.01" defaultValue={deal?.value ?? customer?.arr} required />
          <Select label={t("Owner")} name="ownerId" defaultValue={deal?.ownerId ?? customer?.ownerId ?? ''} required
             placeholder={t("Choose owner")} options={state.employees.map(({ id, name }) => ({ value: id, label: name, record: true }))} />
        </div>
        {error && <p role="alert" className="text-xs text-danger">{t(error)}</p>}
        <div className="flex flex-wrap justify-end gap-2">
          {(customer || deal) && <Button variant="danger" className="mr-auto" onClick={() => setRemove(true)}>{t("Delete")}</Button>}
          <Button onClick={onClose}>{t("Cancel")}</Button>
          <Button type="submit" variant="primary" loading={busy}>{t(isDeal ? 'Save deal' : 'Save customer')}</Button>
        </div>
      </form>
    </Modal>
    <ConfirmDialog open={remove} title={t(isDeal ? 'Delete this deal?' : 'Delete this customer?')}
      description={t(isDeal ? 'It will be removed from the sales pipeline.' : 'Customers with linked deals cannot be deleted.')}
      confirmLabel={t("Delete record")} onCancel={() => setRemove(false)}
      onConfirm={async () => {
        const action = deal ? { type: 'DELETE_DEAL', dealId: deal.id } as const
          : customer ? { type: 'DELETE_CUSTOMER', customerId: customer.id } as const : null;
        if (!action || !await dispatch(action)) return;
        toast('Sales record removed');
        onClose();
      }} />
    </>
  );
}
