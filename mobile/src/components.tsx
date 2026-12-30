import { ChevronLeft, ChevronRight } from "lucide-react-native";
import { useState } from "react";
import { View } from "react-native";
import Svg, { Circle, Polyline, Rect } from "react-native-svg";
import type { Targets, Totals } from "./lib/types";
import { addDays, dateLabel, localDate } from "./lib/util";
import { Bar, Card, Grow, IconButton, Row, T, useColors } from "./ui";

export function DateNav({ date, onChange }: { date: string; onChange: (d: string) => void }) {
  const c = useColors();
  return (
    <Row>
      <IconButton label="Previous day" onPress={() => onChange(addDays(date, -1))}><ChevronLeft color={c.text} /></IconButton>
      <Grow><T bold size={18} center>{dateLabel(date)}</T></Grow>
      <IconButton label="Next day" onPress={() => date < localDate() && onChange(addDays(date, 1))}>
        <ChevronRight color={date < localDate() ? c.text : c.border} />
      </IconButton>
    </Row>
  );
}

export function Summary({ totals, targets }: { totals: Totals; targets: Targets }) {
  const c = useColors();
  const eaten = Math.round(totals.calories_kcal);
  const goal = Math.round(Number(targets.calories_kcal));
  const over = eaten - goal;
  const r = 70;
  const length = 2 * Math.PI * r;
  const fraction = goal > 0 ? Math.min(1, eaten / goal) : 0;
  return (
    <Card>
      <View style={{ alignItems: "center" }} accessible accessibilityLabel={`${eaten} of ${goal} calories eaten`}>
        <Svg width={170} height={170}>
          <Circle cx={85} cy={85} r={r} stroke={c.soft} strokeWidth={14} fill="none" />
          <Circle cx={85} cy={85} r={r} stroke={over > 0 ? c.danger : c.primary} strokeWidth={14} fill="none"
            strokeDasharray={`${length}`} strokeDashoffset={length * (1 - fraction)} strokeLinecap="round" rotation={-90} origin="85, 85" />
        </Svg>
        <View style={{ position: "absolute", top: 58 }}>
          <T size={32} bold center>{Math.abs(over)}</T>
          <T size={12} muted center>{over > 0 ? "kcal over" : "kcal remaining"}</T>
        </View>
      </View>
      <Row>
        <Grow><T bold center>{eaten}</T><T muted size={12} center>Eaten</T></Grow>
        <Grow><T bold center>{goal}</T><T muted size={12} center>Daily target</T></Grow>
      </Row>
      <Bar label="Protein" value={totals.protein_g} target={Number(targets.protein_g)} color={c.protein} />
      <Bar label="Carbs" value={totals.carbs_g} target={Number(targets.carbs_g)} color={c.carbs} />
      <Bar label="Fat" value={totals.fat_g} target={Number(targets.fat_g)} color={c.fat} />
      <Bar label="Fiber" value={totals.fiber_g} target={Number(targets.fiber_g)} color={c.primary} />
    </Card>
  );
}

export function Chart({ values, labels, line, target }: { values: number[]; labels: string[]; line?: boolean; target?: number }) {
  const c = useColors();
  const [width, setWidth] = useState(0);
  const height = 140;
  const max = Math.max(...values, target ?? 0) || 1;
  const min = line ? Math.min(...values) : 0;
  const y = (v: number) => height - 6 - ((v - min) / (max - min || 1)) * (height - 12);
  const step = values.length ? width / values.length : 0;
  return (
    <View onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
      accessible accessibilityLabel={`Chart from ${labels[0]} to ${labels.at(-1)}, latest value ${values.at(-1)}`}>
      <Svg width={width} height={height}>
        {line ? (
          <Polyline fill="none" stroke={c.primary} strokeWidth={3}
            points={values.map((v, i) => `${step * (i + 0.5)},${y(v)}`).join(" ")} />
        ) : (
          values.map((v, i) => (
            <Rect key={i} x={step * i + step * 0.15} width={step * 0.7} y={y(v)} height={Math.max(0, height - 6 - y(v))} rx={2}
              fill={target && v > target * 1.05 ? c.danger : c.primary} />
          ))
        )}
        {target ? <Rect x={0} width={width} y={y(target)} height={1} fill={c.muted} /> : null}
      </Svg>
      <Row>
        <Grow><T size={11} muted>{labels[0]}</T></Grow>
        <T size={11} muted>{labels.at(-1)}</T>
      </Row>
    </View>
  );
}
