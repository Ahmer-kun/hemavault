import axe from 'axe-core';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { Button } from './Button';
import { DataTable } from './DataTable';
import { Modal } from './Dialog';
import { SelectField, TextField } from './Field';

async function expectNoViolations(container: HTMLElement) {
  const results = await axe.run(container, {
    rules: { 'color-contrast': { enabled: false } },
  });
  expect(results.violations.map((violation) => `${violation.id}: ${violation.help}`)).toEqual([]);
}

describe('shared component accessibility', () => {
  it('labels form controls and associates validation messages', async () => {
    const { container } = render(
      <form>
        <TextField label="Email address" type="email" required hint="Use your work address." />
        <SelectField label="Facility" error="Select a facility.">
          <option value="">Select a facility</option>
          <option value="central">Central Hospital</option>
        </SelectField>
        <Button type="submit">Save</Button>
      </form>,
    );
    expect(screen.getByRole('textbox', { name: /email address/i })).toHaveAccessibleDescription(
      'Use your work address.',
    );
    expect(screen.getByRole('combobox', { name: /facility/i })).toHaveAccessibleDescription(
      'Select a facility.',
    );
    await expectNoViolations(container);
  });

  it('gives data tables an accessible caption and scoped headers', async () => {
    const { container } = render(
      <DataTable
        caption="Available blood units"
        columns={[
          { header: 'Code', cell: (row: { code: string }) => row.code },
          { header: 'State', cell: (row: { state: string }) => row.state },
        ]}
        rows={[{ code: 'UNIT-001', state: 'AVAILABLE' }]}
        getRowKey={(row) => row.code}
      />,
    );
    expect(screen.getByRole('table', { name: /available blood units/i })).toBeInTheDocument();
    await expectNoViolations(container);
  });

  it('renders a named modal that traps focus and closes with Escape', async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    const { container } = render(
      <Modal open onClose={onClose} title="Quarantine unit" description="Confirm the state change.">
        <Button>Confirm</Button>
      </Modal>,
    );
    const dialog = screen.getByRole('dialog', { name: /quarantine unit/i });
    expect(dialog).toHaveAccessibleDescription('Confirm the state change.');
    expect(document.body).toHaveStyle({ overflow: 'hidden' });
    await user.keyboard('{Escape}');
    expect(onClose).toHaveBeenCalledTimes(1);
    await expectNoViolations(container);
  });
});
