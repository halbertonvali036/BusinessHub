import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { readdirSync, readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { basename, join } from 'node:path';
import test from 'node:test';
import { chromium } from 'playwright-core';
import { storage } from './support/sqlite.js';
import { createJiraService } from '../src/backend/jira/service.js';
import { createAgentService } from '../src/backend/agent/service.js';

test('built frontend saves a cross-role workflow through Bridge and reloads shared state', {
  timeout: process.env.BH_INSPECT ? 135_000 : 80_000,
}, async () => {
  const { repo, service, db, confirmations } = storage();
  const agent = createAgentService({ service, confirmations, jira: { create: async () => { throw new Error('Not requested'); } } });
  const delivery = { id: '12301', key: 'DLV', name: 'Delivery Test Project' };
  const type = { id: '12302', name: 'Task' };
  let currentIssue;
  let remoteClock = Date.now();
  function status(name, id, category) {
    return { name, id, statusCategory: { key: category } };
  }
  const jiraIntegration = createJiraService(repo, {
    permissions: async () => true,
    projects: async () => ({ projects: [delivery], next: null }),
    project: async () => delivery,
    issueTypes: async () => ({ types: [type], next: null }),
    createFields: async () => ({
      summary: { required: true }, labels: {}, description: {}, duedate: {},
      priority: { allowedValues: [{ id: '2', name: 'High' }] },
      assignee: {},
    }),
    assignees: async () => [{ accountId: 'jira-fixture-staff', name: 'Jira Fixture Staff' }],
    createIssue: async (fields) => {
      assert.equal(fields.project.id, delivery.id);
      assert.equal(fields.issuetype.id, type.id);
      assert.equal(fields.assignee.accountId, 'jira-fixture-staff');
      currentIssue = { id: '12803', key: 'DLV-3', fields: {
        project: delivery, status: status('To Do', '1', 'new'), updated: new Date(++remoteClock).toISOString(),
      } };
      return { id: currentIssue.id, key: currentIssue.key };
    },
    issue: async () => currentIssue,
    transitions: async () => [{ id: '31', statusId: '3', statusName: 'Done', name: 'Complete' }],
    transition: async () => {
      currentIssue.fields.status = status('Done', '3', 'done');
      currentIssue.fields.updated = new Date(++remoteClock).toISOString();
    },
  });
  const build = join(process.cwd(), 'static', 'hello-world', 'build');
  const assets = new Map(readdirSync(join(build, 'assets')).map((name) =>
    [name, readFileSync(join(build, 'assets', name))]));
  const bridge = [...assets].find(([, body]) => body.includes('Unable to establish a connection with the Custom UI bridge'));
  assert.ok(bridge, 'Build the frontend before running this test');
  const exportName = String(bridge[1]).match(/export\{\w+ as (\w+)\};\s*$/)?.[1];
  assert.ok(exportName, 'Bridge chunk shape changed; update the browser fixture');
  // Substitute only the Atlassian host transport, not any application code.
  // Each page uses a separate browser context and trusted fixture account.
  assets.set(bridge[0], Buffer.from(`
    const mock = {
      view: { getContext: async () => ({}) },
      rovo: { isEnabled: async () => true, open: async (payload) => { window.__openedRovo = payload; } },
      router: { open: async (url) => { window.__openedJira = url; } },
      invoke: async (method, payload) => (await fetch('/__resolver', {
        method: 'POST', body: JSON.stringify({ method, payload })
      })).json()
    };
    export { mock as ${exportName} };
  `));
  const html = readFileSync(join(build, 'index.html'));
  assert.ok(html.toString().split('<link').some((tag) =>
    tag.includes('rel="modulepreload"') && tag.includes(`href="./assets/${bridge[0]}"`)),
  'Preload the hashed Bridge chunk so the first workspace read does not wait for a second download');
  const server = createServer((request, response) => {
    const pathname = new URL(request.url, 'http://localhost').pathname;
    if (pathname === '/host') {
      response.writeHead(200, { 'Content-Type': 'text/html' });
      return response.end('<iframe title="BusinessHub fixture" src="/app" style="width:100%;height:900px;border:0"></iframe>');
    }
    if (pathname === '/app') {
      response.writeHead(200, { 'Content-Type': 'text/html' });
      return response.end(html);
    }
    const asset = pathname.startsWith('/assets/') && assets.get(basename(pathname));
    if (!asset) return response.writeHead(404).end();
    response.writeHead(200, { 'Content-Type': pathname.endsWith('.css') ? 'text/css' : 'text/javascript' });
    response.end(asset);
  }).listen(0, '127.0.0.1');
  await once(server, 'listening');
  const base = `http://127.0.0.1:${server.address().port}`;
  const errors = [];
  // Optional local timings include Playwright and the fixture transport. Do
  // not interpret them as Forge network or hosted model response times.
  const samples = new Map();
  function measure(name, start) {
    if (!process.env.BH_TIMINGS) return;
    if (!samples.has(name)) samples.set(name, []);
    samples.get(name).push(performance.now() - start);
  }
  let browser;
  try {
    await service.bootstrap('admin-fixture', async () => true);
    const send = async (account, command) => service.mutate(account, {
      command, requestId: randomUUID(), revision: (await service.load(account)).revision,
    });
    for (const role of ['marketing', 'finance', 'hr', 'operations']) {
      await send('admin-fixture', { type: 'SET_ROLE', account: role, role });
    }
    await send('finance', { type: 'SET_DEPARTMENT_BUDGET', departmentId: 'marketing', amount: 250000 });
    await send('hr', { type: 'CREATE_EMPLOYEE', input: {
      name: 'Fictional Planner', departmentId: 'marketing', role: 'Planner', email: 'planner@example.test',
      location: 'Remote', status: 'active', startDate: '2020-01-01', skills: [], utilization: 10,
    } });
    browser = await chromium.launch({ channel: process.env.BUSINESSHUB_BROWSER_CHANNEL || 'msedge' });

    async function open(account, route, width = 1440, { failOnce = new Set(), installation } = {}) {
      const workspace = installation?.service ?? service;
      const assistant = installation?.agent ?? agent;
      const context = await browser.newContext({ viewport: { width, height: 950 } });
      const page = await context.newPage();
      page.setDefaultTimeout(8000);
      page.on('pageerror', (error) => errors.push(error.message));
      // Assigned by the fixture, not the client payload.
      await page.route('**/__resolver', async (intercept) => {
        const { method, payload } = intercept.request().postDataJSON();
        // A one-shot failure lets the browser exercise real error and recovery
        // controls without taking an Atlassian installation offline.
        if (failOnce.delete(method)) {
          return intercept.fulfill({ json: { ok: false, code: 'UNAVAILABLE', message: 'Temporary fixture outage' } });
        }
        try {
          let data;
          if (method === 'workspace.load') data = await workspace.load(account);
          else if (method === 'workspace.bootstrap') data = await workspace.bootstrap(account, async () => account === 'jira-admin');
          else if (method === 'workspace.mutate') data = await workspace.mutate(account, payload);
          else if (method === 'workspace.members') data = await workspace.members(account);
          else if (method.startsWith('assistant.')) data = await assistant[method.slice(10)](account, payload);
          else if (!installation && method.startsWith('jira.')) data = await jiraIntegration[method.slice(5)](account, payload);
          else throw new Error('Unexpected test request');
          await intercept.fulfill({ json: { ok: true, data } });
        } catch (error) {
          await intercept.fulfill({ json: { ok: false, code: error.code ?? 'UNAVAILABLE', message: error.message } });
        }
      });
      const started = performance.now();
      await page.goto(`${base}/host`);
      async function navigate(path) {
        await page.locator('iframe').evaluate((frame, hash) => { frame.contentWindow.location.hash = `#/${hash}`; }, path);
      }
      await navigate(route);
      return { page, frame: page.frameLocator('iframe'), navigate, started };
    }
    const marketing = await open('marketing', 'marketing', 390);
    const { frame } = marketing;
    const button = (scope, name) => scope.getByRole('button', { name, exact: true });
    await button(frame, 'New campaign').first().click();
    await frame.getByLabel('Campaign name').fill('Cross-browser fictional campaign');
    await frame.getByLabel('Campaign goal').fill('Confirm a persistent, authorized workflow.');
    await button(frame, 'Create & request budget').click();
    await frame.getByRole('heading', { name: 'Cross-department workflows' }).waitFor();
    const workflow = (await service.load('marketing')).workspace.workflows[0];
    const finance = await open('finance', 'finance');
    await button(finance.frame, 'Decide').click();
    await button(finance.frame, 'Approve').click();
    await finance.frame.getByText('Queue is clear', { exact: true }).waitFor();
    const hr = await open('hr', `workflows?focus=${workflow.id}`);
    await button(hr.frame, 'Select Marketing team').click();
    await hr.frame.getByRole('button', { name: /Assign .*continue/ }).click();
    await hr.frame.getByText('Team assigned', { exact: true }).waitFor();
    const ops = await open('operations', `workflows?focus=${workflow.id}`);
    await ops.frame.getByLabel('Task 1', { exact: true }).waitFor();
    const remove = (index) => button(ops.frame, `Remove task ${index}`);
    for (let index = 4; index > 1; index--) await remove(index).click();
    await button(ops.frame, 'Create project & tasks').click();
    await button(ops.frame, 'Open board').click();
    await button(ops.frame, 'Connect Jira project').click();
    await ops.frame.getByLabel('Existing Jira project').selectOption(delivery.id);
    await ops.frame.getByLabel('Jira issue type').selectOption(type.id);
    await button(ops.frame, 'Connect project').click();
    await ops.frame.getByRole('button', { name: /^Create Jira issue for / }).click();
    await ops.frame.getByLabel('Find an eligible Jira assignee').fill('Fixture Staff');
    await button(ops.frame, 'Search users').click();
    await ops.frame.getByLabel('Jira assignee', { exact: true }).selectOption('jira-fixture-staff');
    await button(ops.frame, 'Create Jira issue').click();
    await button(ops.frame, 'Open DLV-3 in Jira').click();
    assert.equal(await ops.page.locator('iframe').evaluate((frame) => frame.contentWindow.__openedJira), '/browse/DLV-3');
    await ops.frame.getByLabel('Apply a Jira transition').selectOption('31');
    await button(ops.frame, 'Apply transition').click();
    await ops.frame.getByText('Jira: Done', { exact: true }).waitFor();
    assert.equal((await service.load('operations')).workspace.workflows[0].status, 'completed');
    currentIssue.fields.status = status('To Do', '1', 'new');
    currentIssue.fields.updated = new Date(++remoteClock).toISOString();
    await button(ops.frame, 'Sync status from Jira').click();
    await ops.frame.getByText('Jira: To Do', { exact: true }).waitFor();

    // A new context (not just an existing tab cache) sees the saved decision.
    const reopened = await open('marketing', `workflows?focus=${workflow.id}`);
    await reopened.frame.getByRole('heading', { name: 'Delivery in flight' }).waitFor();
    await reopened.navigate('finance');
    await reopened.frame.getByText('This section isn’t available to your role').waitFor();
    assert.deepEqual(await reopened.page.evaluate(() => Object.keys(localStorage)), []);
    const ai = await open('finance', 'ai');
    await ai.frame.getByRole('heading', { name: 'Recorded analysis' }).waitFor();
    await ai.frame.getByRole('tab', { name: 'Finance', exact: true }).click();
    await ai.frame.getByText('Approved budget', { exact: true }).waitFor();
    await button(ai.frame, 'Open in Rovo').click();
    assert.equal(await ai.page.locator('iframe').evaluate((frame) =>
      frame.contentWindow.__openedRovo.agentKey), 'businesshub-ai');
    await ai.frame.getByRole('tab', { name: 'Executive report', exact: true }).click();
    await ai.frame.getByRole('heading', { name: 'Executive report', exact: true }).waitFor();

    // The shell must never introduce horizontal scrolling inside the Jira
    // iframe, at any of the supported widths, in either theme.
    for (const width of [375, 768, 1440, 1920]) {
      const view = await open('admin-fixture', 'overview', width);
      await view.frame.getByRole('heading', { name: /Good (morning|afternoon|evening)/ }).waitFor();
      measure('new context: host to overview heading', view.started);
      const overflow = async () => view.page.locator('iframe').evaluate((frame) => {
        const doc = frame.contentDocument;
        return {
          horizontal: doc.documentElement.scrollWidth - doc.documentElement.clientWidth,
          height: doc.documentElement.clientHeight,
        };
      });
      const englishHeadings = {
        overview: /Good (morning|afternoon|evening)/,
        workflows: 'Cross-department workflows',
        hr: 'People & Culture',
        marketing: 'Campaigns & performance',
        sales: 'Pipeline and customer health',
        finance: 'Budgets, approvals and reporting',
        operations: 'Projects, tasks and delivery',
        ai: 'BusinessHub AI',
        settings: 'Settings',
      };
      for (const darkTheme of [false, true]) {
        if (darkTheme) {
          await button(view.frame, 'Switch to dark mode').click();
          await view.frame.locator('html.dark').waitFor();
        }
        for (const [path, name] of Object.entries(englishHeadings)) {
          const start = performance.now();
          await view.navigate(path);
          await view.frame.locator('main').getByRole('heading', { level: 1, name, exact: true }).waitFor();
          if (path !== 'overview' || darkTheme) measure('EN route to heading', start);
          assert.ok((await overflow()).horizontal <= 1, `${width}px English ${path} overflows (${darkTheme ? 'dark' : 'light'})`);
        }
      }
      await button(view.frame, 'Switch to light mode').click();
      await view.frame.locator('html:not(.dark)').waitFor();
      // Switch without remounting. The other language control and route heading
      // must update, and the account preference must outlive a fresh context.
      const topbar = view.frame.locator('header').first();
      await button(topbar, 'Türkçe (TR)').click();
      await view.frame.getByRole('heading', { name: 'Ayarlar', exact: true }).waitFor();
      await view.frame.locator('html[lang=tr]').waitFor();
      for (const darkTheme of [false, true]) {
        if (darkTheme) {
          await button(topbar, 'Koyu temaya geç').click();
          await view.frame.locator('html.dark').waitFor();
        }
        const turkishHeadings = {
          overview: /Günaydın|İyi öğleden sonralar|İyi akşamlar/,
          workflows: 'Departmanlar arası iş akışları',
          hr: 'İnsan ve Kültür',
          marketing: 'Kampanyalar ve performans',
          sales: 'Satış hunisi ve müşteri sağlığı',
          finance: 'Bütçeler, onaylar ve raporlama',
          operations: 'Projeler, görevler ve teslimat',
          ai: 'BusinessHub AI',
          settings: 'Ayarlar',
        };
        for (const [path, name] of Object.entries(turkishHeadings)) {
          const start = performance.now();
          await view.navigate(path);
          await view.frame.locator('main').getByRole('heading', { level: 1, name, exact: true }).waitFor();
          measure('TR route to heading', start);
          assert.ok((await overflow()).horizontal <= 1, `${width}px Turkish ${path} overflows (${darkTheme ? 'dark' : 'light'})`);
          if (width === 375 && !darkTheme && path === 'ai') {
            await button(view.frame, 'Rovo’da aç').click();
            assert.match(await view.page.locator('iframe').evaluate((frame) =>
              frame.contentWindow.__openedRovo.prompt), /^Türkçe yanıt ver\./);
          }
        }
      }
      if (width === 375) {
        const fresh = await open('admin-fixture', 'settings', width);
        await fresh.frame.locator('html[lang=tr]').waitFor();
        const languageSettings = fresh.frame.locator('main').getByRole('group', { name: 'Dil', exact: true });
        await languageSettings.getByRole('button', { name: /English/ }).click();
        await fresh.frame.getByRole('heading', { name: 'Settings', exact: true }).waitFor();
        await fresh.page.context().close();
      } else {
        await button(topbar, 'English (EN)').click();
        await view.frame.locator('html[lang=en]').waitFor();
      }
      await send('admin-fixture', { type: 'UPDATE_SETTINGS', patch: { theme: 'light' } });
      await view.page.context().close();
    }

    if (process.env.BH_INSPECT) {
      const { inspectPages } = await import('./support/inspect-pages.js');
      // A fresh installation exercises the judge setup without sharing records
      // or Jira adapters with the approval and delivery workflow above.
      const installation = storage();
      installation.agent = createAgentService(installation);
      try {
        await inspectPages({
          open: (account, route, failOnce) => open(account, route, 1440, { installation, failOnce }),
          service: installation.service,
        });
      } finally {
        installation.db.close();
      }
    }
    assert.deepEqual(errors, []);
    for (const [label, times] of samples) {
      times.sort((a, b) => a - b);
      const percentile = (p) => times[Math.ceil(times.length * p) - 1].toFixed(1);
      console.log(`${label}: n=${times.length}, p50=${percentile(.5)}ms p95=${percentile(.95)}ms`);
    }
  } finally {
    await browser?.close();
    server.close();
    db.close();
  }
});
