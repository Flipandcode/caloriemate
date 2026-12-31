"use client";

import { ChevronLeft, ChevronRight, CalendarDays } from "lucide-react";
import { Button } from "@/components/ui/button";
import { formatDashboardDate } from "@/lib/services/dashboard";
import { localDateString } from "@/lib/utils";

interface DateNavigatorProps {
  date: string;      // YYYY-MM-DD
  onDateChange: (date: string) => void;
}

function offsetDate(dateStr: string, days: number): string {
  // Parse in local time (append T00:00:00 so the browser doesn't treat it as UTC).
  const d = new Date(dateStr + "T00:00:00");
  d.setDate(d.getDate() + days);
  return localDateString(d);
}

export function DateNavigator({ date, onDateChange }: DateNavigatorProps) {
  const today    = localDateString();
  const isToday  = date === today;
  const isFuture = date > today;

  return (
    <div className="flex items-center gap-2">
      <Button
        variant="ghost"
        size="sm"
        className="h-8 w-8 p-0"
        onClick={() => onDateChange(offsetDate(date, -1))}
      >
        <ChevronLeft className="h-4 w-4" />
      </Button>

      <button
        className="flex items-center gap-1.5 text-sm font-semibold min-w-[110px] justify-center hover:text-primary transition-colors"
        onClick={() => !isToday && onDateChange(today)}
        title={isToday ? "Today" : "Jump to today"}
      >
        <CalendarDays className="h-3.5 w-3.5 text-muted-foreground" />
        {formatDashboardDate(date)}
      </button>

      <Button
        variant="ghost"
        size="sm"
        className="h-8 w-8 p-0"
        disabled={isToday || isFuture}
        onClick={() => onDateChange(offsetDate(date, 1))}
      >
        <ChevronRight className="h-4 w-4" />
      </Button>
    </div>
  );
}
