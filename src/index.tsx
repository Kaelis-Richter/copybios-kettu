import { plugin } from "@vendetta";

import { core } from "./runtime";
import Settings from "./settings";

export default {
  onLoad() {
    if (typeof plugin.storage.enabled !== "boolean") plugin.storage.enabled = true;
    core.onLoad();
  },
  onUnload() {
    core.onUnload();
  },
  settings: Settings,
};
