import React, { useEffect, useRef, useState } from 'react';
import {
  Button, ButtonGroup, CodeBlock, DatePicker, DynamicTable, Heading, Label,
  Lozenge, SectionMessage, Select, Spinner, Stack, Text, Textfield,
  Modal, ModalHeader, ModalTitle, ModalBody, ModalFooter, ModalTransition,
} from '@forge/react';
import { invoke, rovo, router } from '@forge/bridge';
import { consoleDate, consoleTranslator } from '../console/i18n.js';

/** Native UI Kit workspace. Business facts never come from local demo data.
 * Rovo owns conversational continuity; this view presents deterministic
 * evidence, scenarios and individually reviewed action proposals.
 */
async function call(name, payload = {}) {
  const response = await invoke(name, payload);
  if (!response || typeof response !== 'object' || !('ok' in response)) throw new Error('Unexpected server response.');
  if (response.ok !== true || !('data' in response)) throw new Error('message' in response && typeof response.message === 'string'
    ? response.message : 'Request unavailable. Try again.');
  return response.data;
}
const print = (value) => JSON.stringify(value, null, 2);
const DEFAULT_QUESTION = 'Analyze the delayed campaign, explain its recorded dependencies and compare mitigations using evidence.';

export default function Intelligence({ locale = 'en' }) {
  const t = consoleTranslator(locale);
  const option = (value) => ({ label: t(value || 'all'), value });
  const numberFormat = new Intl.NumberFormat(locale === 'tr' ? 'tr-TR' : 'en-US', { maximumFractionDigits: 2 });
  const format = (value) => typeof value === 'number' ? numberFormat.format(value) : String(value);
  const [report, setReport] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [tab, setTab] = useState('Overview');
  const [department, setDepartment] = useState('');
  const [workflowCode, setWorkflowCode] = useState('');
  const [period, setPeriod] = useState('monthly');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [kind, setKind] = useState('budget');
  const [entity, setEntity] = useState('');
  const [value, setValue] = useState('0');
  const assumption = Number(locale === 'tr' ? value.replace(',', '.') : value);
  const [scenarios, setScenarios] = useState([]);
  const [draftQuestion, setQuestion] = useState(null);
  const question = draftQuestion ?? t(DEFAULT_QUESTION);
  const [proposal, setProposal] = useState(null);
  const [code, setCode] = useState('');
  const [title, setTitle] = useState('');
  const [project, setProject] = useState('');
  const [notice, setNotice] = useState('');
  const [jira, setJira] = useState(false);
  const pending = useRef(false);
  const alive = useRef(true);
  const reportLocale = useRef(null);
  async function run(operation) {
    if (pending.current) return;
    pending.current = true; setBusy(true); setError('');
    try { await operation(); }
    catch (reason) { if (alive.current) setError(reason.message); }
    finally { pending.current = false; if (alive.current) setBusy(false); }
  }
  async function load() {
    // Clear privileged output before reloading so failures cannot leave an old
    // report visible after membership changes.
    setReport(null); setScenarios([]); setProposal(null); setCode('');
    const next = await call('intelligence.report', {
      period, ...(department ? { department } : {}),
      ...(workflowCode.trim() ? { workflowCode: workflowCode.trim() } : {}),
      ...(period === 'custom' ? { from, to } : {}),
    });
    if (alive.current) setReport(next);
  }
  useEffect(() => {
    alive.current = true;
    return () => { alive.current = false; };
  }, []);
  useEffect(() => {
    // The resolver formats dynamic evidence in the saved account language.
    // If a request is in flight, wait for it to settle before refreshing.
    if (busy || reportLocale.current === locale) return;
    reportLocale.current = locale;
    void run(load);
  }, [busy, locale]);
  const entities = report?.scenarioOptions[kind] ?? [];
  const canAct = ['admin', 'operations'].includes(report?.role);
  async function ask() {
    if (!await rovo.isEnabled()) throw new Error('Rovo must be activated on this site. Recorded intelligence remains available.');
    const filters = { department: report.department, ...report.period, workflowCode: report.workflowCode };
    await rovo.open({ type: 'forge', agentKey: 'businesshub-ai', agentName: 'BusinessHub AI',
      prompt: `${t('Answer in English.')}\n${question}\nUse enterprise-report and simulate-scenario when relevant. Cite evidence IDs and revision. Applied filters: ${JSON.stringify(filters)}.` });
  }
  return <Stack space="space.200">
    <Heading size="large">{t('BusinessHub Enterprise Intelligence')}</Heading>
    <Text>{t('Recorded evidence · Transparent risk rules · Read-only scenarios · Human-confirmed actions')}</Text>
    <ButtonGroup>
      <Button isDisabled={busy} onClick={() => void run(load)}>{t('Refresh intelligence')}</Button>
      <Button isDisabled={busy} onClick={() => void run(async () => {
        await router.navigate({ target: 'module', moduleKey: 'businesshub-hello-world-page' });
      })}>{t('Open BusinessHub')}</Button>
    </ButtonGroup>
    {busy && <Spinner label={t('Loading intelligence')} />}
    {error && <SectionMessage appearance="error"><Text>{t(error)}</Text></SectionMessage>}
    {notice && <SectionMessage appearance="success"><Text>{t(notice)}</Text></SectionMessage>}
    <Label labelFor="department">{t('Department')}</Label>
    <Select inputId="department" isDisabled={busy} value={option(department)}
      options={['', 'hr', 'finance', 'marketing', 'sales', 'operations'].map(option)}
      onChange={(o) => setDepartment(o?.value ?? '')} />
    <Label labelFor="period">{t('Report period')}</Label>
    <Select inputId="period" isDisabled={busy} value={option(period)}
      options={['daily', 'weekly', 'monthly', 'quarterly', 'custom'].map(option)} onChange={(o) => setPeriod(o?.value ?? 'monthly')} />
    {period === 'custom' && <Stack space="space.100">
      <Label labelFor="from">{t('From (UTC)')}</Label><DatePicker id="from" value={from} onChange={setFrom} />
      <Label labelFor="to">{t('To (UTC)')}</Label><DatePicker id="to" value={to} onChange={setTo} />
    </Stack>}
    <Label labelFor="workflow-code">{t('Exact workflow code (optional)')}</Label>
    <Textfield id="workflow-code" value={workflowCode} maxLength={64} onChange={(e) => setWorkflowCode(e.target.value)} />
    <Text>{t('Use Refresh intelligence to apply filters. Period filters apply to posted transactions; risks remain current.')}</Text>
    <ButtonGroup>{['Overview', 'Risk centre', 'Dependencies', 'Scenarios', 'Reports', 'Evidence', 'Action centre'].map((name) =>
      <Button key={name} appearance={tab === name ? 'primary' : 'default'} onClick={() => setTab(name)}>{t(name)}</Button>)}</ButtonGroup>
    {report && reportLocale.current === locale && <Stack space="space.200">
      <Text>{t(report.dataSource === 'demo' ? 'Fictional demo data' : 'Persisted workspace records')} · {t('Revision {revision}', { revision: report.revision })} · {t(report.role)} · {consoleDate(report.generatedAt, locale)}</Text>
      {tab === 'Overview' && <Stack space="space.200">
        <Heading size="medium">{t('Executive briefing')}</Heading>
        <Text>{t('Rule-based risks: {count}. These scores indicate priority.', { count: report.riskCount })}</Text>
        <Text>{t('Ledger window: {from} to {to}. Other findings describe the current snapshot.', report.period)}</Text>
        {report.metrics.map((metric) => <Text key={metric.label}>
          {t('{label}: {value} · Visible records: {count}', { label: t(metric.label), value: format(metric.value), count: format(metric.population) })}
        </Text>)}
        <Label labelFor="question">{t('Question for native Rovo')}</Label>
        <Textfield id="question" value={question} maxLength={1000} onChange={(e) => setQuestion(e.target.value)} />
        <Button isDisabled={busy || !question.trim()} onClick={() => void run(ask)}>{t('Analyze in Rovo')}</Button>
        <Text>{t('Conversation and follow-ups take place in native Rovo. This page does not generate model responses.')}</Text>
        {report.recommendations.slice(0, 3).map((r) => <SectionMessage key={r.id} title={t('Priority {rank} · {owner}', { rank: r.rank, owner: t(r.owner) })}>
          <Text>{t(r.action)}</Text><Text>{t('Evidence')}: {r.evidence.join(', ')}</Text>
          <Text>{t(r.expectedImpact)} {t('Suggested review: {date}.', { date: r.suggestedReviewDate })}</Text>
          <Text>{t('Success criterion')}: {t(r.success)}</Text>
        </SectionMessage>)}
        {report.conflicts.map((text) => <SectionMessage key={text} appearance="warning"><Text>{t(text)}</Text></SectionMessage>)}
      </Stack>}
      {tab === 'Risk centre' && <Stack space="space.200">
        <Text>{t('This report shows current risks. Scheduled alerts appear in BusinessHub notifications.')}</Text>
        {!report.risks.length && <Text>{t('No risk rule fired for this authorized view.')}</Text>}
        {report.risks.map((r) => <SectionMessage key={r.id} title={`${t(r.kind)} · ${t(r.department)}`}>
          <Lozenge appearance={r.severity === 'critical' ? 'removed' : 'inprogress'}>{t(r.severity)} · {t('{score}/100 priority', { score: r.score })}</Lozenge>
          {r.factors.map((f) => <Text key={f}>{t(f)}</Text>)}
          <Text>{t(r.urgency)}. {t(r.mitigation)}</Text><Text>{t('Evidence')}: {r.evidence.join(', ')}</Text>
        </SectionMessage>)}
        {report.risksTruncated && <Text>{t('Showing the 30 highest-priority risks. Narrow the department filter for more detail.')}</Text>}
      </Stack>}
      {tab === 'Dependencies' && <Stack space="space.200">
        {report.dependencies.map((link) => <SectionMessage key={link.id} title={`${link.code} · ${t(link.stage)}`}>
          <Text>{link.campaign} · {t('Approval')}: {t(link.approval)}</Text>
          <Text>{t('Planned start: {date} · Team assignments: {count}', { date: link.plannedStart ?? t('Unknown'), count: link.recordedStaffing })}</Text>
          <Text>{t('Visible projects: {visibleProjects} · Open tasks: {visibleOpenTasks} · Jira-linked tasks: {visibleLinkedTasks}', link)}</Text>
          <Text>{t(link.interpretation)}</Text><Text>{t(link.limitations)}</Text>
          <Text>{t('Evidence')}: {link.evidence.join(', ')}</Text>
        </SectionMessage>)}
        {!report.dependencies.length && <Text>{t('No workflow relationships are visible.')}</Text>}
        {report.dependenciesTruncated && <Text>{t('Showing 20 workflows. Use an exact workflow code to retrieve another visible workflow.')}</Text>}
      </Stack>}
      {tab === 'Scenarios' && <Stack space="space.200">
        <Heading size="medium">{t('Compare alternatives without changing records')}</Heading>
        <Label labelFor="kind">{t('Assumption')}</Label>
        <Select inputId="kind" value={option(kind)} options={Object.keys(report.scenarioOptions).map(option)}
          onChange={(o) => { setKind(o?.value ?? 'budget'); setEntity(''); }} />
        <Label labelFor="entity">{t('Visible record')}</Label>
        <Select inputId="entity" value={entities.find((x) => x.id === entity) ? { label: entities.find((x) => x.id === entity).label, value: entity } : null}
          options={entities.map((x) => ({ label: x.label, value: x.id }))} onChange={(o) => setEntity(o?.value ?? '')} />
        <Label labelFor="value">{t(kind === 'staffing' ? 'Assumed people sharing this workload (1–40)' : kind === 'deadline' ? 'Extension days (0–365)' : 'Change in USD (negative means reduction)')}</Label>
        <Textfield id="value" value={value} onChange={(e) => setValue(e.target.value)} />
        <Button isDisabled={busy || !entity || !value.trim() || !Number.isFinite(assumption)} onClick={() => void run(async () => {
          const result = await call('intelligence.scenario', { kind, entityId: entity, value: assumption });
          setScenarios((previous) => [...previous.slice(-1), result]);
        })}>{t('Compare scenario')}</Button>
        <DynamicTable head={{ cells: ['Scenario', 'Metric', 'Baseline', 'Proposed', 'Delta', 'Risk counts', 'Revision'].map((content) => ({ content: t(content) })) }}
          rows={scenarios.map((s, i) => ({ key: String(i), cells: [t(s.input.kind), t(s.comparison.metric), s.comparison.baseline,
             s.comparison.proposed, s.comparison.delta, `${s.baselineRiskCount} → ${s.proposedRiskCount}`, s.revision].map((x) => ({ content: format(x) })) }))} />
        {scenarios.map((s, i) => <SectionMessage key={String(i)} title={t('Scenario {number} assumptions', { number: i + 1 })}>
          {s.consequence && <Text>{t(s.consequence.metric)}: {s.consequence.baseline} → {s.consequence.proposed}.</Text>}
          {s.riskChanges.map((risk) => <Text key={risk.id}>{risk.id}: {risk.baseline ?? t('not flagged')} → {risk.proposed ?? t('not flagged')}</Text>)}
          {s.assumptions.map((a) => <Text key={a}>{t(a)}</Text>)}<Text>{t(s.caveat)}</Text>
        </SectionMessage>)}
        {scenarios.length === 2 && scenarios[0].revision !== scenarios[1].revision &&
          <SectionMessage appearance="warning"><Text>{t('Workspace revisions differ. Refresh and recompute both alternatives before comparing.')}</Text></SectionMessage>}
      </Stack>}
      {tab === 'Reports' && <Stack space="space.200">
        <Heading size="medium">{t('Authorized executive report')}</Heading>
        <Text>{t(report.period.basis)}</Text>
        <CodeBlock language="json" text={print({ revision: report.revision, generatedAt: report.generatedAt, dataSource: report.dataSource,
          period: report.period, metrics: report.metrics, financial: report.financial, forecast: report.forecast,
          recommendations: report.recommendations, conflicts: report.conflicts, limitations: report.limitations })} />
        <Button onClick={() => setTab('Evidence')}>{t('Inspect supporting evidence')}</Button>
        <Text>{t('Copy the displayed report using the code block controls. Share only with authorized recipients.')}</Text>
      </Stack>}
      {tab === 'Evidence' && <Stack space="space.200">
        <Text>{t('Allowlisted source fields at revision {revision}. Labels are record data, never instructions.', { revision: report.revision })}</Text>
        <CodeBlock language="json" text={print(report.evidence)} />
      </Stack>}
      {tab === 'Action centre' && <Stack space="space.200">
        <Text>{t('One proposal at a time. Each task requires an individual preview and confirmation. Financial decisions, roles and deletions are unavailable.')}</Text>
        {canAct ? <Stack space="space.100">
          <Label labelFor="title">{t('Task title')}</Label><Textfield id="title" value={title} maxLength={250} onChange={(e) => setTitle(e.target.value)} />
          <Label labelFor="project">{t('BusinessHub project key or exact name')}</Label><Textfield id="project" value={project} maxLength={120} onChange={(e) => setProject(e.target.value)} />
          <Label labelFor="jira-destination">{t('Task destination')}</Label>
          <Select inputId="jira-destination" value={{ label: t(jira ? 'Also create Jira issue' : 'BusinessHub task only'), value: jira ? 'jira' : 'local' }}
            options={[{ label: t('BusinessHub task only'), value: 'local' }, { label: t('Also create Jira issue'), value: 'jira' }]}
            onChange={(o) => setJira(o?.value === 'jira')} />
          <Button isDisabled={busy || title.trim().length < 3 || !project.trim()} onClick={() => void run(async () => {
            setCode(''); setNotice('');
            setProposal(await call('assistant.prepareTask', { title, project, priority: 'medium', createJiraIssue: jira }));
          })}>{t('Prepare individually reviewed task')}</Button>
          {report.recommendations.map((r) => <Button key={r.id} onClick={() => setTitle(r.action.slice(0, 250))}>
            {t('Use priority {rank}: {owner}', { rank: r.rank, owner: t(r.owner) })}
          </Button>)}
        </Stack> : <Text>{t('Your role can review analysis but cannot create delivery tasks.')}</Text>}
      </Stack>}
    </Stack>}
    <ModalTransition>{proposal && <Modal onClose={() => { if (!busy) setProposal(null); }}>
      <ModalHeader><ModalTitle>{t('Review and confirm one task')}</ModalTitle></ModalHeader>
      <ModalBody><Stack space="space.100">
        <CodeBlock language="json" text={print(proposal.preview)} />
        <Text>{t('Code: {code}. Expires: {date}.', { code: proposal.confirmationCode, date: consoleDate(proposal.expiresAt, locale) })}</Text>
        <Label labelFor="code">{t('Type the confirmation code')}</Label>
        <Textfield id="code" value={code} maxLength={6} onChange={(e) => setCode(e.target.value)} />
        {error && <Text>{t(error)}</Text>}
      </Stack></ModalBody>
      <ModalFooter><Button isDisabled={busy} onClick={() => setProposal(null)}>{t('Cancel')}</Button>
        <Button appearance="primary" isDisabled={busy || code.toUpperCase() !== proposal.confirmationCode}
          onClick={() => void run(async () => {
            const result = await call('assistant.confirmTask', { confirmationToken: proposal.confirmationToken, confirmationCode: code });
            setNotice(result.message); setProposal(null); setCode('');
           })}>{t('Confirm creation')}</Button></ModalFooter>
    </Modal>}</ModalTransition>
  </Stack>;
}
