import { useMemo } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { useDocumentTheme } from "../../hooks/useDocumentTheme";
import { usePrefersReducedMotion } from "../../hooks/usePrefersReducedMotion";
import { buildDiceRollBarData } from "./buildDiceRollBarData";
import type { DiceHistogramEntry } from "./types";

type Props = {
  histogram: DiceHistogramEntry[];
  scaleMax: number;
};

export function DiceRollDistributionChart({ histogram, scaleMax }: Props) {
  const reduced = usePrefersReducedMotion();
  const theme = useDocumentTheme();
  const data = useMemo(
    () => buildDiceRollBarData(histogram, theme),
    [histogram, theme],
  );
  const gridStroke =
    theme === "dark" ? "rgba(180, 200, 215, 0.25)" : "rgba(8, 24, 48, 0.1)";
  const axisLineStroke =
    theme === "dark" ? "rgba(180, 200, 215, 0.4)" : "rgba(8, 24, 48, 0.2)";
  const tickFill = theme === "dark" ? "#e8f2fa" : "var(--ink, #0e1419)";
  const tooltipLabelColor = theme === "dark" ? "#f0f6ff" : "var(--ink, #0e1419)";
  const tooltipValueColor = theme === "dark" ? "#e6f0ff" : "var(--ink, #0e1419)";

  return (
    <div className="end-game-dice-recharts">
      <ResponsiveContainer width="100%" height="100%" debounce={40}>
        <BarChart
          data={data}
          margin={{ top: 6, right: 4, left: 0, bottom: 0 }}
          barCategoryGap="12%"
        >
          <YAxis
            type="number"
            domain={[0, scaleMax]}
            allowDecimals={false}
            width={42}
            tickLine={false}
            axisLine={false}
            tick={{ fontSize: 10, fontWeight: 700, fill: tickFill }}
            tickFormatter={(v) => String(Math.round(v))}
          />
          <CartesianGrid stroke={gridStroke} vertical={false} />
          <XAxis
            dataKey="name"
            tickLine={false}
            axisLine={{ stroke: axisLineStroke }}
            height={24}
            tick={{ fontSize: 11, fontWeight: 700, fill: tickFill }}
          />
          <Tooltip
            cursor={{ fill: theme === "dark" ? "rgba(200, 220, 255, 0.08)" : "rgba(8, 24, 48, 0.06)" }}
            labelStyle={{
              color: tooltipLabelColor,
              fontSize: "0.8rem",
              fontWeight: 800,
            }}
            itemStyle={{
              color: tooltipValueColor,
              fontSize: "0.8rem",
              fontWeight: 800,
            }}
            contentStyle={{
              borderRadius: "10px",
              border:
                theme === "dark"
                  ? "1px solid rgba(150, 175, 195, 0.35)"
                  : "1px solid rgba(8, 24, 48, 0.12)",
              fontSize: "0.78rem",
              color: theme === "dark" ? "#e2ecf6" : "var(--ink, #0e1419)",
              background: "var(--panel-elevated, #fff)",
            }}
            labelFormatter={(label) =>
              label != null && String(label) !== "" ? String(label) : "—"
            }
            formatter={(value) => {
              if (typeof value === "number") {
                return [`${value}×`, "Rolled"];
              }
              return [String(value), "Rolled"];
            }}
          />
          <Bar
            dataKey="count"
            name="Rolled"
            radius={[5, 5, 0, 0]}
            isAnimationActive={!reduced}
            maxBarSize={44}
          >
            {data.map((row) => (
              <Cell key={row.name} fill={row.fill} />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
