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
import { listDonations } from '../../lib/api/donations';
import type { DonationState, DonationView } from '../../lib/api/types';
import { bloodGroupLabel, donationStateTone, formatDateTime, humanize } from '../../lib/format';
import { Can } from '../auth/guards';

const STATES: DonationState[] = [
  'SCHEDULED',
  'CHECKED_IN',
  'COLLECTED',
  'SCREENING',
  'QUARANTINED',
  'RELEASED',
  'REJECTED',
  'CANCELLED',
  'COMPLETED',
];

const PAGE_SIZE = 25;

export function DonationsPage() {
  const [state, setState] = useState<DonationState | ''>('');
  const [offset, setOffset] = useState(0);

  const query = useQuery({
    queryKey: ['donations', 'list', state, offset],
    queryFn: () => listDonations({ state: state || undefined, limit: PAGE_SIZE, offset }),
  });

  const items = query.data?.items ?? [];

  return (
    <div>
      <PageHeader
        title="Donations"
        description="Donation events from scheduling through screening, quarantine, and release. Releasing a donation atomically creates its inventory units."
        actions={
          <Can permission="donation.create">
            <Link to="/donations/new" className={buttonClass('primary', 'md')}>
              Schedule donation
            </Link>
          </Can>
        }
      />

      <Card>
        <CardBody className="flex flex-wrap items-end gap-3">
          <div className="w-full sm:w-64">
            <SelectField
              label="Filter by state"
              value={state}
              onChange={(event) => {
                setState(event.target.value as DonationState | '');
                setOffset(0);
              }}
            >
              <option value="">All states</option>
              {STATES.map((value) => (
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
          {query.isPending ? <LoadingState label="Loading donations…" /> : null}
          {query.isError ? (
            <ErrorState
              title="Donations could not be loaded"
              message={errorMessage(query.error)}
              onRetry={() => void query.refetch()}
            />
          ) : null}
          {query.data ? (
            <DataTable<DonationView>
              caption="Donation events"
              columns={[
                {
                  header: 'Donation',
                  cell: (donation) => (
                    <div>
                      <Link
                        to={`/donations/${donation.id}`}
                        className="font-medium text-brand-800 underline-offset-2 hover:underline"
                      >
                        {donation.publicCode}
                      </Link>
                      <p className="text-xs text-ink-muted">{donation.facility.name}</p>
                    </div>
                  ),
                },
                {
                  header: 'Donor',
                  cell: (donation) =>
                    donation.donor ? (
                      <div>
                        <p>{donation.donor.name}</p>
                        <p className="text-xs text-ink-muted">{donation.donor.publicCode}</p>
                      </div>
                    ) : (
                      <span className="text-ink-muted">Not linked</span>
                    ),
                },
                {
                  header: 'State',
                  cell: (donation) => (
                    <StatusBadge
                      label={humanize(donation.state)}
                      tone={donationStateTone(donation.state)}
                    />
                  ),
                },
                {
                  header: 'Scheduled',
                  cell: (donation) => formatDateTime(donation.scheduledFor),
                },
                {
                  header: 'Collected',
                  cell: (donation) => formatDateTime(donation.collectedAt),
                },
                {
                  header: 'Group',
                  cell: (donation) =>
                    donation.bloodGroup ? (
                      <Badge tone="neutral">{bloodGroupLabel(donation.bloodGroup)}</Badge>
                    ) : (
                      <span className="text-ink-muted">Pending</span>
                    ),
                },
              ]}
              rows={items}
              getRowKey={(donation) => donation.id}
              emptyTitle="No donations found"
              emptyDescription="No donation events match the selected state."
              footer={
                query.data && query.data.total > PAGE_SIZE ? (
                  <Pagination
                    total={query.data.total}
                    limit={PAGE_SIZE}
                    offset={offset}
                    onChange={setOffset}
                    label="Donation pages"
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
