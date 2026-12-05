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
import { actionAccount } from './backend/agent/context.js';
import { createDirectory } from './backend/directory.js';
import { createRoleConsole } from './backend/roles.js';
import { createIntelligenceService } from './backend/intelligence/service.js';
import { createIntelligenceQuota } from './backend/intelligence/quota.js';
import { createRiskMonitor } from './backend/risk-monitor.js';

const resolver = new Resolver();
const repository = createRevisionRepository(sql);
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
 * Rovo agent actions.
 *
 * Rovo calls a Forge function with (payload, context). The Atlassian account is
 * taken only from the trusted function context; any account ID the model puts
 * in `payload` is ignored. The action key is fixed here per function, so the
 * model cannot ask for a capability that was not declared in the manifest.
 * ------------------------------------------------------------------------ */
function rovoAction(key) {
  return async (payload, context) => {
    try {
      // The same wrapper serves Rovo chat actions and the read-only tools
      // exposed through `rovo:mcp`. Both arrive with a trusted Forge context;
      // if an MCP client cannot supply one, `actionAccount` fails closed with
      // FORBIDDEN rather than falling back to an app identity.
      const account = actionAccount(context);
      // Model-visible codes are not proof of human consent. Writes are
      // deliberately restricted to the resolver reached by the confirmation
      // dialog; chat can suggest a task but cannot authorize its own proposal.
      if (key === 'create-jira-task') {
        throw new WorkspaceError('FORBIDDEN',
          'Confirm task creation in the BusinessHub AI page. Chat cannot authorize a write.');
      }
      // These tools share the identity boundary but use a bounded evidence
      // document instead of returning an entire workspace to the model.
      const { context: _runtime, ...inputs } = payload ?? {};
      if (key === 'prepare-jira-task') {
        return { ok: true, action: key, data: {
          preview: await agent.previewTask(account, payload),
          instruction: 'Show this proposal. To create it, open BusinessHub Intelligence in the project role console or BusinessHub AI, enter the proposal, and review and confirm it there. Nothing has been created.',
        } };
      }
      const data = key === 'enterprise-report' ? await intelligence.report(account, inputs)
        : key === 'simulate-scenario' ? await intelligence.scenario(account, inputs)
          : await agent.action(key, account, payload);
      return { ok: true, action: key, data };
    } catch (error) {
      if (error instanceof NeedsAuthenticationError) throw error;
      if (error instanceof WorkspaceError) {
        return { ok: false, action: key, code: error.code, message: error.message };
      }
      console.error(`BusinessHub Rovo action failed: ${key}`);
      return {
        ok: false, action: key, code: 'UNAVAILABLE',
        message: 'BusinessHub could not complete that request. Try again from the BusinessHub AI page.',
      };
    }
  };
}

export const businessOverview = rovoAction('business-overview');
export const enterpriseReport = rovoAction('enterprise-report');
export const simulateScenario = rovoAction('simulate-scenario');
export const financialAnalysis = rovoAction('financial-analysis');
export const deliveryRisks = rovoAction('delivery-risks');
export const workloadAnalysis = rovoAction('workload-analysis');
export const campaignAnalysis = rovoAction('campaign-analysis');
export const salesAnalysis = rovoAction('sales-analysis');
export const workflowAnalysis = rovoAction('workflow-analysis');
export const executiveReport = rovoAction('executive-report');
export const prepareJiraTask = rovoAction('prepare-jira-task');
export const createJiraTask = rovoAction('create-jira-task');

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
