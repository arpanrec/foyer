import { withAuth } from "utils/auth";
import { CUSTOM_FILES } from "utils/config/core";
import { getCustomFile } from "utils/config/store";

const MIME_TYPES = {
  "custom.css": "text/css",
  "custom.js": "text/javascript",
};

/**
 * Serves the customCss and customJs members of the config file
 *
 * @param {import("next").NextApiRequest} req
 * @param {import("next").NextApiResponse} res
 */
async function handler(req, res) {
  const { path: relativePath } = req.query;

  if (typeof relativePath !== "string" || !CUSTOM_FILES.includes(relativePath)) {
    return res.status(422).end("Unsupported file");
  }

  res.setHeader("Content-Type", MIME_TYPES[relativePath]);
  return res.status(200).send(getCustomFile(relativePath));
}

export default withAuth(handler, { public: (req) => req.query?.path === "custom.css" });
