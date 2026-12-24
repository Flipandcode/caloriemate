interface MacroBarProps {
  label: string;
  consumed: number;
  target: number;
  unit?: string;
  color: string; // Tailwind bg-* class
}

export function MacroBar({ label, consumed, target, unit = "g", color }: MacroBarProps) {
  const pct  = target > 0 ? Math.min((consumed / target) * 100, 100) : 0;
  const over = consumed > target;

  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between text-sm">
        <span className="font-medium">{label}</span>
        <span className="text-muted-foreground">
          <span className={over ? "text-destructive font-medium" : ""}>{Math.round(consumed)}</span>
          {" / "}{Math.round(target)}{unit}
        </span>
      </div>
      <div className="h-2 w-full rounded-full bg-muted overflow-hidden">
        <div
          className={`h-2 rounded-full transition-all duration-500 ${over ? "bg-destructive" : color}`}
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
}
