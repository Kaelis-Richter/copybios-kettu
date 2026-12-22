import test from "node:test";
import assert from "node:assert/strict";

import { findBioTextTargets, isBioTextNamespace } from "../src/discovery";
import type { ModulesRegistry } from "../src/types";

const BIO_PATH = "modules/profile_customization/native/BioText.tsx";

function makeDefinition(exports: any, options: { filePath?: string; initialized?: boolean } = {}) {
  return {
    isInitialized: options.initialized ?? true,
    __filePath: options.filePath,
    publicModule: { exports },
  };
}

function BioText() {
  return null;
}

test("isBioTextNamespace exige un namespace con default función", () => {
  assert.equal(isBioTextNamespace({ default: BioText }), true);
  assert.equal(isBioTextNamespace({ default: {} }), false);
  assert.equal(isBioTextNamespace({ default: undefined }), false);
  assert.equal(isBioTextNamespace(null), false);
  assert.equal(isBioTextNamespace(BioText), false);
});

test("encuentra BioText por __filePath aunque el componente sea anónimo", () => {
  const anonymous = (() => null) as any;
  const registry: ModulesRegistry = {
    "10988": makeDefinition({ __esModule: true, default: anonymous }, { filePath: BIO_PATH }),
  };

  const targets = findBioTextTargets(registry);

  assert.equal(targets.length, 1);
  assert.equal(targets[0].id, "10988");
  assert.equal(targets[0].via, "filePath");
  assert.equal(targets[0].filePath, BIO_PATH);
  assert.equal(targets[0].exports.default, anonymous);
});

test("acepta rutas variantes que terminan en BioText.tsx y rechaza nombres parecidos", () => {
  const a = { default: () => null };
  const b = { default: () => null };
  const c = { default: () => null };
  const registry: ModulesRegistry = {
    a: makeDefinition(a, { filePath: "modules/user_profile/native/BioText.tsx" }),
    b: makeDefinition(b, { filePath: "modules/user_profile/native/NotBioText.tsx" }),
    c: makeDefinition(c, { filePath: "modules/user_profile/native/BioText.tsx.bak" }),
  };

  const targets = findBioTextTargets(registry);

  assert.deepEqual(
    targets.map((target) => target.id),
    ["a"],
  );
});

test("ignora módulos sin inicializar, sin exports o con default inválido", () => {
  const registry: ModulesRegistry = {
    uninit: makeDefinition({ default: BioText }, { filePath: BIO_PATH, initialized: false }),
    empty: makeDefinition(undefined, { filePath: BIO_PATH }),
    invalid: makeDefinition({ default: { $$typeof: Symbol.for("react.memo") } }, { filePath: BIO_PATH }),
    valid: makeDefinition({ __esModule: true, default: BioText }, { filePath: BIO_PATH }),
  };

  const targets = findBioTextTargets(registry);

  assert.deepEqual(
    targets.map((target) => target.id),
    ["valid"],
  );
});

test("usa el nombre o displayName como respaldo si no hay __filePath", () => {
  const named = { default: BioText };
  const Displayed = function Other() {
    return null;
  } as any;
  Displayed.displayName = "BioText";
  const displayed = { default: Displayed };
  const other = { default: function Other() { return null; } };

  const registry: ModulesRegistry = {
    named: makeDefinition(named),
    displayed: makeDefinition(displayed),
    other: makeDefinition(other),
  };

  const targets = findBioTextTargets(registry);

  assert.deepEqual(
    targets.map((target) => ({ id: target.id, via: target.via })),
    [
      { id: "named", via: "name" },
      { id: "displayed", via: "displayName" },
    ],
  );
});

test("devuelve todas las instancias y deduplica el mismo objeto de exports", () => {
  const shared = { default: () => null };
  const other = { default: () => null };
  const registry: ModulesRegistry = {
    "1": makeDefinition(shared, { filePath: BIO_PATH }),
    "2": makeDefinition(shared, { filePath: "modules/other/BioText.tsx" }),
    "3": makeDefinition(other, { filePath: BIO_PATH }),
  };

  const targets = findBioTextTargets(registry);

  assert.equal(targets.length, 2);
  assert.deepEqual(
    targets.map((target) => target.id),
    ["1", "3"],
  );
});

test("un registro ausente o vacío devuelve una lista vacía", () => {
  assert.deepEqual(findBioTextTargets(undefined), []);
  assert.deepEqual(findBioTextTargets(null), []);
  assert.deepEqual(findBioTextTargets({}), []);
});

test("un error al leer una entrada no impide encontrar las demás", () => {
  const valid = { default: BioText };
  const registry: ModulesRegistry = {};

  Object.defineProperty(registry, "broken", {
    enumerable: true,
    get() {
      throw new Error("entrada inaccesible");
    },
  });
  Object.defineProperty(registry, "brokenPath", {
    enumerable: true,
    value: {
      isInitialized: true,
      publicModule: { exports: { default: BioText } },
      get __filePath(): string {
        throw new Error("ruta inaccesible");
      },
    },
  });
  registry.valid = makeDefinition(valid, { filePath: BIO_PATH });

  const targets = findBioTextTargets(registry);

  assert.deepEqual(
    targets.map((target) => target.id),
    ["valid"],
  );
});
