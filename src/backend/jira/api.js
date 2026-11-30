import { route } from '@forge/api';
import { requireThat, WorkspaceError } from '../errors.js';

export const LINK_PROPERTY = 'businesshub.delivery-link';
export const numericId = (value) => typeof value === 'string' && /^\d{1,24}$/.test(value);
export const issueKey = (value) => typeof value === 'string' && /^[A-Z][A-Z0-9_]{0,63}-\d{1,24}$/.test(value);

export class JiraError extends WorkspaceError {
  constructor(status, message) {
    super('JIRA_ERROR', message);
    this.status = status;
  }
}

/** Jira v3 descriptions use ADF. Treat task content only as plain text. */
export function descriptionDocument(text) {
  return {
    type: 'doc', version: 1,
    content: text.split(/\r\n?|\n/).map((line) => ({
      type: 'paragraph', ...(line ? { content: [{ type: 'text', text: line }] } : {}),
    })),
  };
}

export function createJiraApi(requestJira) {
  async function send(path, method = 'GET', body, expectedStatus) {
    const response = await requestJira(path, {
      method, headers: { Accept: 'application/json', ...(body ? { 'Content-Type': 'application/json' } : {}) },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
    if (!response.ok) {
      const messages = {
        400: 'Jira rejected the request. Check the issue type, create fields or available transitions.',
        401: 'Jira authorization is required. Reopen BusinessHub and grant access if prompted.',
        403: 'Your Jira account does not have permission for this action.',
        404: 'This Jira project or issue is unavailable to your account.',
        422: 'Jira rejected the field values or workflow transition.',
        429: 'Jira is rate-limiting requests. Wait before trying again.',
      };
      throw new JiraError(response.status, messages[response.status] ?? 'Jira could not confirm the request.');
    }
    requireThat(!expectedStatus || response.status === expectedStatus,
      'Jira returned an unexpected result.', 'JIRA_ERROR');
    return response.status === 204 ? undefined : response.json();
  }

  async function permissions(projectId, keys) {
    const params = new URLSearchParams({ projectId, permissions: keys.join(',') });
    const result = await send(route`/rest/api/3/mypermissions?${params}`);
    return keys.every((key) => result.permissions?.[key]?.havePermission === true);
  }

  function page(result) {
    requireThat(Array.isArray(result?.values), 'Jira returned an unexpected page.', 'JIRA_ERROR');
    const start = Number(result.startAt ?? 0);
    const step = Number(result.maxResults ?? result.values.length);
    return {
      values: result.values,
      next: result.isLast === false && step > 0 ? start + step
        : result.isLast == null && step > 0 && Number(result.total) > start + step ? start + step : null,
    };
  }

  return {
    permissions,
    async projects(query, startAt) {
      const params = new URLSearchParams({ query, startAt: String(startAt), maxResults: '25' });
      const result = page(await send(route`/rest/api/3/project/search?${params}`));
      return {
        projects: result.values.filter((item) => numericId(item.id))
          .map(({ id, key, name }) => ({ id, key, name })),
        next: result.next,
      };
    },
    async project(id) {
      const item = await send(route`/rest/api/3/project/${id}`);
      requireThat(String(item.id) === id && typeof item.key === 'string', 'Jira returned a different project.', 'JIRA_ERROR');
      return { id, key: item.key, name: item.name };
    },
    async issueTypes(id, startAt) {
      const params = new URLSearchParams({ maxResults: '50', startAt: String(startAt) });
      const data = await send(route`/rest/api/3/issue/createmeta/${id}/issuetypes?${params}`);
      const result = page({ ...data, values: data.issueTypes ?? data.values });
      return {
        types: result.values.filter((item) => !item.subtask && numericId(item.id))
          .map(({ id: typeId, name }) => ({ id: typeId, name })),
        next: result.next,
      };
    },
    async createFields(id, type) {
      const fields = Object.create(null);
      let start = 0;
      // Metadata is paged. Never ignore a required field on a later page.
      for (let count = 0; count < 10; count++) {
        const params = new URLSearchParams({ maxResults: '50', startAt: String(start) });
        const result = await send(route`/rest/api/3/issue/createmeta/${id}/issuetypes/${type}?${params}`);
        // Jira's per-issue-type metadata returns a paged `fields` array.
        // Accept `values` too for sites returning the shared PageBean shape.
        const resultPage = page({ ...result, values: result.fields ?? result.values });
        for (const field of resultPage.values) fields[field.fieldId ?? field.key] = field;
        if (resultPage.next == null) return fields;
        requireThat(resultPage.next > start, 'Jira returned an invalid metadata page.', 'JIRA_ERROR');
        start = resultPage.next;
      }
      throw new WorkspaceError('JIRA_ERROR', 'This issue type has too many create fields. Select a simpler issue type.');
    },
    async assignees(id, filters) {
      const params = new URLSearchParams({ project: id, maxResults: filters.accountId ? '1000' : '50', ...filters });
      const items = await send(route`/rest/api/3/user/assignable/search?${params}`);
      requireThat(Array.isArray(items), 'Jira returned an unexpected assignee list.', 'JIRA_ERROR');
      return items.filter((user) => user.active && user.accountType !== 'app' && typeof user.accountId === 'string')
        .map(({ accountId, displayName }) => ({ accountId, name: displayName }));
    },
    createIssue: (fields, marker) => send(route`/rest/api/3/issue`, 'POST', {
      fields, properties: [{ key: LINK_PROPERTY, value: { marker } }],
    }, 201),
    issue(id) {
      const params = new URLSearchParams({ fields: 'status,project,updated', properties: LINK_PROPERTY });
      return send(route`/rest/api/3/issue/${id}?${params}`);
    },
    async searchCreated(projectId, marker) {
      // Only numeric project IDs and server-generated markers enter JQL.
      requireThat(numericId(projectId) && /^bh-[a-f0-9]{32}$/.test(marker), 'Invalid Jira correlation marker.');
      const result = await send(route`/rest/api/3/search/jql`, 'POST', {
        jql: `project = ${projectId} AND labels = "${marker}"`, fields: ['project'], maxResults: 2,
      });
      requireThat(Array.isArray(result.issues) && result.issues.length <= 1 && !result.nextPageToken &&
        result.isLast !== false, 'More than one Jira issue may match. No link was changed.', 'JIRA_CONFLICT');
      return result.issues[0]?.id ?? null;
    },
    async transitions(id) {
      const result = await send(route`/rest/api/3/issue/${id}/transitions?expand=transitions.fields`);
      requireThat(Array.isArray(result.transitions), 'Jira returned unexpected transitions.', 'JIRA_ERROR');
      return result.transitions.filter((item) => numericId(item.id) && numericId(item.to?.id) &&
        item.isAvailable !== false &&
        (!item.hasScreen || (item.fields && !Object.values(item.fields).some((field) => field.required && !field.hasDefaultValue))))
        .map(({ id: transitionId, name, to }) => ({ id: transitionId, name, statusId: to.id, statusName: to.name }));
    },
    transition: (id, transition) => send(route`/rest/api/3/issue/${id}/transitions`, 'POST', { transition: { id: transition } }, 204),
  };
}
