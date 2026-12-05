import { useMemo, useState } from 'react';
import {
  ArrowRight,
  Check,
  Clock,
  Download,
  FileSpreadsheet,
  Plus,
  Receipt,
  TrendingDown,
  TrendingUp,
  Wallet,
  X,
} from 'lucide-react';
import { useBusinessHub } from '../context/BusinessHubContext';
import { FinanceRecordModal } from '../components/finance/FinanceRecordModal';
import type { Navigate } from '../hooks/useHashRoute';
import type { BudgetRequest, Department, DepartmentId, Transaction } from '../types';
import { financeMetrics, departmentUtilization } from '../store/selectors';
import { resolvePersonName } from '../store/reducer';
import { cn } from '../utils/cn';
import { downloadCsv, formatCurrency, formatDate, relativeTime } from '../utils/format';
import { Avatar } from '../components/ui/Avatar';
import { Badge, StatusBadge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Card, CardBody, CardHeader } from '../components/ui/Card';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import type { Column } from '../components/ui/DataTable';
import { DataTable } from '../components/ui/DataTable';
import { EmptyState } from '../components/ui/EmptyState';
import { Input, Select, Textarea } from '../components/ui/Input';
import { Modal } from '../components/ui/Modal';
import { PageHeader } from '../components/ui/PageHeader';
import { ProgressBar } from '../components/ui/ProgressBar';
import { SearchInput } from '../components/ui/SearchInput';
import { StatCard } from '../components/ui/StatCard';
import { Tabs } from '../components/ui/Tabs';
import { t, tCount } from '../i18n';

type FinancePageProps = {
  navigate: Navigate;
};

type FinanceTab = 'approvals' | 'transactions' | 'budgets';

const DEPARTMENTS: Array<{ value: DepartmentId; label: string }> = [
  { value: 'hr', label: 'People & Culture' },
  { value: 'marketing', label: 'Marketing' },
  { value: 'sales', label: 'Sales & CRM' },
  { value: 'finance', label: 'Finance' },
  { value: 'operations', label: 'Business Operations' },
];

export function FinancePage({ navigate }: FinancePageProps) {
  const { state, dispatch, actor, toast } = useBusinessHub();
  const [tab, setTab] = useState<FinanceTab>('approvals');
  const [query, setQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState<'all' | 'revenue' | 'expense'>('all');
  const [expenseOpen, setExpenseOpen] = useState(false);
  const [decisionTarget, setDecisionTarget] = useState<BudgetRequest | null>(null);
  const [financeRecord, setFinanceRecord] = useState<Department | 'transaction' | null>(null);
  const [postTarget, setPostTarget] = useState<Transaction | null>(null);

  const metrics = useMemo(() => financeMetrics(state), [state]);
  const budgets = useMemo(() => departmentUtilization(state), [state]);
  const pending = state.budgetRequests.filter((request) => request.status === 'pending');
  const decided = state.budgetRequests
    .filter((request) => request.status !== 'pending')
    .sort(
      (a, b) =>
        new Date(b.decidedAt ?? b.submittedAt).getTime() -
        new Date(a.decidedAt ?? a.submittedAt).getTime(),
    );

  const filteredTransactions = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    return state.transactions.filter((transaction) => {
      if (typeFilter !== 'all' && transaction.type !== typeFilter) return false;
      if (!normalized) return true;
      return `${transaction.description} ${transaction.category} ${transaction.reference} ${transaction.departmentId}`
        .toLowerCase()
        .includes(normalized);
    });
  }, [state.transactions, query, typeFilter]);

  const transactionColumns: Array<Column<(typeof state.transactions)[number]>> = [
    {
      key: 'description',
      header: 'Transaction',
      sortValue: (transaction) => transaction.description,
      render: (transaction) => (
        <div className="min-w-0">
          <p className="truncate text-xs font-semibold text-ink">{transaction.description}</p>
          <p className="truncate text-2xs text-muted">
            {transaction.reference} · {transaction.category}
          </p>
        </div>
      ),
    },
    {
      key: 'department',
      header: 'Department',
      hideBelow: 'md',
      sortValue: (transaction) => transaction.departmentId,
      render: (transaction) => (
        <span className="text-xs text-muted">
          {state.departments.find((department) => department.id === transaction.departmentId)
            ?.shortName ?? transaction.departmentId}
        </span>
      ),
    },
    {
      key: 'date',
      header: 'Date',
      hideBelow: 'sm',
      sortValue: (transaction) => transaction.date,
      render: (transaction) => (
        <span className="whitespace-nowrap text-2xs text-muted">
          {formatDate(transaction.date, 'short')}
        </span>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      render: (transaction) => <StatusBadge status={transaction.status} />,
    },
    {
      key: 'amount',
      header: 'Amount',
      align: 'right',
      sortValue: (transaction) => transaction.amount,
      render: (transaction) => (
        <span
          className={cn(
            'text-xs font-semibold',
            transaction.type === 'revenue' ? 'text-success' : 'text-ink',
          )}
        >
          {transaction.type === 'revenue' ? '+' : '−'}
          {formatCurrency(transaction.amount, { compact: true })}
        </span>
      ),
    },
    {
      key: 'post', header: 'Post', render: (transaction) => transaction.status === 'pending'
        ? <Button size="xs" onClick={() => setPostTarget(transaction)}>{t("Post")}</Button> : '—',
    },
  ];

  const exportTransactions = () => {
    downloadCsv(
      'businesshub-transactions.csv',
      filteredTransactions.map((transaction) => ({
        date: transaction.date,
        description: transaction.description,
        reference: transaction.reference,
        department: transaction.departmentId,
        category: transaction.category,
        type: transaction.type,
        status: transaction.status,
        amount: transaction.amount,
      })),
    );
    toast('Report exported', 'success', tCount(filteredTransactions.length, '{count} transaction downloaded.', '{count} transactions downloaded.'));
  };

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={t("Finance")}
        title={t("Budgets, approvals and reporting")}
        description={t("Finance owns the budget gate in the cross-department workflow. Approving a campaign unlocks HR and Operations.")}
        actions={
          <>
            <Button icon={Download} onClick={exportTransactions}>
              {t("Export report")}
            </Button>
            <Button variant="primary" icon={Plus} onClick={() => setExpenseOpen(true)}>
              {t("Expense request")}
            </Button>
            <Button onClick={() => setFinanceRecord('transaction')}>{t("Record transaction")}</Button>
          </>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label={t("Posted revenue")}
          value={formatCurrency(metrics.revenue, { compact: true })}
          icon={TrendingUp}
          tone="success"
          hint={`${state.transactions.filter((item) => item.type === 'revenue' && item.status === 'posted').length} transactions`}
        />
        <StatCard
          label={t("Posted expenses")}
          value={formatCurrency(metrics.expenses, { compact: true })}
          icon={TrendingDown}
          tone="warning"
          hint={`${state.transactions.filter((item) => item.type === 'expense' && item.status === 'posted').length} transactions`}
        />
        <StatCard
          label={t("Operating margin")}
          value={formatCurrency(metrics.margin, { compact: true })}
          icon={Receipt}
          tone={metrics.margin >= 0 ? 'brand' : 'danger'}
          hint={`${metrics.marginPercent.toFixed(1)}% margin`}
        />
        <StatCard
          label={t("Awaiting approval")}
          value={String(metrics.pendingTransactions + pending.length)}
          icon={Clock}
          tone={pending.length > 0 ? 'danger' : 'info'}
          hint={`${formatCurrency(
            pending.reduce((total, request) => total + request.amount, 0),
            { compact: true },
          )} requested`}
        />
      </div>

      {pending.length > 0 ? (
        <button
          type="button"
          onClick={() => setTab('approvals')}
          className="flex w-full flex-col gap-3 rounded-lg border border-warning/25 bg-warning-soft/60 p-4 text-left transition-colors hover:bg-warning-soft sm:flex-row sm:items-center"
        >
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-warning/15 text-warning">
            <Clock size={17} aria-hidden="true" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-semibold text-ink">
              {tCount(pending.length, '{count} request needs a Finance decision', '{count} requests need a Finance decision')}
            </span>
            <span className="mt-0.5 block text-xs text-muted">
              {formatCurrency(
                pending.reduce((total, request) => total + request.amount, 0),
              )}{' '}
              {t("is blocked. Campaign approvals move the workflow to HR assignment.")}
            </span>
          </span>
          <span className="inline-flex items-center gap-1 text-xs font-medium text-warning">
            {t("Open queue")} <ArrowRight size={13} aria-hidden="true" />
          </span>
        </button>
      ) : null}

      <Tabs
        items={[
          { id: 'approvals', label: 'Approvals', count: pending.length },
          { id: 'transactions', label: 'Transactions', count: state.transactions.length },
          { id: 'budgets', label: 'Department budgets', count: state.departments.length },
        ]}
        value={tab}
        onChange={(id) => setTab(id as FinanceTab)}
        ariaLabel="Finance sections"
      />

      {tab === 'approvals' ? (
        <div className="space-y-4">
          <Card>
            <CardHeader
              title={t("Approval queue")}
              description={t("Campaign budgets and departmental expenses. Decide with a note for the audit trail.")}
              icon={Wallet}
              action={<Badge tone={pending.length > 0 ? 'warning' : 'success'}>{pending.length} {t("pending")}</Badge>}
            />
            {pending.length === 0 ? (
              <EmptyState
                icon={Check}
                title={t("Queue is clear")}
                description={t("Every budget and expense request has been decided. New requests appear here automatically.")}
              />
            ) : (
              <ul className="divide-y divide-line">
                {pending.map((request) => (
                  <li key={request.id} className="p-4">
                    <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
                      <div className="flex min-w-0 flex-1 items-start gap-3">
                        <span
                          className={cn(
                            'flex h-9 w-9 shrink-0 items-center justify-center rounded-md',
                            request.kind === 'campaign'
                              ? 'bg-brand-soft text-brand'
                              : 'bg-warning-soft text-warning',
                          )}
                        >
                          {request.kind === 'campaign' ? (
                            <Wallet size={16} aria-hidden="true" />
                          ) : (
                            <Receipt size={16} aria-hidden="true" />
                          )}
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="truncate text-sm font-semibold text-ink">
                              {request.title}
                            </p>
                            <Badge tone={request.kind === 'campaign' ? 'brand' : 'neutral'}>
                              {request.kind === 'campaign' ? 'Campaign' : 'Expense'}
                            </Badge>
                          </div>
                          <p className="mt-0.5 text-2xs text-muted">
                            {request.id} · {request.departmentId} {t("· requested by")}{' '}
                            {resolvePersonName(state, request.requestedById)} ·{' '}
                            {relativeTime(request.submittedAt)}
                          </p>
                          {request.campaignId ? (
                            <button
                              type="button"
                              onClick={() =>
                                request.campaignId &&
                                navigate('marketing', { focus: request.campaignId })
                              }
                              className="mt-1 inline-flex items-center gap-1 text-2xs font-medium text-brand hover:underline"
                            >
                              {t("View campaign")} <ArrowRight size={10} aria-hidden="true" />
                            </button>
                          ) : null}
                        </div>
                      </div>

                      <div className="flex items-center gap-4 lg:shrink-0">
                        <div className="text-right">
                          <p className="text-base font-semibold text-ink">
                            {formatCurrency(request.amount)}
                          </p>
                          <p className="text-2xs text-muted">{t("Requested")}</p>
                        </div>
                        <div className="flex gap-1.5">
                          <Button
                            size="sm"
                            variant="primary"
                            icon={Check}
                            onClick={() => setDecisionTarget(request)}
                          >
                            {t("Decide")}
                          </Button>
                        </div>
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <Card>
            <CardHeader
              title={t("Recent decisions")}
              description={t("The audit trail Finance and Marketing both rely on.")}
              icon={FileSpreadsheet}
            />
            {decided.length === 0 ? (
              <EmptyState icon={FileSpreadsheet} title={t("No decisions yet")} compact />
            ) : (
              <DataTable
                columns={[
                  {
                    key: 'title',
                    header: 'Request',
                    sortValue: (request) => request.title,
                    render: (request) => (
                      <div className="min-w-0">
                        <p className="truncate text-xs font-medium text-ink">{request.title}</p>
                        <p className="truncate text-2xs text-muted">
                          {request.id} · {request.departmentId}
                        </p>
                      </div>
                    ),
                  },
                  {
                    key: 'amount',
                    header: 'Amount',
                    align: 'right',
                    sortValue: (request) => request.amount,
                    render: (request) => (
                      <span className="text-xs font-medium text-ink">
                        {formatCurrency(request.amount, { compact: true })}
                      </span>
                    ),
                  },
                  {
                    key: 'decided',
                    header: 'Decided',
                    hideBelow: 'sm',
                    sortValue: (request) => request.decidedAt ?? '',
                    render: (request) => (
                      <span className="whitespace-nowrap text-2xs text-muted">
                        {request.decidedAt ? formatDate(request.decidedAt, 'short') : '—'}
                      </span>
                    ),
                  },
                  {
                    key: 'status',
                    header: 'Decision',
                    render: (request) => <StatusBadge status={request.status} />,
                  },
                  {
                    key: 'note',
                    header: 'Note',
                    hideBelow: 'lg',
                    render: (request) => (
                      <span className="line-clamp-1 text-2xs text-muted">
                        {request.decisionNote || '—'}
                      </span>
                    ),
                  },
                ]}
                rows={decided}
                emptyTitle="No decisions yet"
              />
            )}
          </Card>
        </div>
      ) : null}

      {tab === 'transactions' ? (
        <Card>
          <CardHeader
            title={t("Transaction ledger")}
            description={t("Posted and pending revenue and expenses.")}
            icon={Receipt}
            action={
              <div className="flex flex-wrap items-center gap-2">
                <SearchInput
                  value={query}
                  onChange={setQuery}
                  placeholder={t("Search ledger…")}
                  ariaLabel="Search transactions"
                  className="w-full sm:w-52"
                />
                <select
                  value={typeFilter}
                  onChange={(event) =>
                    setTypeFilter(event.target.value as 'all' | 'revenue' | 'expense')
                  }
                  aria-label={t("Filter transactions by type")}
                  className="bh-input h-9 w-full cursor-pointer text-xs sm:w-32"
                >
                  <option value="all">{t("All types")}</option>
                  <option value="revenue">{t("Revenue")}</option>
                  <option value="expense">{t("Expense")}</option>
                </select>
              </div>
            }
          />
          <DataTable
            columns={transactionColumns}
            rows={filteredTransactions}
            initialSort={{ key: 'date', direction: 'desc' }}
            emptyTitle="No transactions match"
            emptyDescription="Adjust the search or type filter."
          />
        </Card>
      ) : null}

      {tab === 'budgets' ? (
        <div className="grid gap-4 lg:grid-cols-2">
          <Card>
            <CardHeader
              title={t("Department envelopes")}
              description={t("Annual budget consumed to date.")}
              icon={Wallet}
            />
            <CardBody className="space-y-4">
              {budgets.map((department) => (
                <div key={department.id} className="rounded-lg border border-line p-3">
                  <div className="mb-2 flex items-center justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-2">
                      <span
                        className="h-2.5 w-2.5 shrink-0 rounded-full"
                        style={{ backgroundColor: department.color }}
                        aria-hidden="true"
                      />
                      <p className="truncate text-xs font-semibold text-ink">{department.name}</p>
                    </div>
                    <Badge
                      tone={
                        department.utilization > 90
                          ? 'danger'
                          : department.utilization > 85
                            ? 'warning'
                            : 'success'
                      }
                    >
                      {department.utilization}%
                    </Badge>
                  </div>
                  <ProgressBar
                    value={department.utilization}
                    tone={
                      department.utilization > 90
                        ? 'danger'
                        : department.utilization > 85
                          ? 'warning'
                          : 'brand'
                    }
                  />
                  <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-2xs text-muted">
                    <span>{formatCurrency(department.committed)} {t("committed")}</span>
                    <span>{formatCurrency(department.remaining)} {t("remaining")}</span>
                    <Button size="xs" onClick={() => setFinanceRecord(department)}>{t("Edit budget")}</Button>
                  </div>
                </div>
              ))}
            </CardBody>
          </Card>

          <Card>
            <CardHeader
              title={t("Organisation summary")}
              description={t("Consolidated position across every department.")}
              icon={FileSpreadsheet}
            />
            <CardBody className="space-y-3">
              <SummaryRow label={t("Total annual budget")} value={formatCurrency(metrics.totalBudget)} />
              <SummaryRow label={t("Committed spend")} value={formatCurrency(metrics.totalSpent)} />
              <SummaryRow
                label={t("Uncommitted budget")}
                value={formatCurrency(metrics.totalBudget - metrics.totalSpent)}
              />
              <SummaryRow label={t("Utilisation")} value={`${metrics.utilization}%`} />
              <div className="border-t border-line pt-3">
                <SummaryRow label={t("Posted revenue")} value={formatCurrency(metrics.revenue)} />
                <SummaryRow label={t("Posted expenses")} value={formatCurrency(metrics.expenses)} />
                <SummaryRow
                  label={t("Operating margin")}
                  value={formatCurrency(metrics.margin)}
                  emphasis
                />
              </div>
              <div className="border-t border-line pt-3">
                <SummaryRow
                  label={t("Pending transactions")}
                  value={`${metrics.pendingTransactions} · ${formatCurrency(metrics.pendingTransactionValue)}`}
                />
                <SummaryRow
                  label={t("Pending approvals")}
                  value={`${pending.length} · ${formatCurrency(
                    pending.reduce((total, request) => total + request.amount, 0),
                  )}`}
                />
              </div>
              <p className="rounded-md border border-line bg-raised/60 px-3 py-2 text-2xs leading-4 text-muted">
                {state.meta.dataSource === 'demo'
                  ? 'These records include fictional demo data.'
                  : 'Figures are calculated from persisted BusinessHub records in USD.'}
              </p>
            </CardBody>
          </Card>
        </div>
      ) : null}

      <ExpenseRequestModal open={expenseOpen} onClose={() => setExpenseOpen(false)} />
      {financeRecord && <FinanceRecordModal
        department={financeRecord === 'transaction' ? undefined : financeRecord}
        onClose={() => setFinanceRecord(null)} />}
      <ConfirmDialog open={Boolean(postTarget)} title={t("Post this ledger transaction?")}
        description={postTarget ? `${postTarget.reference} · ${formatCurrency(postTarget.amount)}` : ''}
        confirmLabel={t("Post transaction")} onCancel={() => setPostTarget(null)}
        onConfirm={async () => {
          if (!postTarget || !await dispatch({ type: 'POST_TRANSACTION', transactionId: postTarget.id })) return;
          setPostTarget(null);
          toast('Transaction posted');
        }} />

      <DecisionModal
        key={decisionTarget?.id ?? 'no-decision'}
        request={decisionTarget}
        onClose={() => setDecisionTarget(null)}
        onDecided={async (decision, note) => {
          if (!decisionTarget) return false;
          if (!await dispatch({
            type: 'DECIDE_BUDGET',
            requestId: decisionTarget.id,
            decision,
            note,
            actor,
          })) return false;
          toast(
            decision === 'approved' ? 'Request approved' : 'Request rejected',
            decision === 'approved' ? 'success' : 'warning',
            decisionTarget.kind === 'campaign' && decision === 'approved'
              ? 'The workflow moved to HR team assignment.'
              : `${decisionTarget.title} was ${decision}.`,
          );
          setDecisionTarget(null);
          return true;
        }}
      />
    </div>
  );
}

function SummaryRow({
  label,
  value,
  emphasis = false,
}: {
  label: string;
  value: string;
  emphasis?: boolean;
}) {
  return (
    <div className="flex items-center justify-between gap-3 py-1">
      <span className="text-xs text-muted">{label}</span>
      <span
        className={cn(
          'text-xs font-semibold',
          emphasis ? 'text-ink' : 'font-medium text-ink',
        )}
      >
        {value}
      </span>
    </div>
  );
}

type DecisionModalProps = {
  request: BudgetRequest | null;
  onClose: () => void;
  onDecided: (decision: 'approved' | 'rejected', note: string) => Promise<boolean>;
};

function DecisionModal({ request, onClose, onDecided }: DecisionModalProps) {
  const { state } = useBusinessHub();
  const [note, setNote] = useState('');
  const [error, setError] = useState('');

  if (!request) return null;

  const decide = async (decision: 'approved' | 'rejected') => {
    if (decision === 'rejected' && note.trim().length < 5) {
      setError('Add a short reason so the requesting team understands the rejection.');
      return;
    }
    setError('');
    if (await onDecided(decision, note.trim())) setNote('');
  };

  return (
    <Modal
      open={Boolean(request)}
      onClose={() => {
        setNote('');
        setError('');
        onClose();
      }}
      title={t('Decide {id}', { id: request.id })}
      description={request.title}
      size="md"
      footer={
        <>
          <Button
            variant="secondary"
            icon={X}
            onClick={() => decide('rejected')}
          >
            {t("Reject")}
          </Button>
          <Button variant="primary" icon={Check} onClick={() => decide('approved')}>
            {t("Approve")}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="flex items-center gap-3 rounded-lg border border-line bg-raised/60 p-3">
          <Avatar
            name={resolvePersonName(state, request.requestedById)}
            size="sm"
          />
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold text-ink">{formatCurrency(request.amount)}</p>
            <p className="text-2xs text-muted">
              {request.kind === 'campaign' ? t("Campaign budget") : t("Department expense")} ·{' '}
              {request.departmentId} {t("· submitted")} {formatDate(request.submittedAt)}
            </p>
          </div>
          <StatusBadge status={request.status} />
        </div>

        <Textarea
          label={t("Decision note")}
          rows={3}
          value={note}
          onChange={(event) => {
            setNote(event.target.value);
            setError('');
          }}
          placeholder={t("Optional for approval — required when rejecting.")}
          hint={t("The note appears in the workflow timeline and the requester's notification.")}
          error={error}
        />

        <p className="text-2xs leading-4 text-muted">
          {t("Approving a campaign budget moves the workflow to HR team assignment and notifies Marketing. Approving an expense records a pending transaction and updates department spend.")}
        </p>
      </div>
    </Modal>
  );
}

type ExpenseForm = {
  title: string;
  amount: string;
  departmentId: DepartmentId;
  category: string;
  projectId: string;
};

function ExpenseRequestModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { state, dispatch, actor, toast } = useBusinessHub();
  const [form, setForm] = useState<ExpenseForm>({
    title: '',
    amount: '2500',
    departmentId: 'operations',
    category: 'Software',
    projectId: '',
  });
  const [errors, setErrors] = useState<Partial<Record<keyof ExpenseForm, string>>>({});

  const update = <K extends keyof ExpenseForm>(key: K, value: ExpenseForm[K]) => {
    setForm((previous) => ({ ...previous, [key]: value }));
    setErrors((previous) => ({ ...previous, [key]: undefined }));
  };

  const handleSubmit = async () => {
    const next: Partial<Record<keyof ExpenseForm, string>> = {};
    const amount = Number(form.amount);
    if (form.title.trim().length < 4) next.title = 'Describe the expense (4+ characters).';
    if (!Number.isFinite(amount) || amount <= 0) next.amount = 'Enter an amount above zero.';
    setErrors(next);
    if (Object.keys(next).length > 0) return;

    if (!await dispatch({
      type: 'CREATE_EXPENSE_REQUEST',
      input: {
        title: form.title.trim(),
        departmentId: form.departmentId,
        amount,
        requestedById: actor.id,
        kind: 'expense',
        projectId: form.projectId || undefined,
        decisionNote: form.category ? `Category: ${form.category}` : undefined,
      },
      actor,
    })) return;
    toast(
      'Expense request submitted',
      'success',
      'Finance has been notified and the request is in the approval queue.',
    );
    setForm({
      title: '',
      amount: '2500',
      departmentId: 'operations',
      category: 'Software',
      projectId: '',
    });
    onClose();
  };

  const projectOptions = state.projects
    .filter((project) => project.departmentId === form.departmentId)
    .map((project) => ({ value: project.id, label: `${project.id} — ${project.name}` }));

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={t("Request an expense approval")}
      description={t("Expense requests route to Finance and, once approved, become pending transactions.")}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            {t("Cancel")}
          </Button>
          <Button variant="primary" icon={Plus} onClick={handleSubmit}>
            {t("Submit request")}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <Input
          label={t("Expense description")}
          required
          value={form.title}
          onChange={(event) => update('title', event.target.value)}
          placeholder={t("e.g. Localisation vendor retainer")}
          error={errors.title}
        />

        <div className="grid gap-4 sm:grid-cols-2">
          <Input
            label={t("Amount (USD)")}
            type="number"
            min={100}
            step={100}
            required
            value={form.amount}
            onChange={(event) => update('amount', event.target.value)}
            error={errors.amount}
          />
          <Input
            label={t("Category")}
            value={form.category}
            onChange={(event) => update('category', event.target.value)}
            placeholder={t("Software, Travel, Agency…")}
          />
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <Select
            label={t("Department")}
            value={form.departmentId}
            onChange={(event) => {
              update('departmentId', event.target.value as DepartmentId);
              update('projectId', '');
            }}
            options={DEPARTMENTS}
          />
          <Select
            label={t("Project (optional)")}
            value={form.projectId}
            onChange={(event) => update('projectId', event.target.value)}
            options={projectOptions}
            placeholder={t("No project")}
          />
        </div>

        <p className="rounded-md border border-line bg-raised/60 px-3 py-2 text-2xs leading-4 text-muted">
          {t("This request is saved in the shared workspace. Finance is notified in the app.")}
        </p>
      </div>
    </Modal>
  );
}
