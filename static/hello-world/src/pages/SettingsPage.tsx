import { useState } from 'react';
import {
  Building2,
  Check,
  Database,
  Download,
  Globe2,
  Layers,
  Link2,
  Palette,
  RotateCcw,
  Save,
  ShieldCheck,
  UserRound,
} from 'lucide-react';
import { useBusinessHub } from '../context/BusinessHubContext';
import { AccessManagement } from '../components/settings/AccessManagement';
import { AuditTrail } from '../components/settings/AuditTrail';
import type { DepartmentId, NotificationPreferences, ThemeMode } from '../types';
import { cn } from '../utils/cn';
import { formatDateTime } from '../utils/format';
import { Badge, StatusBadge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Card, CardBody, CardHeader } from '../components/ui/Card';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { Input, Select } from '../components/ui/Input';
import { PageHeader } from '../components/ui/PageHeader';
import { Toggle } from '../components/ui/Toggle';
import { t } from '../i18n';
import { LanguageSwitcher } from '../components/i18n/LanguageSwitcher';

const DEPARTMENTS: Array<{ value: DepartmentId; label: string }> = [
  { value: 'hr', label: 'People & Culture' },
  { value: 'marketing', label: 'Marketing' },
  { value: 'sales', label: 'Sales & CRM' },
  { value: 'finance', label: 'Finance' },
  { value: 'operations', label: 'Business Operations' },
];

const TIMEZONES = [
  'Europe/London',
  'Europe/Berlin',
  'Europe/Dublin',
  'America/New_York',
  'America/Chicago',
  'America/Los_Angeles',
  'Asia/Singapore',
  'Asia/Tokyo',
  'Australia/Sydney',
  'UTC',
];

const THEME_OPTIONS: Array<{ id: ThemeMode; label: string; description: string }> = [
  { id: 'light', label: 'Light', description: 'Bright surfaces for daytime work.' },
  { id: 'dark', label: 'Dark', description: 'Low-light navy interface.' },
  { id: 'system', label: 'System', description: 'Follow your operating system.' },
];

const NOTIFICATION_LABELS: Array<{
  key: keyof NotificationPreferences;
  label: string;
  description: string;
}> = [
  {
    key: 'budgetApprovals',
    label: 'Budget approvals',
    description: 'Requests submitted, approved or rejected.',
  },
  {
    key: 'campaignUpdates',
    label: 'Campaign updates',
    description: 'Status changes across the campaign workflow.',
  },
  {
    key: 'taskAssignments',
    label: 'Task assignments',
    description: 'Tasks assigned to you or moved to review.',
  },
  {
    key: 'riskAlerts',
    label: 'Proactive risk alerts',
    description: 'In-app alerts for risks in departments you can access.',
  },
];

export function SettingsPage() {
  const { state, dispatch, toast, savedAt, role, busy } = useBusinessHub();
  const [profile, setProfile] = useState(state.settings.profile);
  const [profileError, setProfileError] = useState('');
  const [orgName, setOrgName] = useState(state.settings.orgName);
  const [timezone, setTimezone] = useState(state.settings.timezone);
  const [resetOpen, setResetOpen] = useState(false);
  const [mergeOpen, setMergeOpen] = useState(false);
  const [departmentId, setDepartmentId] = useState<DepartmentId>('hr');
  const department = state.departments.find((item) => item.id === departmentId);
  const [departmentName, setDepartmentName] = useState(department?.name ?? '');

  const saveProfile = async () => {
    if (profile.name.trim().length < 2) {
      setProfileError('Enter your full name.');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(profile.email.trim())) {
      setProfileError('Enter a valid email address.');
      return;
    }
    setProfileError('');
    if (!await dispatch({
      type: 'UPDATE_SETTINGS',
      patch: {
        profile: {
          ...profile,
          name: profile.name.trim(),
          email: profile.email.trim(),
          role: profile.role.trim() || 'Team member',
        },
      },
    })) return;
    toast('Profile saved', 'success', 'Your name and role now appear across the workspace.');
  };

  const saveOrganisation = async () => {
    if (orgName.trim().length < 2) {
      toast('Organisation name is too short', 'error', 'Use at least two characters.');
      return;
    }
    if (!await dispatch({
      type: 'UPDATE_SETTINGS',
      patch: role === 'admin' ? { orgName: orgName.trim(), currency: 'USD', timezone } : { timezone },
    })) return;
    toast('Organisation updated', 'success', 'Regional preferences have been saved.');
  };

  const updateNotification = (key: keyof NotificationPreferences, value: boolean) => {
    dispatch({
      type: 'UPDATE_SETTINGS',
      patch: { notifications: { ...state.settings.notifications, [key]: value } },
    });
  };

  const exportWorkspace = () => {
    const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'businesshub-workspace.json';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    toast('Workspace exported', 'success', 'A JSON snapshot was downloaded.');
  };

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={t("Workspace")}
        title={t("Settings")}
        description={t("Profile, organisation preferences, appearance, notifications and demo data controls.")}
        actions={
          <Badge tone="neutral">
            <Layers size={11} aria-hidden="true" /> {state.meta.dataSource === 'demo' ? t("Fictional demo data") : t("Shared workspace")}
          </Badge>
        }
      />

      <div className="grid gap-4 xl:grid-cols-2">
        {/* Profile */}
        <Card>
          <CardHeader
            title={t("Your profile")}
            description={t("Used as the actor name on every activity and workflow event.")}
            icon={UserRound}
          />
          <CardBody className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <Input
                label={t("Full name")}
                required
                value={profile.name}
                onChange={(event) => {
                  setProfile({ ...profile, name: event.target.value });
                  setProfileError('');
                }}
                error={profileError}
              />
              <Input
                label={t("Email")}
                type="email"
                required
                value={profile.email}
                onChange={(event) => setProfile({ ...profile, email: event.target.value })}
              />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <Input
                label={t("Role")}
                value={profile.role}
                onChange={(event) => setProfile({ ...profile, role: event.target.value })}
              />
              <Select
                label={t("Department")}
                value={profile.departmentId}
                onChange={(event) =>
                  setProfile({ ...profile, departmentId: event.target.value as DepartmentId })
                }
                options={DEPARTMENTS}
              />
            </div>
            <div className="flex items-center justify-between gap-3 border-t border-line pt-3">
              <p className="text-2xs text-muted">
                {t("Signed in through Jira. Your profile does not control access.")}
              </p>
              <Button variant="primary" icon={Save} onClick={saveProfile}>
                {t("Save profile")}
              </Button>
            </div>
          </CardBody>
        </Card>

        {/* Organisation */}
        <Card>
          <CardHeader
            title={t("Organisation")}
            description={t("Display name and regional formats.")}
            icon={Building2}
          />
          <CardBody className="space-y-4">
            <Input
              label={t("Organisation name")}
              value={orgName}
              disabled={role !== 'admin'}
              onChange={(event) => setOrgName(event.target.value)}
              hint={t("Shown in the sidebar and reports.")}
            />
            <div className="grid gap-4 sm:grid-cols-2">
              <Select
                label={t("Currency")}
                value="USD"
                disabled
                options={[{ value: 'USD', label: 'USD — US Dollar' }]}
              />
              <Select
                label={t("Timezone")}
                value={timezone}
                onChange={(event) => setTimezone(event.target.value)}
                options={TIMEZONES.map((zone) => ({ value: zone, label: zone }))}
              />
            </div>
            <div className="flex items-center justify-between gap-3 border-t border-line pt-3">
              <p className="text-2xs text-muted">
                {t("Business amounts are stored in USD cents. Timezone is a personal preference.")}
              </p>
              <Button variant="primary" icon={Save} onClick={saveOrganisation}>
                {t("Save")}
              </Button>
            </div>
          </CardBody>
        </Card>

        {/* Appearance */}
        <Card>
          <CardHeader
            title={t("Appearance")}
            description={t("Theme is stored with the workspace.")}
            icon={Palette}
          />
          <CardBody className="space-y-2">
            {THEME_OPTIONS.map((option) => {
              const active = state.settings.theme === option.id;
              return (
                <button
                  key={option.id}
                  type="button"
                  onClick={async () => {
                    if (!await dispatch({ type: 'UPDATE_SETTINGS', patch: { theme: option.id } })) return;
                     toast('Theme updated', 'info', t('{mode} mode is now active.', { mode: t(option.label) }));
                  }}
                  aria-pressed={active}
                  className={cn(
                    'flex w-full items-center gap-3 rounded-lg border px-3 py-2.5 text-left transition-colors',
                    active
                      ? 'border-brand/40 bg-brand-soft/50'
                      : 'border-line hover:border-brand/20 hover:bg-raised',
                  )}
                >
                  <span
                    className={cn(
                      'flex h-7 w-7 shrink-0 items-center justify-center rounded-full border text-xs font-semibold',
                      active
                        ? 'border-brand bg-brand text-white'
                        : 'border-line bg-surface text-muted',
                    )}
                  >
                    {active ? <Check size={13} aria-hidden="true" /> : null}
                  </span>
                  <span className="min-w-0 flex-1">
                     <span className="block text-xs font-semibold text-ink">{t(option.label)}</span>
                     <span className="block text-2xs text-muted">{t(option.description)}</span>
                  </span>
                </button>
              );
            })}
            <p className="pt-1 text-2xs leading-4 text-muted">
              {t("“System” follows the operating system preference and updates automatically.")}
            </p>
          </CardBody>
        </Card>

        <Card>
          <CardHeader title={t('Language')} description={t('Saved to your BusinessHub account.')} />
          <CardBody><LanguageSwitcher variant="full" /></CardBody>
        </Card>

        {/* Notifications */}
        <Card>
          <CardHeader
            title={t("Notifications")}
            description={t("Which events create an in-app notification.")}
            icon={ShieldCheck}
          />
          <CardBody className="space-y-3">
            {NOTIFICATION_LABELS.map((item) => (
              <div key={item.key} className="border-b border-line pb-3 last:border-0 last:pb-0">
                <Toggle
                   checked={state.settings.notifications[item.key] ?? item.key === 'riskAlerts'}
                  onChange={(value) => updateNotification(item.key, value)}
                  label={item.label}
                  description={item.description}
                />
              </div>
            ))}
            <p className="text-2xs leading-4 text-muted">
              {t("Preferences are saved to your account. Email delivery is not enabled.")}
            </p>
          </CardBody>
        </Card>
      </div>

      {role === 'admin' && <div className="grid gap-4 xl:grid-cols-2">
        <Card>
          <CardHeader title={t("Departments")} icon={Building2}
            description={t("Rename a department without changing its links to people, budgets or projects.")} />
          <CardBody>
            <form className="space-y-3" onSubmit={async (event) => {
              event.preventDefault();
              if (departmentName.trim().length < 2) {
                toast('Enter a department name', 'error', 'Use at least two characters.');
                return;
              }
              if (!await dispatch({ type: 'RENAME_DEPARTMENT', departmentId, name: departmentName })) return;
              toast('Department updated');
            }}>
              <Select label={t("Department")} value={departmentId}
                options={state.departments.map(({ id, name }) => ({ value: id, label: name }))}
                onChange={(event) => {
                  const next = state.departments.find(({ id }) => id === event.target.value);
                  if (next) {
                    setDepartmentId(next.id);
                    setDepartmentName(next.name);
                  }
                }} />
              <Input label={t("Display name")} value={departmentName}
                onChange={(event) => setDepartmentName(event.target.value)} required />
              <Button type="submit" icon={Save}>{t("Save department")}</Button>
            </form>
          </CardBody>
        </Card>
        <AccessManagement />
      </div>}
      {role === 'admin' && <AuditTrail />}

      {/* Integrations */}
      <Card>
        <CardHeader
          title={t("Integrations")}
          description={t("Connect Jira projects from Operations. Other integrations are not connected.")}
          icon={Link2}
        />
        <div className="divide-y divide-line">
          {state.settings.integrations.map((integration) => (
            <div
              key={integration.id}
              className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center"
            >
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-line bg-raised text-muted">
                {integration.category === 'Atlassian' ? (
                  <Layers size={16} aria-hidden="true" />
                ) : integration.category === 'AI' ? (
                  <ShieldCheck size={16} aria-hidden="true" />
                ) : integration.category === 'Finance' ? (
                  <Database size={16} aria-hidden="true" />
                ) : (
                  <Globe2 size={16} aria-hidden="true" />
                )}
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="text-xs font-semibold text-ink">{integration.name}</p>
                  <Badge tone="neutral">{integration.category}</Badge>
                </div>
                <p className="mt-0.5 text-2xs leading-4 text-muted">
                   {t(integration.id === 'jira'
                    ? 'Create real issues and manually synchronize status from each connected project’s task board.'
                    : integration.id === 'rovo'
                      ? 'BusinessHub AI reads the recorded workspace through your own role. Open the AI page, or use Rovo chat when it is activated on your site.'
                       : integration.description)}
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <StatusBadge status={integration.id === 'jira'
                  ? state.projects.some((project) => project.jiraConnected) ? 'connected' : 'not-connected'
                  : integration.status} />
              </div>
            </div>
          ))}
        </div>
      </Card>

      {/* Demo data */}
      <Card>
        <CardHeader
          title={t("Workspace data")}
          description={t("Business records are saved and shared within this Jira installation.")}
          icon={Database}
        />
        <CardBody className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-2 text-xs text-muted">
             <InfoRow label={t("Data source")} value={t(state.meta.dataSource === 'demo' ? 'Fictional demo workspace' : 'Shared BusinessHub workspace')} />
            <InfoRow label={t("Storage")} value="Forge SQL" />
            <InfoRow label={t("Schema version")} value={`v${state.meta.version}`} />
            <InfoRow label={t("Seeded")} value={formatDateTime(state.meta.seededAt)} />
            {state.meta.demoMergedAt ? (
              <InfoRow label={t("Demo records merged")} value={formatDateTime(state.meta.demoMergedAt)} />
            ) : null}
             <InfoRow label={t("Last synchronized")} value={savedAt ? formatDateTime(savedAt) : t('Not synchronized')} />
            <InfoRow
              label={t("Runtime")}
               value={t('Forge Custom UI inside Jira')}
            />
          </div>
          {role === 'admin' && <div className="space-y-2">
            <Button fullWidth icon={Download} onClick={exportWorkspace}>
              {t("Export workspace JSON")}
            </Button>
            <Button fullWidth variant="secondary" icon={RotateCcw} disabled={busy || state.meta.dataSource === 'demo'} onClick={() => setResetOpen(true)}>
              {t("Load fictional demo data")}
            </Button>
            <p className="text-2xs leading-4 text-muted">
              {t("Demo initialization succeeds only when the workspace contains no business records.")}
            </p>
            <div className="border-t border-line pt-2">
              <Button fullWidth variant="outline" icon={Layers} disabled={busy || state.meta.dataSource === 'demo' || Boolean(state.meta.demoMergedAt)} onClick={() => setMergeOpen(true)}>
                {t("Merge missing demo records")}
              </Button>
              <p className="mt-1.5 text-2xs leading-4 text-muted">
                {t("Adds only the Inception Technologies demo records that are missing. Existing records are never overwritten, replaced or deleted, and the merge is safe to repeat.")}
              </p>
            </div>
          </div>}
        </CardBody>
      </Card>

      <div className="flex flex-col items-center gap-1 pt-2 text-center">
        <p className="text-2xs font-medium text-muted">
          {t("BusinessHub · One Workspace. Every Department. Smarter Decisions.")}
        </p>
        <p className="text-2xs text-muted">
          {t("Built by Inception for Codegeist 2026 · Forge app running in Jira")}
        </p>
      </div>

      <ConfirmDialog
        open={resetOpen}
        title={t("Load fictional demo data?")}
        description={t("Adds sample records to the shared workspace only if it is empty. Existing records are never replaced.")}
        confirmLabel={t("Load demo data")}
        onConfirm={async () => {
          if (!await dispatch({ type: 'SEED_DEMO' })) return;
          toast('Fictional records loaded');
          setResetOpen(false);
        }}
        onCancel={() => setResetOpen(false)}
      />

      <ConfirmDialog
        open={mergeOpen}
        title={t("Merge fictional demo records?")}
        description={t("Adds only the Inception Technologies records that are missing from this installation. Existing records, budgets and settings stay unchanged, and a second merge does nothing.")}
        confirmLabel={t("Merge demo records")}
        onConfirm={async () => {
          if (!await dispatch({ type: 'MERGE_DEMO' })) return;
          toast('Demo records merged', 'success', 'New fictional records were added. Existing records were not changed.');
          setMergeOpen(false);
        }}
        onCancel={() => setMergeOpen(false)}
      />
    </div>
  );
}

function InfoRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between gap-3 border-b border-line/60 py-1.5 last:border-0">
      <span className="text-2xs text-muted">{label}</span>
      <span className="text-2xs font-medium text-ink">{value}</span>
    </div>
  );
}
