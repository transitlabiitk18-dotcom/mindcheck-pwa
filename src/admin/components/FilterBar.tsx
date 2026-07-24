import React from 'react';

export interface FilterFieldDef {
  key: string;
  label: string;
  type: 'date' | 'number' | 'select';
  placeholder?: string;
  options?: { value: string; label: string }[];
  width?: string;
}

interface Props {
  fields: FilterFieldDef[];
  values: Record<string, string>;
  onChange: (key: string, value: string) => void;
  sortOptions: { value: string; label: string }[];
  sortValue: string;
  onSortChange: (value: string) => void;
  onExport?: () => void;
  exportLabel?: string;
}

const cls = 'text-xs px-2.5 py-1.5 rounded-lg border border-[#ddc4af]/40 bg-[#faf8f6] text-[#8d654c] focus:outline-none focus:border-[#ffb757]';

export function FilterBar({
  fields, values, onChange,
  sortOptions, sortValue, onSortChange,
  onExport, exportLabel = 'Export CSV',
}: Props) {
  return (
    <div className="p-4 border-b border-[#ece5de] flex flex-wrap items-end gap-3">
      {fields.map(f => (
        <div key={f.key} className="flex flex-col gap-1">
          <label className="text-[10px] font-semibold text-[#8d654c]/50 uppercase tracking-wide">{f.label}</label>
          {f.type === 'select' ? (
            <select
              value={values[f.key] ?? ''}
              onChange={e => onChange(f.key, e.target.value)}
              className={cls}
            >
              <option value="">All</option>
              {f.options?.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
            </select>
          ) : (
            <input
              type={f.type}
              min={f.type === 'number' ? 0 : undefined}
              value={values[f.key] ?? ''}
              onChange={e => onChange(f.key, e.target.value)}
              placeholder={f.placeholder ?? '—'}
              className={`${cls} ${f.width ?? (f.type === 'number' ? 'w-24' : '')}`}
            />
          )}
        </div>
      ))}
      <div className="flex flex-col gap-1">
        <label className="text-[10px] font-semibold text-[#8d654c]/50 uppercase tracking-wide">Sort By</label>
        <select value={sortValue} onChange={e => onSortChange(e.target.value)} className={cls}>
          {sortOptions.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
        </select>
      </div>
      {onExport && (
        <div className="ml-auto flex items-end">
          <button
            onClick={onExport}
            className="text-xs px-3 py-1.5 rounded-lg bg-[#8d654c] text-white font-semibold hover:bg-[#7a5640] transition-colors"
          >
            {exportLabel}
          </button>
        </div>
      )}
    </div>
  );
}
