import { useTranslation } from "next-i18next/pages";

import Block from "@/components/services/widget/block";
import Container from "@/components/services/widget/container";
import QueueEntry from "@/components/widgets/queue/queueEntry";
import type { WidgetProps } from "@/types/service";
import useWidgetAPI from "@/utils/proxy/use-widget-api";
import withWidgetFields from "@/utils/widget-fields";
import type { QBittorrentOptions, QBittorrentTorrent } from "@/widgets/qbittorrent/types";

const DEFAULT_FIELDS = ["leech", "download", "seed", "upload"];
const SEEDING_STATES = ["uploading", "stalledUP", "forcedUP"];

export default function Component({ service: configuredService }: WidgetProps<QBittorrentOptions>) {
    const { t } = useTranslation();
    const service = withWidgetFields(configuredService, DEFAULT_FIELDS);
    const { widget } = service;

    const { data: torrentData, error: torrentError } = useWidgetAPI<QBittorrentTorrent[]>(widget, "torrents");

    if (torrentError) {
        return <Container service={service} error={torrentError} />;
    }

    if (!torrentData) {
        return (
            <Container service={service}>
                <Block label="qbittorrent.leech" />
                <Block label="qbittorrent.download" />
                <Block label="qbittorrent.seed" />
                <Block label="qbittorrent.upload" />
                <Block label="qbittorrent.complete" />
            </Container>
        );
    }

    let rateDl = 0;
    let rateUl = 0;
    let completed = 0;
    let seeded = 0;
    const leechTorrents: QBittorrentTorrent[] = [];

    for (const torrent of torrentData) {
        rateDl += torrent.dlspeed;
        rateUl += torrent.upspeed;
        if (torrent.progress === 1) {
            completed += 1;
        }
        if (SEEDING_STATES.includes(torrent.state)) seeded += 1;
        if (torrent.state.includes("DL") || torrent.state === "downloading") {
            leechTorrents.push(torrent);
        }
    }

    const leech = torrentData.length - completed;
    const statePriority = [
        "downloading",
        "forcedDL",
        "metaDL",
        "forcedMetaDL",
        "checkingDL",
        "stalledDL",
        "queuedDL",
        "pausedDL",
    ];
    leechTorrents.sort((firstTorrent, secondTorrent) => {
        const firstStateIndex = statePriority.indexOf(firstTorrent.state);
        const secondStateIndex = statePriority.indexOf(secondTorrent.state);
        if (firstStateIndex !== secondStateIndex) {
            return firstStateIndex - secondStateIndex;
        }
        return secondTorrent.progress - firstTorrent.progress;
    });

    return (
        <>
            <Container service={service}>
                <Block label="qbittorrent.leech" value={t("common.number", { value: leech })} />
                <Block
                    label="qbittorrent.download"
                    value={t("common.bibyterate", { value: rateDl, decimals: 1 })}
                    highlightValue={rateDl}
                />
                <Block label="qbittorrent.seed" value={t("common.number", { value: seeded })} />
                <Block
                    label="qbittorrent.upload"
                    value={t("common.bibyterate", { value: rateUl, decimals: 1 })}
                    highlightValue={rateUl}
                />
                <Block label="qbittorrent.complete" value={t("common.number", { value: completed })} />
            </Container>
            {Boolean(widget?.["enableLeechProgress"]) &&
                leechTorrents.map((queueEntry) => (
                    <QueueEntry
                        progress={queueEntry.progress * 100}
                        timeLeft={t("common.duration", { value: queueEntry.eta })}
                        title={queueEntry.name}
                        activity={queueEntry.state}
                        size={
                            widget?.["enableLeechSize"]
                                ? t("common.bbytes", { value: queueEntry.size, maximumFractionDigits: 1 })
                                : undefined
                        }
                        key={`${queueEntry.name}-${queueEntry.amount_left}`}
                    />
                ))}
        </>
    );
}
