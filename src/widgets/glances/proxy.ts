import type { ApiRequest, ApiResponse } from "@/types/api";
import { asJson } from "@/utils/proxy/api-helpers";
import credentialedProxyHandler from "@/utils/proxy/handlers/credentialed";
import normalizeGlancesData from "@/widgets/glances/normalize";

// The first Glances API version whose list plugins need reshaping
const RESHAPED_FROM_VERSION = 5;

/**
 * Proxies a Glances API call with the widget's credentials, and reshapes a Glances 5 response into the Glances 4 shape the widget reads.
 *
 * @param req The incoming API request; its `endpoint` is `<api version>/<plugin>`.
 * @param res The API response.
 */
export default async function glancesProxyHandler(req: ApiRequest, res: ApiResponse) {
    const rawEndpoint = req.query["endpoint"];
    const endpoint = Array.isArray(rawEndpoint) ? rawEndpoint[0] : rawEndpoint;
    const [, version = "", plugin = ""] = /^(\d+)\/([a-z]+)$/.exec(endpoint ?? "") ?? [];

    if (Number(version) >= RESHAPED_FROM_VERSION) {
        return credentialedProxyHandler(req, res, (data) => normalizeGlancesData(plugin, asJson(data)));
    }

    return credentialedProxyHandler(req, res);
}
