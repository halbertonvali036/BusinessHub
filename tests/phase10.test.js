import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import test from 'node:test';
import { createRiskMonitor } from '../src/backend/risk-monitor.js';
import { createRoleConsole } from '../src/backend/roles.js';
import { createAgentService } from '../src/backend/agent/service.js';
import { createIntelligenceService } from '../src/backend/intelligence/service.js';
import { consoleTranslator } from '../src/console/i18n.js';
import { setLocale, t, tCount } from '../static/hello-world/src/i18n/index.ts';
import { TR_MESSAGES, TR_SERVER_MESSAGES } from '../static/hello-world/src/i18n/messages.tr.js';
import { localizeNotification } from '../static/hello-world/src/i18n/notifications.ts';
import { formatCurrency, formatDate, formatPercent } from '../static/hello-world/src/utils/format.ts';
import { storage } from './support/sqlite.js';

test('literal UI translation calls have Turkish entries with matching placeholders', () => {
  const frontendRequire = createRequire(join(process.cwd(), 'static/hello-world/package.json'));
  const ts = frontendRequire('typescript');
  const catalogue = { ...TR_MESSAGES, ...TR_SERVER_MESSAGES };
  const rootFolders = ['static/hello-world/src', 'src/console', 'src/intelligence', 'src/backend/agent'];
  const unchanged = new Set(['⌘K', 'jordan.lee@inception.example', '+44 …']);
  const absent = [];
  for (const root of rootFolders) {
    for (const file of readdirSync(root, { recursive: true }).filter((name) => /\.[jt]sx?$/.test(name))) {
      const path = join(root, file);
      const ast = ts.createSourceFile(path, readFileSync(path, 'utf8'), ts.ScriptTarget.Latest, true);
      function check(argument) {
        if (!argument) return;
        if (ts.isConditionalExpression(argument)) {
          check(argument.whenTrue);
          check(argument.whenFalse);
        } else if (ts.isStringLiteralLike(argument) && argument.text && !unchanged.has(argument.text) &&
          !Object.hasOwn(catalogue, argument.text)) {
          absent.push(`${path}: ${argument.text}`);
        }
      }
      function visit(node) {
        if (ts.isCallExpression(node) && ts.isIdentifier(node.expression)) {
          if (node.expression.text === 't') check(node.arguments[0]);
          // Turkish uses only the singular form, including when count is zero.
          if (['count', 'tCount'].includes(node.expression.text)) check(node.arguments[1]);
        }
        ts.forEachChild(node, visit);
      }
      visit(ast);
    }
  }
  assert.deepEqual(absent, []);
  const placeholders = (message) => [...new Set(message.match(/\{\w+\}/g) ?? [])].sort();
  for (const [source, translation] of Object.entries(catalogue)) {
    assert.deepEqual(placeholders(translation), placeholders(source), source);
  }
});

test('locale changes format the same USD amount and preserve record text and unknown keys', () => {
  const name = 'New campaign {name} / İstanbul';
  try {
    setLocale('en');
    assert.equal(tCount(1, '{count} task', '{count} tasks'), '1 task');
    assert.equal(tCount(3, '{count} task', '{count} tasks'), '3 tasks');
    assert.equal(formatCurrency(1234.56, { decimals: true }), '$1,234.56');
    setLocale('tr');
    assert.equal(tCount(3, '{count} task', '{count} tasks'), '3 görev');
    assert.match(formatCurrency(1234.56, { decimals: true }), /1\.234,56/);
    assert.equal(formatPercent(42), '%42');
    assert.match(formatDate('2026-12-05'), /Ara/);
    assert.equal(t('Manager: {name}', { name }), `Yönetici: ${name}`);
    assert.equal(t('constructor'), 'constructor');
    assert.equal(t('A new untranslated string'), 'A new untranslated string');
    assert.equal(consoleTranslator('tr')('Refresh intelligence'), 'Analizi yenile');
  } finally {
    setLocale('en');
  }
});

test('transient setup and initialisation messages exist in English and Turkish', () => {
  // These two are produced by backend JS rather than a scanned t() call site,
  // so the catalogue sweep above cannot see them.
  const english = [
    'BusinessHub is finishing setup on this site. Please try again in a few seconds.',
    'A Jira administrator must initialize BusinessHub first.',
  ];
  for (const source of english) {
    assert.ok(Object.hasOwn(TR_SERVER_MESSAGES, source), `missing Turkish entry: ${source}`);
    assert.notEqual(TR_SERVER_MESSAGES[source], source, source);
  }
  try {
    setLocale('tr');
    assert.match(t(english[0]), /kurulumu tamamlıyor/);
  } finally {
    setLocale('en');
  }
});

test('Turkish percent copy adds a sign only when the value arrives unformatted', () => {
  try {
    setLocale('tr');
    // Intl puts the Turkish sign in front of the number itself.
    assert.equal(formatPercent(65), '%65');
    const hint = t('{percent} of posted revenue', { percent: formatPercent(65) });
    assert.equal(hint, 'kaydedilmiş gelirin %65’i');
    assert.doesNotMatch(hint, /%%/);
    assert.doesNotMatch(t('Marketing budget utilisation: {percent}', { percent: formatPercent(42) }), /%%/);
    // A source string that keeps its own "%" is given a raw number, so there the
    // sign does belong in the translation.
    assert.equal(t('{percent}% complete', { percent: 40 }), '%40 tamamlandı');
    for (const [source, translation] of Object.entries(TR_MESSAGES)) {
      if (/\{percent\}(?!%)/.test(source)) {
        assert.doesNotMatch(translation, /%\{percent\}/, source);
      }
    }
  } finally {
    setLocale('en');
  }
});

test('scheduled risks survive concurrent runs, respect department and preferences, and appear in both languages', async () => {
  const { repo, db, service } = storage();
  const admin = 'risk-test-admin';
  let date = new Date();
  const monitor = createRiskMonitor(repo, () => date);
  async function send(account, command) {
    const { revision } = await service.load(account);
    return service.mutate(account, { revision, command, requestId: randomUUID() });
  }
  try {
    assert.equal(await monitor(), 0);
    await service.bootstrap(admin, async () => true);
    for (const role of ['finance', 'operations', 'viewer']) {
      await send(admin, { type: 'SET_ROLE', account: role, role });
    }
    await send(admin, { type: 'SEED_DEMO' });
    date = new Date(Date.now() + 3 * 86_400_000);
    const scans = await Promise.all([monitor(), monitor()]);
    assert.ok(Math.max(...scans) > 0);
    assert.equal(scans.filter((count) => count > 0).length, 1);
    assert.equal(await monitor(), 0);
    const finance = (await service.load('finance')).workspace.notifications.filter((item) => item.risk);
    const operations = (await service.load('operations')).workspace.notifications.filter((item) => item.risk);
    assert.ok(finance.some((item) => item.risk.rule === 'approval-backlog'));
    assert.ok(operations.some((item) => item.risk.rule === 'overdue-tasks'));
    assert.ok(finance.every((item) => item.departmentId === 'finance'));
    assert.ok(operations.every((item) => item.departmentId === 'operations'));
    assert.equal((await service.load('viewer')).workspace.notifications.length, 0);
    const alert = operations.find((item) => item.risk.rule === 'overdue-tasks');
    assert.match(localizeNotification(alert).message, /overdue/);
    setLocale('tr');
    assert.match(localizeNotification(alert).message, /teslimat görevi gecikti/);
    await send('operations', { type: 'MARK_NOTIFICATION_READ', notificationId: alert.id });
    const current = await service.load('operations');
    assert.equal(current.workspace.notifications.find((item) => item.id === alert.id).read, true);
    await send('operations', { type: 'UPDATE_SETTINGS', patch: {
      notifications: { ...current.workspace.settings.notifications, riskAlerts: false },
    } });
    assert.ok((await service.load('operations')).workspace.notifications.every((item) => !item.risk));
    // Simulate old alerts leaving the bounded feed. Deduplication must come
    // from the atomic scan ledger, rather than only the visible notifications.
    const beforeRollover = await repo.load();
    const workspace = beforeRollover.state.workspace;
    const key = randomUUID();
    await repo.commit(beforeRollover, { ...beforeRollover.state, workspace: {
      ...workspace, notifications: workspace.notifications.filter((item) => !item.risk),
    } }, { key, fingerprint: key, operation: 'TEST_FEED_ROLLOVER', actor: admin, subject: '', timestamp: date.toISOString() });
    assert.equal(await monitor(), 0);
    date = new Date(date.getTime() + 7 * 86_400_000);
    assert.ok(await monitor() > 0);
  } finally {
    setLocale('en');
    db.close();
  }
});

test('language preferences persist per account and are shared with native role console', async () => {
  const { db, service, confirmations } = storage();
  const consoleService = createRoleConsole({ service });
  const agent = createAgentService({ service, confirmations });
  const intelligence = createIntelligenceService({ service, clock: () => Date.now() + 10 * 86_400_000 });
  try {
    const { revision } = await service.bootstrap('language-admin', async () => true);
    assert.equal((await consoleService.load('language-admin', {})).language, 'en');
    const seeded = await service.mutate('language-admin', { requestId: randomUUID(), revision, command: { type: 'SEED_DEMO' } });
    await service.mutate('language-admin', { requestId: randomUUID(), revision: seeded.revision,
      command: { type: 'UPDATE_SETTINGS', patch: { language: 'tr' } } });
    assert.equal((await service.load('language-admin')).workspace.settings.language, 'tr');
    assert.equal((await consoleService.load('language-admin', {})).language, 'tr');
    const next = await service.load('language-admin');
    const report = await agent.insights('language-admin', { focus: 'executive' });
    assert.equal(report.sections.find(({ id }) => id === 'financial').title, 'Mali durum');
    assert.match(report.sections.find(({ id }) => id === 'financial').facts[0], /^Bütçe:/);
    const nativeReport = await intelligence.report('language-admin', { department: 'finance' }, { localized: true });
    const machineReport = await intelligence.report('language-admin', { department: 'finance' });
    const nativeApproval = nativeReport.risks.find(({ kind }) => kind === 'approval');
    const machineApproval = machineReport.risks.find(({ id }) => id === nativeApproval.id);
    assert.match(nativeApproval.factors[0], /gündür bekliyor/);
    assert.match(machineApproval.factors[0], /^Pending for/);
    assert.equal(nativeApproval.score, machineApproval.score);
    assert.deepEqual(nativeApproval.evidence, machineApproval.evidence);
    await service.mutate('language-admin', { requestId: randomUUID(), revision: next.revision,
      command: { type: 'SET_ROLE', account: 'language-viewer', role: 'viewer' } });
    assert.equal((await consoleService.load('language-viewer', {})).language, 'en');
  } finally {
    db.close();
  }
});

test('fictional seed includes twelve complete ledger months and preserves existing records on a repeat', async () => {
  const { db, service } = storage();
  const account = 'demo-test-admin';
  const seed = (revision) => service.mutate(account, {
    revision, requestId: randomUUID(), command: { type: 'SEED_DEMO' },
  });
  try {
    const initial = await service.bootstrap(account, async () => true);
    const first = await seed(initial.revision);
    const ledger = first.workspace.transactions.filter(({ id }) => id.startsWith('TRX-DEMO-'));
    // Phase 11 seed: 11 recurring entries in each of 12 complete months.
    assert.equal(ledger.length, 132);
    assert.equal(new Set(ledger.map(({ date }) => date.slice(0, 7))).size, 12);
    assert.equal(new Set(ledger.map(({ departmentId }) => departmentId)).size, 5);
    assert.equal(new Set(ledger.map(({ reference }) => reference)).size, 132);
    assert.ok(ledger.every(({ status }) => status === 'posted'));
    assert.ok(first.workspace.workflows.some(({ status }) => status === 'completed'));
    const replay = await seed(first.revision);
    assert.equal(replay.revision, first.revision);
    assert.deepEqual(replay.workspace.transactions, first.workspace.transactions);
  } finally {
    db.close();
  }
});
