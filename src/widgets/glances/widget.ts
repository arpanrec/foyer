import type { WidgetDefinition } from "@/types/widget-definition";
import glancesProxyHandler from "@/widgets/glances/proxy";

const widget = {
    api: "{url}/api/{endpoint}",
    proxyHandler: glancesProxyHandler,
    allowedEndpoints: /^\d+\/(quicklook|diskio|cpu|fs|gpu|system|mem|network|processlist|sensors|containers)$/,
} satisfies WidgetDefinition;

export default widget;
