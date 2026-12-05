import { useCallback, useEffect, useState } from 'react';
import { ShieldCheck } from 'lucide-react';
import { useBusinessHub } from '../../context/BusinessHubContext';
import { repository, RepositoryError } from '../../services/repository';
import type { WorkspaceRole } from '../../services/repository';
import { Button } from '../ui/Button';
import { Card, CardBody, CardHeader } from '../ui/Card';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { Input, Select } from '../ui/Input';
import { t } from '../../i18n';

const roles: Array<{ value: WorkspaceRole; label: string }> = [
  { value: 'admin', label: 'Administrator' }, { value: 'hr', label: 'HR Manager' },
  { value: 'marketing', label: 'Marketing Manager' }, { value: 'finance', label: 'Finance Manager' },
  { value: 'sales', label: 'Sales Manager' }, { value: 'operations', label: 'Operations Manager' },
  { value: 'employee', label: 'Employee' }, { value: 'viewer', label: 'Viewer' },
];

export function AccessManagement() {
  const { dispatch, accountId, busy, toast } = useBusinessHub();
  const [accounts, setAccounts] = useState<Array<{ account: string; role: WorkspaceRole }>>([]);
  const [account, setAccount] = useState('');
  const [role, setRole] = useState<WorkspaceRole>('viewer');
  const [error, setError] = useState('');
  const [pending, setPending] = useState<{ account: string; role: WorkspaceRole | null } | null>(null);
  const refresh = useCallback(async () => {
    try {
      setAccounts(await repository.members());
      setError('');
    } catch (reason) {
      setError(reason instanceof RepositoryError ? reason.message : 'Could not load workspace members.');
    }
  }, []);
  useEffect(() => { void refresh(); }, [refresh]);

  return (
    <Card>
      <CardHeader title={t("Roles and permissions")} icon={ShieldCheck}
        description={t("Grant a role to a known Atlassian account ID. The account must sign in to Jira to use it.")} />
      <CardBody className="space-y-4">
        {error && <p role="alert" className="text-xs text-danger">{t(error)}</p>}
        <form className="space-y-3" onSubmit={(event) => {
          event.preventDefault();
          if (account.trim() && account.trim() !== accountId) setPending({ account: account.trim(), role });
        }}>
          <Input label={t("Atlassian account ID")} value={account} required maxLength={128}
            onChange={(event) => setAccount(event.currentTarget.value)} />
          <Select label={t("Workspace role")} value={role} options={roles}
            onChange={(event) => setRole(event.currentTarget.value as WorkspaceRole)} />
          <Button type="submit" disabled={busy || !account.trim() || account.trim() === accountId}>{t("Review access change")}</Button>
        </form>
        <ul className="max-h-64 divide-y divide-line overflow-auto text-xs">
          {accounts.map((member) => (
            <li key={member.account} className="flex flex-wrap items-center justify-between gap-2 py-2">
              <span className="min-w-0 break-all">
                {member.account} · {t(roles.find((item) => item.value === member.role)?.label ?? '')}
              </span>
              {member.account !== accountId && <Button size="xs" disabled={busy}
                onClick={() => setPending({ account: member.account, role: null })}>{t("Revoke")}</Button>}
            </li>
          ))}
        </ul>
      </CardBody>
      <ConfirmDialog open={Boolean(pending)} title={t(pending?.role ? 'Grant workspace access?' : 'Revoke workspace access?')}
        description={pending?.role
          ? `${pending?.account ?? ''} · ${pending.role}`
          : t('{account} · Remove all workspace access', { account: pending?.account ?? '' })}
        confirmLabel={t(pending?.role ? 'Grant access' : 'Revoke access')}
        onCancel={() => setPending(null)}
        onConfirm={async () => {
          if (!pending || !await dispatch({ type: 'SET_ROLE', ...pending })) return;
          setPending(null);
          setAccount('');
          toast('Access updated');
          await refresh();
        }} />
    </Card>
  );
}
