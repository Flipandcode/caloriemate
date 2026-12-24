"use client";

interface CalorieRingProps {
  consumed: number;
  target: number;
  size?: number;
}

export function CalorieRing({ consumed, target, size = 160 }: CalorieRingProps) {
  const radius      = 54;
  const circumference = 2 * Math.PI * radius;
  const pct         = target > 0 ? Math.min(consumed / target, 1) : 0;
  const offset      = circumference * (1 - pct);
  const remaining   = Math.max(0, target - consumed);
  const over        = consumed > target;

  return (
    <div className="flex flex-col items-center gap-3">
      <div className="relative" style={{ width: size, height: size }}>
        <svg
          width={size}
          height={size}
          viewBox="0 0 120 120"
          className="-rotate-90"
        >
          {/* Track */}
          <circle
            cx="60" cy="60" r={radius}
            fill="none"
            strokeWidth="10"
            className="stroke-muted"
          />
          {/* Progress */}
          <circle
            cx="60" cy="60" r={radius}
            fill="none"
            strokeWidth="10"
            strokeDasharray={circumference}
            strokeDashoffset={offset}
            strokeLinecap="round"
            className={over ? "stroke-destructive" : "stroke-primary"}
            style={{ transition: "stroke-dashoffset 0.6s ease" }}
          />
        </svg>

        {/* Centre text */}
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span className="text-2xl font-bold leading-none">
            {Math.round(consumed)}
          </span>
          <span className="mt-0.5 text-xs text-muted-foreground">kcal eaten</span>
        </div>
      </div>

      {/* Below ring */}
      <div className="text-center">
        <p className="text-sm font-medium">
          {over ? (
            <span className="text-destructive">
              {Math.round(consumed - target)} kcal over
            </span>
          ) : (
            <span>{Math.round(remaining)} kcal remaining</span>
          )}
        </p>
        <p className="text-xs text-muted-foreground">of {Math.round(target)} kcal goal</p>
      </div>
    </div>
  );
}
