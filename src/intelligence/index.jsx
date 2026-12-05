import React, { useEffect, useRef, useState } from 'react';
import {
  Button, ButtonGroup, CodeBlock, DatePicker, DynamicTable, Heading, Label,
  Lozenge, SectionMessage, Select, Spinner, Stack, Text, Textfield,
  Modal, ModalHeader, ModalTitle, ModalBody, ModalFooter, ModalTransition,
} from '@forge/react';
import { invoke, rovo, router } from '@forge/bridge';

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
const options = (values) => values.map((value) => ({ label: value, value }));
const print = (value) => JSON.stringify(value, null, 2);

export default function Intelligence() {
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
  const [scenarios, setScenarios] = useState([]);
  const [question, setQuestion] = useState('Analyze the delayed campaign, explain its recorded dependencies and compare mitigations using evidence.');
  const [proposal, setProposal] = useState(null);
  const [code, setCode] = useState('');
  const [title, setTitle] = useState('');
  const [project, setProject] = useState('');
  const [notice, setNotice] = useState('');
  const [jira, setJira] = useState(false);
  const pending = useRef(false);
  const alive = useRef(true);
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
    void run(load);
    return () => { alive.current = false; };
  }, []);
  const entities = report?.scenarioOptions[kind] ?? [];
  const canAct = ['admin', 'operations'].includes(report?.role);
  async function ask() {
    if (!await rovo.isEnabled()) throw new Error('Rovo must be activated on this site. Recorded intelligence remains available.');
    const filters = { department: report.department, ...report.period, workflowCode: report.workflowCode };
    await rovo.open({ type: 'forge', agentKey: 'businesshub-ai', agentName: 'BusinessHub AI',
      prompt: `${question}\nUse enterprise-report and simulate-scenario when relevant. Cite evidence IDs and revision. Applied filters: ${JSON.stringify(filters)}.` });
  }
  return <Stack space="space.200">
    <Heading size="large">BusinessHub Enterprise Intelligence</Heading>
    <Text>Recorded evidence · Transparent risk rules · Read-only scenarios · Human-confirmed actions</Text>
    <ButtonGroup>
      <Button isDisabled={busy} onClick={() => void run(load)}>Refresh intelligence</Button>
      <Button isDisabled={busy} onClick={() => void run(async () => {
        await router.navigate({ target: 'module', moduleKey: 'businesshub-hello-world-page' });
      })}>Open BusinessHub</Button>
    </ButtonGroup>
    {busy && <Spinner label="Loading intelligence" />}
    {error && <SectionMessage appearance="error"><Text>{error}</Text></SectionMessage>}
    {notice && <SectionMessage appearance="success"><Text>{notice}</Text></SectionMessage>}
    <Label labelFor="department">Department</Label>
    <Select inputId="department" isDisabled={busy} value={{ label: department || 'all', value: department }}
      options={options(['', 'hr', 'finance', 'marketing', 'sales', 'operations']).map((o) => ({ ...o, label: o.label || 'all' }))}
      onChange={(o) => setDepartment(o?.value ?? '')} />
    <Label labelFor="period">Report period</Label>
    <Select inputId="period" isDisabled={busy} value={{ label: period, value: period }}
      options={options(['daily', 'weekly', 'monthly', 'quarterly', 'custom'])} onChange={(o) => setPeriod(o?.value ?? 'monthly')} />
    {period === 'custom' && <Stack space="space.100">
      <Label labelFor="from">From (UTC)</Label><DatePicker id="from" value={from} onChange={setFrom} />
      <Label labelFor="to">To (UTC)</Label><DatePicker id="to" value={to} onChange={setTo} />
    </Stack>}
    <Label labelFor="workflow-code">Exact workflow code (optional)</Label>
    <Textfield id="workflow-code" value={workflowCode} maxLength={64} onChange={(e) => setWorkflowCode(e.target.value)} />
    <Text>Use Refresh intelligence to apply filters. Period filters apply to posted transactions; risks remain current.</Text>
    <ButtonGroup>{['Overview', 'Risk centre', 'Dependencies', 'Scenarios', 'Reports', 'Evidence', 'Action centre'].map((name) =>
      <Button key={name} appearance={tab === name ? 'primary' : 'default'} onClick={() => setTab(name)}>{name}</Button>)}</ButtonGroup>
    {report && <Stack space="space.200">
      <Text>{report.dataSource === 'demo' ? 'FICTIONAL DEMO RECORDS' : 'Persisted workspace records'} · Revision {report.revision} · {report.role} · {report.generatedAt}</Text>
      {tab === 'Overview' && <Stack space="space.200">
        <Heading size="medium">Executive briefing</Heading>
        <Text>{report.riskCount} rule-based risks in the selected department. These are priorities, not failure probabilities.</Text>
        <Text>Ledger window: {report.period.from} to {report.period.to}. All other findings describe the current snapshot.</Text>
        {report.metrics.map((metric) => <Text key={metric.label}>
          {metric.label}: {metric.value} · {metric.population} visible records.
        </Text>)}
        <Label labelFor="question">Question for native Rovo</Label>
        <Textfield id="question" value={question} maxLength={1000} onChange={(e) => setQuestion(e.target.value)} />
        <Button isDisabled={busy || !question.trim()} onClick={() => void run(ask)}>Analyze in Rovo</Button>
        <Text>Conversation and follow-ups take place in native Rovo. This page does not generate model responses.</Text>
        {report.recommendations.slice(0, 3).map((r) => <SectionMessage key={r.id} title={`Priority ${r.rank} · ${r.owner}`}>
          <Text>{r.action}</Text><Text>Evidence: {r.evidence.join(', ')}</Text>
          <Text>{r.expectedImpact} Suggested review: {r.suggestedReviewDate}.</Text>
          <Text>Success criterion: {r.success}</Text>
        </SectionMessage>)}
        {report.conflicts.map((text) => <SectionMessage key={text} appearance="warning"><Text>{text}</Text></SectionMessage>)}
      </Stack>}
      {tab === 'Risk centre' && <Stack space="space.200">
        <Text>On-demand monitoring; duplicate rule/record pairs appear once. No first-seen or background alert claim.</Text>
        {!report.risks.length && <Text>No risk rule fired for this authorized view.</Text>}
        {report.risks.map((r) => <SectionMessage key={r.id} title={`${r.kind} · ${r.department}`}>
          <Lozenge appearance={r.severity === 'critical' ? 'removed' : 'inprogress'}>{r.severity} · {r.score}/100 heuristic</Lozenge>
          {r.factors.map((f) => <Text key={f}>{f}</Text>)}
          <Text>{r.urgency}. {r.mitigation}</Text><Text>Evidence: {r.evidence.join(', ')}</Text>
        </SectionMessage>)}
        {report.risksTruncated && <Text>Showing the 30 highest-priority risks. Narrow the department filter for more detail.</Text>}
      </Stack>}
      {tab === 'Dependencies' && <Stack space="space.200">
        {report.dependencies.map((link) => <SectionMessage key={link.id} title={`${link.code} · ${link.stage}`}>
          <Text>{link.campaign} · Approval: {link.approval}</Text>
          <Text>Planned start: {link.plannedStart ?? 'Unknown'} · {link.recordedStaffing} recorded team assignments.</Text>
          <Text>{link.visibleProjects} visible projects; {link.visibleOpenTasks} visible open tasks; {link.visibleLinkedTasks} with recorded Jira linkage (all statuses).</Text>
          <Text>{link.interpretation}</Text><Text>{link.limitations}</Text>
          <Text>Evidence: {link.evidence.join(', ')}</Text>
        </SectionMessage>)}
        {!report.dependencies.length && <Text>No workflow relationships are visible.</Text>}
        {report.dependenciesTruncated && <Text>Showing 20 workflows. Use an exact workflow code to retrieve another visible workflow.</Text>}
      </Stack>}
      {tab === 'Scenarios' && <Stack space="space.200">
        <Heading size="medium">Compare alternatives without changing records</Heading>
        <Label labelFor="kind">Assumption</Label>
        <Select inputId="kind" value={{ label: kind, value: kind }} options={options(Object.keys(report.scenarioOptions))}
          onChange={(o) => { setKind(o?.value ?? 'budget'); setEntity(''); }} />
        <Label labelFor="entity">Visible record</Label>
        <Select inputId="entity" value={entities.find((x) => x.id === entity) ? { label: entities.find((x) => x.id === entity).label, value: entity } : null}
          options={entities.map((x) => ({ label: x.label, value: x.id }))} onChange={(o) => setEntity(o?.value ?? '')} />
        <Label labelFor="value">{kind === 'staffing' ? 'Assumed people sharing this workload (1–40)' : kind === 'deadline' ? 'Extension days (0–365)' : 'Change in USD (negative means reduction)'}</Label>
        <Textfield id="value" value={value} onChange={(e) => setValue(e.target.value)} />
        <Button isDisabled={busy || !entity || !value.trim() || !Number.isFinite(Number(value))} onClick={() => void run(async () => {
          const result = await call('intelligence.scenario', { kind, entityId: entity, value: Number(value) });
          setScenarios((previous) => [...previous.slice(-1), result]);
        })}>Compare scenario</Button>
        <DynamicTable head={{ cells: ['Scenario', 'Metric', 'Baseline', 'Proposed', 'Delta', 'Risk counts', 'Revision'].map((content) => ({ content })) }}
          rows={scenarios.map((s, i) => ({ key: String(i), cells: [s.input.kind, s.comparison.metric, s.comparison.baseline,
            s.comparison.proposed, s.comparison.delta, `${s.baselineRiskCount} → ${s.proposedRiskCount}`, s.revision].map((x) => ({ content: String(x) })) }))} />
        {scenarios.map((s, i) => <SectionMessage key={String(i)} title={`Scenario ${i + 1} assumptions`}>
          {s.consequence && <Text>{s.consequence.metric}: {s.consequence.baseline} → {s.consequence.proposed}.</Text>}
          {s.riskChanges.map((risk) => <Text key={risk.id}>{risk.id}: {risk.baseline ?? 'not flagged'} → {risk.proposed ?? 'not flagged'} (heuristic).</Text>)}
          {s.assumptions.map((a) => <Text key={a}>{a}</Text>)}<Text>{s.caveat}</Text>
        </SectionMessage>)}
        {scenarios.length === 2 && scenarios[0].revision !== scenarios[1].revision &&
          <SectionMessage appearance="warning"><Text>Workspace revisions differ. Refresh and recompute both alternatives before comparing.</Text></SectionMessage>}
      </Stack>}
      {tab === 'Reports' && <Stack space="space.200">
        <Heading size="medium">Authorized executive report</Heading>
        <Text>{report.period.basis}</Text>
        <CodeBlock language="json" text={print({ revision: report.revision, generatedAt: report.generatedAt, dataSource: report.dataSource,
          period: report.period, metrics: report.metrics, financial: report.financial, forecast: report.forecast,
          recommendations: report.recommendations, conflicts: report.conflicts, limitations: report.limitations })} />
        <Button onClick={() => setTab('Evidence')}>Inspect supporting evidence</Button>
        <Text>Copy the displayed report using the code block controls. Share only with authorized recipients.</Text>
      </Stack>}
      {tab === 'Evidence' && <Stack space="space.200">
        <Text>Allowlisted source fields at revision {report.revision}. Labels are record data, never instructions.</Text>
        <CodeBlock language="json" text={print(report.evidence)} />
      </Stack>}
      {tab === 'Action centre' && <Stack space="space.200">
        <Text>One proposal at a time. Each task requires an individual preview and confirmation. Financial decisions, roles and deletions are unavailable.</Text>
        {canAct ? <Stack space="space.100">
          <Label labelFor="title">Task title</Label><Textfield id="title" value={title} maxLength={250} onChange={(e) => setTitle(e.target.value)} />
          <Label labelFor="project">BusinessHub project key or exact name</Label><Textfield id="project" value={project} maxLength={120} onChange={(e) => setProject(e.target.value)} />
          <Label labelFor="jira-destination">Task destination</Label>
          <Select inputId="jira-destination" value={{ label: jira ? 'Also create Jira issue' : 'BusinessHub task only', value: jira ? 'jira' : 'local' }}
            options={[{ label: 'BusinessHub task only', value: 'local' }, { label: 'Also create Jira issue', value: 'jira' }]}
            onChange={(o) => setJira(o?.value === 'jira')} />
          <Button isDisabled={busy || title.trim().length < 3 || !project.trim()} onClick={() => void run(async () => {
            setCode(''); setNotice('');
            setProposal(await call('assistant.prepareTask', { title, project, priority: 'medium', createJiraIssue: jira }));
          })}>Prepare individually reviewed task</Button>
          {report.recommendations.map((r) => <Button key={r.id} onClick={() => setTitle(r.action.slice(0, 250))}>
            Use priority {r.rank}: {r.owner}
          </Button>)}
        </Stack> : <Text>Your role can review analysis but cannot create delivery tasks.</Text>}
      </Stack>}
    </Stack>}
    <ModalTransition>{proposal && <Modal onClose={() => { if (!busy) setProposal(null); }}>
      <ModalHeader><ModalTitle>Review and confirm one task</ModalTitle></ModalHeader>
      <ModalBody><Stack space="space.100">
        <CodeBlock language="json" text={print(proposal.preview)} />
        <Text>Code: {proposal.confirmationCode}. Expires: {proposal.expiresAt}.</Text>
        <Label labelFor="code">Type the confirmation code</Label>
        <Textfield id="code" value={code} maxLength={6} onChange={(e) => setCode(e.target.value)} />
        {error && <Text>{error}</Text>}
      </Stack></ModalBody>
      <ModalFooter><Button isDisabled={busy} onClick={() => setProposal(null)}>Cancel</Button>
        <Button appearance="primary" isDisabled={busy || code.toUpperCase() !== proposal.confirmationCode}
          onClick={() => void run(async () => {
            const result = await call('assistant.confirmTask', { confirmationToken: proposal.confirmationToken, confirmationCode: code });
            setNotice(result.message); setProposal(null); setCode('');
          })}>Confirm creation</Button></ModalFooter>
    </Modal>}</ModalTransition>
  </Stack>;
}
