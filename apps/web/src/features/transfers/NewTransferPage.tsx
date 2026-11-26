import { useMutation, useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Alert } from '../../components/ui/Alert';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { buttonClass } from '../../components/ui/buttonStyles';
import { Card, CardBody, CardHeader } from '../../components/ui/Card';
import { SelectField, TextareaField } from '../../components/ui/Field';
import { PageHeader } from '../../components/ui/PageHeader';
import { ErrorState, LoadingState } from '../../components/ui/States';
import { errorMessage } from '../../lib/api/client';
import { listUnits } from '../../lib/api/inventory';
import { createTransfer } from '../../lib/api/transfers';
import { bloodGroupLabel, daysUntil, formatDate } from '../../lib/format';
import { useAuth } from '../auth/useAuth';
import { facilityLabel, useFacilityOptions } from '../shared/useFacilityOptions';

export function NewTransferPage() {
  const navigate = useNavigate();
  const { can } = useAuth();
  const facilities = useFacilityOptions();
  const [sourceFacilityId, setSourceFacilityId] = useState('');
  const [destinationFacilityId, setDestinationFacilityId] = useState('');
  const [notes, setNotes] = useState('');
  const [selected, setSelected] = useState<string[]>([]);
  const [attempted, setAttempted] = useState(false);

  const canReadInventory = can('inventory.read');

  const units = useQuery({
    queryKey: ['inventory', 'units', 'transfer-source', sourceFacilityId],
    queryFn: () => listUnits({ facilityId: sourceFacilityId }),
    enabled: canReadInventory && sourceFacilityId.length > 0,
  });

  const availableUnits = (units.data ?? []).filter((unit) => unit.state === 'AVAILABLE');

  const create = useMutation({
    mutationFn: () =>
      createTransfer({
        sourceFacilityId,
        destinationFacilityId,
        unitIds: selected,
        notes: notes.trim() || undefined,
      }),
    onSuccess: (result) => {
      navigate(`/transfers/${result.transfer.id}`, { replace: true });
    },
  });

  const errors: Record<string, string> = {};
  if (!sourceFacilityId) errors.sourceFacilityId = 'Select the source facility.';
  if (!destinationFacilityId) errors.destinationFacilityId = 'Select the destination facility.';
  if (sourceFacilityId && sourceFacilityId === destinationFacilityId) {
    errors.destinationFacilityId = 'Source and destination must be different facilities.';
  }
  if (selected.length === 0) errors.units = 'Select at least one available unit.';
  if (selected.length > 50) errors.units = 'A single transfer can contain at most 50 units.';
  if (notes.length > 1000) errors.notes = 'Use 1000 characters or fewer.';

  function invalidate() {
    setAttempted(false);
    setSelected([]);
  }

  return (
    <div>
      <PageHeader
        title="New transfer"
        description="Move available units between active facilities in the same organization. The server re-validates state, expiry, and reservation claims."
        breadcrumbs={[{ label: 'Transfers', to: '/transfers' }, { label: 'New transfer' }]}
      />

      {create.error ? (
        <div className="mb-4">
          <Alert tone="danger" title="The transfer could not be created">
            {errorMessage(create.error)}
          </Alert>
        </div>
      ) : null}

      {!canReadInventory ? (
        <Alert tone="warning" title="Inventory access required">
          You need inventory read permission at the source facility to choose units for a transfer.
        </Alert>
      ) : null}

      <form
        className="mt-4 space-y-4"
        onSubmit={(event) => {
          event.preventDefault();
          setAttempted(true);
          if (Object.keys(errors).length === 0) create.mutate();
        }}
      >
        <Card>
          <CardHeader title="Route" />
          <CardBody className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <SelectField
              label="Source facility"
              required
              value={sourceFacilityId}
              error={attempted ? errors.sourceFacilityId : undefined}
              onChange={(event) => {
                setSourceFacilityId(event.target.value);
                setSelected([]);
                invalidate();
              }}
            >
              <option value="">Select a source facility</option>
              {facilities.options.map((option) => (
                <option key={option.id} value={option.id}>
                  {facilityLabel(option)}
                </option>
              ))}
            </SelectField>
            <SelectField
              label="Destination facility"
              required
              hint="Transfers are only permitted within the same organization."
              value={destinationFacilityId}
              error={attempted ? errors.destinationFacilityId : undefined}
              onChange={(event) => setDestinationFacilityId(event.target.value)}
            >
              <option value="">Select a destination facility</option>
              {facilities.options
                .filter((option) => option.id !== sourceFacilityId)
                .map((option) => (
                  <option key={option.id} value={option.id}>
                    {facilityLabel(option)}
                  </option>
                ))}
            </SelectField>
            <div className="sm:col-span-2">
              <TextareaField
                label="Transfer notes"
                maxLength={1000}
                hint={`${notes.length}/1000 characters.`}
                value={notes}
                error={attempted ? errors.notes : undefined}
                onChange={(event) => setNotes(event.target.value)}
              />
            </div>
          </CardBody>
        </Card>

        <Card>
          <CardHeader
            title="Select units"
            description="Only units currently available at the source facility can be transferred."
          />
          <CardBody>
            {!sourceFacilityId ? (
              <p className="text-sm text-ink-muted">
                Select a source facility to see available units.
              </p>
            ) : null}
            {units.isPending && sourceFacilityId ? (
              <LoadingState label="Loading source inventory..." />
            ) : null}
            {units.isError ? (
              <ErrorState
                title="Source inventory could not be loaded"
                message={errorMessage(units.error)}
                onRetry={() => void units.refetch()}
              />
            ) : null}
            {units.data && availableUnits.length === 0 ? (
              <Alert tone="info" title="No available units">
                The source facility has no available units in your inventory scope.
              </Alert>
            ) : null}
            {availableUnits.length > 0 ? (
              <fieldset>
                <legend className="sr-only">Available units at the source facility</legend>
                {attempted && errors.units ? (
                  <p role="alert" className="mb-2 text-sm font-medium text-red-700">
                    {errors.units}
                  </p>
                ) : null}
                <ul className="divide-y divide-line rounded-panel border border-line">
                  {availableUnits.map((unit) => {
                    const checked = selected.includes(unit.id);
                    const disabled = !checked && selected.length >= 50;
                    const daysLeft = daysUntil(unit.expiresAt);
                    return (
                      <li key={unit.id}>
                        <label
                          className={[
                            'flex min-h-11 cursor-pointer flex-wrap items-center justify-between gap-2 px-3 py-2 text-sm',
                            disabled ? 'cursor-not-allowed opacity-60' : 'hover:bg-canvas/60',
                          ].join(' ')}
                        >
                          <span className="flex items-center gap-2">
                            <input
                              type="checkbox"
                              className="size-5 rounded border-line accent-brand-700"
                              checked={checked}
                              disabled={disabled}
                              onChange={() =>
                                setSelected((current) =>
                                  current.includes(unit.id)
                                    ? current.filter((id) => id !== unit.id)
                                    : [...current, unit.id],
                                )
                              }
                            />
                            <span className="font-mono text-xs text-ink">{unit.publicCode}</span>
                            <Badge tone="neutral">{bloodGroupLabel(unit.bloodGroup)}</Badge>
                            <span className="text-xs text-ink">{unit.componentType.name}</span>
                          </span>
                          <span className="text-xs text-ink-muted">
                            expires {formatDate(unit.expiresAt)}
                            {daysLeft !== null ? ` (${daysLeft} day(s))` : ''}
                            {unit.storageLocation ? ` - ${unit.storageLocation.name}` : ''}
                          </span>
                        </label>
                      </li>
                    );
                  })}
                </ul>
                <p className="mt-2 text-xs text-ink-muted">
                  {selected.length} of {availableUnits.length} available unit(s) selected.
                </p>
              </fieldset>
            ) : null}
          </CardBody>
        </Card>

        <div className="flex flex-wrap gap-2">
          <Button
            type="submit"
            busy={create.isPending}
            loadingLabel="Creating..."
            disabled={!canReadInventory}
          >
            Create transfer
          </Button>
          <Link to="/transfers" className={buttonClass('ghost', 'md')}>
            Cancel
          </Link>
        </div>
      </form>
    </div>
  );
}
