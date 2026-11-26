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
import { listRequests } from '../../lib/api/requests';
import type { RequestStatus, RequestUrgency, RequestView } from '../../lib/api/types';
import {
  bloodGroupLabel,
  formatDateTime,
  humanize,
  requestStatusTone,
  requestUrgencyTone,
} from '../../lib/format';
import { useAuth } from '../auth/useAuth';

const PAGE_SIZE = 20;

const STATUSES: RequestStatus[] = [
  'DRAFT',
  'SUBMITTED',
  'UNDER_REVIEW',
  'APPROVED',
  'RESERVED',
  'PARTIALLY_FULFILLED',
  'FULFILLED',
  'REJECTED',
  'CANCELLED',
  'EXPIRED',
];

const URGENCIES: RequestUrgency[] = ['NORMAL', 'URGENT', 'EMERGENCY', 'CRITICAL'];

export function RequestsPage() {
  const { can } = useAuth();
  const [status, setStatus] = useState<RequestStatus | ''>('');
  const [urgency, setUrgency] = useState<RequestUrgency | ''>('');
  const [offset, setOffset] = useState(0);

  const query = useQuery({
    queryKey: ['requests', 'list', status, urgency, offset],
    queryFn: () =>
      listRequests({
        status: status || undefined,
        urgency: urgency || undefined,
        limit: PAGE_SIZE,
        offset,
      }),
  });

  return (
    <div>
      <PageHeader
        title="Blood requests"
        description="Clinical requests for blood components within your facility scope. Server-side state transitions govern every action."
        actions={
          can('request.self.create') ? (
            <Link to="/requests/new" className={buttonClass('primary', 'md')}>
              New request
            </Link>
          ) : null
        }
      />

      <Card>
        <CardBody className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <SelectField
            label="Status"
            value={status}
            onChange={(event) => {
              setStatus(event.target.value as RequestStatus | '');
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
          <SelectField
            label="Urgency"
            value={urgency}
            onChange={(event) => {
              setUrgency(event.target.value as RequestUrgency | '');
              setOffset(0);
            }}
          >
            <option value="">All urgencies</option>
            {URGENCIES.map((value) => (
              <option key={value} value={value}>
                {humanize(value)}
              </option>
            ))}
          </SelectField>
        </CardBody>
      </Card>

      <Card className="mt-4">
        <CardBody padded={false}>
          {query.isPending ? <LoadingState label="Loading requests..." /> : null}
          {query.isError ? (
            <ErrorState
              title="Requests could not be loaded"
              message={errorMessage(query.error)}
              onRetry={() => void query.refetch()}
            />
          ) : null}
          {query.data ? (
            <DataTable<RequestView>
              caption="Blood requests"
              columns={[
                {
                  header: 'Request',
                  cell: (request) => (
                    <div>
                      <Link
                        to={`/requests/${request.id}`}
                        className="font-medium text-brand-800 underline-offset-2 hover:underline"
                      >
                        {request.publicCode}
                      </Link>
                      <p className="text-xs text-ink-muted">{request.facility.name}</p>
                    </div>
                  ),
                },
                {
                  header: 'Urgency',
                  cell: (request) => (
                    <StatusBadge
                      label={humanize(request.urgency)}
                      tone={requestUrgencyTone(request.urgency)}
                    />
                  ),
                },
                {
                  header: 'Status',
                  cell: (request) => (
                    <StatusBadge
                      label={humanize(request.status)}
                      tone={requestStatusTone(request.status)}
                    />
                  ),
                },
                {
                  header: 'Lines',
                  cell: (request) => (
                    <div className="space-y-0.5">
                      {request.lines.slice(0, 2).map((line) => (
                        <p key={line.id} className="text-xs text-ink">
                          {line.quantityRequested} x {line.componentType.name}
                          {line.bloodGroupRequired ? (
                            <Badge className="ml-1" tone="neutral">
                              {bloodGroupLabel(line.bloodGroupRequired)}
                            </Badge>
                          ) : null}
                        </p>
                      ))}
                      {request.lines.length > 2 ? (
                        <p className="text-xs text-ink-muted">+{request.lines.length - 2} more</p>
                      ) : null}
                    </div>
                  ),
                },
                {
                  header: 'Required by',
                  cell: (request) => formatDateTime(request.requiredByAt),
                },
                {
                  header: 'Requested by',
                  cell: (request) => (
                    <span className="text-xs text-ink-muted">
                      {request.requestedBy?.name ?? request.requestedBy?.email ?? 'Unknown'}
                    </span>
                  ),
                },
              ]}
              rows={query.data.items}
              getRowKey={(request) => request.id}
              emptyTitle="No requests match these filters"
              emptyDescription="Adjust the status or urgency filter. New requests appear here after they are created."
              footer={
                query.data.total > 0 ? (
                  <Pagination
                    label="Request pagination"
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
