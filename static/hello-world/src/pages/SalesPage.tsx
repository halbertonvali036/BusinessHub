import { useEffect, useMemo, useState } from 'react';
import {
  Building2,
  Handshake,
  Pencil,
  Plus,
  Target,
  Trash2,
  TrendingUp,
  Users,
  Wallet,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useBusinessHub } from '../context/BusinessHubContext';
import type { Navigate } from '../hooks/useHashRoute';
import { useChartTheme } from '../hooks/useChartTheme';
import type { Customer, CustomerHealth, Deal, Lead, LeadStage } from '../types';
import { SalesRecordModal } from '../components/sales/SalesRecordModal';
import { openPipeline, pipelineStages, salesMetrics, salesSeries } from '../store/selectors';
import { cn, isoOffsetDays } from '../utils/cn';
import { formatCurrency, formatDate } from '../utils/format';
import { Avatar } from '../components/ui/Avatar';
import { Badge, StatusBadge, statusDefinition } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Card, CardHeader } from '../components/ui/Card';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import type { Column } from '../components/ui/DataTable';
import { DataTable } from '../components/ui/DataTable';
import { Input, Select, Textarea } from '../components/ui/Input';
import { Modal } from '../components/ui/Modal';
import { PageHeader } from '../components/ui/PageHeader';
import { SearchInput } from '../components/ui/SearchInput';
import { StatCard } from '../components/ui/StatCard';
import { Tabs } from '../components/ui/Tabs';
import { intlLocale, t, tCount } from '../i18n';

type SalesPageProps = {
  navigate: Navigate;
  focusId?: string;
};

const LEAD_STAGES: LeadStage[] = ['new', 'qualified', 'proposal', 'negotiation', 'won', 'lost'];

const LEAD_SOURCES = ['Inbound', 'Outbound', 'Partner', 'Event', 'Referral', 'Marketing'];

type SalesTab = 'pipeline' | 'deals' | 'customers';

export function SalesPage({ navigate, focusId }: SalesPageProps) {
  const { state, dispatch, actor, toast } = useBusinessHub();
  const chart = useChartTheme();
  const [tab, setTab] = useState<SalesTab>('pipeline');
  const [query, setQuery] = useState('');
  const [selectedLeadId, setSelectedLeadId] = useState<string | null>(focusId ?? null);
  const [leadFormOpen, setLeadFormOpen] = useState(false);
  const [editingLead, setEditingLead] = useState<Lead | undefined>(undefined);
  const [deleteTarget, setDeleteTarget] = useState<Lead | null>(null);
  const [record, setRecord] = useState<'deal' | 'customer' | Customer | Deal | null>(null);

  const metrics = useMemo(() => salesMetrics(state), [state]);
  const stages = useMemo(() => pipelineStages(state), [state]);
  const locale = intlLocale();
  const trend = useMemo(() => salesSeries(state, locale), [state, locale]);
  const selectedLead = state.leads.find((lead) => lead.id === selectedLeadId) ?? null;

  const normalizedQuery = query.trim().toLowerCase();
  const matches = (text: string) => !normalizedQuery || text.toLowerCase().includes(normalizedQuery);

  const moveLead = async (lead: Lead, stage: LeadStage) => {
    if (!await dispatch({ type: 'MOVE_LEAD', leadId: lead.id, stage, actor })) return;
    toast(
      stage === 'won' ? 'Lead won' : 'Lead updated',
      stage === 'won' ? 'success' : 'info',
      stage === 'won'
        ? t('{company} was converted into a customer record.', { company: lead.company })
        : t('{company} moved to {stage}.', { company: lead.company, stage: statusDefinition(stage).label }),
    );
  };

  const dealColumns: Array<Column<(typeof state.deals)[number]>> = [
    {
      key: 'name',
      header: 'Deal',
      sortValue: (deal) => deal.name,
      render: (deal) => (
        <div className="min-w-0">
          <p className="truncate text-xs font-semibold text-ink">{deal.name}</p>
          <p className="truncate text-2xs text-muted">
            {state.customers.find((customer) => customer.id === deal.customerId)?.name ??
              t("Unknown customer")}
          </p>
        </div>
      ),
    },
    {
      key: 'value',
      header: 'Value',
      align: 'right',
      sortValue: (deal) => deal.value,
      render: (deal) => (
        <span className="text-xs font-medium text-ink">
          {formatCurrency(deal.value, { compact: true })}
        </span>
      ),
    },
    {
      key: 'probability',
      header: 'Probability',
      align: 'right',
      hideBelow: 'sm',
      sortValue: (deal) => deal.probability,
      render: (deal) => <span className="text-xs text-muted">{deal.probability}%</span>,
    },
    {
      key: 'closeDate',
      header: 'Close date',
      hideBelow: 'md',
      sortValue: (deal) => deal.closeDate,
      render: (deal) => (
        <span className="whitespace-nowrap text-2xs text-muted">
          {formatDate(deal.closeDate, 'short')}
        </span>
      ),
    },
    {
      key: 'owner',
      header: 'Owner',
      hideBelow: 'lg',
      render: (deal) => (
        <span className="text-xs text-muted">
          {state.employees.find((employee) => employee.id === deal.ownerId)?.name ?? '—'}
        </span>
      ),
    },
    {
      key: 'stage',
      header: 'Stage',
      render: (deal) => (
        <select
          value={deal.stage}
          aria-label={t('Move deal {name}', { name: deal.name })}
          onChange={(event) =>
            dispatch({
              type: 'MOVE_DEAL',
              dealId: deal.id,
              stage: event.target.value as LeadStage,
              actor,
            })
          }
          className="bh-input h-8 w-32 cursor-pointer px-2 text-xs"
        >
          {LEAD_STAGES.map((stage) => (
            <option key={stage} value={stage}>
              {t(stage.charAt(0).toUpperCase() + stage.slice(1))}
            </option>
          ))}
        </select>
      ),
    },
    {
      key: 'edit', header: 'Details', render: (deal) =>
        <Button size="xs" onClick={() => setRecord(deal)}>{t("Edit deal")}</Button>,
    },
  ];

  const customerColumns: Array<Column<(typeof state.customers)[number]>> = [
    {
      key: 'name',
      header: 'Customer',
      sortValue: (customer) => customer.name,
      render: (customer) => (
        <div className="flex items-center gap-2.5">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-brand-soft text-brand">
            <Building2 size={15} aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <p className="truncate text-xs font-semibold text-ink">{customer.name}</p>
            <p className="truncate text-2xs text-muted">{customer.industry}</p>
          </div>
        </div>
      ),
    },
    {
      key: 'contact',
      header: 'Contact',
      hideBelow: 'md',
      render: (customer) => (
        <div className="min-w-0">
          <p className="truncate text-xs text-ink">{customer.contactName}</p>
          <p className="truncate text-2xs text-muted">{customer.email}</p>
        </div>
      ),
    },
    {
      key: 'arr',
      header: 'ARR',
      align: 'right',
      sortValue: (customer) => customer.arr,
      render: (customer) => (
        <span className="text-xs font-medium text-ink">
          {formatCurrency(customer.arr, { compact: true })}
        </span>
      ),
    },
    {
      key: 'owner',
      header: 'Account owner',
      hideBelow: 'lg',
      render: (customer) => (
        <span className="text-xs text-muted">
          {state.employees.find((employee) => employee.id === customer.ownerId)?.name ?? '—'}
        </span>
      ),
    },
    {
      key: 'since',
      header: 'Customer since',
      hideBelow: 'xl',
      sortValue: (customer) => customer.since,
      render: (customer) => (
        <span className="text-2xs text-muted">{formatDate(customer.since, 'short')}</span>
      ),
    },
    {
      key: 'health',
      header: 'Health',
      render: (customer) => (
        <select
          value={customer.health}
          aria-label={t('Update health for {name}', { name: customer.name })}
          onChange={async (event) => {
            const health = event.currentTarget.value as CustomerHealth;
            if (!await dispatch({
              type: 'UPDATE_CUSTOMER',
              customerId: customer.id,
              patch: { health },
              actor,
            })) return;
            toast('Customer health updated', 'info', t('{name} is now {health}.', { name: customer.name, health: statusDefinition(health).label }));
          }}
          className="bh-input h-8 w-28 cursor-pointer px-2 text-xs"
        >
          <option value="healthy">{t("Healthy")}</option>
          <option value="at-risk">{t("At risk")}</option>
          <option value="churned">{t("Churned")}</option>
        </select>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={t("Sales & CRM")}
        title={t("Pipeline and customer health")}
        description={t("Qualify leads, move deals through the pipeline and keep account health visible to the whole business.")}
        actions={
          <>
            <Button icon={Users} onClick={() => navigate('hr')}>
              {t("Team")}
            </Button>
            <Button
              variant="primary"
              icon={Plus}
              onClick={() => {
                if (tab === 'deals') setRecord('deal');
                else if (tab === 'customers') setRecord('customer');
                else {
                  setEditingLead(undefined);
                  setLeadFormOpen(true);
                }
              }}
            >
              {tab === 'deals' ? t("New deal") : tab === 'customers' ? 'New customer' : 'New lead'}
            </Button>
          </>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label={t("Open pipeline")}
          value={formatCurrency(openPipeline(state), { compact: true })}
          icon={Wallet}
          tone="brand"
          hint={tCount(state.leads.filter((lead) => lead.stage !== 'won' && lead.stage !== 'lost').length, '{count} open lead', '{count} open leads')}
        />
        <StatCard
          label={t("Weighted forecast")}
          value={formatCurrency(metrics.weightedPipeline, { compact: true })}
          icon={TrendingUp}
          tone="success"
          hint={tCount(metrics.openDeals, '{count} open deal', '{count} open deals')}
        />
        <StatCard
          label={t("Won this period")}
          value={formatCurrency(metrics.wonValue, { compact: true })}
          icon={Target}
          tone="purple"
          hint={tCount(state.deals.filter((deal) => deal.stage === 'won').length, '{count} closed deal', '{count} closed deals')}
        />
        <StatCard
          label={t("Customer ARR")}
          value={formatCurrency(metrics.arr, { compact: true })}
          icon={Handshake}
          tone={metrics.atRisk > 0 ? 'warning' : 'info'}
          hint={tCount(metrics.atRisk, '{count} account at risk', '{count} accounts at risk')}
        />
      </div>

      <Card>
        <CardHeader
          title={t("Lead and deal activity")}
          description={t("Monthly lead value by creation date and won deal value by close date.")}
          icon={TrendingUp}
        />
        <div className="h-[220px] w-full px-2 pb-3 pt-4">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={trend} margin={{ top: 5, right: 16, left: 0, bottom: 0 }}>
              <defs>
                <linearGradient id="pipelineFill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={chart.palette.indigo} stopOpacity={0.2} />
                  <stop offset="100%" stopColor={chart.palette.indigo} stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid stroke={chart.grid} strokeDasharray="3 3" vertical={false} />
              <XAxis
                dataKey="week"
                tickLine={false}
                axisLine={false}
                tick={{ fill: chart.axis, fontSize: 10 }}
                dy={6}
              />
              <YAxis
                tickLine={false}
                axisLine={false}
                tick={{ fill: chart.axis, fontSize: 10 }}
                tickFormatter={(value: number) => formatCurrency(value, { compact: true })}
                width={52}
              />
              <Tooltip
                formatter={(value, name) => [
                  formatCurrency(Number(value)),
                  name === 'pipeline' ? t('Pipeline') : t('Won'),
                ]}
                contentStyle={{
                  background: chart.tooltipBg,
                  border: `1px solid ${chart.tooltipBorder}`,
                  borderRadius: 10,
                  fontSize: 12,
                }}
              />
              <Area
                type="monotone"
                dataKey="pipeline"
                stroke={chart.palette.indigo}
                strokeWidth={2}
                fill="url(#pipelineFill)"
                name={t("Pipeline")}
                dot={false}
              />
              <Area
                type="monotone"
                dataKey="won"
                stroke={chart.palette.brand}
                strokeWidth={2}
                fill="none"
                name={t("Won")}
                dot={false}
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </Card>

      <Tabs
        items={[
          { id: 'pipeline', label: 'Lead pipeline', count: state.leads.length },
          { id: 'deals', label: 'Deals', count: state.deals.length },
          { id: 'customers', label: 'Customers', count: state.customers.length },
        ]}
        value={tab}
        onChange={(id) => {
          setTab(id as SalesTab);
          setQuery('');
        }}
        ariaLabel="Sales sections"
      />

      {tab !== 'pipeline' && (
        <SearchInput value={query} onChange={setQuery}
          placeholder={tab === 'deals' ? t('Search deals…') : t('Search customers…')}
          ariaLabel={tab === 'deals' ? t('Search deals') : t('Search customers')} className="sm:max-w-sm" />
      )}

      {tab === 'pipeline' ? (
        <div className="space-y-3">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <SearchInput
              value={query}
              onChange={setQuery}
              placeholder={t("Search leads, companies, sources…")}
              ariaLabel="Search leads"
              className="sm:max-w-sm"
            />
            <p className="text-2xs text-muted">
              {t("Select a lead to edit or delete it. Moving a lead to “Won” creates a customer.")}
            </p>
          </div>

          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {stages.map((column) => {
              const leads = column.leads.filter((lead) =>
                matches(`${lead.name} ${lead.company} ${lead.source}`),
              );
              return (
                <div key={column.stage} className="bh-card flex flex-col">
                  <div className="flex items-center justify-between gap-2 border-b border-line px-3 py-2.5">
                    <div className="flex items-center gap-2">
                      <StatusBadge status={column.stage} />
                      <span className="text-2xs text-muted">{leads.length}</span>
                    </div>
                    <span className="text-2xs font-medium text-ink">
                      {formatCurrency(column.value, { compact: true })}
                    </span>
                  </div>
                  <div className="flex-1 space-y-2 p-2.5">
                    {leads.length === 0 ? (
                      <p className="rounded-md border border-dashed border-line px-2 py-4 text-center text-2xs text-muted">
                        {t("No leads in this stage")}
                      </p>
                    ) : (
                      leads.map((lead) => (
                        <div
                          key={lead.id}
                          className="rounded-md border border-line bg-surface p-2.5 transition-colors hover:border-brand/25"
                        >
                          <button
                            type="button"
                            onClick={() => setSelectedLeadId(lead.id)}
                            className="w-full text-left"
                          >
                            <p className="truncate text-xs font-semibold text-ink">{lead.company}</p>
                            <p className="truncate text-2xs text-muted">
                              {lead.name} · {lead.source}
                            </p>
                            <p className="mt-1 text-xs font-medium text-brand">
                              {formatCurrency(lead.value, { compact: true })}
                            </p>
                          </button>
                          <select
                            value={lead.stage}
                            aria-label={`Move ${lead.company} to another stage`}
                            onChange={(event) => moveLead(lead, event.target.value as LeadStage)}
                            className="bh-input mt-2 h-7 cursor-pointer px-1.5 text-2xs"
                          >
                            {LEAD_STAGES.map((stage) => (
                              <option key={stage} value={stage}>
                                {stage.charAt(0).toUpperCase() + stage.slice(1)}
                              </option>
                            ))}
                          </select>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ) : null}

      {tab === 'deals' ? (
        <Card>
          <CardHeader
            title={t("Deals")}
            description={t("Weighted forecast uses each deal's probability.")}
            icon={Handshake}
          />
          <DataTable
            columns={dealColumns}
            rows={state.deals.filter((deal) => matches(`${deal.name} ${deal.stage}`))}
            initialSort={{ key: 'value', direction: 'desc' }}
            emptyTitle="No deals"
            emptyDescription="Deals created by the sales team will appear here."
          />
        </Card>
      ) : null}

      {tab === 'customers' ? (
        <Card>
          <CardHeader
            title={t("Customer accounts")}
            description={t("Update health to reflect renewal risk.")}
            icon={Building2}
          />
          <DataTable
            columns={customerColumns}
            rows={state.customers.filter((customer) => matches(`${customer.name} ${customer.industry} ${customer.contactName}`))}
            onRowClick={setRecord}
            initialSort={{ key: 'arr', direction: 'desc' }}
            emptyTitle="No customers"
            emptyDescription="Winning a lead creates a customer automatically."
          />
        </Card>
      ) : null}

      {record && (
        <SalesRecordModal
          kind={record === 'deal' || (typeof record === 'object' && 'closeDate' in record) ? 'deal' : 'customer'}
          customer={typeof record === 'object' && 'health' in record ? record : undefined}
          deal={typeof record === 'object' && 'closeDate' in record ? record : undefined}
          defaultCloseDate={isoOffsetDays(30)}
          onClose={() => setRecord(null)}
        />
      )}

      <LeadFormModal
        open={leadFormOpen}
        lead={editingLead}
        onClose={() => {
          setLeadFormOpen(false);
          setEditingLead(undefined);
        }}
      />

      <Modal
        open={Boolean(selectedLead)}
        onClose={() => setSelectedLeadId(null)}
        title={selectedLead?.company ?? 'Lead'}
        description={
          selectedLead ? `${selectedLead.name} · ${selectedLead.source} · ${selectedLead.stage}` : undefined
        }
        footer={
          <>
            <Button
              variant="ghost"
              icon={Trash2}
              className="mr-auto text-danger"
              onClick={() => {
                if (selectedLead) setDeleteTarget(selectedLead);
              }}
            >
              {t("Delete")}
            </Button>
            <Button variant="secondary" onClick={() => setSelectedLeadId(null)}>
              {t("Close")}
            </Button>
            <Button
              variant="primary"
              icon={Pencil}
              onClick={() => {
                if (!selectedLead) return;
                setEditingLead(selectedLead);
                setSelectedLeadId(null);
                setLeadFormOpen(true);
              }}
            >
              {t("Edit lead")}
            </Button>
          </>
        }
      >
        {selectedLead ? (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-md border border-line bg-raised/50 p-3">
                <p className="text-2xs uppercase tracking-wide text-muted">{t("Value")}</p>
                <p className="mt-1 text-sm font-semibold text-ink">
                  {formatCurrency(selectedLead.value)}
                </p>
              </div>
              <div className="rounded-md border border-line bg-raised/50 p-3">
                <p className="text-2xs uppercase tracking-wide text-muted">{t("Owner")}</p>
                <p className="mt-1 text-sm font-semibold text-ink">
                  {state.employees.find((employee) => employee.id === selectedLead.ownerId)?.name ??
                    'Unassigned'}
                </p>
              </div>
            </div>
            <div>
              <p className="text-2xs font-semibold uppercase tracking-wide text-muted">{t("Stage")}</p>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {LEAD_STAGES.map((stage) => (
                  <button
                    key={stage}
                    type="button"
                    onClick={() => moveLead(selectedLead, stage)}
                    className={cn(
                      'rounded-md border px-2 py-1 text-2xs font-medium transition-colors',
                      selectedLead.stage === stage
                        ? 'border-brand bg-brand-soft text-brand'
                        : 'border-line bg-surface text-muted hover:bg-raised',
                    )}
                  >
                    {stage}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <p className="text-2xs font-semibold uppercase tracking-wide text-muted">{t("Notes")}</p>
              <p className="mt-1 text-xs leading-5 text-muted">
                {selectedLead.notes ?? 'No notes recorded for this lead.'}
              </p>
            </div>
            <div className="flex items-center justify-between rounded-md border border-line px-3 py-2">
              <div className="flex items-center gap-2">
                <Avatar
                  name={
                    state.employees.find((employee) => employee.id === selectedLead.ownerId)?.name ??
                    'Unassigned'
                  }
                  size="sm"
                />
                <div>
                  <p className="text-xs font-medium text-ink">{selectedLead.name}</p>
                  <p className="text-2xs text-muted">{t("Primary contact")}</p>
                </div>
              </div>
              <Badge tone="neutral">{formatDate(selectedLead.createdAt, 'short')}</Badge>
            </div>
          </div>
        ) : null}
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title={t("Delete this lead?")}
        description={`${deleteTarget?.company ?? 'This lead'} will be removed from the pipeline. This cannot be undone.`}
        confirmLabel={t("Delete lead")}
        onConfirm={async () => {
          if (!deleteTarget) return;
          if (!await dispatch({ type: 'DELETE_LEAD', leadId: deleteTarget.id, actor })) return;
          toast('Lead deleted', 'warning', `${deleteTarget.company} was removed from the pipeline.`);
          setDeleteTarget(null);
          setSelectedLeadId(null);
        }}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}

type LeadFormModalProps = {
  open: boolean;
  lead?: Lead;
  onClose: () => void;
};

type LeadForm = {
  name: string;
  company: string;
  value: string;
  source: string;
  ownerId: string;
  stage: LeadStage;
  notes: string;
};

function LeadFormModal({ open, lead, onClose }: LeadFormModalProps) {
  const { state, dispatch, actor, toast } = useBusinessHub();
  const salesEmployees = state.employees.filter(
    (employee) => employee.departmentId === 'sales' || employee.departmentId === 'marketing',
  );

  const [form, setForm] = useState<LeadForm>({
    name: '',
    company: '',
    value: '25000',
    source: 'Inbound',
    ownerId: salesEmployees[0]?.id ?? '',
    stage: 'new',
    notes: '',
  });
  const [errors, setErrors] = useState<Partial<Record<keyof LeadForm, string>>>({});

  // Reset the form whenever the dialog opens for a different lead.
  const leadId = lead?.id;
  useEffect(() => {
    if (!open) return;
    if (lead) {
      setForm({
        name: lead.name,
        company: lead.company,
        value: String(lead.value),
        source: lead.source,
        ownerId: lead.ownerId,
        stage: lead.stage,
        notes: lead.notes ?? '',
      });
    } else {
      setForm({
        name: '',
        company: '',
        value: '25000',
        source: 'Inbound',
        ownerId: salesEmployees[0]?.id ?? '',
        stage: 'new',
        notes: '',
      });
    }
    setErrors({});
    // salesEmployees is derived from state; resetting only on open/lead change is
    // intentional so typing does not clobber the form.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, leadId]);

  const update = <K extends keyof LeadForm>(key: K, value: LeadForm[K]) => {
    setForm((previous) => ({ ...previous, [key]: value }));
    setErrors((previous) => ({ ...previous, [key]: undefined }));
  };

  const handleSubmit = async () => {
    const next: Partial<Record<keyof LeadForm, string>> = {};
    const value = Number(form.value);
    if (form.name.trim().length < 2) next.name = 'Enter the contact name.';
    if (form.company.trim().length < 2) next.company = 'Enter the company name.';
    if (!Number.isFinite(value) || value <= 0) next.value = 'Enter a value greater than zero.';
    if (!form.ownerId) next.ownerId = 'Choose a lead owner.';
    setErrors(next);
    if (Object.keys(next).length > 0) return;

    if (lead) {
      if (!await dispatch({
        type: 'UPDATE_LEAD',
        leadId: lead.id,
        patch: {
          name: form.name.trim(),
          company: form.company.trim(),
          value,
          source: form.source,
          ownerId: form.ownerId,
          stage: form.stage,
          notes: form.notes.trim() || undefined,
        },
        actor,
      })) return;
      toast('Lead updated', 'success', `${form.company.trim()} has been saved.`);
    } else {
      if (!await dispatch({
        type: 'CREATE_LEAD',
        input: {
          name: form.name.trim(),
          company: form.company.trim(),
          value,
          source: form.source,
          ownerId: form.ownerId,
          stage: form.stage,
          notes: form.notes.trim() || undefined,
        },
        actor,
      })) return;
      toast('Lead created', 'success', `${form.company.trim()} was added to the pipeline.`);
    }
    onClose();
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={lead ? 'Edit lead' : 'New lead'}
      description={
        lead
          ? 'Update the opportunity or change its pipeline stage.'
          : 'Capture a qualified opportunity. Moving it to Won creates a customer.'
      }
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            {t("Cancel")}
          </Button>
          <Button variant="primary" icon={lead ? Pencil : Plus} onClick={handleSubmit}>
            {lead ? t("Save lead") : t("Create lead")}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <Input
            label={t("Contact name")}
            required
            value={form.name}
            onChange={(event) => update('name', event.target.value)}
            error={errors.name}
            placeholder={t("e.g. Alex Morgan")}
          />
          <Input
            label={t("Company")}
            required
            value={form.company}
            onChange={(event) => update('company', event.target.value)}
            error={errors.company}
            placeholder={t("e.g. Northwind Group")}
          />
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <Input
            label={t("Deal value (USD)")}
            type="number"
            min={1000}
            step={1000}
            required
            value={form.value}
            onChange={(event) => update('value', event.target.value)}
            error={errors.value}
          />
          <Select
            label={t("Source")}
            value={form.source}
            onChange={(event) => update('source', event.target.value)}
            options={LEAD_SOURCES.map((source) => ({ value: source, label: source }))}
          />
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <Select
            label={t("Owner")}
            required
            value={form.ownerId}
            onChange={(event) => update('ownerId', event.target.value)}
            options={salesEmployees.map((employee) => ({
              value: employee.id,
              label: `${employee.name} — ${employee.role}`,
            }))}
            error={errors.ownerId}
          />
          <Select
            label={t("Stage")}
            value={form.stage}
            onChange={(event) => update('stage', event.target.value as LeadStage)}
            options={LEAD_STAGES.map((stage) => ({
              value: stage,
              label: stage.charAt(0).toUpperCase() + stage.slice(1),
            }))}
          />
        </div>

        <Textarea
          label={t("Notes")}
          rows={3}
          value={form.notes}
          onChange={(event) => update('notes', event.target.value)}
          placeholder={t("Next steps, decision makers, competitive context…")}
        />
      </div>
    </Modal>
  );
}
