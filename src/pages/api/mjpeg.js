import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";

import { withAuth } from "utils/auth";
import getServiceWidget from "utils/config/service-helpers";
import { getEnv } from "utils/env";
import { errorMessage } from "utils/error";
import createLogger from "utils/logger";
import { isStreamContentType, openStream } from "utils/mjpeg";
import { firstQueryValue } from "utils/query";

const logger = createLogger("mjpeg");

// A stream has no end, so the size limit Next.js puts on an API answer is off for this route
export const config = { api: { responseLimit: false } };

// The address the dashboard is opened at, for a stream given as a path. FOYER_EXTERNAL_URL wins. Without it the Host
// header is used only when FOYER_ALLOWED_HOSTS lists the hosts, since with "*" any client could choose the host the
// server then requests. Behind a reverse proxy that ends TLS, Next sees plain http, so the scheme comes from
// X-Forwarded-Proto when the proxy sends it.
function pageOrigin(req) {
  const external = getEnv("EXTERNAL_URL");
  if (external) {
    try {
      return new URL(external).origin;
    } catch {
      return undefined;
    }
  }
  // the host check refuses a request without a Host header unless FOYER_ALLOWED_HOSTS is "*"
  const host = req.headers?.host;
  if (!host || getEnv("ALLOWED_HOSTS") === "*") return undefined;
  const forwarded = String(req.headers["x-forwarded-proto"] ?? "")
    .split(",")[0]
    ?.trim()
    .toLowerCase();
  const protocol = forwarded === "http" || forwarded === "https" ? forwarded : req.socket?.encrypted ? "https" : "http";
  return `${protocol}://${host}`;
}

// Streams a camera for an mjpeg widget. The address comes from the service's config, never from the request, so this
// cannot be pointed at other hosts, and the browser never learns it (it may carry a password).
async function handler(req, res) {
  if (req.method !== "GET") return res.status(405).json({ error: "Method not allowed" });

  const group = firstQueryValue(req.query.group);
  const service = firstQueryValue(req.query.service);
  const index = firstQueryValue(req.query.index);

  const widget = await getServiceWidget(group, service, index);
  if (widget?.type !== "mjpeg") {
    logger.warn('No mjpeg widget for service "%s" in group "%s" (index %s)', service, group, index);
    return res.status(404).json({ error: "Unknown mjpeg widget" });
  }

  let url;
  try {
    const stream = String(widget.stream ?? "");
    // a path such as /webcam/?action=stream is relative to the address the dashboard is opened at
    if (stream.startsWith("/")) {
      const origin = pageOrigin(req);
      if (!origin) {
        logger.warn(
          'The mjpeg widget of service "%s" in group "%s" has a stream path, which needs FOYER_EXTERNAL_URL or a FOYER_ALLOWED_HOSTS list without "*"',
          service,
          group,
        );
        return res.status(404).json({ error: "No stream configured" });
      }
      url = new URL(stream, origin);
    } else {
      url = new URL(stream);
    }
    if (url.protocol !== "http:" && url.protocol !== "https:") throw new Error("not http or https");
  } catch {
    logger.warn('The mjpeg widget of service "%s" in group "%s" has no valid http(s) stream URL', service, group);
    return res.status(404).json({ error: "No stream configured" });
  }

  // the viewer leaving closes the response, which closes the connection to the camera
  const viewer = new AbortController();
  res.on("close", () => viewer.abort());

  let upstream;
  try {
    const ignoreTls = widget.ignoreTls === true || widget.ignoreTls === "true";
    upstream = await openStream(url, viewer.signal, { ignoreTls });
  } catch (e) {
    if (viewer.signal.aborted) return res.status(499).end();
    logger.error('Could not open the stream of service "%s" in group "%s": %s', service, group, errorMessage(e));
    return res.status(502).json({ error: "The stream is not available" });
  }

  if (upstream.status !== 200 || !isStreamContentType(upstream.contentType)) {
    logger.error(
      'The stream of service "%s" in group "%s" answered HTTP %d (%s)',
      service,
      group,
      upstream.status,
      upstream.contentType || "no content type",
    );
    await upstream.body.cancel();
    return res.status(502).json({ error: "The stream is not available" });
  }

  res.status(200);
  res.setHeader("Content-Type", upstream.contentType);
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("X-Content-Type-Options", "nosniff");
  try {
    await pipeline(Readable.fromWeb(upstream.body), res);
  } catch {
    // the viewer left or the camera stopped; either way the stream is over
  }
  return undefined;
}

export default withAuth(handler);
