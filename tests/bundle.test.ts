import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import React from "react";
import TestRenderer, { act } from "react-test-renderer";

const root = fileURLToPath(new URL("..", import.meta.url));
const outDir = `${root}dist/CopyBiosKettu`;
const code = readFileSync(`${outDir}/index.js`, "utf8");
const manifest = JSON.parse(readFileSync(`${outDir}/manifest.json`, "utf8"));

const TEXT = "Text" as any;
const TEXT_INPUT = "TextInput" as any;
const SWITCH = "Switch" as any;

(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

function createFakeVendetta() {
  const logs: Array<{ level: string; args: any[] }> = [];
  const storage: Record<string, any> = {};
  const ReactNative = {
    TextInput: "TextInput",
    View: "View",
    Text: "Text",
    ScrollView: "ScrollView",
    Switch: "Switch",
  };

  const vendetta = {
    plugin: { id: "https://example.invalid/CopyBiosKettu/", manifest, storage },
    logger: {
      log: (...args: any[]) => logs.push({ level: "log", args }),
      info: (...args: any[]) => logs.push({ level: "info", args }),
      warn: (...args: any[]) => logs.push({ level: "warn", args }),
      error: (...args: any[]) => logs.push({ level: "error", args }),
    },
    patcher: {
      after(func: string, parent: any, callback: (args: any[], ret: any) => any) {
        const original = parent[func];
        let active = true;
        parent[func] = function (this: any, ...args: any[]) {
          const ret = original.apply(this, args);
          if (!active) return ret;
          return callback(args, ret) ?? ret;
        };
        return () => {
          if (!active) return false;
          active = false;
          parent[func] = original;
          return true;
        };
      },
    },
    metro: {
      findByProps: () => undefined,
      common: { ReactNative },
    },
  };

  return { vendetta, storage, logs };
}

test("el manifest distribuido cumple el formato legacy y el hash coincide con index.js", () => {
  assert.equal(manifest.name, "CopyBios Kettu");
  assert.equal(typeof manifest.description, "string");
  assert.equal(manifest.main, "index.js");
  assert.ok(Array.isArray(manifest.authors) && manifest.authors.length > 0);
  assert.equal(manifest.vendetta.icon, "CopyIcon");
  assert.equal(manifest.hash, createHash("sha256").update(code).digest("hex"));
  assert.equal("id" in manifest, false, "el manifest legacy no usa id propio");
  assert.equal("spec" in manifest, false, "no debe mezclar campos Bunny spec 3");
});

test("el bundle se evalúa como en Kettu y funciona de extremo a extremo con React", () => {
  const previousWindow = (globalThis as any).window;
  const previousModules = (globalThis as any).modules;

  const { vendetta, storage, logs } = createFakeVendetta();
  const target = {
    isInitialized: true,
    __filePath: "modules/profile_customization/native/BioText.tsx",
    publicModule: {
      exports: {
        __esModule: true,
        default: function BioText(props: any) {
          return React.createElement("Text", { testID: "bio", selectable: false }, props.bio ?? "");
        },
      },
    },
  };
  const originalDefault = target.publicModule.exports.default;
  const registry: Record<string, any> = { "10988": target };
  let plugin: any = null;

  try {
    (globalThis as any).window = { React };
    (globalThis as any).modules = registry;

    // Mismo envoltorio que VdPluginManager.evalPlugin de Kettu 1.4.3.
    const factory = (0, eval)(`vendetta=>{return ${code}}\n//# sourceURL=copybios-kettu-test`);
    const raw = factory(vendetta);
    plugin = raw?.default ?? raw ?? {};

    assert.equal(typeof plugin.onLoad, "function");
    assert.equal(typeof plugin.onUnload, "function");
    assert.equal(typeof plugin.settings, "function");

    plugin.onLoad();
    assert.notEqual(target.publicModule.exports.default, originalDefault, "BioText debe quedar parcheado");

    // Render real del componente envuelto.
    let renderer!: TestRenderer.ReactTestRenderer;
    act(() => {
      renderer = TestRenderer.create(
        target.publicModule.exports.default({ bio: "Hola bio", userId: "u1", textVariant: "text-md/normal" }),
      );
    });

    const text = renderer.root.findByType(TEXT);
    assert.equal(text.props.children, "Hola bio");
    assert.equal(typeof text.props.onLongPress, "function");

    act(() => {
      text.props.onLongPress({ nativeEvent: {} });
    });

    const input = renderer.root.findByType(TEXT_INPUT);
    assert.equal(input.props.value, "Hola bio");
    assert.equal(input.props.multiline, true);
    assert.equal(input.props.showSoftInputOnFocus, false);
    assert.equal(input.props.selectTextOnFocus, true);
    assert.equal(Array.isArray(input.props.style), true);
    assert.equal(typeof input.props.style[1].margin, "number");

    act(() => {
      input.props.onBlur();
    });
    assert.equal(renderer.root.findAllByType(TEXT_INPUT).length, 0);
    act(() => renderer.unmount());

    // Página de ajustes con los componentes nativos de respaldo.
    let settings!: TestRenderer.ReactTestRenderer;
    act(() => {
      settings = TestRenderer.create(React.createElement(plugin.settings));
    });
    const settingsText = settings.root
      .findAllByType(TEXT)
      .map((node) => String(node.props.children))
      .join("\n");
    assert.match(settingsText, /Estado: Activo/);
    assert.match(settingsText, /Parches activos: 1/);
    assert.match(settingsText, /Módulo 10988/);
    assert.equal(storage.enabled, true);

    const toggle = settings.root.findByType(SWITCH);
    act(() => {
      toggle.props.onValueChange(false);
    });
    assert.equal(storage.enabled, false);

    const disabled = target.publicModule.exports.default({ bio: "Hola bio", userId: "u1" });
    assert.equal(disabled.type, "Text", "desactivado debe devolver el elemento original");
    assert.equal((disabled.props as any).onLongPress, undefined);

    act(() => {
      toggle.props.onValueChange(true);
    });
    assert.equal(storage.enabled, true);
    act(() => settings.unmount());

    // Al descargar se restaura el componente y se limpia el temporizador.
    const realClearInterval = globalThis.clearInterval;
    let clearedHandle: any;
    globalThis.clearInterval = ((handle: any) => {
      clearedHandle = handle;
      realClearInterval(handle);
    }) as any;
    try {
      plugin.onUnload();
    } finally {
      globalThis.clearInterval = realClearInterval;
    }
    assert.notEqual(clearedHandle, undefined, "onUnload debe limpiar el temporizador del plugin");
    assert.equal(target.publicModule.exports.default, originalDefault);
    assert.ok(logs.some((entry) => entry.level === "info" && /BioText parcheado/.test(String(entry.args[0]))));

    const afterUnload = target.publicModule.exports.default({ bio: "Hola bio", userId: "u1" });
    assert.equal(afterUnload.type, "Text");
  } finally {
    try {
      plugin?.onUnload?.();
    } catch {}
    (globalThis as any).window = previousWindow;
    (globalThis as any).modules = previousModules;
  }
});
