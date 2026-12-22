import test from "node:test";
import assert from "node:assert/strict";

import { createCopyBiosCore, type CopyBiosDeps } from "../src/plugin";
import type { ModulesRegistry } from "../src/types";

const BIO_PATH = "modules/profile_customization/native/BioText.tsx";
const SELECTABLE_BIO = function SelectableBio() {};

type Element = { $$element: true; type: any; props: any };

function isElement(value: any): value is Element {
  return !!(value && value.$$element);
}

function createTarget(defaultImpl?: (props: any) => any) {
  const calls: any[] = [];
  const exports = {
    __esModule: true,
    default: function BioText(props: any) {
      calls.push(props);
      return defaultImpl ? defaultImpl(props) : { $$element: true as const, type: "BioTextOutput", props };
    },
  };
  return { exports, calls };
}

function moduleEntry(exports: any, filePath: string | undefined = BIO_PATH) {
  return { isInitialized: true, __filePath: filePath, publicModule: { exports } };
}

function makeRegistry(entries: Record<string, any>): ModulesRegistry {
  const registry: ModulesRegistry = {};
  for (const [id, exports] of Object.entries(entries)) {
    registry[id] = moduleEntry(exports);
  }
  return registry;
}

function createHarness(overrides: Partial<CopyBiosDeps> = {}) {
  let enabled = true;
  let registry: ModulesRegistry | undefined = {};
  let intervalHandler: (() => void) | null = null;
  const intervalHandle = { id: 1 };
  let scheduled = 0;
  let cleared = 0;
  let unpatchCalls = 0;
  let afterCalls = 0;
  const created: Array<{ type: any; props: any }> = [];
  const logs: Array<{ level: string; args: any[] }> = [];
  const afterTargets: any[] = [];

  const deps: CopyBiosDeps = {
    getRegistry: () => registry,
    after: (func, parent, callback) => {
      afterCalls++;
      afterTargets.push({ func, parent, callback });
      const original = parent[func];
      let active = true;
      parent[func] = function (this: any, ...args: any[]) {
        const ret = original.apply(this, args);
        if (!active) return ret;
        const next = callback(args, ret);
        return next === undefined ? ret : next;
      };
      return () => {
        if (!active) return false;
        active = false;
        unpatchCalls++;
        parent[func] = original;
        return true;
      };
    },
    createElement: (type, props) => {
      created.push({ type, props });
      return { $$element: true, type, props };
    },
    isValidElement: isElement,
    SelectableBio: SELECTABLE_BIO,
    isEnabled: () => enabled,
    logger: {
      info: (...args) => logs.push({ level: "info", args }),
      warn: (...args) => logs.push({ level: "warn", args }),
      error: (...args) => logs.push({ level: "error", args }),
    },
    setInterval: (callback) => {
      scheduled++;
      intervalHandler = callback;
      return intervalHandle;
    },
    clearInterval: () => {
      cleared++;
      intervalHandler = null;
    },
    ...overrides,
  };

  const core = createCopyBiosCore(deps);

  return {
    core,
    logs,
    created,
    afterTargets,
    get afterCalls() {
      return afterCalls;
    },
    get unpatchCalls() {
      return unpatchCalls;
    },
    get scheduled() {
      return scheduled;
    },
    get cleared() {
      return cleared;
    },
    get hasTimer() {
      return intervalHandler !== null;
    },
    setEnabled(value: boolean) {
      enabled = value;
    },
    setRegistry(next: ModulesRegistry | undefined) {
      registry = next;
    },
    tick() {
      intervalHandler?.();
    },
  };
}

test("encuentra y parchea BioText, y envuelve solo si hay biografía", () => {
  const h = createHarness();
  const target = createTarget();
  h.setRegistry(makeRegistry({ "10988": target.exports }));

  h.core.onLoad();

  assert.equal(h.afterCalls, 1);
  assert.equal(h.afterTargets[0].func, "default");
  assert.equal(h.afterTargets[0].parent, target.exports);

  const diag = h.core.getDiagnostics();
  assert.equal(diag.status, "active");
  assert.equal(diag.patches, 1);
  assert.deepEqual(diag.modules, [{ id: "10988", filePath: BIO_PATH, via: "filePath" }]);
  assert.ok(h.logs.some((entry) => entry.level === "info" && /BioText parcheado/.test(String(entry.args[0]))));

  const props = { bio: "Hola, mundo", textVariant: "text-md/normal", userId: "u1" };
  const result = (target.exports.default as any)(props);

  assert.equal(target.calls.length, 1);
  assert.equal(target.calls[0], props);
  assert.equal(h.created.length, 1);
  assert.equal(h.created[0].type, SELECTABLE_BIO);
  assert.equal(h.created[0].props.text, result.props.text);
  assert.equal(result.type, SELECTABLE_BIO);
  assert.equal(result.props.bio, "Hola, mundo");
  assert.equal(result.props.textVariant, "text-md/normal");
  assert.equal(result.props.userId, "u1");
  assert.equal(result.props.text.type, "BioTextOutput");
  assert.equal(result.props.text.props, props);
  assert.equal(props.bio, "Hola, mundo");
  assert.equal("selectable" in props, false, "no debe mutar las props originales");
});

test("si BioText aún no existe, reintenta y lo parchea cuando aparece", () => {
  const h = createHarness();
  h.setRegistry({});

  h.core.onLoad();

  assert.equal(h.scheduled, 1);
  assert.equal(h.afterCalls, 0);
  assert.equal(h.core.getDiagnostics().status, "searching");
  assert.equal(h.core.getDiagnostics().patches, 0);

  h.tick();
  assert.equal(h.afterCalls, 0);
  assert.equal(h.core.getDiagnostics().attempts, 2);

  const target = createTarget();
  h.setRegistry(makeRegistry({ "10988": target.exports }));
  h.tick();

  assert.equal(h.afterCalls, 1);
  assert.equal(h.core.getDiagnostics().status, "active");
  assert.equal(h.core.getDiagnostics().patches, 1);

  const result = (target.exports.default as any)({ bio: "Bio tardía", userId: "u1" });
  assert.equal(result.type, SELECTABLE_BIO);
  assert.equal(result.props.bio, "Bio tardía");
});

test("un fallo al leer el registro se diagnostica, no lanza y se recupera", () => {
  const target = createTarget();
  const registry = makeRegistry({ "10988": target.exports });
  let shouldThrow = true;

  const failing = createHarness({
    getRegistry: () => {
      if (shouldThrow) throw new Error("registro no disponible");
      return registry;
    },
  });

  failing.core.onLoad();
  assert.equal(failing.core.getDiagnostics().status, "error");
  assert.match(failing.core.getDiagnostics().lastError ?? "", /scan: registro no disponible/);
  assert.ok(failing.logs.some((entry) => entry.level === "error"));

  shouldThrow = false;
  failing.tick();
  assert.equal(failing.core.getDiagnostics().status, "active");
  assert.equal(failing.core.getDiagnostics().patches, 1);
  assert.equal(failing.afterCalls, 1);
});

test("un registry global ausente se mantiene buscando sin errores", () => {
  const h = createHarness({ getRegistry: () => undefined });

  h.core.onLoad();
  h.tick();
  h.tick();

  assert.equal(h.core.getDiagnostics().status, "searching");
  assert.equal(h.core.getDiagnostics().patches, 0);
  assert.equal(h.core.getDiagnostics().lastError, null);
  assert.equal(h.logs.filter((entry) => entry.level === "error").length, 0);
});

test("un fallo del patcher se registra y no deja el objetivo marcado como parcheado", () => {
  let attempts = 0;
  const h = createHarness({
    after: () => {
      attempts++;
      if (attempts === 1) throw new Error("spitroast falló");
      const original = target.exports.default;
      const unpatch = () => {
        target.exports.default = original;
        return true;
      };
      target.exports.default = function (this: any, ...args: any[]) {
        const ret = (original as any).apply(this, args);
        return { $$element: true, type: SELECTABLE_BIO, props: { text: ret, args } };
      };
      return unpatch;
    },
  });
  const target = createTarget();
  h.setRegistry(makeRegistry({ "10988": target.exports }));

  h.core.onLoad();

  assert.equal(attempts, 1);
  assert.equal(h.core.getDiagnostics().patches, 0);
  assert.match(h.core.getDiagnostics().lastError ?? "", /patch: spitroast falló/);
  assert.equal((target.exports.default as any)({ bio: "Hola" }).type, "BioTextOutput");

  h.tick();

  assert.equal(attempts, 2);
  assert.equal(h.core.getDiagnostics().status, "active");
  assert.equal(h.core.getDiagnostics().patches, 1);
  assert.equal((target.exports.default as any)({ bio: "Hola" }).type, SELECTABLE_BIO);
});

test("módulos con forma inválida se ignoran sin parchear ni lanzar", () => {
  const h = createHarness();
  h.setRegistry({
    "1": moduleEntry({ default: null }),
    "2": moduleEntry({ default: { $$typeof: Symbol.for("react.memo") } }),
    "3": { isInitialized: false, __filePath: BIO_PATH, publicModule: { exports: { default: () => null } } },
    "4": { isInitialized: true, __filePath: "modules/other/BioText.tsx", publicModule: undefined },
  });

  h.core.onLoad();

  assert.equal(h.afterCalls, 0);
  assert.equal(h.core.getDiagnostics().patches, 0);
  assert.equal(h.core.getDiagnostics().status, "searching");
  assert.equal(h.core.getDiagnostics().lastError, null);
});

test("perfil sin bio, props inesperadas o resultado inválido devuelven el render original", () => {
  const h = createHarness();
  const target = createTarget();
  h.setRegistry(makeRegistry({ "10988": target.exports }));
  h.core.onLoad();

  const cases: any[] = [
    undefined,
    null,
    {},
    { bio: "" },
    { bio: "   \n\t" },
    { bio: undefined },
    { bio: null },
    { bio: 123 },
    { bio: { text: "Hola" } },
    [],
  ];

  for (const props of cases) {
    const result = (target.exports.default as any)(props);
    assert.equal(result.$$element, true);
    assert.equal(result.type, "BioTextOutput", `props ${JSON.stringify(props)} no deben envolverse`);
    assert.equal(result.props, props);
  }

  assert.equal(h.created.length, 0);
  assert.equal(h.afterCalls, 1);

  const nullTarget = createTarget(() => null);
  h.setRegistry(makeRegistry({ "20000": nullTarget.exports }));
  h.tick();
  assert.equal((nullTarget.exports.default as any)({ bio: "Hola" }), null);

  const nonElementTarget = createTarget(() => "texto plano");
  h.setRegistry(makeRegistry({ "20001": nonElementTarget.exports }));
  h.tick();
  assert.equal((nonElementTarget.exports.default as any)({ bio: "Hola" }), "texto plano");
});

test("perfil propio y ajeno, biografía larga y variantes de props se propagan sin mutar nada", () => {
  const h = createHarness();
  const target = createTarget();
  h.setRegistry(makeRegistry({ "10988": target.exports }));
  h.core.onLoad();

  const longBio = `${"Una biografía muy larga con saltos\n".repeat(180)}Fin 🙂`;
  const ownProps = Object.freeze({ bio: longBio, userId: "yo-1", textVariant: "text-md/normal" });
  const own = (target.exports.default as any)(ownProps);
  assert.equal(own.type, SELECTABLE_BIO);
  assert.equal(own.props.bio, longBio);
  assert.equal(own.props.bio.length, longBio.length);
  assert.equal(own.props.userId, "yo-1");
  assert.equal(own.props.textVariant, "text-md/normal");

  const other = (target.exports.default as any)({ bio: "Bio ajena", userId: "otro-2", textVariant: "text-lg/medium" });
  assert.equal(other.type, SELECTABLE_BIO);
  assert.equal(other.props.userId, "otro-2");
  assert.equal(other.props.textVariant, "text-lg/medium");

  const odd = (target.exports.default as any)(
    Object.freeze({ bio: "Bio con props raras", userId: { id: 1 }, textVariant: 42, lineClamp: 3 }),
  );
  assert.equal(odd.type, SELECTABLE_BIO);
  assert.equal(odd.props.bio, "Bio con props raras");
  assert.equal(odd.props.userId, undefined);
  assert.equal(odd.props.textVariant, undefined);
});

test("renders repetidos no duplican parches y devuelven un wrapper fresco cada vez", () => {
  const h = createHarness();
  const target = createTarget();
  h.setRegistry(makeRegistry({ "10988": target.exports }));
  h.core.onLoad();

  const results = [];
  for (let i = 0; i < 40; i++) {
    results.push((target.exports.default as any)({ bio: `Bio ${i}`, userId: `u${i}` }));
  }

  assert.equal(target.calls.length, 40);
  assert.equal(h.afterCalls, 1);
  assert.equal(h.core.getDiagnostics().patches, 1);
  assert.equal(new Set(results).size, 40);
  assert.equal(results[39].props.bio, "Bio 39");
  assert.equal(results[0].props.bio, "Bio 0");
});

test("activar y desactivar el ajuste cambia el render sin recargar el plugin", () => {
  const h = createHarness();
  const target = createTarget();
  h.setRegistry(makeRegistry({ "10988": target.exports }));
  h.core.onLoad();

  h.setEnabled(false);
  const disabled = (target.exports.default as any)({ bio: "Hola", userId: "u1" });
  assert.equal(disabled.type, "BioTextOutput");
  assert.equal(disabled.$$element, true);

  h.setEnabled(true);
  const enabled = (target.exports.default as any)({ bio: "Hola", userId: "u1" });
  assert.equal(enabled.type, SELECTABLE_BIO);
});

test("onUnload retira todos los parches, limpia el timer y es idempotente", () => {
  const h = createHarness();
  const target = createTarget();
  const originalDefault = target.exports.default;
  h.setRegistry(makeRegistry({ "10988": target.exports }));
  h.core.onLoad();

  assert.equal(h.hasTimer, true);
  assert.equal(h.cleared, 0);

  h.core.onUnload();

  assert.equal(h.unpatchCalls, 1);
  assert.equal(h.cleared, 1);
  assert.equal(h.hasTimer, false);
  assert.equal(target.exports.default, originalDefault, "debe restaurar el default original");
  assert.equal(h.core.getDiagnostics().status, "unloaded");
  assert.equal(h.core.getDiagnostics().patches, 0);
  assert.deepEqual(h.core.getDiagnostics().modules, []);

  const afterUnload = (target.exports.default as any)({ bio: "Hola", userId: "u1" });
  assert.equal(afterUnload.type, "BioTextOutput");

  const lateTarget = createTarget();
  h.setRegistry(makeRegistry({ "20000": lateTarget.exports }));
  h.tick();
  assert.equal(h.afterCalls, 1, "el timer limpio no debe volver a parchear");

  h.core.onUnload();
  assert.equal(h.unpatchCalls, 1, "un segundo onUnload no debe repetir unpatch");
});

test("onLoad es idempotente y se puede recargar después de onUnload", () => {
  const h = createHarness();
  const target = createTarget();
  h.setRegistry(makeRegistry({ "10988": target.exports }));

  h.core.onLoad();
  h.core.onLoad();
  assert.equal(h.afterCalls, 1);
  assert.equal(h.scheduled, 1);

  h.core.onUnload();
  h.core.onLoad();

  assert.equal(h.afterCalls, 2);
  assert.equal(h.scheduled, 2);
  assert.equal(h.core.getDiagnostics().status, "active");
  assert.equal(h.core.getDiagnostics().patches, 1);
  assert.equal((target.exports.default as any)({ bio: "Recargado", userId: "u1" }).type, SELECTABLE_BIO);
});

test("múltiples instancias se parchean una sola vez y se detectan las que aparecen después", () => {
  const h = createHarness();
  const first = createTarget();
  const second = createTarget();
  h.setRegistry(makeRegistry({ "1": first.exports }));

  h.core.onLoad();
  assert.equal(h.afterCalls, 1);

  h.tick();
  h.tick();
  assert.equal(h.afterCalls, 1, "no debe volver a parchear la misma instancia");

  h.setRegistry(makeRegistry({ "1": first.exports, "2": second.exports }));
  h.tick();

  assert.equal(h.afterCalls, 2);
  assert.equal(h.core.getDiagnostics().patches, 2);
  assert.deepEqual(
    h.core.getDiagnostics().modules.map((entry) => entry.id),
    ["1", "2"],
  );
  assert.equal((first.exports.default as any)({ bio: "Primera" }).type, SELECTABLE_BIO);
  assert.equal((second.exports.default as any)({ bio: "Segunda" }).type, SELECTABLE_BIO);

  const shared = createTarget();
  h.setRegistry({
    "3": moduleEntry(shared.exports),
    "4": moduleEntry(shared.exports, "modules/duplicado/BioText.tsx"),
  });
  h.tick();
  assert.equal(h.afterCalls, 3, "el mismo objeto de exports solo se parchea una vez");
  assert.equal(h.core.getDiagnostics().patches, 3);
});

test("un error al crear el elemento durante el render devuelve el original y se recupera", () => {
  let failures = 1;
  const created: any[] = [];
  const h = createHarness({
    createElement: (type, props) => {
      if (failures > 0) {
        failures--;
        throw new Error("createElement falló");
      }
      const element = { $$element: true as const, type, props };
      created.push(element);
      return element;
    },
  });
  const target = createTarget();
  h.setRegistry(makeRegistry({ "10988": target.exports }));
  h.core.onLoad();

  const first = (target.exports.default as any)({ bio: "Hola", userId: "u1" });
  assert.equal(first.type, "BioTextOutput");
  assert.match(h.core.getDiagnostics().lastError ?? "", /render: createElement falló/);
  assert.equal(h.logs.filter((entry) => entry.level === "error").length, 1);

  const second = (target.exports.default as any)({ bio: "Hola", userId: "u1" });
  assert.equal(second.type, SELECTABLE_BIO);
  assert.equal(created.length, 1);

  failures = 1;
  assert.equal((target.exports.default as any)({ bio: "Hola", userId: "u1" }).type, "BioTextOutput");
  assert.equal(h.logs.filter((entry) => entry.level === "error").length, 1, "el mismo error no se registra dos veces");
  assert.match(h.core.getDiagnostics().lastError ?? "", /render: createElement falló/);
});

test("un fallo en un unpatch no impide retirar los demás parches", () => {
  const unpatchOrder: string[] = [];
  let calls = 0;
  const h = createHarness({
    after: (func, parent, callback) => {
      calls++;
      const id = calls === 1 ? "primero" : "segundo";
      const original = parent[func];
      let active = true;
      parent[func] = function (this: any, ...args: any[]) {
        const ret = original.apply(this, args);
        return active ? callback(args, ret) ?? ret : ret;
      };
      return () => {
        unpatchOrder.push(id);
        active = false;
        parent[func] = original;
        if (id === "primero") throw new Error("unpatch falló");
        return true;
      };
    },
  });
  const first = createTarget();
  const second = createTarget();
  h.setRegistry(makeRegistry({ "1": first.exports, "2": second.exports }));
  h.core.onLoad();
  assert.equal(h.core.getDiagnostics().patches, 2);

  h.core.onUnload();

  assert.deepEqual(unpatchOrder, ["primero", "segundo"]);
  assert.match(h.core.getDiagnostics().lastError ?? "", /unpatch: unpatch falló/);
  assert.equal(h.core.getDiagnostics().status, "unloaded");
  assert.equal(h.core.getDiagnostics().patches, 0);
  assert.equal((first.exports.default as any)({ bio: "Hola" }).type, "BioTextOutput");
  assert.equal((second.exports.default as any)({ bio: "Hola" }).type, "BioTextOutput");
});
