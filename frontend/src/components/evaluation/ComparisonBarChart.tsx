interface ChartMetricItem {
  label: string;
  basicValue: number | null;
  clearValue: number | null;
  unit?: string;
  max: number;
  lowerIsBetter?: boolean;
  measurementTag: 'Automated' | 'Human-Reviewed';
}

interface ComparisonBarChartProps {
  title: string;
  subtitle: string;
  items: ChartMetricItem[];
}

export function ComparisonBarChart({ title, subtitle, items }: ComparisonBarChartProps) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
      <div className="flex flex-wrap items-start justify-between gap-2 border-b border-slate-100 pb-3">
        <div>
          <h3 className="text-base font-semibold text-slate-900">{title}</h3>
          <p className="text-xs text-slate-500">{subtitle}</p>
        </div>
        <div className="flex items-center gap-3 text-xs">
          <span className="inline-flex items-center gap-1.5 text-slate-600">
            <span className="h-2.5 w-2.5 rounded-xs bg-slate-400" />
            Basic
          </span>
          <span className="inline-flex items-center gap-1.5 text-indigo-700 font-medium">
            <span className="h-2.5 w-2.5 rounded-xs bg-indigo-600" />
            CLEAR
          </span>
        </div>
      </div>

      <div className="mt-4 space-y-4">
        {items.map((item) => {
          const basicPct =
            item.basicValue === null
              ? 0
              : Math.min(100, Math.max(0, (item.basicValue / item.max) * 100));
          const clearPct =
            item.clearValue === null
              ? 0
              : Math.min(100, Math.max(0, (item.clearValue / item.max) * 100));

          return (
            <div key={item.label} className="space-y-1.5">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2">
                  <span className="font-medium text-slate-800">{item.label}</span>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                      item.measurementTag === 'Automated'
                        ? 'bg-sky-50 text-sky-700'
                        : 'bg-emerald-50 text-emerald-700'
                    }`}
                  >
                    {item.measurementTag}
                  </span>
                </div>
                {item.lowerIsBetter && (
                  <span className="text-[11px] text-slate-400">Lower is better</span>
                )}
              </div>

              {/* Basic bar */}
              <div className="flex items-center gap-2.5 text-xs">
                <span className="w-12 text-right text-slate-500">Basic</span>
                <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-slate-100">
                  <div
                    className="h-full rounded-full bg-slate-400 transition-all"
                    style={{ width: `${basicPct}%` }}
                  />
                </div>
                <span className="w-16 text-right font-mono text-slate-700">
                  {item.basicValue === null ? 'Pending' : `${item.basicValue}${item.unit ?? ''}`}
                </span>
              </div>

              {/* CLEAR bar */}
              <div className="flex items-center gap-2.5 text-xs">
                <span className="w-12 text-right font-medium text-indigo-700">CLEAR</span>
                <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-indigo-50">
                  <div
                    className="h-full rounded-full bg-indigo-600 transition-all"
                    style={{ width: `${clearPct}%` }}
                  />
                </div>
                <span className="w-16 text-right font-mono font-semibold text-indigo-700">
                  {item.clearValue === null ? 'Pending' : `${item.clearValue}${item.unit ?? ''}`}
                </span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
