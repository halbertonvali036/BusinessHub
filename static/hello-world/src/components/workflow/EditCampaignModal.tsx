import { useState } from 'react';
import type { FormEvent } from 'react';
import { useBusinessHub } from '../../context/BusinessHubContext';
import type { Campaign } from '../../types';
import { todayIso } from '../../utils/cn';
import { Button } from '../ui/Button';
import { Input, Textarea } from '../ui/Input';
import { Modal } from '../ui/Modal';
import { t } from '../../i18n';

export function EditCampaignModal({ campaign, onClose }: { campaign: Campaign; onClose: () => void }) {
  const { dispatch, actor, toast, busy } = useBusinessHub();
  const [dateError, setDateError] = useState('');
  const trackPerformance = ['active', 'paused', 'completed'].includes(campaign.status);
  const datesEditable = !campaign.workflowId || campaign.status === 'pending-approval';
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const text = (name: string) => String(fields.get(name) ?? '').trim();
    if (datesEditable) {
      const start = text('start');
      const end = text('end');
      const startChanged = start !== campaign.startDate;
      const endChanged = end !== campaign.endDate;
      if ((startChanged || endChanged) && end < start) {
        setDateError('The end date must not precede the start date.');
        return;
      }
      // Completed campaigns are historical records and may keep past dates.
      // Only a date the user actually changes is validated, so an active
      // campaign that overran can still have its brief or results updated.
      if (campaign.status !== 'completed' && endChanged && end < todayIso()) {
        setDateError('The campaign end date must be today or later.');
        return;
      }
    }
    setDateError('');
    const nextStart = text('start');
    const nextEnd = text('end');
    const patch = {
      name: text('name'), goal: text('goal'),
      ...(datesEditable && nextStart !== campaign.startDate ? { startDate: nextStart } : {}),
      ...(datesEditable && nextEnd !== campaign.endDate ? { endDate: nextEnd } : {}),
      ...(trackPerformance ? {
        spend: Number(text('spend')), revenue: Number(text('revenue')),
        leads: Number(text('leads')), conversions: Number(text('conversions')),
      } : {}),
    };
    if (!await dispatch({ type: 'UPDATE_CAMPAIGN', campaignId: campaign.id, patch, actor })) return;
    toast('Campaign saved');
    onClose();
  }
  return (
    <Modal open onClose={onClose} title={t("Edit campaign")} description={t("Update the brief and the latest reported results.")}>
      <form onSubmit={save} className="space-y-4">
        <Input name="name" label={t("Campaign name")} defaultValue={campaign.name} maxLength={120} required />
        <Textarea name="goal" label={t("Goal")} defaultValue={campaign.goal} maxLength={2000} required />
        {datesEditable && <div className="grid gap-3 sm:grid-cols-2">
          <Input name="start" label={t("Start date")} type="date" defaultValue={campaign.startDate} required />
          <Input name="end" label={t("End date")} type="date" defaultValue={campaign.endDate} required />
        </div>}
        {dateError ? <p role="alert" className="text-xs text-danger">{t(dateError)}</p> : null}
        {trackPerformance && <div className="grid gap-3 sm:grid-cols-2">
          <Input name="spend" label={t("Spend (USD)")} type="number" min={0} step="0.01" max={campaign.budget} defaultValue={campaign.spend} required />
          <Input name="revenue" label={t("Attributed revenue (USD)")} type="number" min={0} step="0.01" defaultValue={campaign.revenue} required />
          <Input name="leads" label={t("Leads")} type="number" min={0} step={1} defaultValue={campaign.leads} required />
          <Input name="conversions" label={t("Conversions")} type="number" min={0} step={1} defaultValue={campaign.conversions} required />
        </div>}
        <div className="flex justify-end gap-2">
          <Button onClick={onClose}>{t("Cancel")}</Button>
          <Button type="submit" variant="primary" loading={busy}>{t("Save campaign")}</Button>
        </div>
      </form>
    </Modal>
  );
}
