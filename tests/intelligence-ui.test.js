import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { transformSync } from 'esbuild';
import React from 'react';
import Renderer, { act } from 'react-test-renderer';
import { storage } from './support/sqlite.js';
import { createIntelligenceService } from '../src/backend/intelligence/service.js';
import * as consoleI18n from '../src/console/i18n.js';
import { createAgentService } from '../src/backend/agent/service.js';

const require = createRequire(join(process.cwd(), 'package.json'));
async function mount(role = 'admin') {
  const store = storage();
  await store.service.bootstrap('owner', async () => true);
  async function send(command) {
    return store.service.mutate('owner', { command, requestId: randomUUID(), revision: (await store.service.load('owner')).revision });
  }
  await send({ type: 'SEED_DEMO' });
  await send({ type: 'SET_ROLE', account: 'reader', role });
  const service = createIntelligenceService({ service: store.service });
  const agent = createAgentService({ service: store.service, confirmations: store.confirmations, jira: { create: async () => { throw new Error('not connected'); } } });
  const calls = [];
  const kit = Object.fromEntries(['Button', 'ButtonGroup', 'CodeBlock', 'DatePicker', 'DynamicTable', 'Heading',
    'Label', 'Lozenge', 'SectionMessage', 'Select', 'Spinner', 'Stack', 'Text', 'Textfield',
    'Modal', 'ModalHeader', 'ModalTitle', 'ModalBody', 'ModalFooter', 'ModalTransition'].map((name) => [name, name]));
  const bridge = {
    invoke: async (key, payload) => {
      calls.push({ key, payload });
      try {
        const data = key.startsWith('intelligence.')
          ? await service[key.split('.')[1]]('reader', payload)
          : await agent[key.split('.')[1]]('reader', payload);
        return { ok: true, data };
      } catch (e) { return { ok: false, message: e.message }; }
    },
    rovo: { isEnabled: async () => true, open: async (payload) => calls.push({ key: 'rovo.open', payload }) },
    router: { navigate: async () => {} },
  };
  const compiled = transformSync(readFileSync('src/intelligence/index.jsx', 'utf8'), { loader: 'jsx', format: 'cjs' }).code;
  const module = { exports: {} };
  new Function('require', 'module', 'exports', compiled)((name) =>
    name === '@forge/react' ? kit : name === '@forge/bridge' ? bridge
      : name === '../console/i18n.js' ? consoleI18n : require(name), module, module.exports);
  let tree;
  await act(async () => { tree = Renderer.create(React.createElement(module.exports.default)); });
  async function click(text) {
    const button = tree.root.findAllByType('Button').find((x) => x.props.children === text);
    assert.ok(button, `Missing ${text}`); assert.notEqual(button.props.isDisabled, true);
    await act(async () => { await button.props.onClick(); });
  }
  async function select(id, value) {
    await act(async () => { tree.root.findAllByType('Select').find((x) => x.props.inputId === id).props.onChange({ value }); });
  }
  return { ...store, tree, calls, click, select, close: async () => { await act(async () => tree.unmount()); store.db.close(); } };
}
test('native intelligence views load real projected data and compare scenarios without writes', async () => {
  const f = await mount();
  try {
    const before = (await f.service.load('owner')).revision;
    for (const tab of ['Risk centre', 'Dependencies', 'Reports', 'Evidence', 'Scenarios']) await f.click(tab);
    await f.select('entity', 'marketing');
    await act(async () => f.tree.root.findAllByType('Textfield').find((x) => x.props.id === 'value')
      .props.onChange({ target: { value: '100' } }));
    await f.click('Compare scenario');
    const table = f.tree.root.findByType('DynamicTable');
    assert.equal(table.props.rows.length, 1);
    assert.equal((await f.service.load('owner')).revision, before);
    await f.click('Overview'); await f.click('Analyze in Rovo');
    assert.ok(f.calls.some((x) => x.key === 'rovo.open' && x.payload.agentKey === 'businesshub-ai'));
  } finally { await f.close(); }
});
test('viewer intelligence has no task preparation control and no financial report', async () => {
  const f = await mount('viewer');
  try {
    await f.click('Action centre');
    assert.ok(!f.tree.root.findAllByType('Button').some((x) => x.props.children === 'Prepare individually reviewed task'));
    await f.click('Reports');
    const report = JSON.parse(f.tree.root.findByType('CodeBlock').props.text);
    assert.equal(report.financial, null); assert.equal(report.forecast.status, 'restricted');
  } finally { await f.close(); }
});
test('native action preview requires typed code and commits once', async () => {
  const f = await mount();
  try {
    const project = (await f.service.load('reader')).workspace.projects[0];
    await f.click('Action centre');
    for (const [id, value] of [['title', 'Review delayed campaign dependencies'], ['project', project.key]]) {
      await act(async () => f.tree.root.findAllByType('Textfield').find((x) => x.props.id === id)
        .props.onChange({ target: { value } }));
    }
    await f.click('Prepare individually reviewed task');
    const confirm = () => f.tree.root.findAllByType('Button').find((x) => x.props.children === 'Confirm creation');
    assert.equal(confirm().props.isDisabled, true);
    const stored = f.db.prepare('SELECT code FROM bh_agent_confirmation').get();
    await act(async () => f.tree.root.findAllByType('Textfield').find((x) => x.props.id === 'code')
      .props.onChange({ target: { value: stored.code } }));
    await f.click('Confirm creation');
    const tasks = (await f.service.load('reader')).workspace.tasks.filter((t) => t.title === 'Review delayed campaign dependencies');
    assert.equal(tasks.length, 1);
    assert.equal(f.calls.filter((x) => x.key === 'assistant.confirmTask').length, 1);
  } finally { await f.close(); }
});
