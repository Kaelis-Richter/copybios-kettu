import type {
  BioTextNamespace,
  BioTextTarget,
  DiscoveryMethod,
  ModuleDefinitionLike,
  ModulesRegistry,
} from "./types";

const BIO_TEXT_FILE_RE = /(?:^|\/)BioText\.tsx$/;

function getComponentName(component: any): string | undefined {
  if (typeof component !== "function") return undefined;
  if (typeof component.displayName === "string") return component.displayName;
  return typeof component.name === "string" ? component.name : undefined;
}

export function isBioTextNamespace(exports: any): exports is BioTextNamespace {
  return !!exports && typeof exports === "object" && typeof exports.default === "function";
}

function classify(def: ModuleDefinitionLike, exports: BioTextNamespace): DiscoveryMethod | undefined {
  if (typeof def.__filePath === "string" && BIO_TEXT_FILE_RE.test(def.__filePath)) {
    return "filePath";
  }

  const name = getComponentName(exports.default);
  if (name === "BioText") {
    return (exports.default as any).displayName === "BioText" ? "displayName" : "name";
  }

  return undefined;
}

/**
 * Busca los módulos BioText ya inicializados en el registro de Metro.
 * No requiere que el componente tenga un nombre concreto si Kettu expuso `__filePath`.
 */
export function findBioTextTargets(registry: ModulesRegistry | null | undefined): BioTextTarget[] {
  if (!registry || typeof registry !== "object") return [];

  const targets: BioTextTarget[] = [];
  const seen = new Set<object>();

  for (const id in registry) {
    let def: ModuleDefinitionLike | null | undefined;
    let exports: BioTextNamespace;
    let via: DiscoveryMethod | undefined;

    try {
      def = registry[id];
      if (!def || !def.isInitialized) continue;
      const candidate = def.publicModule?.exports;
      if (!isBioTextNamespace(candidate)) continue;
      exports = candidate;
      via = classify(def, candidate);
    } catch {
      continue;
    }

    if (!via || seen.has(exports)) continue;
    seen.add(exports);

    targets.push({
      id,
      filePath: typeof def.__filePath === "string" ? def.__filePath : undefined,
      via,
      exports,
    });
  }

  return targets;
}
