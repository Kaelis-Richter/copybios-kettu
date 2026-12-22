# Historial de cambios

## 1.0.0 — 2026-12-22

Versión inicial de **CopyBios Kettu**, plugin independiente para Kettu 1.4.3 / Discord 349.9.

### Funcionalidad

- Pulsación larga sobre la biografía para sustituirla temporalmente por un `TextInput` de solo lectura con selección nativa (`autoFocus`, `selectTextOnFocus`, sin teclado, sin edición) y salida al perder el foco.
- Funciona en perfiles propios y ajenos, con biografías largas, saltos de línea y emojis (texto plano).
- Conserva el elemento original de Discord antes de seleccionar, incluidos enlaces y `onLongPress` previo; no muta props ni elementos.
- Perfiles sin biografía o con espacios no se envuelven.
- Ajustes: interruptor para activar/desactivar la selección (efectivo en nuevos renders y al pulsar en bios ya montadas) y diagnóstico interno (estado, parches, intentos, módulos detectados, último error).
- Descubrimiento seguro de todas las instancias inicializadas de `BioText` en `globalThis.modules`: ruta `…/BioText.tsx`, validación de `isInitialized`/`exports.default`, respaldo por `name`/`displayName`, deduplicación por `WeakSet`, escaneo periódico cada 2 s para módulos perezosos y duplicados.
- Limpieza completa en `onUnload` (intervalo + todos los parches, con tolerancia a fallos individuales) y recarga correcta.
- Sin peticiones de red, sin captura de tokens/datos privados y sin parches a prototipos o globales.

### Compatibilidad y distribución

- Bundle IIFE con formato de `vd-plugins` (Rollup + esbuild, `react` → `window.React`, `react-native` → `vendetta.metro.common.ReactNative`, `@vendetta*` → `vendetta.*`), evaluable por `VdPluginManager.evalPlugin` de Kettu.
- Manifiesto legacy (`name`, `description`, `authors`, `main: "index.js"`, `hash` SHA-256, `vendetta.icon: "CopyIcon"`).
- Repositorio público: https://github.com/Kaelis-Richter/copybios-kettu.
- Paquete instalable en `dist/CopyBiosKettu/` y publicado en GitHub Pages (rama `gh-pages`): `https://kaelis-richter.github.io/copybios-kettu/`.

### Pruebas

- 33 pruebas locales (Node `node:test` + `tsx` + React 19.2.3 + `react-test-renderer`): descubrimiento (8), núcleo (15), componente (8) y bundle/manifest (2).
- `npx tsc --noEmit` sin errores.
- Build de producción: `index.js` de 6954 bytes, SHA-256 `4faa859195388cfcc806ebf59b0329ad32cef2597d293262a95f0a879083ddaf`.

### Documentación

- README y documentos de investigación, arquitectura, compatibilidad de APIs, pruebas e instalación en español, con repositorios, commits, URLs y fechas de revisión (2026-12-22), y limitaciones conocidas (sin prueba en dispositivo real).
