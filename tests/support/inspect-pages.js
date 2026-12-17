import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { join } from 'node:path';

// Optional deeper browser pass: BH_INSPECT=1 npm run test:browser.
// The caller provides an in-memory SQL installation and a mock Bridge.
// Screenshots, when requested, only contain fictional fixture records.
export async function inspectPages({ open, service }) {
  const button = (scope, name) => scope.getByRole('button', { name, exact: true }).first();
  const owner = await open('jira-admin', 'settings');
  await button(owner.frame, 'Initialize as Jira administrator').click();
  await button(owner.frame, 'Load fictional demo data').click();
  await button(owner.frame, 'Load demo data').click();
  await owner.frame.getByText('Fictional demo workspace', { exact: true }).waitFor();
  await owner.page.context().close();

  // Compare against the documented seed, then check the same revision in a
  // fresh browser. Only the setup account passes the mock Jira-admin check.
  const seeded = await service.load('jira-admin');
  const counts = { employees: 35, campaigns: 10, workflows: 8, projects: 10, tasks: 50, transactions: 146 };
  for (const [collection, count] of Object.entries(counts)) {
    assert.equal(seeded.workspace[collection].length, count, collection);
  }
  assert.equal(seeded.workspace.departments.reduce((sum, item) => sum + item.budget, 0), 500000);
  const reopened = await open('jira-admin', 'settings');
  await reopened.frame.getByText('Fictional demo workspace', { exact: true }).waitFor();
  assert.ok(await button(reopened.frame, 'Load fictional demo data').isDisabled());
  assert.equal((await service.load('jira-admin')).revision, seeded.revision);
  await reopened.page.context().close();

  // Keep this expected matrix independent of canOpenRoute, which is the
  // implementation under test. Exercise direct navigation as well as the rail.
  const workflows = 'Cross-Dept Workflows';
  const sections = {
    admin: [workflows, 'People & Culture', 'Marketing', 'Sales & CRM', 'Finance', 'Business Operations'],
    hr: [workflows, 'People & Culture'],
    marketing: [workflows, 'Marketing'],
    finance: [workflows, 'Finance'],
    operations: [workflows, 'Business Operations'],
    sales: ['Sales & CRM'],
    employee: [],
    viewer: [],
  };
  for (const [role, allowed] of Object.entries(sections)) {
    await service.mutate('jira-admin', {
      requestId: randomUUID(), revision: (await service.load('jira-admin')).revision,
      command: { type: 'SET_ROLE', account: role, role },
    });
    const session = await open(role, 'overview');
    await session.frame.locator('main h1').waitFor();
    const labels = await session.frame.locator('aside nav button > span.truncate').allTextContents();
    assert.deepEqual(labels, ['Overview', ...allowed, 'BusinessHub AI', 'Settings'], role);
    if (role !== 'admin') {
      await session.navigate(role === 'finance' ? 'hr' : 'finance');
      await session.frame.getByText('This section isn’t available to your role').waitFor();
      await button(session.frame, 'Back to overview').click();
      await session.frame.locator('main h1').waitFor();
    }
    await session.page.context().close();
  }
  const admin = 'admin';
  const failures = new Set(['workspace.load', 'assistant.insights']);
  const view = await open(admin, 'overview', failures);
  const { page, frame } = view;
  await frame.getByText('Temporary fixture outage').waitFor();
  await button(frame, 'Try again').click();
  const main = frame.locator('main');
  await main.locator('h1').waitFor();
  const revision = (await service.load(admin)).revision;
  const pages = {
    overview: 'New campaign',
    workflows: 'New campaign workflow',
    hr: 'Add employee',
    marketing: 'New campaign',
    sales: 'New lead',
    finance: 'Record transaction',
    operations: 'New project',
    ai: 'Create task',
    settings: 'Review access change',
  };
  async function capture(name) {
    if (!process.env.BH_SHOTS) return;
    await page.screenshot({ path: join(process.env.BH_SHOTS, `${name}.png`), animations: 'disabled' });
  }
  // The marketing budget chart is only present on that role's overview.
  // Use its own session so the admin dashboard cannot mask permission errors.
  async function checkChart(scope, selector, expected) {
    const chart = scope.locator(`.recharts-wrapper:has(${selector})`).first();
    await chart.scrollIntoViewIfNeeded();
    await chart.hover();
    const labels = chart.locator('.recharts-tooltip-item-name');
    await labels.first().waitFor();
    assert.deepEqual((await labels.allTextContents()).sort(), [...expected].sort());
  }
  const marketing = await open('marketing', 'overview');
  await checkChart(marketing.frame, '.recharts-bar', ['Budget', 'Spend']);
  await marketing.page.context().close();
  for (const [path, action] of Object.entries(pages)) {
    if (path !== 'overview') {
      const previous = await main.locator('h1').innerText();
      await view.navigate(path);
      await main.locator('h1').filter({ hasNotText: previous }).waitFor();
    }
    if (path === 'marketing') {
      await button(main, 'Campaign calendar').click();
      await button(main, 'Hide calendar').click();
    }
    if (path === 'ai') {
      await main.getByText('Analysis unavailable').waitFor();
      await button(main, 'Try again').click();
      await main.locator('#risk-heading').waitFor();
    }
    if (path === 'operations' || path === 'ai') {
      const today = new Date().toISOString().slice(0, 10);
      const overdue = seeded.workspace.tasks.filter((task) => task.status !== 'done' && task.dueDate < today);
      const card = main.getByText('Overdue', { exact: true }).first().locator('../..');
      assert.equal(await card.locator('p.bh-tabular').textContent(), String(overdue.length), path);
    }
    // Recharts passes the translated series name to Tooltip. Comparing it
    // with a lowercase data key previously relabelled every series as the last.
    const expectedSeries = {
      overview: ['.recharts-area', ['Revenue', 'Expenses']],
      marketing: ['.recharts-bar', ['Budget', 'Spend', 'Revenue']],
      sales: ['.recharts-area', ['Pipeline', 'Won']],
    }[path];
    if (expectedSeries) {
      await checkChart(main, ...expectedSeries);
      await main.locator('h1').hover();
    }
    await capture(path);
    if (path === 'settings') {
      await main.locator('input[type=email]').fill('broken');
      await button(main, 'Save profile').click();
      await main.getByText('Enter a valid email address.').waitFor();
      assert.ok(await button(main, action).isDisabled());
      await main.getByLabel('Atlassian account ID').fill('fictional-tester');
    }
    const opener = button(main, action);
    await opener.click();
    const dialog = frame.getByRole('dialog');
    await dialog.waitFor();
    if (path === 'overview') {
      await button(dialog, 'Create & request budget').click();
      await dialog.getByText(/Give the campaign a descriptive name/).waitFor();
    }
    await capture(`${path}-dialog`);
    await page.setViewportSize({ width: 375, height: 950 });
    await capture(`${path}-mobile`);
    const overflow = await dialog.evaluate((panel) => ({
      page: document.documentElement.scrollWidth - document.documentElement.clientWidth,
      panel: panel.scrollWidth - panel.clientWidth,
      clipped: [...panel.querySelectorAll('button')].filter((item) => {
        const rect = item.getBoundingClientRect();
        return rect.left < 0 || rect.right > document.documentElement.clientWidth + 1;
      }).map((item) => item.innerText),
    }));
    assert.ok(overflow.page <= 1 && overflow.panel <= 1, `${path} dialog overflows at 375px`);
    assert.deepEqual(overflow.clipped, [], `${path} clips a button at 375px`);
    await page.keyboard.press('Escape');
    await dialog.waitFor({ state: 'hidden' });
    await page.setViewportSize({ width: 1440, height: 950 });
    assert.equal((await service.load(admin)).revision, revision, `${path} cancellation must not write`);
  }
  assert.equal(failures.size, 0);
  await page.context().close();
}
