import { route } from '@forge/api';
import { requireThat } from './errors.js';

/** Jira directory requests use asUser(), honoring the caller's Browse users
 * permission and privacy rules. No emails or avatar URLs are returned. */
export function createDirectory(request) {
  async function get(path) {
    const response = await request(path, { headers: { Accept: 'application/json' } });
    requireThat(response.ok,
      'Jira directory access failed. Check Browse users permission and try again.', 'FORBIDDEN');
    return response.json();
  }
  const eligible = (user) => user?.active === true && user.accountType === 'atlassian';
  return {
    async eligibleUser(accountId) {
      const user = await get(route`/rest/api/3/user?accountId=${accountId}`);
      return user.accountId === accountId && eligible(user);
    },
    async search(query, startAt) {
      const users = await get(route`/rest/api/3/user/search?query=${query}&startAt=${startAt}&maxResults=25`);
      requireThat(Array.isArray(users), 'Jira returned an invalid user list.', 'UNAVAILABLE');
      return {
        users: users.filter(eligible).map(({ accountId, displayName }) => ({ accountId, displayName })),
        next: users.length === 25 && startAt < 1000 ? startAt + 25 : null,
      };
    },
  };
}
