import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { transformSync } from 'esbuild';
import Renderer, { act } from 'react-test-renderer';
import { storage } from './support/sqlite.js';
import { createRoleConsole } from '../src/backend/roles.js';
import * as consoleI18n from '../src/console/i18n.js';
import { roles } from '../src/backend/access.js';

const require = createRequire(join(process.cwd(), 'package.json'));

/** Execute the actual UI Kit component and hooks, substituting only the
 * Atlassian renderer and transport. This is not a hosted Jira UI test. */
async function mount() {
  const store = storage();
  await store.service.bootstrap('console-admin', async () => true);
  const service = createRoleConsole({
    service: store.service,
    directory: { search: async () => ({
      users: [{ accountId: 'new-user', displayName: 'New User' }], next: null,
    }) },
  });
  const calls = [];
  let tree;
  let node;
  const names = ['Button', 'ButtonGroup', 'DynamicTable', 'Heading', 'Inline', 'Label', 'Lozenge',
    'Modal', 'ModalBody', 'ModalFooter', 'ModalHeader', 'ModalTitle', 'ModalTransition',
    'SectionMessage', 'Select', 'Spinner', 'Stack', 'Text', 'Textfield', 'User'];
  const kit = { ...Object.fromEntries(names.map((name) => [name, name])),
    default: { render: (element) => { node = element; } }, __esModule: true };
  const bridge = {
    invoke: async (key, payload) => {
      calls.push({ key, payload });
      try {
        const data = key === 'workspace.mutate'
          ? await store.service.mutate('console-admin', payload)
          : await service[key.slice(6)]('console-admin', payload);
        return { ok: true, data };
      }
      catch (error) { return { ok: false, message: error.message }; }
    },
    rovo: { isEnabled: async () => true, open: async () => calls.push({ key: 'rovo.open' }) },
    router: { getUrl: async () => new URL('https://example.test/app'), navigate: async () => {} },
  };
  const compiled = transformSync(readFileSync('src/console/index.jsx', 'utf8'), {
    loader: 'jsx', format: 'cjs', target: 'node22',
  }).code;
  // Only our local source is evaluated, with fixed mocked imports.
  new Function('require', compiled)((name) =>
    name === '@forge/react' ? kit : name === '@forge/bridge' ? bridge
      : name === './i18n.js' ? consoleI18n
        : name === '../intelligence/index.jsx' ? { default: () => null, __esModule: true } : require(name));
  await act(async () => { tree = Renderer.create(node); });
  const button = (text) => tree.root.findAllByType('Button')
    .find((item) => item.props.children === text);
  async function click(text) {
    const item = button(text);
    assert.ok(item, `Missing button: ${text}`);
    assert.notEqual(item.props.isDisabled, true, `Button disabled: ${text}`);
    await act(async () => { await item.props.onClick(); });
  }
  async function select(id, value) {
    const item = tree.root.findAllByType('Select').find((item) => item.props.inputId === id);
    await act(async () => { item.props.onChange({ value }); });
  }
  return { ...store, tree, calls, button, click, select };
}

test('UI Kit preview for all eight roles disables writes and launches, then restores admin controls', async () => {
  const fixture = await mount();
  try {
    const revision = (await fixture.service.load('console-admin')).revision;
    for (const role of roles) {
      await fixture.select('preview-role', role);
      await fixture.click('Enter Preview');
      assert.ok(fixture.tree.root.findAllByType('SectionMessage')
        .some((item) => item.props.title === 'Read-only role preview'));
      assert.equal(fixture.button('Members'), undefined);
      assert.equal(fixture.button('History'), undefined);
      assert.equal(fixture.button('Intelligence'), undefined);
      assert.equal(fixture.button('Open BusinessHub AI in Rovo').props.isDisabled, true);
      assert.equal(fixture.button('overview').props.isDisabled, true);
      assert.equal(fixture.button('Review assignment'), undefined);
      await fixture.click('Permissions');
      await fixture.click('Exit Preview');
      assert.ok(fixture.button('Members'));
    }
    assert.equal(fixture.calls.some(({ key }) => key === 'roles.save' || key === 'rovo.open'), false);
    assert.equal((await fixture.service.load('console-admin')).revision, revision);
  } finally {
    await act(async () => fixture.tree.unmount());
    fixture.db.close();
  }
});

test('UI Kit switches account language without losing the active tab or granting access', async () => {
  const fixture = await mount();
  try {
    await fixture.click('Permissions');
    await fixture.select('console-language', 'tr');
    assert.ok(fixture.button('Üyeler'));
    assert.equal(fixture.button('İzinler').props.appearance, 'primary');
    const session = await fixture.service.load('console-admin');
    assert.equal(session.workspace.settings.language, 'tr');
    assert.equal(session.role, 'admin');
    assert.deepEqual(fixture.calls.find(({ key }) => key === 'workspace.mutate').payload.command,
      { type: 'UPDATE_SETTINGS', patch: { language: 'tr' } });
    await fixture.select('console-language', 'en');
    assert.equal(fixture.button('Permissions').props.appearance, 'primary');
  } finally {
    await act(async () => fixture.tree.unmount());
    fixture.db.close();
  }
});

test('UI Kit searches an eligible user and requires review before saving role and department', async () => {
  const fixture = await mount();
  try {
    await fixture.click('Members');
    await act(async () => fixture.tree.root.findByType('Textfield')
      .props.onChange({ target: { value: 'New User' } }));
    await fixture.click('Search Atlassian users');
    await fixture.click('Select user');
    await fixture.select('assigned-role', 'finance');
    await fixture.select('assigned-department', 'marketing');
    await fixture.click('Review assignment');
    assert.equal(fixture.calls.some(({ key }) => key === 'roles.save'), false);
    await fixture.click('Confirm assignment');
    const member = (await fixture.service.members('console-admin')).find((item) => item.account === 'new-user');
    assert.equal(member.role, 'finance');
    assert.equal(member.departmentId, 'marketing');
    assert.equal(fixture.calls.filter(({ key }) => key === 'roles.save').length, 1);
    assert.equal((await fixture.service.roleHistory('console-admin')).length, 1);
  } finally {
    await act(async () => fixture.tree.unmount());
    fixture.db.close();
  }
});
