import type { FormEvent } from 'react';
import { useBusinessHub } from '../../context/BusinessHubContext';
import type { Campaign } from '../../types';
import { Button } from '../ui/Button';
import { Input, Textarea } from '../ui/Input';
import { Modal } from '../ui/Modal';
import { t } from '../../i18n';

export function EditCampaignModal({ campaign, onClose }: { campaign: Campaign; onClose: () => void }) {
  const { dispatch, actor, toast, busy } = useBusinessHub();
  const trackPerformance = ['active', 'paused', 'completed'].includes(campaign.status);
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const text = (name: string) => String(fields.get(name) ?? '').trim();
    const patch = {
      name: text('name'), goal: text('goal'),
      ...(!campaign.workflowId || campaign.status === 'pending-approval'
        ? { startDate: text('start'), endDate: text('end') } : {}),
      ...(trackPerformance ? {
        spend: Number(text('spend')), revenue: Number(text('revenue')),
        leads: Number(text('leads')), conversions: Number(text('conversions')),
      } : {}),
    };
    if (!await dispatch({ type: 'UPDATE_CAMPAIGN', campaignId: campaign.id, patch, actor })) return;
    toast('Campaign saved');
    onClose();
  }
  const datesEditable = !campaign.workflowId || campaign.status === 'pending-approval';
  return (
    <Modal open onClose={onClose} title={t("Edit campaign")} description={t("Update the brief and the latest reported results.")}>
      <form onSubmit={save} className="space-y-4">
        <Input name="name" label={t("Campaign name")} defaultValue={campaign.name} maxLength={120} required />
        <Textarea name="goal" label={t("Goal")} defaultValue={campaign.goal} maxLength={2000} required />
        {datesEditable && <div className="grid gap-3 sm:grid-cols-2">
          <Input name="start" label={t("Start date")} type="date" defaultValue={campaign.startDate} required />
          <Input name="end" label={t("End date")} type="date" defaultValue={campaign.endDate} required />
        </div>}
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
