import { findBioTextTargets } from "./discovery";
import type { BioTextTarget, ModulesRegistry } from "./types";

export type DiagnosticsStatus = "idle" | "searching" | "active" | "error" | "unloaded";

export interface Diagnostics {
  status: DiagnosticsStatus;
  attempts: number;
  patches: number;
  modules: Array<{ id: string; filePath?: string; via: BioTextTarget["via"] }>;
  lastError: string | null;
}

export interface LoggerLike {
  info?(...args: any[]): void;
  warn?(...args: any[]): void;
  error?(...args: any[]): void;
}

export interface CopyBiosDeps {
  getRegistry: () => ModulesRegistry | null | undefined;
  after: (func: string, parent: any, callback: (args: any[], ret: any) => any) => any;
  createElement: (type: any, props: any) => any;
  isValidElement: (value: any) => boolean;
  SelectableBio: any;
  isEnabled: () => boolean;
  logger?: LoggerLike;
  setInterval?: (callback: () => void, ms: number) => any;
  clearInterval?: (handle: any) => void;
  scanIntervalMs?: number;
}

function errorMessage(error: unknown): string {
  if (error instanceof Error) return error.message || error.name;
  try {
    return String(error);
  } catch {
    return "error desconocido";
  }
}

interface ActivePatch {
  exports: object;
  unpatch: () => any;
}

/**
 * Núcleo del plugin independiente de React/Kettu para poder probarlo con dobles.
 * Descubre BioText, parchea su export `default` y mantiene diagnóstico y limpieza.
 */
export function createCopyBiosCore(deps: CopyBiosDeps) {
  const intervalMs = deps.scanIntervalMs ?? 2000;
  const schedule = deps.setInterval ?? ((callback: () => void, ms: number) => setInterval(callback, ms));
  const cancel = deps.clearInterval ?? ((handle: any) => clearInterval(handle));

  const diagnostics: Diagnostics = {
    status: "idle",
    attempts: 0,
    patches: 0,
    modules: [],
    lastError: null,
  };

  const patched = new WeakSet<object>();
  const active: ActivePatch[] = [];
  const loggedErrors = new Set<string>();
  let timer: any = null;
  let loaded = false;

  function getDiagnostics(): Diagnostics {
    return { ...diagnostics, modules: diagnostics.modules.map((entry) => ({ ...entry })) };
  }

  function recordError(phase: string, error: unknown): void {
    const message = `${phase}: ${errorMessage(error)}`;
    diagnostics.lastError = message;

    if (!loggedErrors.has(message)) {
      if (loggedErrors.size > 20) loggedErrors.clear();
      loggedErrors.add(message);
      deps.logger?.error?.(`[CopyBios Kettu] ${message}`);
    }
  }

  function renderPatch(args: any[], ret: any): any {
    try {
      if (!deps.isEnabled()) return ret;
      if (!ret || !deps.isValidElement(ret)) return ret;

      const props =
        Array.isArray(args) && args[0] && typeof args[0] === "object" ? (args[0] as Record<string, any>) : {};
      const bio = typeof props.bio === "string" ? props.bio : "";
      if (bio.trim().length === 0) return ret;

      const textVariant = typeof props.textVariant === "string" ? props.textVariant : undefined;
      const userId =
        typeof props.userId === "string" || typeof props.userId === "number" ? props.userId : undefined;

      const element = deps.createElement(deps.SelectableBio, { text: ret, bio, textVariant, userId });
      return element === undefined ? ret : element;
    } catch (error) {
      recordError("render", error);
      return ret;
    }
  }

  function patchTarget(target: BioTextTarget): boolean {
    if (patched.has(target.exports)) return false;

    try {
      const unpatch = deps.after("default", target.exports, renderPatch);
      if (typeof unpatch !== "function") throw new Error("el patcher no devolvió una función de limpieza");

      patched.add(target.exports);
      active.push({ exports: target.exports, unpatch });
      diagnostics.modules.push({ id: target.id, filePath: target.filePath, via: target.via });
      return true;
    } catch (error) {
      recordError("patch", error);
      return false;
    }
  }

  function scan(): number {
    if (!loaded) return 0;
    diagnostics.attempts++;

    let targets: BioTextTarget[];
    try {
      targets = findBioTextTargets(deps.getRegistry());
    } catch (error) {
      recordError("scan", error);
      if (diagnostics.patches === 0) diagnostics.status = "error";
      return 0;
    }

    let added = 0;
    for (const target of targets) {
      if (patchTarget(target)) added++;
    }

    diagnostics.patches = active.length;
    if (diagnostics.patches > 0) {
      diagnostics.status = "active";
      if (added > 0) {
        const detail = diagnostics.modules
          .map((entry) => `${entry.id}${entry.filePath ? ` (${entry.filePath})` : ""}`)
          .join(", ");
        deps.logger?.info?.(`[CopyBios Kettu] BioText parcheado (${diagnostics.patches}): ${detail}`);
      }
    } else {
      diagnostics.status = "searching";
    }

    return added;
  }

  function onLoad(): void {
    if (loaded) return;

    loaded = true;
    diagnostics.status = "searching";
    diagnostics.attempts = 0;
    diagnostics.patches = 0;
    diagnostics.modules = [];
    diagnostics.lastError = null;
    loggedErrors.clear();

    scan();

    timer = schedule(() => {
      if (loaded) scan();
    }, intervalMs);

    if (active.length === 0) {
      deps.logger?.info?.("[CopyBios Kettu] Buscando BioText… se activará cuando Discord cargue un perfil.");
    }
  }

  function onUnload(): void {
    if (!loaded && timer === null && active.length === 0) return;

    loaded = false;
    if (timer !== null) {
      try {
        cancel(timer);
      } catch (error) {
        recordError("timer", error);
      }
      timer = null;
    }

    let removed = 0;
    for (const entry of active.splice(0)) {
      try {
        entry.unpatch();
        removed++;
      } catch (error) {
        recordError("unpatch", error);
      } finally {
        patched.delete(entry.exports);
      }
    }

    diagnostics.patches = 0;
    diagnostics.modules = [];
    diagnostics.status = "unloaded";
    if (removed > 0) {
      deps.logger?.info?.(`[CopyBios Kettu] Descargado; ${removed} parche(s) retirado(s).`);
    }
  }

  return { onLoad, onUnload, scan, getDiagnostics };
}
