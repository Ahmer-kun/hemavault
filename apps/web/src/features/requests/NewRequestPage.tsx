import { useMutation, useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Alert } from '../../components/ui/Alert';
import { Button } from '../../components/ui/Button';
import { buttonClass } from '../../components/ui/buttonStyles';
import { Card, CardBody, CardHeader } from '../../components/ui/Card';
import { SelectField, TextField, TextareaField } from '../../components/ui/Field';
import { Icon } from '../../components/ui/Icon';
import { PageHeader } from '../../components/ui/PageHeader';
import { ErrorState, LoadingState } from '../../components/ui/States';
import { errorMessage } from '../../lib/api/client';
import { listComponentTypes } from '../../lib/api/inventory';
import { createRequest, submitRequest, type RequestLineInput } from '../../lib/api/requests';
import type { RequestUrgency } from '../../lib/api/types';
import { BLOOD_GROUPS, bloodGroupLabel, humanize } from '../../lib/format';
import { facilityLabel, useFacilityOptions } from '../shared/useFacilityOptions';

const URGENCIES: RequestUrgency[] = ['NORMAL', 'URGENT', 'EMERGENCY', 'CRITICAL'];

interface LineDraft {
  key: number;
  componentTypeId: string;
  bloodGroupRequired: string;
  quantityRequested: string;
  notes: string;
}

let nextLineKey = 2;

function emptyLine(): LineDraft {
  return {
    key: nextLineKey++,
    componentTypeId: '',
    bloodGroupRequired: '',
    quantityRequested: '1',
    notes: '',
  };
}

export function NewRequestPage() {
  const navigate = useNavigate();
  const facilities = useFacilityOptions();
  const components = useQuery({
    queryKey: ['inventory', 'component-types'],
    queryFn: listComponentTypes,
    staleTime: 5 * 60_000,
  });

  const [facilityId, setFacilityId] = useState('');
  const [urgency, setUrgency] = useState<RequestUrgency>('NORMAL');
  const [requiredByAt, setRequiredByAt] = useState('');
  const [patientReferenceCode, setPatientReferenceCode] = useState('');
  const [operationalNotes, setOperationalNotes] = useState('');
  const [lines, setLines] = useState<LineDraft[]>([emptyLine()]);
  const [attempted, setAttempted] = useState(false);

  const create = useMutation({
    mutationFn: async (submit: boolean) => {
      const payload = {
        facilityId,
        urgency,
        requiredByAt: requiredByAt ? new Date(requiredByAt).toISOString() : undefined,
        patientReferenceCode: patientReferenceCode.trim() || undefined,
        operationalNotes: operationalNotes.trim() || undefined,
        lines: lines.map<RequestLineInput>((line) => ({
          componentTypeId: line.componentTypeId,
          bloodGroupRequired: line.bloodGroupRequired || undefined,
          quantityRequested: Number.parseInt(line.quantityRequested, 10),
          notes: line.notes.trim() || undefined,
        })),
      };
      const created = await createRequest(payload);
      if (submit) {
        await submitRequest(created.id);
      }
      return created;
    },
    onSuccess: (created) => {
      navigate(`/requests/${created.id}`, { replace: true });
    },
  });

  const errors = validate({
    facilityId,
    lines,
    patientReferenceCode,
    operationalNotes,
    requiredByAt,
  });

  return (
    <div>
      <PageHeader
        title="New blood request"
        description="Create a request with one or more component lines. Saving as a draft lets you review it before submission."
        breadcrumbs={[{ label: 'Requests', to: '/requests' }, { label: 'New request' }]}
      />

      {create.error ? (
        <div className="mb-4">
          <Alert tone="danger" title="The request could not be saved">
            {errorMessage(create.error)}
          </Alert>
        </div>
      ) : null}

      {facilities.isLoading ? <LoadingState label="Loading facilities..." /> : null}
      {facilities.isError ? (
        <Alert tone="danger" title="Facilities could not be loaded">
          Refresh the page or contact an administrator if the problem continues.
        </Alert>
      ) : null}

      <form
        className="space-y-4"
        onSubmit={(event) => {
          event.preventDefault();
          setAttempted(true);
          if (Object.keys(errors).length === 0) create.mutate(false);
        }}
      >
        <Card>
          <CardHeader title="Request details" />
          <CardBody className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <SelectField
              label="Requesting facility"
              required
              value={facilityId}
              error={attempted ? errors.facilityId : undefined}
              hint="The facility that will receive and issue the components."
              onChange={(event) => setFacilityId(event.target.value)}
            >
              <option value="">Select a facility</option>
              {facilities.options.map((option) => (
                <option key={option.id} value={option.id}>
                  {facilityLabel(option)}
                </option>
              ))}
            </SelectField>
            <SelectField
              label="Urgency"
              required
              value={urgency}
              onChange={(event) => setUrgency(event.target.value as RequestUrgency)}
            >
              {URGENCIES.map((value) => (
                <option key={value} value={value}>
                  {humanize(value)}
                </option>
              ))}
            </SelectField>
            <TextField
              label="Required by"
              type="datetime-local"
              error={attempted ? errors.requiredByAt : undefined}
              value={requiredByAt}
              onChange={(event) => setRequiredByAt(event.target.value)}
            />
            <TextField
              label="Patient reference code"
              hint="An operational reference only. Do not enter patient names or other direct identifiers."
              maxLength={120}
              value={patientReferenceCode}
              error={attempted ? errors.patientReferenceCode : undefined}
              onChange={(event) => setPatientReferenceCode(event.target.value)}
            />
            <div className="sm:col-span-2">
              <TextareaField
                label="Operational notes"
                maxLength={2000}
                hint={`${operationalNotes.length}/2000 characters. Do not record unnecessary clinical detail.`}
                value={operationalNotes}
                error={attempted ? errors.operationalNotes : undefined}
                onChange={(event) => setOperationalNotes(event.target.value)}
              />
            </div>
          </CardBody>
        </Card>

        <Card>
          <CardHeader
            title="Component lines"
            description="Add each component type and the quantity required. Blood group is optional when compatibility is determined at allocation."
            actions={
              <Button
                variant="secondary"
                size="sm"
                type="button"
                icon={<Icon name="plus" size={16} />}
                onClick={() => setLines((current) => [...current, emptyLine()])}
                disabled={lines.length >= 50}
              >
                Add line
              </Button>
            }
          />
          <CardBody className="space-y-5">
            {components.isPending ? <LoadingState label="Loading component types..." /> : null}
            {components.isError ? (
              <ErrorState
                title="Component types could not be loaded"
                message={errorMessage(components.error)}
                onRetry={() => void components.refetch()}
              />
            ) : null}
            {attempted && errors.lines ? (
              <p role="alert" className="text-sm font-medium text-red-700">
                {errors.lines}
              </p>
            ) : null}
            {components.data
              ? lines.map((line, index) => (
                  <fieldset key={line.key} className="rounded-panel border border-line p-4">
                    <legend className="px-1 text-sm font-semibold text-ink">
                      Line {index + 1}
                    </legend>
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <SelectField
                        label="Component type"
                        required
                        value={line.componentTypeId}
                        error={
                          attempted && !line.componentTypeId
                            ? 'Select a component type.'
                            : undefined
                        }
                        onChange={(event) =>
                          setLines((current) =>
                            current.map((item) =>
                              item.key === line.key
                                ? { ...item, componentTypeId: event.target.value }
                                : item,
                            ),
                          )
                        }
                      >
                        <option value="">Select a component</option>
                        {components.data
                          .filter((component) => component.isActive)
                          .map((component) => (
                            <option key={component.id} value={component.id}>
                              {component.name} ({component.code})
                            </option>
                          ))}
                      </SelectField>
                      <TextField
                        label="Quantity"
                        type="number"
                        min={1}
                        max={1000}
                        step={1}
                        required
                        value={line.quantityRequested}
                        error={attempted ? errors[`line-${line.key}-quantity`] : undefined}
                        onChange={(event) =>
                          setLines((current) =>
                            current.map((item) =>
                              item.key === line.key
                                ? { ...item, quantityRequested: event.target.value }
                                : item,
                            ),
                          )
                        }
                      />
                      <SelectField
                        label="Blood group required"
                        value={line.bloodGroupRequired}
                        hint="Leave unset when any compatible group may be allocated."
                        onChange={(event) =>
                          setLines((current) =>
                            current.map((item) =>
                              item.key === line.key
                                ? { ...item, bloodGroupRequired: event.target.value }
                                : item,
                            ),
                          )
                        }
                      >
                        <option value="">Any compatible group</option>
                        {BLOOD_GROUPS.map((group) => (
                          <option key={group} value={group}>
                            {bloodGroupLabel(group)}
                          </option>
                        ))}
                      </SelectField>
                      <TextField
                        label="Line notes"
                        maxLength={500}
                        value={line.notes}
                        onChange={(event) =>
                          setLines((current) =>
                            current.map((item) =>
                              item.key === line.key ? { ...item, notes: event.target.value } : item,
                            ),
                          )
                        }
                      />
                    </div>
                    {lines.length > 1 ? (
                      <div className="mt-3 flex justify-end">
                        <Button
                          variant="ghost"
                          size="sm"
                          type="button"
                          onClick={() =>
                            setLines((current) => current.filter((item) => item.key !== line.key))
                          }
                        >
                          Remove line
                        </Button>
                      </div>
                    ) : null}
                  </fieldset>
                ))
              : null}
          </CardBody>
        </Card>

        <div className="flex flex-wrap gap-2">
          <Button type="submit" busy={create.isPending} loadingLabel="Saving...">
            Save draft
          </Button>
          <Button
            variant="secondary"
            type="button"
            busy={create.isPending}
            loadingLabel="Submitting..."
            disabled={Object.keys(errors).length > 0}
            onClick={() => {
              setAttempted(true);
              create.mutate(true);
            }}
          >
            Create and submit
          </Button>
          <Link to="/requests" className={buttonClass('ghost', 'md')}>
            Cancel
          </Link>
        </div>
      </form>
    </div>
  );
}

function validate(input: {
  facilityId: string;
  lines: LineDraft[];
  patientReferenceCode: string;
  operationalNotes: string;
  requiredByAt: string;
}): Record<string, string> {
  const errors: Record<string, string> = {};
  if (!input.facilityId) errors.facilityId = 'Select the requesting facility.';
  if (input.lines.length === 0) errors.lines = 'Add at least one component line.';
  input.lines.forEach((line) => {
    if (!line.componentTypeId) {
      errors.lines = 'Every line needs a component type.';
    }
    const quantity = Number.parseInt(line.quantityRequested, 10);
    if (!Number.isInteger(quantity) || quantity < 1 || quantity > 1000) {
      errors[`line-${line.key}-quantity`] = 'Enter a whole number between 1 and 1000.';
    }
  });
  if (input.patientReferenceCode.length > 120) {
    errors.patientReferenceCode = 'Use 120 characters or fewer.';
  }
  if (input.operationalNotes.length > 2000) {
    errors.operationalNotes = 'Use 2000 characters or fewer.';
  }
  if (input.requiredByAt && Number.isNaN(new Date(input.requiredByAt).getTime())) {
    errors.requiredByAt = 'Enter a valid date and time.';
  }
  return errors;
}
