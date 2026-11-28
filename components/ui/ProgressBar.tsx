interface ProgressBarProps {
  value: number;
  total: number;
  label?: string;
}

export default function ProgressBar({ value, total, label }: ProgressBarProps) {
  const pourcent = total > 0 ? Math.round((value / total) * 100) : 0;
  return (
    <div>
      {label && (
        <div className="mb-1 flex justify-between text-xs text-texte-muted">
          <span>{label}</span>
          <span>{pourcent}%</span>
        </div>
      )}
      <div
        className="h-2 w-full overflow-hidden rounded-full bg-bordure"
        role="progressbar"
        aria-valuenow={pourcent}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label={label ?? 'Progression'}
      >
        <div
          className="h-full rounded-full bg-gradient-to-r from-secondary to-primary transition-[width] duration-300"
          style={{ width: `${pourcent}%` }}
        />
      </div>
    </div>
  );
}
