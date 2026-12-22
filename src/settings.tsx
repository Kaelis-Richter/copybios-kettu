import React from "react";
import { ScrollView, Switch, Text, View } from "react-native";
import { plugin } from "@vendetta";
import { findByProps } from "@vendetta/metro";

import { getDiagnostics, type Diagnostics } from "./runtime";

const STATUS_LABEL: Record<Diagnostics["status"], string> = {
  idle: "Inactivo",
  searching: "Buscando BioText…",
  active: "Activo",
  error: "Error de detección",
  unloaded: "Descargado",
};

interface DiscordUi {
  ScrollView: any;
  Stack: any;
  TableRowGroup: any;
  TableSwitchRow: any;
  Text: any;
}

let cachedUi: DiscordUi | null = null;

function resolveDiscordUi(): DiscordUi | null {
  if (cachedUi) return cachedUi;

  try {
    const scroll = findByProps("ScrollView");
    const table = findByProps("TableRowGroup", "TableSwitchRow", "Stack");
    const text = findByProps("Text", "LegacyText");
    if (scroll?.ScrollView && table?.TableRowGroup && table?.TableSwitchRow && table?.Stack && text?.Text) {
      cachedUi = {
        ScrollView: scroll.ScrollView,
        Stack: table.Stack,
        TableRowGroup: table.TableRowGroup,
        TableSwitchRow: table.TableSwitchRow,
        Text: text.Text,
      };
      return cachedUi;
    }
  } catch {
    // Se usa el respaldo de React Native.
  }

  return null;
}

function fallbackTextColor(): string | undefined {
  try {
    const tokens = findByProps("colors", "unsafe_rawColors");
    const colors = tokens?.colors ?? tokens?.unsafe_rawColors;
    return colors?.TEXT_DEFAULT ?? colors?.textDefault;
  } catch {
    return undefined;
  }
}

function buildLines(diag: Diagnostics): string[] {
  const lines = [
    `Estado: ${STATUS_LABEL[diag.status] ?? diag.status}`,
    `Parches activos: ${diag.patches}`,
    `Intentos de búsqueda: ${diag.attempts}`,
  ];

  if (diag.modules.length === 0) {
    lines.push("Módulos BioText: ninguno detectado");
  } else {
    for (const entry of diag.modules) {
      lines.push(`Módulo ${entry.id}: ${entry.filePath ?? "sin ruta"} (${entry.via})`);
    }
  }

  lines.push(`Último error: ${diag.lastError ?? "ninguno"}`);
  return lines;
}

export default function CopyBiosSettings() {
  const [, forceUpdate] = React.useReducer((x: number) => ~x, 0);
  const enabled = plugin.storage.enabled !== false;
  const toggle = (value: boolean) => {
    plugin.storage.enabled = value;
    forceUpdate();
  };

  const lines = buildLines(getDiagnostics());
  const ui = resolveDiscordUi();

  if (ui) {
    const { ScrollView: UiScrollView, Stack, TableRowGroup, TableSwitchRow, Text: UiText } = ui;
    return (
      <UiScrollView style={{ flex: 1 }}>
        <Stack style={{ padding: 16 }} spacing={16}>
          <TableRowGroup title="Selección de biografía">
            <TableSwitchRow label="Pulsación larga para seleccionar" value={enabled} onValueChange={toggle} />
          </TableRowGroup>
          <TableRowGroup title="Diagnóstico">
            <View style={{ padding: 12 }}>
              {lines.map((line) => (
                <UiText key={line} variant="text-sm/normal" color="text-default">
                  {line}
                </UiText>
              ))}
            </View>
          </TableRowGroup>
        </Stack>
      </UiScrollView>
    );
  }

  const color = fallbackTextColor();
  return (
    <ScrollView style={{ flex: 1, padding: 16 }}>
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 16 }}>
        <Text style={{ fontSize: 16, flex: 1, color }}>Pulsación larga para seleccionar</Text>
        <Switch value={enabled} onValueChange={toggle} />
      </View>
      {lines.map((line) => (
        <Text key={line} style={{ fontSize: 13, marginBottom: 2, color }}>
          {line}
        </Text>
      ))}
    </ScrollView>
  );
}
