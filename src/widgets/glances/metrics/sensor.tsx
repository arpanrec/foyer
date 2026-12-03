import { useTranslation } from "next-i18next/pages";
import dynamic from "next/dynamic";
import { useCallback } from "react";

import { parseVersionForUrl } from "@/utils/proxy/api-helpers";
import useWidgetAPI from "@/utils/proxy/use-widget-api";
import Block from "@/widgets/glances/components/block";
import Container from "@/widgets/glances/components/container";
import useDataPoints from "@/widgets/glances/metrics/use-data-points";
import type { ChartDataPoint, GlancesMetricProps, GlancesSensor } from "@/widgets/glances/types";

const Chart = dynamic(() => import("@/widgets/glances/components/chart"), { ssr: false });

const defaultPointsLimit = 15;
const defaultInterval = 1000;

export default function Component({ service }: GlancesMetricProps) {
    const { t } = useTranslation();
    const { widget } = service;
    const { chart, refreshInterval = defaultInterval, pointsLimit = defaultPointsLimit, version = 3 } = widget;
    const apiVersion = parseVersionForUrl(version, 3);
    const [, sensorName] = (widget.metric ?? "").split(":");

    const [dataPoints, addDataPoint] = useDataPoints<ChartDataPoint>(pointsLimit, { value: null });

    const handleData = useCallback(
        (newData: (GlancesSensor[] & { error?: unknown }) | undefined) => {
            if (newData && !newData.error) {
                const sensorData = newData.find((item) => item.label === sensorName);
                if (sensorData) addDataPoint({ value: sensorData.value });
            }
        },
        [addDataPoint, sensorName]
    );

    const { data, error } = useWidgetAPI<GlancesSensor[]>(
        service.widget,
        `${apiVersion}/sensors`,
        {
            refreshInterval: Math.max(defaultInterval, refreshInterval),
        },
        { onSuccess: handleData }
    );

    if (error || data?.error) {
        return <Container error={error || data?.error} widget={widget} />;
    }

    if (!data) {
        return (
            <Container chart={chart}>
                <Block position="bottom-3 left-3">-</Block>
            </Container>
        );
    }

    const sensorData = data.find((item) => item.label === sensorName);

    if (!sensorData) {
        return (
            <Container chart={chart}>
                <Block position="bottom-3 left-3">-</Block>
            </Container>
        );
    }

    return (
        <Container chart={chart}>
            {chart && (
                <Chart
                    chartMin={widget.chartMin}
                    chartMax={widget.chartMax}
                    dataPoints={dataPoints}
                    label={[sensorData.unit]}
                    max={sensorData.critical}
                    formatter={(value) =>
                        t("common.number", {
                            value,
                        })
                    }
                />
            )}

            {sensorData && !error && (
                <Block position="bottom-3 left-3">
                    {sensorData.warning && chart && (
                        <div className="text-xs opacity-50">
                            {t("glances.warn")} {sensorData.warning} {sensorData.unit}
                        </div>
                    )}
                    {sensorData.critical && (
                        <div className="text-xs opacity-50">
                            {t("glances.crit")} {sensorData.critical} {sensorData.unit}
                        </div>
                    )}
                </Block>
            )}

            <Block position="bottom-3 right-3">
                <div className="text-xs opacity-50">
                    {sensorData.warning && !chart && (
                        <>
                            {t("glances.warn")} {sensorData.warning} {sensorData.unit}
                        </>
                    )}
                </div>
                <div className="text-xs opacity-75">
                    {t("glances.temp")}{" "}
                    {t("common.number", {
                        value: sensorData.value,
                    })}{" "}
                    {sensorData.unit}
                </div>
            </Block>
        </Container>
    );
}
