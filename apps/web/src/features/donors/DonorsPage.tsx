import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card, CardBody } from '../../components/ui/Card';
import { DataTable } from '../../components/ui/DataTable';
import { TextField } from '../../components/ui/Field';
import { PageHeader } from '../../components/ui/PageHeader';
import { Pagination } from '../../components/ui/Pagination';
import { ErrorState, LoadingState } from '../../components/ui/States';
import { errorMessage } from '../../lib/api/client';
import { listDonors } from '../../lib/api/donors';
import type { DonorProfileView } from '../../lib/api/types';
import { bloodGroupLabel, formatDate } from '../../lib/format';

const PAGE_SIZE = 20;

export function DonorsPage() {
  const [search, setSearch] = useState('');
  const [appliedSearch, setAppliedSearch] = useState('');
  const [offset, setOffset] = useState(0);

  const query = useQuery({
    queryKey: ['donors', 'list', appliedSearch, offset],
    queryFn: () => listDonors({ search: appliedSearch || undefined, limit: PAGE_SIZE, offset }),
  });

  function applySearch(next: string) {
    setAppliedSearch(next.trim());
    setOffset(0);
  }

  const total = query.data?.total ?? 0;

  return (
    <div>
      <PageHeader
        title="Donors"
        description="Donor records visible through your facility scope. Search by donor name or public code."
        actions={
          <Button
            variant="secondary"
            onClick={() => void query.refetch()}
            busy={query.isFetching}
            loadingLabel="Refreshing..."
          >
            Refresh
          </Button>
        }
      />

      <Card>
        <CardBody>
          <form
            className="flex flex-col gap-3 sm:flex-row sm:items-end"
            onSubmit={(event) => {
              event.preventDefault();
              applySearch(search);
            }}
          >
            <div className="flex-1">
              <TextField
                label="Search donors"
                type="search"
                placeholder="Name or donor code"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
              />
            </div>
            <div className="flex gap-2">
              <Button type="submit">Search</Button>
              {appliedSearch ? (
                <Button
                  variant="secondary"
                  onClick={() => {
                    setSearch('');
                    applySearch('');
                  }}
                >
                  Clear
                </Button>
              ) : null}
            </div>
          </form>
        </CardBody>
      </Card>

      <Card className="mt-4">
        <CardBody padded={false}>
          {query.isPending ? <LoadingState label="Loading donors..." /> : null}
          {query.isError ? (
            <ErrorState
              title="Donors could not be loaded"
              message={errorMessage(query.error)}
              onRetry={() => void query.refetch()}
            />
          ) : null}
          {query.data ? (
            <DataTable<DonorProfileView>
              caption={`Donors${appliedSearch ? ` matching "${appliedSearch}"` : ''}`}
              captionHidden={false}
              columns={[
                {
                  header: 'Donor',
                  cell: (donor) => (
                    <Link
                      to={`/donors/${donor.id}`}
                      className="font-medium text-brand-800 underline-offset-2 hover:underline"
                    >
                      {donor.name}
                    </Link>
                  ),
                },
                {
                  header: 'Donor code',
                  cell: (donor) => <span className="font-mono text-xs">{donor.publicCode}</span>,
                },
                {
                  header: 'Blood group',
                  cell: (donor) =>
                    donor.bloodGroup ? (
                      <Badge tone="neutral">{bloodGroupLabel(donor.bloodGroup)}</Badge>
                    ) : (
                      <span className="text-ink-muted">Not recorded</span>
                    ),
                },
                {
                  header: 'Date of birth',
                  cell: (donor) => formatDate(donor.dateOfBirth),
                },
                {
                  header: 'Registered',
                  cell: (donor) => formatDate(donor.createdAt),
                },
              ]}
              rows={query.data.items}
              getRowKey={(donor) => donor.id}
              emptyTitle={appliedSearch ? 'No donors match your search' : 'No donor records yet'}
              emptyDescription={
                appliedSearch
                  ? 'Try a different name or donor code. Access is limited to donors linked to your facilities.'
                  : 'Donor profiles are visible once they are linked to donations at your facilities.'
              }
              footer={
                total > 0 ? (
                  <Pagination
                    label="Donor pagination"
                    total={total}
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
