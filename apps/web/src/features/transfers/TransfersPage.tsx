import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Badge, StatusBadge } from '../../components/ui/Badge';
import { buttonClass } from '../../components/ui/buttonStyles';
import { Card, CardBody } from '../../components/ui/Card';
import { DataTable } from '../../components/ui/DataTable';
import { SelectField } from '../../components/ui/Field';
import { PageHeader } from '../../components/ui/PageHeader';
import { Pagination } from '../../components/ui/Pagination';
import { ErrorState, LoadingState } from '../../components/ui/States';
import { errorMessage } from '../../lib/api/client';
import { listTransfers } from '../../lib/api/transfers';
import type { TransferStatus, TransferView } from '../../lib/api/types';
import { formatDateTime, humanize, transferStatusTone } from '../../lib/format';
import { useAuth } from '../auth/useAuth';

const PAGE_SIZE = 20;

const STATUSES: TransferStatus[] = [
  'REQUESTED',
  'APPROVED',
  'PACKED',
  'DISPATCHED',
  'IN_TRANSIT',
  'RECEIVED',
  'REJECTED',
  'CANCELLED',
];

export function TransfersPage() {
  const { can } = useAuth();
  const [status, setStatus] = useState<TransferStatus | ''>('');
  const [offset, setOffset] = useState(0);

  const query = useQuery({
    queryKey: ['transfers', 'list', status, offset],
    queryFn: () => listTransfers({ status: status || undefined, limit: PAGE_SIZE, offset }),
  });

  return (
    <div>
      <PageHeader
        title="Transfers"
        description="Inter-facility movements of blood units. Each state change is recorded in the unit ledger."
        actions={
          can('transfer.create') ? (
            <Link to="/transfers/new" className={buttonClass('primary', 'md')}>
              New transfer
            </Link>
          ) : null
        }
      />

      <Card>
        <CardBody>
          <div className="max-w-sm">
            <SelectField
              label="Status"
              value={status}
              onChange={(event) => {
                setStatus(event.target.value as TransferStatus | '');
                setOffset(0);
              }}
            >
              <option value="">All statuses</option>
              {STATUSES.map((value) => (
                <option key={value} value={value}>
                  {humanize(value)}
                </option>
              ))}
            </SelectField>
          </div>
        </CardBody>
      </Card>

      <Card className="mt-4">
        <CardBody padded={false}>
          {query.isPending ? <LoadingState label="Loading transfers..." /> : null}
          {query.isError ? (
            <ErrorState
              title="Transfers could not be loaded"
              message={errorMessage(query.error)}
              onRetry={() => void query.refetch()}
            />
          ) : null}
          {query.data ? (
            <DataTable<TransferView>
              caption="Inter-facility transfers"
              columns={[
                {
                  header: 'Transfer',
                  cell: (transfer) => (
                    <div>
                      <Link
                        to={`/transfers/${transfer.id}`}
                        className="font-medium text-brand-800 underline-offset-2 hover:underline"
                      >
                        {transfer.publicCode}
                      </Link>
                      <p className="text-xs text-ink-muted">
                        {formatDateTime(transfer.requestedAt)}
                      </p>
                    </div>
                  ),
                },
                {
                  header: 'Route',
                  cell: (transfer) => (
                    <p className="text-xs text-ink">
                      {transfer.sourceFacility.name} <span aria-hidden="true">-&gt;</span>{' '}
                      {transfer.destinationFacility.name}
                    </p>
                  ),
                },
                {
                  header: 'Units',
                  cell: (transfer) => <Badge tone="neutral">{transfer.items.length}</Badge>,
                },
                {
                  header: 'Status',
                  cell: (transfer) => (
                    <StatusBadge
                      label={humanize(transfer.status)}
                      tone={transferStatusTone(transfer.status)}
                    />
                  ),
                },
                {
                  header: 'Requested by',
                  cell: (transfer) => (
                    <span className="text-xs text-ink-muted">
                      {transfer.requestedBy?.name ?? transfer.requestedBy?.email ?? 'Unknown'}
                    </span>
                  ),
                },
              ]}
              rows={query.data.items}
              getRowKey={(transfer) => transfer.id}
              emptyTitle="No transfers match this filter"
              emptyDescription="Adjust the status filter or create a transfer from available source inventory."
              footer={
                query.data.total > 0 ? (
                  <Pagination
                    label="Transfer pagination"
                    total={query.data.total}
                    limit={PAGE_SIZE}
                    offset={offset}
                    onChange={setOffset}
                  />
                ) : null
              }
            />
          ) : null}
        </CardBody>
      </Card>
    </div>
  );
}
