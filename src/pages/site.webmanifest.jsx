import { withPageAuth } from "utils/auth";
import { getSettings } from "utils/config/config";
import { proxiedImageUrl } from "utils/image-url";
import themes from "utils/styles/themes";

// Icons the user gave as full URLs are fetched by the server, never by the browser
function proxiedIcons(icons) {
  if (!Array.isArray(icons)) return icons;
  return icons.map((icon) =>
    icon && typeof icon === "object" && typeof icon.src === "string"
      ? { ...icon, src: proxiedImageUrl(icon.src) }
      : icon,
  );
}

async function getProps({ res }) {
  const settings = getSettings();

  const color = settings.color || "slate";
  const theme = settings.theme || "dark";

  const pwa = settings.pwa || {};

  const manifest = {
    name: settings.title || "Foyer",
    short_name: settings.title || "Foyer",
    icons: proxiedIcons(pwa.icons) || [
      {
        src: "/android-chrome-192x192.png?v=2",
        sizes: "192x192",
        type: "image/png",
      },
      {
        src: "/android-chrome-512x512.png?v=2",
        sizes: "512x512",
        type: "image/png",
      },
    ],
    shortcuts: pwa.shortcuts,
    theme_color: themes[color][theme],
    background_color: themes[color][theme],
    display: "standalone",
    start_url: settings.startUrl || "/",
  };

  res.setHeader("Content-Type", "application/manifest+json");
  res.write(JSON.stringify(manifest));
  res.end();

  return {
    props: {},
  };
}

export default function Webmanifest() {
  return null;
}

export const getServerSideProps = withPageAuth(getProps);
