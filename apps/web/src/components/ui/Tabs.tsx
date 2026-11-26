import { useRef } from 'react';

export interface TabItem {
  id: string;
  label: string;
}

/**
 * Roving-tabindex tab list. Panels are rendered by the consumer and linked
 * through `aria-controls`/`aria-labelledby` ids.
 */
export function Tabs({
  items,
  activeId,
  onChange,
  label,
  idPrefix,
}: {
  items: TabItem[];
  activeId: string;
  onChange: (id: string) => void;
  label: string;
  idPrefix: string;
}) {
  const refs = useRef<Record<string, HTMLButtonElement | null>>({});

  function onKeyDown(event: React.KeyboardEvent<HTMLButtonElement>, index: number) {
    if (
      event.key !== 'ArrowRight' &&
      event.key !== 'ArrowLeft' &&
      event.key !== 'Home' &&
      event.key !== 'End'
    ) {
      return;
    }
    event.preventDefault();
    let nextIndex = index;
    if (event.key === 'ArrowRight') nextIndex = (index + 1) % items.length;
    if (event.key === 'ArrowLeft') nextIndex = (index - 1 + items.length) % items.length;
    if (event.key === 'Home') nextIndex = 0;
    if (event.key === 'End') nextIndex = items.length - 1;
    const next = items[nextIndex];
    if (!next) return;
    onChange(next.id);
    refs.current[next.id]?.focus();
  }

  return (
    <div className="overflow-x-auto border-b border-line">
      <div role="tablist" aria-label={label} className="flex min-w-max gap-1 px-2">
        {items.map((item, index) => {
          const selected = item.id === activeId;
          return (
            <button
              key={item.id}
              ref={(node) => {
                refs.current[item.id] = node;
              }}
              type="button"
              role="tab"
              id={`${idPrefix}-tab-${item.id}`}
              aria-selected={selected}
              aria-controls={`${idPrefix}-panel-${item.id}`}
              tabIndex={selected ? 0 : -1}
              onClick={() => onChange(item.id)}
              onKeyDown={(event) => onKeyDown(event, index)}
              className={[
                'min-h-11 whitespace-nowrap border-b-2 px-3 py-2 text-sm font-medium',
                selected
                  ? 'border-brand-700 text-brand-800'
                  : 'border-transparent text-ink-muted hover:border-line hover:text-ink',
              ].join(' ')}
            >
              {item.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function TabPanel({
  id,
  activeId,
  idPrefix,
  children,
}: {
  id: string;
  activeId: string;
  idPrefix: string;
  children: React.ReactNode;
}) {
  if (id !== activeId) return null;
  return (
    <div
      role="tabpanel"
      id={`${idPrefix}-panel-${id}`}
      aria-labelledby={`${idPrefix}-tab-${id}`}
      tabIndex={0}
    >
      {children}
    </div>
  );
}
