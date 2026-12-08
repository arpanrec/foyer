import cache from "memory-cache";

import { httpUrl, parseFeed } from "./utils";

import getServiceWidget from "utils/config/service-helpers";
import { allowImageUrl } from "utils/image-allowlist";
import createLogger from "utils/logger";
import { sanitizeErrorURL } from "utils/proxy/api-helpers";
import { httpProxy } from "utils/proxy/http";
import { foyerUserAgent } from "utils/proxy/user-agent";

const logger = createLogger("feedProxyHandler");
const CACHE_MS = 10 * 60 * 1000;

export default async function feedProxyHandler(req, res) {
  const { group, service, index } = req.query;
  const widget = await getServiceWidget(group, service, index);

  if (!widget?.url) {
    return res.status(400).json({ error: "Missing feed URL" });
  }

  const href = httpUrl(widget.url);
  if (!href) {
    return res.status(400).json({ error: "Invalid feed URL" });
  }
  const url = new URL(href);

  const cacheKey = `feed:${url.href}`;
  let items = cache.get(cacheKey);

  if (!items) {
    const [status, , data] = await httpProxy(url, {
      headers: {
        "User-Agent": foyerUserAgent(url),
        Accept: "application/rss+xml, application/atom+xml, application/xml;q=0.9, text/xml;q=0.9, */*;q=0.8",
      },
    });

    if (status !== 200) {
      logger.debug("HTTP %d retrieving feed %s//%s%s", status, url.protocol, url.host, url.pathname);
      return res.status(status).json({ error: { message: "HTTP Error", url: sanitizeErrorURL(url) } });
    }

    try {
      items = parseFeed(Buffer.from(data).toString());
    } catch (e) {
      logger.debug("Error parsing feed %s//%s%s: %s", url.protocol, url.host, url.pathname, e.message);
      return res.status(500).json({ error: { message: "Invalid feed", url: sanitizeErrorURL(url) } });
    }

    // only successful fetches are cached
    cache.put(cacheKey, items, CACHE_MS);
  }

  const limit = parseInt(widget.maxItems, 10);
  const maxItems = limit > 0 ? limit : 5;
  const showImages = widget.images !== false && widget.images !== "false";

  const shown = items.slice(0, maxItems).map(({ image, ...item }) => (showImages && image ? { ...item, image } : item));
  // a feed's images come from the internet, so the image proxy fetches them from public hosts only
  await Promise.all(shown.map((item) => allowImageUrl(item.image, { external: true })));

  return res.status(200).json({ items: shown });
}
