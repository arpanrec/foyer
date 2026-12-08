import { getConfig } from "utils/config/store";

export function getProxmoxConfig() {
  return getConfig("proxmox");
}
