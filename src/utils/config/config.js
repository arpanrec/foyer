import { getConfig } from "utils/config/store";
import { isRecord } from "utils/config/types";

export function getSettings() {
  // the store turns a layout list into an object when the settings are loaded
  const loaded = getConfig("settings");
  return isRecord(loaded) ? loaded : {};
}
