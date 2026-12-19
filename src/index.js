import Resolver from '@forge/resolver';
import api, { NeedsAuthenticationError, route } from '@forge/api';
import sql from '@forge/sql';
import { identity } from './backend/access.js';
import { WorkspaceError } from './backend/errors.js';
import { migrate, ensureIntelligenceSchema } from './backend/migrations.js';
import { createRevisionRepository } from './backend/repository.js';
import { createWorkspaceService } from './backend/service.js';
import { createJiraApi } from './backend/jira/api.js';
import { createJiraService } from './backend/jira/service.js';
import { createConfirmationStore } from './backend/agent/confirmation.js';
import { createAgentService } from './backend/agent/service.js';
import { createRovoActions } from './backend/agent/rovo.js';
import { createDirectory } from './backend/directory.js';
import { createRoleConsole } from './backend/roles.js';
import { createIntelligenceService } from './backend/intelligence/service.js';
import { createIntelligenceQuota } from './backend/intelligence/quota.js';
import { createRiskMonitor } from './backend/risk-monitor.js';

const resolver = new Resolver();
// A fresh installation has no tables until migrate() runs, and migrate() runs
// from initialise and the hourly trigger. Passing it here lets the first read on
// a new site create the schema instead of reporting a storage failure.
const repository = createRevisionRepository(sql, { ensureSchema: migrate });
const monitorRisks = createRiskMonitor(repository);
const directory = createDirectory((path, options) => api.asUser().requestJira(path, options));
const service = createWorkspaceService(repository, { eligibleUser: directory.eligibleUser });
const roleConsole = createRoleConsole({ service, directory });
const jira = createJiraService(repository, createJiraApi((path, options) => api.asUser().requestJira(path, options)));
const confirmations = createConfirmationStore(sql);
const agent = createAgentService({ service, jira, confirmations });
const intelligence = createIntelligenceService({ service,
  consume: createIntelligenceQuota(sql, Date.now, ensureIntelligenceSchema) });

function define(key, execute) {
  resolver.define(key, async ({ context, payload }) => {
    try {
      const account = identity(context);
      return { ok: true, data: await execute(account, payload) };
    } catch (error) {
      // Forge must handle this SDK signal itself so it can offer user consent.
      if (error instanceof NeedsAuthenticationError) throw error;
      if (error instanceof WorkspaceError) {
        return { ok: false, code: error.code, message: error.message };
      }
      // SDK exceptions can embed SQL parameters. Never log the raw exception.
      console.error(`BusinessHub resolver failed: ${key}`);
      return { ok: false, code: 'UNAVAILABLE', message: 'BusinessHub storage is not ready or temporarily unavailable.' };
    }
  });
}

define('workspace.load', (account) => service.load(account));
define('workspace.mutate', (account, payload) => service.mutate(account, payload));
define('workspace.members', (account) => service.members(account));
define('workspace.audit', (account, payload) => service.audit(account, payload?.before));
for (const method of ['load', 'search', 'members', 'history', 'save']) {
  define(`roles.${method}`, (account, payload) => roleConsole[method](account, payload));
}
define('jira.projects', jira.projects);
define('jira.types', jira.types);
define('jira.connect', jira.connect);
define('jira.options', jira.options);
define('jira.assignees', jira.assignees);
define('jira.create', jira.create);
define('jira.recover', jira.recover);
define('jira.inspect', jira.inspect);
define('jira.sync', jira.sync);
define('jira.transition', jira.transition);
// Phase 4: real, permission-filtered analysis for the in-app AI page. These are
// read-only except for the explicit prepare/confirm pair, which reuses the same
// validated workspace command path as the rest of the app.
define('assistant.insights', agent.insights);
define('intelligence.report', (account, payload) => intelligence.report(account, payload, { localized: true }));
define('intelligence.scenario', intelligence.scenario);
define('assistant.prepareTask', agent.prepareTask);
define('assistant.confirmTask', agent.confirmTask);
define('workspace.bootstrap', (account) => service.bootstrap(account, async () => {
  // Query Jira as the caller. The frontend provides neither identity nor proof
  // of Jira administration; the result must say this caller has ADMINISTER.
  const response = await api.asUser().requestJira(route`/rest/api/3/mypermissions?permissions=ADMINISTER`, {
    headers: { Accept: 'application/json' },
  });
  if (!response.ok) return false;
  const body = await response.json();
  if (body.permissions?.ADMINISTER?.havePermission !== true) return false;
  await migrate();
  return true;
}));

export const handler = resolver.getDefinitions();

/* ------------------------------------------------------------------------ *
 * Rovo agent and Rovo MCP actions.
 *
 * Rovo calls a Forge function with (payload, context). The Atlassian account is
 * taken only from the trusted function context; any account ID the model puts
 * in `payload` is ignored. The action key is fixed here per function, so the
 * model cannot ask for a capability that was not declared in the manifest.
 *
 * `createRovoActions` also removes the runtime envelope Rovo adds to the
 * payload (`context`, `contextToken`, `orgId`). Leaving `contextToken` in the
 * payload made every hosted invocation fail strict input validation, which is
 * why Rovo reported a generic invalid request instead of business data.
 * ------------------------------------------------------------------------ */
const rovoActions = createRovoActions({
  agent,
  intelligence,
  // `NeedsAuthenticationError` asks the platform to show its OAuth consent UI;
  // it must be rethrown rather than converted into a JSON error envelope.
  isConsentError: (error) => error instanceof NeedsAuthenticationError,
});

export const businessOverview = rovoActions['business-overview'];
export const enterpriseReport = rovoActions['enterprise-report'];
export const simulateScenario = rovoActions['simulate-scenario'];
export const financialAnalysis = rovoActions['financial-analysis'];
export const deliveryRisks = rovoActions['delivery-risks'];
export const workloadAnalysis = rovoActions['workload-analysis'];
export const campaignAnalysis = rovoActions['campaign-analysis'];
export const salesAnalysis = rovoActions['sales-analysis'];
export const workflowAnalysis = rovoActions['workflow-analysis'];
export const executiveReport = rovoActions['executive-report'];
export const prepareJiraTask = rovoActions['prepare-jira-task'];
// Kept for the resolver path and future wiring. It is deliberately absent from
// every manifest module, so chat and MCP cannot reach it.
export const createJiraTask = rovoActions['create-jira-task'];

export async function migrateStorage() {
  try {
    await migrate();
    await repository.compact();
    console.info('BusinessHub SQL maintenance completed.');
  } catch {
    console.error('BusinessHub schema migration failed.');
    // Report invocation failure without SQL SDK internals.
    throw new Error('BusinessHub schema migration failed.');
  }
}

export async function scanRisks() {
  try {
    const created = await monitorRisks();
    console.info(`BusinessHub scheduled risk scan completed (${created} new alerts).`);
  } catch {
    throw new Error('BusinessHub risk scan failed.');
  }
}
