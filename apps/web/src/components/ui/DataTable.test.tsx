import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { DataTable, type Column } from './DataTable';

interface Row {
  id: string;
  name: string;
}

const ROWS: Row[] = [
  { id: 'r2', name: 'Grace Hopper' },
  { id: 'r1', name: 'Ada Lovelace' },
];

const COLUMNS: Array<Column<Row>> = [
  { header: 'Name', cell: (row) => row.name, sortKey: 'name' },
  { header: 'Identifier', cell: (row) => row.id },
];

describe('DataTable sorting affordance', () => {
  it('exposes an operable header button and cycles aria-sort through all three states', async () => {
    const user = userEvent.setup();
    const onSortChange = vi.fn();
    render(
      <DataTable
        caption="Donors"
        columns={COLUMNS}
        rows={ROWS}
        getRowKey={(row) => row.id}
        onSortChange={onSortChange}
      />,
    );

    const header = screen.getByRole('columnheader', { name: 'Name' });
    const button = screen.getByRole('button', { name: 'Sort by Name' });
    expect(header).toHaveAttribute('aria-sort', 'none');

    await user.click(button);
    expect(onSortChange).toHaveBeenLastCalledWith({ key: 'name', direction: 'asc' });
    expect(header).toHaveAttribute('aria-sort', 'ascending');

    button.focus();
    await user.keyboard('{Enter}');
    expect(onSortChange).toHaveBeenLastCalledWith({ key: 'name', direction: 'desc' });
    expect(header).toHaveAttribute('aria-sort', 'descending');

    button.focus();
    await user.keyboard('{Enter}');
    expect(onSortChange).toHaveBeenLastCalledWith(null);
    expect(header).toHaveAttribute('aria-sort', 'none');
  });

  it('renders controlled sort state from the sort prop', () => {
    render(
      <DataTable
        caption="Donors"
        columns={COLUMNS}
        rows={ROWS}
        getRowKey={(row) => row.id}
        sort={{ key: 'name', direction: 'desc' }}
        onSortChange={vi.fn()}
      />,
    );

    expect(screen.getByRole('columnheader', { name: 'Name' })).toHaveAttribute(
      'aria-sort',
      'descending',
    );
  });
});
