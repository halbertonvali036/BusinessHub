// Run with npx tsx tests/replay.bench.js. All writes are isolated in memory.
// Repeated edits replace a complete collection in successive SQL deltas.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { storage } from './support/sqlite.js';
import { createAgentService } from '../src/backend/agent/service.js';
import { createRovoActions } from '../src/backend/agent/rovo.js';
import { createIntelligenceService } from '../src/backend/intelligence/service.js';

async function run() {
  const { db, service, sql, repo } = storage();
  const account = 'fixture-admin';
  const agent = createAgentService({ service });
  try {
    let session = await service.bootstrap(account, async () => true);
    async function send(command) {
      session = await service.mutate(account, { command, revision: session.revision, requestId: randomUUID() });
    }
    await send({ type: 'SEED_DEMO' });
    const campaign = session.workspace.campaigns.find((item) => item.status !== 'completed');
    for (let i = 0; i < 20; i++) {
      await send({ type: 'UPDATE_CAMPAIGN', campaignId: campaign.id, patch: { goal: `Measure replay ${i}` } });
    }
    assert.deepEqual((await service.load(account)).workspace.campaigns, session.workspace.campaigns);
    const execute = sql.executeRaw;
    let query;
    sql.executeRaw = (statement) => {
      query = statement;
      return execute(statement);
    };
    await repo.load();
    const rows = (await execute(query)).rows;
    console.log(`${rows.length} SQL rows, ${Buffer.byteLength(JSON.stringify(rows))} bytes as JSON`);
    async function time(name, operation) {
      const times = [];
      let result;
      for (let i = -30; i < 300; i++) {
        const start = performance.now();
        result = await operation();
        if (i >= 0) times.push(performance.now() - start);
      }
      times.sort((a, b) => a - b);
      console.log(`${name}: p50=${times[149].toFixed(3)}ms p95=${times[284].toFixed(3)}ms JSON=${Buffer.byteLength(JSON.stringify(result))}B`);
    }
    await time('SQLite SELECT', () => execute(query));
    await time('repository including SELECT', () => repo.load());
    await time('workspace.load service', () => service.load(account));
    await time('assistant.insights service', () => agent.insights(account, { focus: 'finance' }));

    // Separate the cost of the app's action handlers from the time spent in
    // Forge, network transport and Rovo chat. The in-memory fixture has no
    // hosted quota service or model. No task is prepared for confirmation.
    const actions = createRovoActions({
      agent, intelligence: createIntelligenceService({ service }), logger: {},
    });
    const context = { principal: { accountId: account, accountType: 'atlassian' } };
    const cases = {
      'enterprise-report': { department: 'finance', period: 'monthly' },
      'simulate-scenario': { kind: 'budget', entityId: 'finance', value: 50000 },
      'prepare-jira-task': { project: session.workspace.projects[0].key, title: 'Review delivery risks', priority: 'medium' },
    };
    for (const [key, inputs] of Object.entries(cases)) {
      await time(`local Rovo handler: ${key}`, async () => {
        const result = await actions[key](inputs, context);
        assert.equal(result.ok, true, `${key}: ${result.code}`);
        return result;
      });
    }
    assert.equal((await service.load(account)).revision, session.revision);
  } finally {
    db.close();
  }
}

run().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
