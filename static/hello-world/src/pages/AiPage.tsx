import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Bot,
  CheckCircle2,
  ClipboardList,
  Database,
  ExternalLink,
  FileText,
  Gauge,
  Info,
  Loader2,
  Lock,
  RefreshCw,
  Send,
  ShieldCheck,
  Sparkles,
  TrendingUp,
  Users,
  Wallet,
  Workflow,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { useBusinessHub } from '../context/BusinessHubContext';
import {
  FOCUS_TABS,
  ROVO_MCP,
  SUGGESTED_PROMPTS,
  confirmTask,
  loadAnalysis,
  openRovo,
  prepareTask,
  rovoStatus,
} from '../services/assistant';
import type {
  AssistantAnalysis,
  AssistantFocus,
  AssistantRecommendation,
  CreatedTask,
  PreparedTask,
  RovoStatus,
  TaskPriority,
  TaskProposalInput,
} from '../services/assistant';
import { RepositoryError } from '../services/repository';
import type { Navigate } from '../hooks/useHashRoute';
import { formatCurrency, formatDate } from '../utils/format';
import { Badge } from '../components/ui/Badge';
import type { BadgeTone } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Card, CardBody, CardHeader } from '../components/ui/Card';
import { Input, Select, Textarea } from '../components/ui/Input';
import { Modal } from '../components/ui/Modal';
import { PageHeader } from '../components/ui/PageHeader';
import { StatCard } from '../components/ui/StatCard';
import { Tabs } from '../components/ui/Tabs';
import { intlLocale, t, tCount } from '../i18n';
import { useI18n } from '../i18n/I18nProvider';

/**
 * BusinessHub AI.
 *
 * This page does not generate text with a model. It shows two real things:
 *   1. A recorded analysis of the caller's own workspace, computed on the
 *      server from the same database rows the rest of the app uses.
 *   2. A supported launch point for the `BusinessHub AI` Rovo agent, which
 *      answers questions by calling the same server actions.
 *
 * The only write path is an explicit, two-step task creation: the page asks the
 * server to prepare a proposal, shows the exact preview and a one-time code,
 * and only then submits the code to create the task.
 */

/* -------------------------------------------------------------------------- *
 * Presentation helpers
 * -------------------------------------------------------------------------- */

const SEVERITY: Record<AssistantAnalysis['risks'][number]['severity'], { label: string; tone: BadgeTone }> = {
  critical: { label: 'Critical', tone: 'danger' },
  warning: { label: 'Warning', tone: 'warning' },
  info: { label: 'Info', tone: 'info' },
};

const PRIORITY_TONE: Record<AssistantRecommendation['priority'], BadgeTone> = {
  high: 'danger',
  medium: 'warning',
  low: 'neutral',
};

type KpiTone = 'brand' | 'success' | 'warning' | 'danger' | 'info' | 'purple';

type Kpi = {
  id: string;
  label: string;
  value: string;
  hint: string;
  icon: LucideIcon;
  tone: KpiTone;
};

/**
 * Build the headline numbers for the selected focus. Each card reads a value
 * from `facts`; a card is dropped (never zero-filled) when the caller's role
 * cannot see that section, so a restricted number is never shown as "0".
 */
function buildKpis(analysis: AssistantAnalysis): Kpi[] {
  const { facts, focus, risks, recommendations } = analysis;
  const money = (value: number) => formatCurrency(value, { currency: analysis.currency, compact: true });
  const cards: Array<Kpi | null> = [];

  if (focus === 'finance' && facts.finance) {
    const finance = facts.finance;
    cards.push(
      { id: 'budget', label: 'Approved budget', value: money(finance.totals.budget), hint: 'All departments', icon: Wallet, tone: 'brand' },
      { id: 'spent', label: 'Recorded spend', value: money(finance.totals.spent), hint: t('{percent}% of budget', { percent: finance.totals.budget > 0 ? Math.round((finance.totals.spent / finance.totals.budget) * 100) : 0 }), icon: TrendingUp, tone: 'info' },
      { id: 'remaining', label: 'Remaining', value: money(finance.totals.budget - finance.totals.spent), hint: t('{count} department(s) over', { count: finance.envelopes.filter((item) => item.overBudget).length }), icon: Gauge, tone: finance.envelopes.some((item) => item.overBudget) ? 'danger' : 'success' },
      { id: 'approvals', label: 'Awaiting approval', value: money(finance.totals.pendingApprovalValue), hint: t('{count} request(s)', { count: finance.approvals.pending }), icon: ClipboardList, tone: finance.approvals.pending > 0 ? 'warning' : 'success' },
    );
  } else if (focus === 'delivery') {
    cards.push(
      { id: 'open', label: 'Open tasks', value: String(facts.delivery.tasks.open), hint: t('{count} total', { count: facts.delivery.tasks.total }), icon: ClipboardList, tone: 'brand' },
      { id: 'overdue', label: 'Overdue', value: String(facts.delivery.tasks.overdue), hint: t('{count} due within 7 days', { count: facts.delivery.tasks.dueWithin7Days }), icon: AlertTriangle, tone: facts.delivery.tasks.overdue > 0 ? 'danger' : 'success' },
      { id: 'blocked', label: 'Blocked projects', value: String(facts.delivery.projects.blocked.length), hint: tCount(facts.delivery.projects.total, '{count} project', '{count} projects'), icon: Workflow, tone: facts.delivery.projects.blocked.length > 0 ? 'danger' : 'success' },
      { id: 'jira', label: 'Jira awaiting result', value: String(facts.delivery.tasks.jiraPending), hint: t('{count} linked', { count: facts.delivery.tasks.jiraLinked }), icon: ExternalLink, tone: facts.delivery.tasks.jiraPending > 0 ? 'warning' : 'success' },
    );
  } else if (focus === 'workload' && facts.people) {
    const people = facts.people;
    cards.push(
      { id: 'people', label: 'People', value: String(people.total), hint: 'Recorded employees', icon: Users, tone: 'brand' },
      { id: 'overloaded', label: 'Overloaded', value: String(people.overloaded.length), hint: '5 or more open tasks', icon: Gauge, tone: people.overloaded.length > 0 ? 'warning' : 'success' },
      { id: 'unassigned', label: 'Unassigned tasks', value: String(people.unassignedTasks), hint: 'No named owner', icon: ClipboardList, tone: people.unassignedTasks > 0 ? 'warning' : 'success' },
      people.leave
        ? { id: 'leave', label: 'Leave awaiting decision', value: String(people.leave.pending), hint: t('{count} open vacancies', { count: people.vacancies?.open ?? 0 }), icon: FileText, tone: people.leave.pending > 0 ? 'info' : 'success' }
        : null,
    );
  } else if (focus === 'marketing' && facts.marketing) {
    const marketing = facts.marketing;
    cards.push(
      { id: 'live', label: 'Live campaigns', value: String(marketing.liveCampaigns), hint: t('{count} measured', { count: marketing.campaigns.length }), icon: Sparkles, tone: 'brand' },
      { id: 'spend', label: 'Recorded spend', value: money(marketing.spend), hint: 'Measured campaigns', icon: Wallet, tone: 'info' },
      { id: 'revenue', label: 'Attributed revenue', value: money(marketing.revenue), hint: 'Recorded attribution', icon: TrendingUp, tone: 'success' },
      { id: 'exhausted', label: 'At 90%+ budget', value: String(marketing.campaigns.filter((item) => item.budgetUsedPct >= 90).length), hint: 'Check before more spend', icon: Gauge, tone: marketing.campaigns.some((item) => item.budgetUsedPct >= 90) ? 'warning' : 'success' },
    );
  } else if (focus === 'sales' && facts.sales) {
    const sales = facts.sales;
    cards.push(
      { id: 'pipeline', label: 'Open pipeline', value: money(sales.pipeline), hint: tCount(sales.openDeals, '{count} open deal', '{count} open deals'), icon: TrendingUp, tone: 'brand' },
      { id: 'weighted', label: 'Weighted forecast', value: money(sales.weightedPipeline), hint: 'Probability applied', icon: Gauge, tone: 'info' },
      { id: 'overdue', label: 'Past close date', value: String(sales.overdueDeals), hint: 'Open deals to review', icon: AlertTriangle, tone: sales.overdueDeals > 0 ? 'warning' : 'success' },
      { id: 'at-risk', label: 'Customers at risk', value: String(sales.customers.byHealth['at-risk'] ?? 0), hint: t('{count} accounts', { count: sales.customers.total }), icon: Users, tone: (sales.customers.byHealth['at-risk'] ?? 0) > 0 ? 'warning' : 'success' },
    );
  } else if (focus === 'workflows' && facts.workflows) {
    const workflows = facts.workflows;
    cards.push(
      { id: 'active', label: 'Active workflows', value: String(workflows.active), hint: t('{count} recorded', { count: workflows.total }), icon: Workflow, tone: 'brand' },
      { id: 'stalled', label: 'Stalled 14+ days', value: String(workflows.stalled), hint: 'No recorded stage change', icon: AlertTriangle, tone: workflows.stalled > 0 ? 'warning' : 'success' },
      { id: 'hr', label: 'Awaiting staffing', value: String(workflows.byStatus['hr-assignment'] ?? 0), hint: 'HR assignment stage', icon: Users, tone: (workflows.byStatus['hr-assignment'] ?? 0) > 0 ? 'info' : 'success' },
      { id: 'mismatch', label: 'Record mismatches', value: String(workflows.inconsistencies.length), hint: 'Campaign, workflow, project', icon: Database, tone: workflows.inconsistencies.length > 0 ? 'warning' : 'success' },
    );
  }

  // Overview and executive (and any focus whose section is restricted) fall
  // back to organisation-level counts that every member can read.
  if (cards.filter(Boolean).length === 0) {
    cards.push(
      { id: 'people', label: 'People', value: String(facts.organisation.employees), hint: t('{count} departments', { count: facts.organisation.departments.length }), icon: Users, tone: 'brand' },
      { id: 'tasks', label: 'Open tasks', value: String(facts.delivery.tasks.open), hint: tCount(facts.organisation.records.projects, '{count} project', '{count} projects'), icon: ClipboardList, tone: 'info' },
      { id: 'overdue', label: 'Overdue', value: String(facts.delivery.tasks.overdue), hint: t('{count} unassigned', { count: facts.delivery.tasks.unassigned }), icon: AlertTriangle, tone: facts.delivery.tasks.overdue > 0 ? 'warning' : 'success' },
      { id: 'risks', label: 'Open risks', value: String(risks.length), hint: t('{count} recommendation(s)', { count: recommendations.length }), icon: ShieldCheck, tone: risks.some((risk) => risk.severity === 'critical') ? 'danger' : 'success' },
    );
  }

  return cards.filter((card): card is Kpi => card !== null).slice(0, 4);
}

/* -------------------------------------------------------------------------- *
 * Page
 * -------------------------------------------------------------------------- */

type AiPageProps = { navigate: Navigate };

type ProposalForm = {
  title: string;
  projectId: string;
  dueDate: string;
  priority: TaskPriority;
  details: string;
  assigneeId: string;
  createJiraIssue: boolean;
};

const EMPTY_FORM: ProposalForm = {
  title: '',
  projectId: '',
  dueDate: '',
  priority: 'medium',
  details: '',
  assigneeId: '',
  createJiraIssue: false,
};

export function AiPage({ navigate }: AiPageProps) {
  const { state, role, toast, refreshWorkspace } = useBusinessHub();
  const { locale } = useI18n();

  // Analysis state
  const [focus, setFocus] = useState<AssistantFocus>('overview');
  const [analysis, setAnalysis] = useState<AssistantAnalysis | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const analysisRequest = useRef(0);

  // Rovo integration state
  const [rovo, setRovo] = useState<RovoStatus | 'checking'>('checking');
  const [rovoError, setRovoError] = useState('');
  const [prompt, setPrompt] = useState('');
  const [opening, setOpening] = useState(false);

  // Task proposal state
  const [proposalOpen, setProposalOpen] = useState(false);
  const [stage, setStage] = useState<'form' | 'preview' | 'done'>('form');
  const [form, setForm] = useState<ProposalForm>(EMPTY_FORM);
  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [prepared, setPrepared] = useState<PreparedTask | null>(null);
  const [code, setCode] = useState('');
  const [created, setCreated] = useState<CreatedTask | null>(null);

  const canCreateTask = role === 'admin' || role === 'operations';
  const today = new Date().toISOString().slice(0, 10);

  const reload = useCallback(
    async (nextFocus: AssistantFocus) => {
      const request = ++analysisRequest.current;
      setLoading(true);
      setLoadError('');
      try {
        const next = await loadAnalysis(nextFocus);
        if (request === analysisRequest.current) setAnalysis(next);
      } catch (error) {
        if (request !== analysisRequest.current) return;
        setAnalysis(null);
        setLoadError(
          error instanceof RepositoryError
            ? error.message
            : 'The analysis could not be loaded. Check the connection and try again.',
        );
      } finally {
        if (request === analysisRequest.current) setLoading(false);
      }
    },
    [],
  );

  useEffect(() => {
    void reload(focus);
    return () => { analysisRequest.current++; };
  }, [focus, locale, reload]);

  // Rovo availability is a runtime property of the site, not a build flag.
  useEffect(() => {
    let cancelled = false;
    void rovoStatus().then((status) => {
      if (!cancelled) setRovo(status);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const kpis = analysis ? buildKpis(analysis) : [];
  const focusLabel = FOCUS_TABS.find((tab) => tab.id === focus)?.label ?? 'Overview';

  const projects = state.projects;
  const activeEmployees = state.employees.filter((employee) => employee.status === 'active');
  const selectedProject = projects.find((project) => project.id === form.projectId);

  /* ---------------------------------------------------------------- Rovo */

  const askRovo = async (text?: string) => {
    if (rovo !== 'enabled') return;
    setOpening(true);
    setRovoError('');
    try {
      await openRovo(text);
      return true;
    } catch {
      setRovoError('Rovo chat could not be opened from this view. Open BusinessHub from Jira and try again.');
    } finally {
      setOpening(false);
    }
  };

  const sendPrompt = async () => {
    const text = prompt.trim();
    if (!text) return;
    if (await askRovo(text)) setPrompt((current) => current.trim() === text ? '' : current);
  };

  /* ------------------------------------------------------------ Proposals */

  const openProposal = (recommendation?: AssistantRecommendation) => {
    const project = projects[0];
    setForm({
      ...EMPTY_FORM,
      title: recommendation ? recommendation.action.slice(0, 250) : '',
      projectId: project?.id ?? '',
      details: recommendation ? `Recommended action: ${recommendation.rationale}` : '',
      createJiraIssue: false,
    });
    setStage('form');
    setPrepared(null);
    setCreated(null);
    setCode('');
    setFormError('');
    setProposalOpen(true);
  };

  const closeProposal = () => {
    setProposalOpen(false);
    setStage('form');
    setPrepared(null);
    setCreated(null);
    setCode('');
    setFormError('');
  };

  const submitProposal = async () => {
    setFormError('');
    if (form.title.trim().length < 3) {
      setFormError('Give the task a title of at least 3 characters.');
      return;
    }
    if (!selectedProject) {
      setFormError('Choose the BusinessHub project that owns this task.');
      return;
    }

    const assignee = activeEmployees.find((employee) => employee.id === form.assigneeId);
    const input: TaskProposalInput = {
      title: form.title.trim(),
      // The server resolves a key or an exact name and rejects anything else.
      project: selectedProject.key,
      priority: form.priority,
      createJiraIssue: form.createJiraIssue && Boolean(selectedProject.jiraConnected),
      ...(form.dueDate ? { dueDate: form.dueDate } : {}),
      ...(form.details.trim() ? { details: form.details.trim() } : {}),
      ...(assignee ? { assignee: assignee.name } : {}),
    };

    setSubmitting(true);
    try {
      setPrepared(await prepareTask(input));
      setStage('preview');
    } catch (error) {
      setFormError(
        error instanceof RepositoryError ? error.message : 'The proposal could not be prepared.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  const submitConfirmation = async () => {
    if (!prepared) return;
    setFormError('');
    setSubmitting(true);
    try {
      const result = await confirmTask(prepared.confirmationToken, code.trim());
      setCreated(result);
      setStage('done');
      toast('Task created', 'success', t('Task {key} created.', { key: result.task.key }));
    } catch (error) {
      setFormError(
        error instanceof RepositoryError ? error.message : 'The task could not be created.',
      );
      return;
    } finally {
      setSubmitting(false);
    }
    // Creation already succeeded, so a failed refresh must not be reported as a
    // failed task. The next navigation or manual refresh will reconcile state.
    try {
      await refreshWorkspace();
    } catch {
      toast('Task created; refresh to see the latest workspace', 'info');
    }
    void reload(focus);
  };

  const codeMatches = Boolean(prepared) && code.trim().toUpperCase() === prepared?.confirmationCode;

  /* ---------------------------------------------------------------- View */

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={t("Intelligence")}
        title={t("BusinessHub AI")}
        description={t("A Rovo agent grounded in the BusinessHub database. Recorded figures are quoted exactly; suggestions are labelled.")}
        actions={
          <>
            <Button icon={RefreshCw} onClick={() => void reload(focus)} loading={loading}>
              {t("Refresh")}
            </Button>
            <Button
              variant="primary"
              icon={ExternalLink}
              onClick={() => void askRovo(prompt || undefined)}
              disabled={rovo !== 'enabled'}
              loading={opening}
            >
              {t("Open in Rovo")}
            </Button>
          </>
        }
      />

      <RovoBanner status={rovo} error={rovoError} onOpen={() => void askRovo()} />

      {/*
        `items-start` is important here. Without it the CSS grid default
        (`align-items: stretch`) makes the recorded-analysis card grow to the
        height of the much taller Rovo column, leaving a large empty area under
        the final Recommendations list. Each column should own its own height.
      */}
      <div className="grid grid-cols-1 items-start gap-4 xl:grid-cols-[minmax(0,1fr)_360px]">
        {/* ------------------------------------------------ Recorded analysis */}
        <Card className="overflow-hidden">
          <CardHeader
            title={t("Recorded analysis")}
            description={
              analysis
                ? `Read at revision ${analysis.revision} for the ${analysis.role} role, as of ${formatDate(analysis.asOfDate)}.`
                : 'Reading the workspace…'
            }
            icon={Database}
            action={
              <>
                <Badge tone="purple">{focusLabel}</Badge>
                {loading ? <Loader2 size={14} className="animate-spin text-muted" aria-label={t("Loading")} /> : null}
              </>
            }
          />

          <Tabs
            items={FOCUS_TABS.map((tab) => ({ id: tab.id, label: tab.label }))}
            value={focus}
            onChange={(id) => setFocus(id as AssistantFocus)}
            ariaLabel="Analysis focus"
          />

          <CardBody className="space-y-5">
            {loadError ? (
              <div className="rounded-lg border border-danger/25 bg-danger-soft/60 p-4">
                <div className="flex gap-3">
                  <AlertTriangle size={16} className="mt-0.5 shrink-0 text-danger" aria-hidden="true" />
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-ink">{t("Analysis unavailable")}</p>
                     <p className="mt-0.5 text-xs leading-5 text-muted">{t(loadError)}</p>
                    <Button size="sm" className="mt-2" icon={RefreshCw} onClick={() => void reload(focus)}>
                      {t("Try again")}
                    </Button>
                  </div>
                </div>
              </div>
            ) : null}

            {!analysis && loading ? <AnalysisSkeleton /> : null}

            {analysis ? (
              <>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
                  {kpis.map((kpi) => (
                    <StatCard
                      key={kpi.id}
                      label={kpi.label}
                      value={kpi.value}
                      hint={kpi.hint}
                      icon={kpi.icon}
                      tone={kpi.tone}
                    />
                  ))}
                </div>

                {focus === 'workflows' && analysis.facts.workflows?.bottlenecks?.length ? (
                  <WorkflowBottlenecks items={analysis.facts.workflows.bottlenecks} />
                ) : null}

                {analysis.sections ? (
                  <ReportSections sections={analysis.sections} summary={analysis.summary} />
                ) : null}

                {analysis.nextActions?.length ? (
                  <NextActions
                    actions={analysis.nextActions}
                    canCreateTask={canCreateTask}
                    onPrepare={openProposal}
                  />
                ) : null}

                <section aria-labelledby="risk-heading" className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <h3 id="risk-heading" className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-muted">
                      <AlertTriangle size={13} aria-hidden="true" />
                      {t("Detected risks")}
                    </h3>
                    <span className="text-2xs text-muted">{analysis.risks.length} {t("recorded")}</span>
                  </div>
                  {analysis.risks.length === 0 ? (
                    <p className="rounded-md border border-line bg-raised/40 px-3 py-2.5 text-xs text-muted">
                      {t("No risk rule fired for the records this role can read.")}
                    </p>
                  ) : (
                    <ul className="space-y-2">
                      {analysis.risks.map((risk) => (
                        <li key={risk.id} className="rounded-md border border-line bg-raised/40 px-3 py-2.5">
                          <div className="flex flex-wrap items-start justify-between gap-2">
                            <p className="min-w-0 text-xs font-semibold text-ink">{risk.title}</p>
                            <Badge tone={SEVERITY[risk.severity].tone} dot>
                              {SEVERITY[risk.severity].label}
                            </Badge>
                          </div>
                          <p className="mt-1 break-words text-xs leading-5 text-muted">{risk.detail}</p>
                          <p className="mt-1 text-2xs text-muted">{t("Source:")} {risk.source}</p>
                        </li>
                      ))}
                    </ul>
                  )}
                </section>

                <section aria-labelledby="recommendation-heading" className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <h3 id="recommendation-heading" className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-muted">
                      <Sparkles size={13} aria-hidden="true" />
                      {t("Recommendations")}
                    </h3>
                    <span className="text-2xs text-muted">{t("Rule-based, not model output")}</span>
                  </div>
                  {analysis.recommendations.length === 0 ? (
                    <p className="rounded-md border border-line bg-raised/40 px-3 py-2.5 text-xs text-muted">
                      {t("No recommendation rule fired. The assistant will say so instead of inventing work.")}
                    </p>
                  ) : (
                    <ul className="space-y-2">
                      {analysis.recommendations.map((recommendation) => (
                        <li key={recommendation.id} className="rounded-md border border-line px-3 py-2.5">
                          <div className="flex flex-wrap items-start justify-between gap-2">
                            <p className="min-w-0 text-xs font-medium text-ink">{recommendation.action}</p>
                            <Badge tone={PRIORITY_TONE[recommendation.priority]}>
                              {t('{level} priority', { level: t(recommendation.priority) })}
                            </Badge>
                          </div>
                          <p className="mt-1 break-words text-xs leading-5 text-muted">
                            {recommendation.rationale}
                          </p>
                          <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                            <span className="text-2xs text-muted">{t("Suggested owner:")} {t(recommendation.owner)}</span>
                            {canCreateTask ? (
                              <Button size="xs" variant="outline" icon={ClipboardList}
                                onClick={() => openProposal(recommendation)}>
                                {t("Create task")}
                              </Button>
                            ) : null}
                          </div>
                        </li>
                      ))}
                    </ul>
                  )}
                </section>

                {analysis.restricted.length > 0 ? (
                  <div className="rounded-md border border-line bg-raised/40 p-3">
                    <p className="flex items-center gap-1.5 text-2xs font-semibold uppercase tracking-wide text-muted">
                      <Lock size={12} aria-hidden="true" />
                      {t('Not available to the {role} role', { role: t(analysis.role) })}
                    </p>
                    <ul className="mt-1.5 space-y-1">
                      {analysis.restricted.map((item) => (
                        <li key={item} className="text-2xs leading-4 text-muted">• {item}</li>
                      ))}
                    </ul>
                  </div>
                ) : null}

                <p className="border-t border-line pt-3 text-2xs leading-4 text-muted">
                  {t("Generated")} {formatDate(analysis.generatedAt)} {t("from BusinessHub storage. Money is shown in")} {analysis.currency}. {analysis.notes[0]}
                </p>
              </>
            ) : null}
          </CardBody>
        </Card>

        {/* --------------------------------------------------------- Rovo panel */}
        <div className="space-y-4">
          <Card>
            <CardHeader
              title={t("Ask BusinessHub AI")}
              description={t("Rovo answers with the same server-side facts shown here.")}
              icon={Bot}
              action={
                <Badge tone={rovo === 'enabled' ? 'success' : rovo === 'checking' ? 'neutral' : 'warning'} dot>
                  {t(rovo === 'enabled' ? 'Rovo enabled' : rovo === 'checking' ? 'Checking' : 'Rovo unavailable')}
                </Badge>
              }
            />
            <CardBody className="space-y-3">
              <Textarea
                label={t("Your question")}
                rows={3}
                value={prompt}
                maxLength={500}
                onChange={(event) => setPrompt(event.currentTarget.value)}
                placeholder={t("Which budgets are at risk, and what should Finance do next?")}
                disabled={rovo !== 'enabled'}
                hint={
                  rovo === 'enabled'
                    ? 'Opens Rovo chat on the BusinessHub AI agent with this question.'
                    : 'Rovo chat must be available before a question can be sent.'
                }
              />
              <Button
                variant="primary"
                icon={Send}
                fullWidth
                onClick={() => void sendPrompt()}
                disabled={rovo !== 'enabled' || !prompt.trim()}
                loading={opening}
              >
                {t("Ask in Rovo")}
              </Button>

              <div className="border-t border-line pt-3">
                <p className="mb-1.5 text-2xs font-semibold uppercase tracking-wide text-muted">
                  {t("Suggested questions")}
                </p>
                <div className="space-y-1.5">
                  {SUGGESTED_PROMPTS.map((item) => (
                    <button
                      key={item.label}
                      type="button"
                      onClick={() => {
                        // Focus the local analysis immediately, then hand the
                        // same question to Rovo when it is available.
                        setFocus(item.focus);
                         if (rovo === 'enabled') void askRovo(t(item.prompt));
                      }}
                      className="w-full rounded-md border border-line bg-surface px-3 py-2 text-left text-xs font-medium text-ink transition-colors hover:border-brand/25 hover:bg-raised focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/40"
                    >
                       {t(item.label)}
                      <span className="mt-0.5 block truncate text-2xs font-normal text-muted">
                         {t(item.prompt)}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            </CardBody>
          </Card>

          <Card>
            <CardHeader title={t("How this stays grounded")} icon={ShieldCheck} />
            <CardBody className="space-y-2 text-2xs leading-4 text-muted">
              <p className="flex gap-1.5">
                <Database size={12} className="mt-0.5 shrink-0" aria-hidden="true" />
                {t("Every figure is read from the BusinessHub database through your own role projection. The agent is instructed to quote those values exactly and to say when data is not available.")}
              </p>
              <p className="flex gap-1.5">
                <Sparkles size={12} className="mt-0.5 shrink-0" aria-hidden="true" />
                {t("Recommendations come from deterministic rules. Anything the model adds is labelled “AI recommendation”, so recorded facts and advice never blur.")}
              </p>
              <p className="flex gap-1.5">
                <Lock size={12} className="mt-0.5 shrink-0" aria-hidden="true" />
                {t("The assistant cannot approve budgets, change financial records, delete records or change roles. Creating a task needs the confirmation code and is audited as AI_CREATE_TASK.")}
              </p>
            </CardBody>
          </Card>

          <Card>
            <CardHeader
              title={t("External AI tools")}
              description={t("Read-only MCP tools for Rovo Studio and other MCP clients.")}
              icon={Bot}
            />
            <CardBody className="space-y-2 text-2xs leading-4 text-muted">
              <p>
                {ROVO_MCP.serverName} {t("exposes")} {ROVO_MCP.tools.length} {t("read-only analysis and simulation tools. No write or confirmation tool is exposed, so an external client can never create a task.")}
              </p>
              <p className="break-all rounded-md border border-line bg-raised/40 px-2 py-1.5 font-mono text-2xs text-ink">
                {ROVO_MCP.endpoint}
              </p>
              <p>
                {t("A site administrator must enable external access under Apps → Sites → Connected apps before a third-party client can connect.")}
              </p>
            </CardBody>
          </Card>
        </div>
      </div>

      <Modal
        open={proposalOpen}
        onClose={closeProposal}
        title={stage === 'done' ? 'Task created' : stage === 'preview' ? 'Confirm the task' : 'Propose a delivery task'}
        description={
          stage === 'done'
            ? 'The workspace has been updated and the change is in the audit trail.'
            : stage === 'preview'
              ? 'Nothing has been created yet. Check the preview, then type the code.'
              : 'BusinessHub AI prepares the task; you confirm it. No record is written until the code is entered.'
        }
        size="lg"
        footer={
          stage === 'form' ? (
            <>
              <Button onClick={closeProposal} disabled={submitting}>{t("Cancel")}</Button>
              <Button variant="primary" icon={ClipboardList} onClick={() => void submitProposal()} loading={submitting}>
                {t("Prepare preview")}
              </Button>
            </>
          ) : stage === 'preview' ? (
            <>
              <Button onClick={() => setStage('form')} disabled={submitting}>{t("Back")}</Button>
              <Button
                variant="primary"
                icon={CheckCircle2}
                onClick={() => void submitConfirmation()}
                loading={submitting}
                disabled={!codeMatches}
              >
                {t("Create task")}
              </Button>
            </>
          ) : (
            <>
              <Button onClick={closeProposal}>{t("Close")}</Button>
              <Button variant="primary" icon={ExternalLink} onClick={() => { closeProposal(); navigate('operations'); }}>
                {t("Open Operations")}
              </Button>
            </>
          )
        }
      >
        {stage === 'form' ? (
          <div className="space-y-4">
            <Input
              label={t("Task title")}
              required
              value={form.title}
              maxLength={250}
              onChange={(event) => setForm({ ...form, title: event.currentTarget.value })}
              placeholder={t("Escalate the late compliance review")}
            />
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Select
                label={t("Project")}
                required
                value={form.projectId}
                placeholder={t("Choose a project")}
                options={projects.map((project) => ({
                  value: project.id,
                  label: `${project.key} · ${project.name}`,
                }))}
                onChange={(event) => setForm({ ...form, projectId: event.currentTarget.value, createJiraIssue: false })}
              />
              <Select
                label={t("Priority")}
                value={form.priority}
                options={[
                  { value: 'low', label: 'Low' },
                  { value: 'medium', label: 'Medium' },
                  { value: 'high', label: 'High' },
                  { value: 'urgent', label: 'Urgent' },
                ]}
                onChange={(event) => setForm({ ...form, priority: event.currentTarget.value as TaskPriority })}
              />
              <Input
                label={t("Due date")}
                type="date"
                min={today}
                value={form.dueDate}
                onChange={(event) => setForm({ ...form, dueDate: event.currentTarget.value })}
                hint={t("Leave blank to use 14 days from today.")}
              />
              <Select
                label={t("Assignee")}
                value={form.assigneeId}
                placeholder={t("Unassigned")}
                options={activeEmployees.map((employee) => ({
                  value: employee.id,
                  label: `${employee.name} · ${employee.departmentId}`,
                }))}
                onChange={(event) => setForm({ ...form, assigneeId: event.currentTarget.value })}
              />
            </div>
            <Textarea
              label={t("Details")}
              rows={3}
              value={form.details}
              maxLength={2000}
              onChange={(event) => setForm({ ...form, details: event.currentTarget.value })}
              placeholder={t("Why this task exists and what done looks like.")}
            />
            {selectedProject?.jiraConnected ? (
              <label className="flex items-start gap-2 rounded-md border border-line bg-raised/40 px-3 py-2.5 text-xs text-ink">
                <input
                  type="checkbox"
                  className="mt-0.5"
                  checked={form.createJiraIssue}
                  onChange={(event) => setForm({ ...form, createJiraIssue: event.currentTarget.checked })}
                />
                <span>
                  {t("Also create the matching Jira issue")}
                  <span className="mt-0.5 block text-2xs text-muted">
                    {t("Uses your own Jira permissions and the connection configured for")} {selectedProject.key}.
                  </span>
                </span>
              </label>
            ) : (
              <p className="text-2xs text-muted">
                {selectedProject
                  ? `${selectedProject.key} is not connected to a Jira project, so only the BusinessHub task will be created.`
                  : 'Choose a project to see whether it can create a Jira issue.'}
              </p>
            )}
            {formError ? (
               <p role="alert" className="text-xs text-danger">{t(formError)}</p>
            ) : null}
          </div>
        ) : null}

        {stage === 'preview' && prepared ? (
          <div className="space-y-4">
            <dl className="space-y-2 rounded-md border border-line bg-raised/40 p-3 text-xs">
              <PreviewRow label={t("Title")} value={prepared.preview.title} />
              <PreviewRow
                label={t("Project")}
                value={`${prepared.preview.project.key} · ${prepared.preview.project.name}`}
              />
              <PreviewRow label={t("Priority")} value={t(prepared.preview.priority)} />
              <PreviewRow
                label={t("Due date")}
                 value={prepared.preview.dueDateDefaulted
                   ? t('{date} (default)', { date: formatDate(prepared.preview.dueDate) })
                   : formatDate(prepared.preview.dueDate)}
              />
              <PreviewRow label={t("Assignee")} value={prepared.preview.assignee?.name ?? t('Unassigned')} />
              {prepared.preview.details ? <PreviewRow label={t("Details")} value={prepared.preview.details} /> : null}
              <PreviewRow
                label={t("Jira issue")}
                value={
                  prepared.preview.createJiraIssue
                    ? 'Will be created with the task'
                    : prepared.preview.jiraProjectConnected
                      ? 'Not requested'
                      : 'Project not connected'
                }
              />
            </dl>

            <div className="rounded-md border border-brand/25 bg-brand-soft/50 p-3">
              <p className="text-2xs font-semibold uppercase tracking-wide text-muted">{t("Confirmation code")}</p>
              <p className="mt-1 font-mono text-lg font-semibold tracking-[0.2em] text-ink">
                {prepared.confirmationCode}
              </p>
              <p className="mt-1 text-2xs leading-4 text-muted">
                {t('Type the code to confirm. It expires at {time} and only works for your account. The task fields are stored on the server, so they cannot change between this preview and creation.', {
                  time: new Date(prepared.expiresAt).toLocaleTimeString(intlLocale(), { hour: 'numeric', minute: '2-digit' }),
                })}
              </p>
            </div>

            <Input
              label={t("Type the confirmation code")}
              value={code}
              maxLength={6}
              autoComplete="off"
              spellCheck={false}
              onChange={(event) => setCode(event.currentTarget.value.toUpperCase())}
              placeholder={t("6 characters")}
            />

             {formError ? <p role="alert" className="text-xs text-danger">{t(formError)}</p> : null}
          </div>
        ) : null}

        {stage === 'done' && created ? (
          <div className="space-y-3">
            <div className="flex gap-3 rounded-md border border-success/25 bg-success-soft/50 p-3">
              <CheckCircle2 size={18} className="mt-0.5 shrink-0 text-success" aria-hidden="true" />
              <div className="min-w-0">
                <p className="text-xs font-semibold text-ink">{t('Task {key} created.', { key: created.task.key })}</p>
                <p className="mt-0.5 text-2xs text-muted">
                   {created.task.key} {t("· due")} {formatDate(created.task.dueDate)} {t("· priority")} {t(created.task.priority)}
                   {created.jira.key ? ` · Jira: ${created.jira.key}` : ''}
                </p>
              </div>
            </div>
            <p className="text-2xs leading-4 text-muted">
              {t("Recorded in the audit trail as")} {created.auditOperation}{t(". The assistant cannot approve budgets, change financial records or delete anything.")}
            </p>
            {created.jira.attempted && created.jira.ok === false ? (
              <p className="text-2xs leading-4 text-warning">
                {t("Jira did not confirm the issue. Use “Find created issue” on the Operations task board to reconcile it; the BusinessHub task is already saved.")}
              </p>
            ) : null}
          </div>
        ) : null}
      </Modal>
    </div>
  );
}

/* -------------------------------------------------------------------------- *
 * Small presentational pieces
 * -------------------------------------------------------------------------- */

function RovoBanner({
  status,
  error,
  onOpen,
}: {
  status: RovoStatus | 'checking';
  error: string;
  onOpen: () => void;
}) {
  if (status === 'checking') {
    return (
      <div className="flex items-center gap-2 rounded-lg border border-line bg-surface px-4 py-3 text-xs text-muted">
        <Loader2 size={14} className="animate-spin" aria-hidden="true" />
        {t("Checking whether Rovo is available on this site…")}
      </div>
    );
  }

  if (status === 'enabled') {
    return (
      <div className="rounded-lg border border-success/25 bg-success-soft/50 p-4">
        <div className="flex flex-wrap items-start gap-3">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-success/15 text-success">
            <CheckCircle2 size={16} aria-hidden="true" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-xs font-semibold text-ink">{t("Rovo is enabled — open BusinessHub AI to verify access")}</p>
            <p className="mt-0.5 text-xs leading-5 text-muted">
              {t("Ask questions in Rovo chat. The agent calls the same permission-checked actions that produced the analysis on this page, so it quotes the database rather than guessing.")}
            </p>
          </div>
          <Button size="sm" variant="outline" icon={ExternalLink} onClick={onOpen}>
            {t("Open Rovo")}
          </Button>
        </div>
         {error ? <p className="mt-2 text-xs text-danger">{t(error)}</p> : null}
      </div>
    );
  }

  const unavailable = status === 'unavailable';
  return (
    <div className="rounded-lg border border-warning/25 bg-warning-soft/60 p-4">
      <div className="flex gap-3">
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-warning/15 text-warning">
          <Info size={16} aria-hidden="true" />
        </span>
        <div className="min-w-0">
          <p className="text-xs font-semibold text-ink">
            {unavailable ? t("Rovo chat cannot open from this view") : t("Rovo is not activated on this site")}
          </p>
          <p className="mt-0.5 text-xs leading-5 text-muted">
            {unavailable
              ? t("Rovo chat is only available inside supported Jira and Confluence views. Open BusinessHub from Jira to chat with the agent; the recorded analysis below is fully available here.")
              : t("A site administrator can enable Rovo in Atlassian Administration. The agent and its actions are already deployed, and the analysis below shows exactly the facts it will read.")}
          </p>
        </div>
      </div>
    </div>
  );
}

function WorkflowBottlenecks({
  items,
}: {
  items: NonNullable<AssistantAnalysis['facts']['workflows']>['bottlenecks'];
}) {
  // Bars are relative to the slowest stage, not to a target or SLA. They show
  // where recorded work is waiting; they do not claim a deadline was missed.
  const slowest = Math.max(...items.map((item) => item.averageDaysInStage), 1);
  return (
    <section aria-labelledby="bottleneck-heading" className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <h3 id="bottleneck-heading" className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-muted">
          <Workflow size={13} aria-hidden="true" />
          {t("Stage bottlenecks")}
        </h3>
        <span className="text-2xs text-muted">{t("Average days in current stage")}</span>
      </div>
      <ul className="space-y-2">
        {items.map((item) => (
          <li key={item.stage} className="rounded-md border border-line bg-raised/40 px-3 py-2">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <p className="text-xs font-medium text-ink">{item.stageLabel}</p>
              <span className="text-2xs text-muted">
                {item.active} {t("active · avg")} {item.averageDaysInStage}{t("d · longest")} {item.longestDaysInStage}{t("d")}
              </span>
            </div>
            <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-line/60" aria-hidden="true">
              <div
                className="h-full rounded-full bg-brand/70"
                style={{ width: `${Math.max(4, Math.round((item.averageDaysInStage / slowest) * 100))}%` }}
              />
            </div>
            <p className="mt-1 truncate text-2xs text-muted">{item.workflows.join(', ')}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}

function NextActions({
  actions,
  canCreateTask,
  onPrepare,
}: {
  actions: NonNullable<AssistantAnalysis['nextActions']>;
  canCreateTask: boolean;
  onPrepare: (recommendation: AssistantRecommendation) => void;
}) {
  return (
    <section aria-labelledby="next-actions-heading" className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <h3 id="next-actions-heading" className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-muted">
          <Sparkles size={13} aria-hidden="true" />
          {t("Next actions")}
        </h3>
        <span className="text-2xs text-muted">{t("Server-ranked top three")}</span>
      </div>
      <ol className="space-y-2">
        {actions.map((item) => (
          <li key={item.id} className="flex gap-3 rounded-md border border-brand/20 bg-brand-soft/30 px-3 py-2.5">
            <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-brand/15 text-2xs font-semibold text-brand">
              {item.rank}
            </span>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <p className="min-w-0 text-xs font-medium text-ink">{item.action}</p>
                <Badge tone={PRIORITY_TONE[item.priority]}>{item.priority}</Badge>
              </div>
              <p className="mt-1 break-words text-2xs leading-4 text-muted">{item.rationale}</p>
              <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2">
                <span className="text-2xs text-muted">{t("Suggested owner:")} {t(item.owner)}</span>
                {canCreateTask ? (
                  <Button size="xs" variant="outline" icon={ClipboardList} onClick={() => onPrepare(item)}>
                    {t("Create task")}
                  </Button>
                ) : null}
              </div>
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}

function ReportSections({
  sections,
  summary,
}: {
  sections: NonNullable<AssistantAnalysis['sections']>;
  summary: AssistantAnalysis['summary'];
}) {
  return (
    <section aria-labelledby="report-heading" className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <h3 id="report-heading" className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-muted">
          <FileText size={13} aria-hidden="true" />
          {t("Executive report")}
        </h3>
        {summary ? (
          <span className="text-2xs text-muted">
            {summary.criticalRisks} {t("critical ·")} {summary.risks} {t("risks ·")} {summary.recommendations} {t("recommendations")}
          </span>
        ) : null}
      </div>
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        {sections.map((section) => (
          <div key={section.id} className="rounded-md border border-line p-3">
            <p className="text-xs font-semibold text-ink">{section.title}</p>
            <ul className="mt-1.5 space-y-1">
              {section.facts.map((fact) => (
                <li key={fact} className="text-2xs leading-4 text-muted">• {fact}</li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </section>
  );
}

function PreviewRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex flex-wrap gap-x-2">
      <dt className="w-24 shrink-0 text-muted">{label}</dt>
      <dd className="min-w-0 flex-1 break-words font-medium text-ink">{value}</dd>
    </div>
  );
}

function AnalysisSkeleton() {
  return (
    <div className="space-y-4" aria-hidden="true">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {[0, 1, 2, 3].map((item) => (
          <div key={item} className="h-24 animate-pulse rounded-lg border border-line bg-raised/60" />
        ))}
      </div>
      <div className="space-y-2">
        {[0, 1, 2].map((item) => (
          <div key={item} className="h-16 animate-pulse rounded-md border border-line bg-raised/40" />
        ))}
      </div>
    </div>
  );
}
