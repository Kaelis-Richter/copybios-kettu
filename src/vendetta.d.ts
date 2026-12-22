declare module "react-native" {
  import type * as React from "react";
  export const TextInput: React.ComponentType<any>;
  export const View: React.ComponentType<any>;
  export const Text: React.ComponentType<any>;
  export const ScrollView: React.ComponentType<any>;
  export const Switch: React.ComponentType<any>;
}

declare module "@vendetta/patcher" {
  export function after(
    func: string,
    parent: any,
    callback: (args: any[], ret: any) => any,
    once?: boolean,
  ): () => boolean;
}

declare module "@vendetta/metro" {
  export function findByProps(...props: string[]): any;
}

declare module "@vendetta" {
  export const plugin: { storage: Record<string, any> };
  export const logger: {
    log(...args: any[]): void;
    info(...args: any[]): void;
    warn(...args: any[]): void;
    error(...args: any[]): void;
  };
}
