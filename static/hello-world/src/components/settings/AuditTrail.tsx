import { useState } from 'react';
import { History } from 'lucide-react';
import { repository } from '../../services/repository';
import type { AuditPage } from '../../services/repository';
import { formatDateTime } from '../../utils/format';
import { Button } from '../ui/Button';
import { Card, CardBody, CardHeader } from '../ui/Card';
import { t } from '../../i18n';

export function AuditTrail() {
  const [trail, setTrail] = useState<AuditPage | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  async function load(before?: number) {
    setLoading(true);
    try {
      setTrail(await repository.audit(before));
      setError('');
    } catch {
      setError('Could not load the audit trail.');
    } finally {
      setLoading(false);
    }
  }
  return (
    <Card>
      <CardHeader title={t("Workspace audit trail")} icon={History}
        description={t("Server-recorded operation, authenticated actor and record reference.")}
        action={<Button loading={loading} onClick={() => void load()}>{t("Load latest")}</Button>} />
      {(trail || error) && <CardBody className="space-y-3">
        {error && <p role="alert" className="text-xs text-danger">{t(error)}</p>}
        <ul className="max-h-80 divide-y divide-line overflow-auto">
          {trail?.items.map((item) => <li key={item.revision} className="grid gap-1 py-2 text-xs sm:grid-cols-3">
            <span className="font-medium text-ink">{item.operation.toLowerCase().replace(/_/g, ' ')}</span>
            <span className="break-all text-muted">{item.actor} {item.subject ? `· ${item.subject}` : ''}</span>
            <time className="text-muted" dateTime={item.recorded_at}>{formatDateTime(item.recorded_at)}</time>
          </li>)}
        </ul>
        {trail?.next && <Button size="sm" loading={loading} onClick={() => void load(trail.next ?? undefined)}>
          {t("Older entries")}
        </Button>}
      </CardBody>}
    </Card>
  );
}
