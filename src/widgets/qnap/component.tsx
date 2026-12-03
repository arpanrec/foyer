/* eslint no-underscore-dangle: ["error", { "allow": ["_text", "_cdata"] }] */

import { useTranslation } from "next-i18next/pages";

import Block from "@/components/services/widget/block";
import Container from "@/components/services/widget/container";
import type { WidgetProps } from "@/types/service";
import useWidgetAPI from "@/utils/proxy/use-widget-api";
import type { QnapOptions, QnapStatusData } from "@/widgets/qnap/types";

export default function Component({ service }: WidgetProps<QnapOptions>) {
    const { t } = useTranslation("common");

    const { widget } = service;

    const { data: statusData, error: statusError } = useWidgetAPI<QnapStatusData>(widget, "status");

    if (statusError) {
        return <Container service={service} error={statusError} />;
    }

    if (!statusData) {
        return (
            <Container service={service}>
                <Block label="qnap.cpuUsage" />
                <Block label="qnap.memUsage" />
                <Block label="qnap.systemTempC" />
                <Block label={widget.volume ? "qnap.volumeUsage" : "qnap.poolUsage"} />
            </Container>
        );
    }

    const cpuUsage = statusData.system.cpu_usage._cdata.replace(" %", "");
    const totalMemory = Number(statusData.system.total_memory._cdata);
    const freeMemory = Number(statusData.system.free_memory._cdata);
    const systemTempC = statusData.system.sys_tempc._text;
    let volumeTotalSize = 0;
    let volumeFreeSize = 0;
    let validVolume = true;

    if (Array.isArray(statusData.volume.volumeUseList.volumeUse)) {
        if (widget.volume) {
            const volumeSelected = statusData.volume.volumeList.volume.find(
                (vl) => vl.volumeLabel._cdata === widget.volume
            );
            // volumeUseList is not in the same order as volumeList, so match the entries by volumeValue
            const volumeUse = volumeSelected
                ? statusData.volume.volumeUseList.volumeUse.find(
                      (vu) => vu.volumeValue?._cdata === volumeSelected.volumeValue?._cdata
                  )
                : undefined;
            if (volumeUse) {
                volumeTotalSize = Number(volumeUse.total_size._cdata);
                volumeFreeSize = Number(volumeUse.free_size._cdata);
            } else {
                validVolume = false;
            }
        } else {
            statusData.volume.volumeUseList.volumeUse.forEach((volume) => {
                volumeTotalSize += parseInt(volume.total_size._cdata, 10);
                volumeFreeSize += parseInt(volume.free_size._cdata, 10);
            });
        }
    } else {
        volumeTotalSize = Number(statusData.volume.volumeUseList.volumeUse.total_size._cdata);
        volumeFreeSize = Number(statusData.volume.volumeUseList.volumeUse.free_size._cdata);
    }

    return (
        <Container service={service}>
            <Block label="qnap.cpuUsage" value={t("common.percent", { value: cpuUsage })} />
            <Block
                label="qnap.memUsage"
                value={t("common.percent", { value: (((totalMemory - freeMemory) / totalMemory) * 100).toFixed(0) })}
            />
            <Block
                label="qnap.systemTempC"
                value={t("common.number", {
                    value: systemTempC,
                    maximumFractionDigits: 1,
                    style: "unit",
                    unit: "celsius",
                })}
            />
            <Block
                label={widget.volume ? "qnap.volumeUsage" : "qnap.poolUsage"}
                value={
                    validVolume
                        ? t("common.percent", {
                              value: (((volumeTotalSize - volumeFreeSize) / volumeTotalSize) * 100).toFixed(0),
                          })
                        : t("qnap.invalid")
                }
            />
        </Container>
    );
}
