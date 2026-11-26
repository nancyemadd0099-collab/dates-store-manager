interface BarChartProps {
  data: { label: string; value: number; color?: string }[];
  height?: number;
  formatValue?: (n: number) => string;
}

export function BarChart({ data, height = 200, formatValue }: BarChartProps) {
  const max = Math.max(...data.map((d) => d.value), 1);
  const padding = 8;
  const gap = 12;
  const barW = 38;

  return (
    <div className="w-full overflow-x-auto">
      <div className="flex items-end justify-center gap-3" style={{ height }}>
        {data.map((d, i) => {
          const h = (d.value / max) * (height - padding * 2);
          return (
            <div key={i} className="flex flex-1 flex-col items-center gap-2" style={{ minWidth: barW, maxWidth: 80 }}>
              <div className="flex w-full flex-1 items-end justify-center">
                <div
                  className="w-full max-w-[44px] rounded-t-md transition-all duration-500"
                  style={{
                    height: Math.max(h, 2),
                    background: d.color ?? '#386438',
                  }}
                  title={`${d.label}: ${formatValue ? formatValue(d.value) : d.value}`}
                />
              </div>
              <span className="text-[10px] font-medium text-sage-600 truncate w-full text-center" title={d.label}>
                {d.label}
              </span>
              <span className="text-[10px] font-bold text-palm-700 tabular-nums">
                {formatValue ? formatValue(d.value) : d.value}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

interface LineChartProps {
  data: { date: string; incoming: number; outgoing: number; loss?: number }[];
  height?: number;
}

export function AreaLineChart({ data, height = 220 }: LineChartProps) {
  const w = 720;
  const h = height;
  const padX = 8;
  const padY = 20;
  const max = Math.max(...data.flatMap((d) => [d.incoming, d.outgoing, d.loss ?? 0]), 1);
  const stepX = data.length > 1 ? (w - padX * 2) / (data.length - 1) : 0;

  const toPoints = (key: 'incoming' | 'outgoing' | 'loss') =>
    data.map((d, i) => `${padX + i * stepX},${h - padY - ((d[key] ?? 0) / max) * (h - padY * 2)}`).join(' ');

  const toArea = (key: 'incoming' | 'outgoing') => {
    const top = data.map((d, i) => `${padX + i * stepX},${h - padY - ((d[key] ?? 0) / max) * (h - padY * 2)}`).join(' ');
    return `${padX},${h - padY} ${top} ${padX + (data.length - 1) * stepX},${h - padY}`;
  };

  const gridLines = [0, 0.25, 0.5, 0.75, 1].map((p) => padY + p * (h - padY * 2));

  return (
    <div className="w-full overflow-x-auto">
      <svg viewBox={`0 0 ${w} ${h}`} className="w-full" style={{ minWidth: 320, height }}>
        <defs>
          <linearGradient id="g-in" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#386438" stopOpacity="0.35" />
            <stop offset="100%" stopColor="#386438" stopOpacity="0.02" />
          </linearGradient>
          <linearGradient id="g-out" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#d4a73f" stopOpacity="0.35" />
            <stop offset="100%" stopColor="#d4a73f" stopOpacity="0.02" />
          </linearGradient>
        </defs>
        {gridLines.map((y, i) => (
          <line key={i} x1={padX} y1={y} x2={w - padX} y2={y} stroke="#e9ede8" strokeWidth="1" />
        ))}
        <polygon points={toArea('incoming')} fill="url(#g-in)" />
        <polygon points={toArea('outgoing')} fill="url(#g-out)" />
        <polyline points={toPoints('incoming')} fill="none" stroke="#386438" strokeWidth="2.5" strokeLinejoin="round" />
        <polyline points={toPoints('outgoing')} fill="none" stroke="#c08f2d" strokeWidth="2.5" strokeLinejoin="round" />
        {data.map((d, i) => (
          <g key={i}>
            <circle cx={padX + i * stepX} cy={h - padY - (d.incoming / max) * (h - padY * 2)} r="3" fill="#386438" />
            <circle cx={padX + i * stepX} cy={h - padY - (d.outgoing / max) * (h - padY * 2)} r="3" fill="#c08f2d" />
          </g>
        ))}
      </svg>
      <div className="mt-2 flex items-center justify-center gap-5 text-xs">
        <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-palm-700" />الوارد</span>
        <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-gold-500" />الصادر</span>
      </div>
    </div>
  );
}

interface DonutProps {
  data: { label: string; value: number; color: string }[];
  size?: number;
}

export function DonutChart({ data, size = 180 }: DonutProps) {
  const total = data.reduce((s, d) => s + d.value, 0) || 1;
  const r = size / 2 - 16;
  const cx = size / 2;
  const cy = size / 2;
  const circumference = 2 * Math.PI * r;
  let offset = 0;

  return (
    <div className="flex flex-col items-center gap-4 sm:flex-row sm:items-center sm:gap-6">
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="shrink-0">
        <g transform={`rotate(-90 ${cx} ${cy})`}>
          {data.map((d, i) => {
            const frac = d.value / total;
            const dash = frac * circumference;
            const seg = (
              <circle
                key={i}
                cx={cx}
                cy={cy}
                r={r}
                fill="none"
                stroke={d.color}
                strokeWidth="16"
                strokeDasharray={`${dash} ${circumference - dash}`}
                strokeDashoffset={-offset}
                strokeLinecap="butt"
              />
            );
            offset += dash;
            return seg;
          })}
        </g>
        <text x={cx} y={cy - 4} textAnchor="middle" className="fill-palm-900 font-bold" style={{ fontSize: 20 }}>
          {Math.round(total).toLocaleString('en-US')}
        </text>
        <text x={cx} y={cy + 14} textAnchor="middle" className="fill-sage-500" style={{ fontSize: 11 }}>
          كجم
        </text>
      </svg>
      <div className="grid flex-1 grid-cols-1 gap-2">
        {data.map((d, i) => (
          <div key={i} className="flex items-center justify-between gap-3 text-sm">
            <span className="flex items-center gap-2 text-palm-800">
              <span className="h-3 w-3 rounded-full" style={{ background: d.color }} />
              {d.label}
            </span>
            <span className="font-semibold tabular-nums text-palm-900">
              {d.value.toLocaleString('en-US', { maximumFractionDigits: 0 })}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
