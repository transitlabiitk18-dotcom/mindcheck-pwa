import React, { useState } from 'react';

export interface TableRow {
  uid: string;
  [key: string]: any;
}

export interface SummaryColumn {
  header: string;
  align?: 'left' | 'center' | 'right';
  render: (row: TableRow) => React.ReactNode;
}

interface Props {
  title: string;
  rows: TableRow[];
  summaryColumns: SummaryColumn[];
  renderExpanded: (row: TableRow) => React.ReactNode;
  emptyMessage?: string;
}

export function ExpandableUserTable({ title, rows, summaryColumns, renderExpanded, emptyMessage = 'No data yet' }: Props) {
  const [expandedUids, setExpandedUids] = useState<Set<string>>(new Set());

  const toggle = (uid: string) => setExpandedUids(prev => {
    const next = new Set(prev);
    next.has(uid) ? next.delete(uid) : next.add(uid);
    return next;
  });

  const colCount = summaryColumns.length + 2;

  return (
    <>
      <div className="px-5 py-3 border-b border-[#ece5de] flex items-center justify-between">
        <h3 className="font-semibold text-[#8d654c]">{title}</h3>
        <span className="text-xs text-[#8d654c]/50">{rows.length} user{rows.length !== 1 ? 's' : ''}</span>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-[#ece5de] bg-[#faf8f6]">
              <th className="w-8 px-3 py-3" />
              <th className="text-left px-4 py-3 text-xs font-semibold text-[#8d654c]/60">UID</th>
              {summaryColumns.map(col => (
                <th
                  key={col.header}
                  className={`px-4 py-3 text-xs font-semibold text-[#8d654c]/60 ${
                    col.align === 'left' ? 'text-left' : col.align === 'right' ? 'text-right' : 'text-center'
                  }`}
                >
                  {col.header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 ? (
              <tr>
                <td colSpan={colCount} className="text-center py-8 text-sm text-[#8d654c]/40">{emptyMessage}</td>
              </tr>
            ) : rows.map(row => {
              const isExpanded = expandedUids.has(row.uid);
              return (
                <React.Fragment key={row.uid}>
                  <tr
                    className="border-b border-[#ece5de]/60 cursor-pointer hover:bg-[#faf8f6]"
                    onClick={() => toggle(row.uid)}
                  >
                    <td className="pl-3 pr-1 py-3 text-[#8d654c] text-[11px] select-none w-8">
                      {isExpanded ? '▼' : '▶'}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-[#8d654c]">{row.uid.slice(0, 8)}</td>
                    {summaryColumns.map(col => (
                      <td
                        key={col.header}
                        className={`px-4 py-3 ${
                          col.align === 'left' ? 'text-left' : col.align === 'right' ? 'text-right' : 'text-center'
                        }`}
                      >
                        {col.render(row)}
                      </td>
                    ))}
                  </tr>
                  {isExpanded && (
                    <tr className="border-b border-[#ece5de]/60">
                      <td colSpan={colCount} className="px-4 py-1 bg-[#f0ebe5]">
                        <div className="py-1.5 space-y-1">
                          {renderExpanded(row)}
                        </div>
                      </td>
                    </tr>
                  )}
                </React.Fragment>
              );
            })}
          </tbody>
        </table>
      </div>
    </>
  );
}
