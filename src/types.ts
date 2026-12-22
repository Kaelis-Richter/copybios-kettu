export type DiscoveryMethod = "filePath" | "name" | "displayName";

export interface ModuleDefinitionLike {
  isInitialized?: boolean;
  __filePath?: string;
  publicModule?: { exports?: any };
}

export type ModulesRegistry = Record<string, ModuleDefinitionLike | null | undefined>;

export interface BioTextNamespace {
  default: (...args: any[]) => any;
  [key: string]: any;
}

export interface BioTextTarget {
  id: string;
  filePath?: string;
  via: DiscoveryMethod;
  exports: BioTextNamespace;
}
