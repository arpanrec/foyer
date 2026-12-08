import { createHash } from "crypto";

import { withAuth } from "utils/auth";
import { getConfigHash } from "utils/config/store";

function hash(buffer) {
  const hashSum = createHash("sha256");
  hashSum.update(buffer);
  return hashSum.digest("hex");
}

async function handler(req, res) {
  // set to date by docker entrypoint, will force revalidation between restarts/recreates
  const buildTime = process.env.FOYER_BUILDTIME?.length ? process.env.FOYER_BUILDTIME : "";

  // the hash of the loaded config values, custom CSS and JS included, changes when a reload loads a different config
  const combinedHash = hash(getConfigHash() + buildTime);

  res.send({
    hash: combinedHash,
  });
}

export default withAuth(handler);
