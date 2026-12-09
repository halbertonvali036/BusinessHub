import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import YAML from 'yaml';

/**
 * Manifest regressions for the Phase 8 Rovo integration.
 *
 * `forge lint` validates syntax, but it cannot tell us whether an MCP tool
 * points at a write action or whether app-level discovery metadata has drifted
 * over a documented length limit. These assertions make those guarantees part
 * of the normal test run.
 */

const manifest = YAML.parse(readFileSync(new URL('../manifest.yml', import.meta.url), 'utf8'));
const actionModules = manifest.modules.action ?? [];
const actions = new Map(actionModules.map((item) => [item.key, item]));

test('the app declares exactly one Rovo MCP server with valid limits', () => {
  const servers = manifest.modules['rovo:mcp'];
  assert.ok(Array.isArray(servers), 'rovo:mcp must be declared');
  assert.equal(servers.length, 1, 'an app can have at most one rovo:mcp module');

  const [server] = servers;
  assert.match(server.key, /^[a-zA-Z0-9_-]+$/);
  assert.ok(server.name.length > 0 && server.name.length <= 30, 'name must be at most 30 characters');
  assert.ok(Array.isArray(server.tools) && server.tools.length > 0);
  assert.ok(server.tools.length <= 50, 'at most 50 tools are allowed');
  assert.equal(new Set(server.tools).size, server.tools.length, 'tool keys must be unique');
});

test('every MCP tool is a declared, read-only action', () => {
  const tools = manifest.modules['rovo:mcp'][0].tools;
  for (const key of tools) {
    const action = actions.get(key);
    assert.ok(action, `${key} must be declared under modules.action`);
    assert.equal(action.actionVerb, 'GET', `${key} must not be able to write`);
    assert.ok(key.length < 64, `${key} must be shorter than 64 characters`);
  }
});

test('every action declares a valid input schema for Rovo and MCP', () => {
  // The documented types are string, integer, number and boolean. An implicit
  // (omitted) `inputs` map produces an unstable tool definition, so zero-input
  // actions must say `inputs: {}` explicitly.
  const types = new Set(['string', 'integer', 'number', 'boolean']);
  assert.ok(actionModules.length > 0);
  for (const action of actionModules) {
    assert.equal(typeof action.inputs, 'object', `${action.key} must declare inputs`);
    assert.ok(!Array.isArray(action.inputs), `${action.key} inputs must be a map`);
    for (const [name, input] of Object.entries(action.inputs)) {
      assert.match(name, /^[a-zA-Z0-9_-]+$/, `${action.key}.${name} is not a valid input name`);
      assert.ok(types.has(input.type), `${action.key}.${name} has an unsupported type ${input.type}`);
      assert.equal(typeof input.required, 'boolean', `${action.key}.${name} required must be boolean`);
      assert.ok(typeof input.title === 'string' && input.title.length > 0,
        `${action.key}.${name} needs a title`);
    }
  }

  for (const key of ['businesshub-business-overview', 'businesshub-executive-report']) {
    assert.deepEqual(actions.get(key).inputs, {}, `${key} is a zero-argument action`);
  }

  // Declared inputs must match what the Rovo wrapper normalises and what the
  // backend schemas accept. This guards against a manifest/handler drift.
  assert.deepEqual(Object.keys(actions.get('businesshub-simulate-scenario').inputs).sort(),
    ['entityId', 'kind', 'value']);
  assert.deepEqual(Object.keys(actions.get('businesshub-enterprise-report').inputs).sort(),
    ['department', 'from', 'period', 'to', 'workflowCode']);
});

test('MCP never exposes task preparation or creation', () => {
  const tools = manifest.modules['rovo:mcp'][0].tools;
  assert.equal(tools.includes('businesshub-prepare-task'), false,
    'confirmation codes must only be issued inside BusinessHub');
  assert.equal(tools.includes('businesshub-create-task'), false,
    'the write action must never be reachable from an MCP client');

  // The create capability is intentionally absent from every action module as
  // well; src/index.js still exports it for the resolver path, but Rovo chat
  // and MCP have no manifest route to it.
  assert.equal(actionModules.some((item) => /create-jira-task/.test(item.key)), false);
  assert.equal(actionModules.some((item) => /create-jira-task/.test(item.function)), false);
});

test('the Rovo agent only references actions that exist', () => {
  const [agent] = manifest.modules['rovo:agent'];
  assert.ok(agent, 'the BusinessHub AI agent must remain declared');
  for (const key of agent.actions) {
    assert.ok(actions.has(key), `${key} must be declared under modules.action`);
  }
  assert.ok(agent.actions.includes('businesshub-prepare-task'),
    'chat still offers the prepare step that leads the user to the in-app confirmation');
});

test('every action description fits the manifest limit', () => {
  // The hosted validator rejects an action `description` longer than 255
  // characters. `forge lint` reports it, but this keeps the failure local and
  // explains the otherwise cryptic rule name.
  for (const action of actionModules) {
    assert.ok((action.description ?? '').length <= 255,
      `${action.key} description must be 255 characters or fewer`);
  }
});

test('app.rovo discovery metadata is present and within limits', () => {
  const rovo = manifest.app?.rovo;
  assert.ok(rovo, 'app.rovo is required for rovo:mcp apps from 5 January 2027');
  assert.ok(typeof rovo.tag === 'string' && rovo.tag.length > 0 && rovo.tag.length <= 8);
  assert.ok(typeof rovo.description === 'string'
    && rovo.description.length > 0 && rovo.description.length <= 100);
  assert.ok(Array.isArray(rovo.keywords) && rovo.keywords.length > 0);
  const keywordLength = rovo.keywords.reduce((total, keyword) => total + keyword.length, 0);
  assert.ok(keywordLength <= 50, `combined keyword length is ${keywordLength}, limit is 50`);
});
