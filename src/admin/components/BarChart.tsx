interface BarChartProps {
  data: Record<string, number>;
  title: string;
  color?: string;
  labelMap?: Record<string, string>;
}

export function SimpleBarChart({ data, title, color = '#ffb757', labelMap }: BarChartProps) {
  const entries = Object.entries(data).sort((a, b) => b[1] - a[1]);
  const max = Math.max(...entries.map(e => e[1]), 1);

  return (
    <div className="bg-white rounded-2xl p-5 shadow-sm">
      <h3 className="font-semibold text-[#8d654c] mb-4">{title}</h3>
      {entries.length === 0 ? (
        <p className="text-sm text-[#8d654c]/40 text-center py-4">No data yet</p>
      ) : (
        <div className="space-y-2">
          {entries.map(([key, val]) => (
            <div key={key} className="flex items-center gap-3">
              <span className="text-xs text-[#8d654c]/60 w-24 flex-shrink-0 capitalize">
                {labelMap?.[key] ?? key}
              </span>
              <div className="flex-1 bg-[#ece5de] rounded-full h-6 overflow-hidden">
                <div
                  className="h-full rounded-full transition-all"
                  style={{ width: `${(val / max) * 100}%`, backgroundColor: color }}
                />
              </div>
              <span className="text-xs font-semibold text-[#8d654c] w-6 text-right flex-shrink-0">{val}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
