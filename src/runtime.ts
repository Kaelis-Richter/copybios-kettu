import React from "react";
import { TextInput } from "react-native";
import { after } from "@vendetta/patcher";
import { logger, plugin } from "@vendetta";

import { createCopyBiosCore } from "./plugin";
import { createSelectableBio } from "./selectable-bio";
import { getBioInputStyle } from "./theme";

const isEnabled = () => plugin.storage.enabled !== false;

const SelectableBio = createSelectableBio({
  TextInput,
  getStyle: getBioInputStyle,
  isEnabled,
});

export const core = createCopyBiosCore({
  getRegistry: () => (globalThis as any).modules,
  after,
  createElement: React.createElement,
  isValidElement: React.isValidElement,
  SelectableBio,
  isEnabled,
  logger,
});

export const getDiagnostics = core.getDiagnostics;
export type { Diagnostics } from "./plugin";
