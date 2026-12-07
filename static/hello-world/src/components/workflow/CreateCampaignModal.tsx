import { useEffect, useState } from 'react';
import { Info, Send, Workflow } from 'lucide-react';
import { useBusinessHub } from '../../context/BusinessHubContext';
import type { Navigate } from '../../hooks/useHashRoute';
import type { CampaignChannel } from '../../types';
import { committedBudget, eligibleCampaignOwners } from '../../store/selectors';
import { isoOffsetDays, todayIso } from '../../utils/cn';
import { formatCurrency } from '../../utils/format';
import { Button } from '../ui/Button';
import { Input, Select, Textarea } from '../ui/Input';
import { Modal } from '../ui/Modal';
import { t } from '../../i18n';

const CHANNELS: CampaignChannel[] = [
  'ABM',
  'Email',
  'Paid Search',
  'Paid Social',
  'Events',
  'Content',
  'Partner',
  'PR',
];

type CampaignForm = {
  name: string;
  channel: CampaignChannel;
  budget: string;
  startDate: string;
  endDate: string;
  ownerId: string;
  goal: string;
};

type CreateCampaignModalProps = {
  open: boolean;
  onClose: () => void;
  navigate?: Navigate;
};

function initialForm(ownerId: string): CampaignForm {
  return {
    name: '',
    channel: 'ABM',
    // A realistic starting point for the fictional $120,000 Marketing envelope.
    budget: '5000',
    startDate: isoOffsetDays(7),
    endDate: isoOffsetDays(67),
    ownerId,
    goal: '',
  };
}

/**
 * Campaign intake form. Submitting does not just create a campaign: the
 * reducer also creates a Finance budget request and a cross-department
 * workflow, which is the entry point of the core business process.
 */
export function CreateCampaignModal({ open, onClose, navigate }: CreateCampaignModalProps) {
  const { state, dispatch, toast } = useBusinessHub();
  // Only active Marketing people can own a new campaign. This mirrors the
  // resolver rule and keeps onboarding or on-leave colleagues out of the list.
  const marketingEmployees = eligibleCampaignOwners(state);
  const marketingDepartment = state.departments.find((department) => department.id === 'marketing');
  // Finance reserves approved campaign requests and pending expense
  // transactions. Using the shared selector keeps this preview identical to the
  // server-side budget check that decides the request later.
  const committed = marketingDepartment ? committedBudget(state, 'marketing') : 0;
  const remaining = Math.max(0, (marketingDepartment?.budget ?? 0) - committed);

  const [form, setForm] = useState<CampaignForm>(() => initialForm(marketingEmployees[0]?.id ?? ''));
  const [errors, setErrors] = useState<Partial<Record<keyof CampaignForm, string>>>({});
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (open) {
      setForm(initialForm(marketingEmployees[0]?.id ?? ''));
      setErrors({});
      setSubmitting(false);
    }
    // Only reset when the dialog opens; marketingEmployees is derived data.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const update = <K extends keyof CampaignForm>(key: K, value: CampaignForm[K]) => {
    setForm((previous) => ({ ...previous, [key]: value }));
    setErrors((previous) => ({ ...previous, [key]: undefined }));
  };

  const validate = (): boolean => {
    const next: Partial<Record<keyof CampaignForm, string>> = {};
    const budget = Number(form.budget);

    if (form.name.trim().length < 4) next.name = 'Give the campaign a descriptive name (4+ characters).';
    if (!Number.isFinite(budget) || budget <= 0) next.budget = 'Enter a budget greater than zero.';
    else if (budget > remaining) next.budget = t('Exceeds the available Marketing budget ({amount}).', { amount: formatCurrency(remaining) });
    if (!form.ownerId) {
      next.ownerId = marketingEmployees.length === 0
        ? 'No active Marketing employee is available as a campaign owner.'
        : 'Select a campaign owner.';
    }
    if (!form.startDate) next.startDate = 'Choose a start date.';
    if (!form.endDate) next.endDate = 'Choose an end date.';
    else if (form.startDate && form.endDate < form.startDate) {
      next.endDate = 'The end date must not precede the start date.';
    } else if (form.endDate < todayIso()) {
      next.endDate = 'The campaign end date must be today or later.';
    }
    if (form.goal.trim().length < 10) next.goal = 'Describe the campaign goal (10+ characters).';

    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const handleSubmit = async () => {
    if (!validate()) return;
    setSubmitting(true);

    const saved = await dispatch({
        type: 'CREATE_CAMPAIGN',
        input: {
          name: form.name.trim(),
          channel: form.channel,
          budget: Number(form.budget),
          startDate: form.startDate,
          endDate: form.endDate,
          ownerId: form.ownerId,
          goal: form.goal.trim(),
        },
        actor: { id: 'USR-DEMO', name: state.settings.profile.name },
    });

    setSubmitting(false);
    if (saved) {
      toast(
        'Campaign created',
        'success',
        'A budget request was sent to Finance and a workflow was opened in Operations.',
      );
      onClose();
      navigate?.('workflows');
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={t("Create marketing campaign")}
      description={t("Campaigns are the entry point of a cross-department workflow.")}
      size="lg"
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={submitting}>
            {t("Cancel")}
          </Button>
          <Button variant="primary" icon={Send} loading={submitting} onClick={handleSubmit}>
            {t("Create & request budget")}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="flex gap-2.5 rounded-lg border border-brand/20 bg-brand-soft/60 p-3">
          <Workflow size={16} className="mt-0.5 shrink-0 text-brand" aria-hidden="true" />
          <p className="text-xs leading-5 text-muted">
            {t("Submitting creates a")} <span className="font-medium text-ink">{t("Finance approval request")}</span>{' '}
            {t("and a")} <span className="font-medium text-ink">{t("cross-department workflow")}</span>{t(". HR assigns the team after approval; Operations then creates the delivery plan.")}
          </p>
        </div>

        {/*
          Show the same committed-budget figure Finance will use before the
          request is submitted. `committed` already includes posted spend,
          approved campaign reservations and pending expense transactions.
        */}
        <div className="grid grid-cols-1 gap-2 rounded-lg border border-line bg-raised/50 p-3 text-2xs sm:grid-cols-3">
          <div>
            <p className="text-muted">{t("Marketing budget")}</p>
            <p className="mt-0.5 text-xs font-semibold text-ink">
              {formatCurrency(marketingDepartment?.budget ?? 0)}
            </p>
          </div>
          <div>
            <p className="text-muted">{t("Already committed")}</p>
            <p className="mt-0.5 text-xs font-semibold text-ink">{formatCurrency(committed)}</p>
          </div>
          <div>
            <p className="text-muted">{t("Available to commit")}</p>
            <p className="mt-0.5 text-xs font-semibold text-ink">{formatCurrency(remaining)}</p>
          </div>
        </div>

        {remaining <= 0 ? (
          <p className="rounded-md border border-warning/25 bg-warning-soft/60 px-3 py-2 text-2xs leading-4 text-warning">
            {t("Marketing has no uncommitted budget. Ask Finance to approve additional funding or close an existing campaign before requesting a new budget.")}
          </p>
        ) : null}

        <Input
          label={t("Campaign name")}
          required
          value={form.name}
          onChange={(event) => update('name', event.target.value)}
          placeholder={t("e.g. Enterprise ABM — Q1")}
          error={errors.name}
        />

        <div className="grid gap-4 sm:grid-cols-2">
          <Select
            label={t("Channel")}
            value={form.channel}
            onChange={(event) => update('channel', event.target.value as CampaignChannel)}
            options={CHANNELS.map((channel) => ({ value: channel, label: channel }))}
          />
          <Input
            label={t("Budget (USD)")}
            type="number"
            min={1000}
            step={1000}
            required
            value={form.budget}
            onChange={(event) => update('budget', event.target.value)}
            error={errors.budget}
            hint={t('Available to commit: {amount}', { amount: formatCurrency(remaining) })}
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
            label={t("End date")}
            type="date"
            required
            value={form.endDate}
            onChange={(event) => update('endDate', event.target.value)}
            error={errors.endDate}
          />
        </div>

        {marketingEmployees.length === 0 ? (
          <div role="status" className="rounded-md border border-warning/25 bg-warning-soft/60 px-3 py-2.5">
            <p className="text-xs font-semibold text-ink">
              {t("No active Marketing employee is available as a campaign owner.")}
            </p>
            <p className="mt-0.5 text-2xs leading-4 text-muted">
              {t("Add an active Marketing employee or approve their return from leave, then try again.")}
            </p>
          </div>
        ) : (
          <Select
            label={t("Campaign owner")}
            required
            value={form.ownerId}
            onChange={(event) => update('ownerId', event.target.value)}
            options={marketingEmployees.map((employee) => ({
              value: employee.id,
              label: `${employee.name} — ${employee.role}`,
            }))}
            error={errors.ownerId}
            hint={t("Only active Marketing employees can own a campaign.")}
          />
        )}

        <Textarea
          label={t("Campaign goal")}
          required
          rows={3}
          value={form.goal}
          onChange={(event) => update('goal', event.target.value)}
          placeholder={t("What business outcome should this campaign deliver?")}
          error={errors.goal}
          hint={t("Be specific — this goal is shown to Finance and Operations.")}
        />

        <div className="flex items-start gap-2 rounded-md border border-line bg-raised/60 px-3 py-2">
          <Info size={13} className="mt-0.5 shrink-0 text-muted" aria-hidden="true" />
          <p className="text-2xs leading-4 text-muted">
            {t("This creates a budget request for Finance and shares the campaign with HR and Operations in the BusinessHub workspace.")}
          </p>
        </div>
      </div>
    </Modal>
  );
}
