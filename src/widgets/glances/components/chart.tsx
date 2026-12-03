import { PureComponent } from "react";
import { Area, AreaChart, ResponsiveContainer, Tooltip, YAxis } from "recharts";

import CustomTooltip from "@/widgets/glances/components/custom_tooltip";
import WhenSized from "@/widgets/glances/components/when-sized";
import type { ChartDataPoint } from "@/widgets/glances/types";

type ChartProps = {
    dataPoints: ChartDataPoint[];
    formatter: (value: unknown) => string;
    label: string[];
    max?: number | undefined;
    chartMin?: unknown;
    chartMax?: unknown;
};

// The fixed Y axis range for chartMin and chartMax, or undefined to scale to the values shown. A bound that is not a
// finite number (or numeric string) is ignored, and a chartMin that is not below chartMax drops both.
export function yAxisRange(chartMin?: unknown, chartMax?: unknown): [number, number | "auto"] | undefined {
    const min = toBound(chartMin);
    const max = toBound(chartMax);
    const hasMin = Number.isFinite(min);
    const hasMax = Number.isFinite(max);

    if (!hasMin && !hasMax) return undefined;
    if (hasMin && hasMax && min >= max) return undefined;

    return [hasMin ? min : 0, hasMax ? max : "auto"];
}

function toBound(value: unknown): number {
    if (typeof value === "number") return value;
    if (typeof value === "string") return Number.parseFloat(value);
    return Number.NaN;
}

class Chart extends PureComponent<ChartProps> {
    override render() {
        const { dataPoints, formatter, label, chartMin, chartMax } = this.props;
        const range = yAxisRange(chartMin, chartMax);

        return (
            <div className="absolute -top-10 -left-2 h-[calc(100%+3em)] w-[calc(100%+1em)] z-0">
                <WhenSized className="overflow-clip z-10 w-full h-full">
                    <ResponsiveContainer width="100%" height="100%">
                        <AreaChart data={dataPoints}>
                            {range && <YAxis hide domain={range} />}
                            <defs>
                                <linearGradient id="color" x1="0" y1="0" x2="0" y2="1">
                                    <stop offset="5%" stopColor="rgb(var(--color-500))" stopOpacity={0.4} />
                                    <stop offset="95%" stopColor="rgb(var(--color-500))" stopOpacity={0.1} />
                                </linearGradient>
                            </defs>
                            <Area
                                name={label[0]}
                                isAnimationActive={false}
                                type="monotoneX"
                                dataKey="value"
                                stroke="rgb(var(--color-500))"
                                fillOpacity={1}
                                fill="url(#color)"
                                // @ts-expect-error not part of the Recharts types, kept as passed upstream
                                baseLine={0}
                            />
                            <Tooltip
                                allowEscapeViewBox={{ x: false, y: false }}
                                formatter={formatter}
                                content={<CustomTooltip formatter={formatter} />}
                                // @ts-expect-error not part of the Recharts types, kept as passed upstream
                                classNames="rounded-md text-xs p-0.5"
                                contentStyle={{
                                    backgroundColor: "rgb(var(--color-800))",
                                    color: "rgb(var(--color-100))",
                                }}
                            />
                        </AreaChart>
                    </ResponsiveContainer>
                </WhenSized>
            </div>
        );
    }
}

export default Chart;
