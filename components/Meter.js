// A simple accessible bar for a percentage. The number is always shown as text too.
export default function Meter({ value, label, tone }) {
  const n = Math.max(0, Math.min(100, Number(value) || 0));
  const color = tone ?? (n >= 70 ? 'bg-green-600' : n >= 50 ? 'bg-amber-500' : 'bg-slate-500');
  return (
    <div className="flex items-center gap-3">
      <div
        role="meter"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={n}
        className="h-2 flex-1 overflow-hidden rounded-full bg-slate-100"
      >
        <div className={`h-full ${color}`} style={{ width: `${n}%` }} />
      </div>
      <span className="w-12 text-right text-sm tabular-nums text-slate-700">{Math.round(n)}%</span>
    </div>
  );
}
