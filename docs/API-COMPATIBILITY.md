# Compatibilidad de APIs

Fecha de revisión: 2026-12-22. Todo el análisis de APIs es estático sobre el código de Kettu y el bundle de Discord 349.9; no se ejecutó en dispositivo real.

## Entorno objetivo

| Componente | Versión / revisión | Estado de verificación |
| --- | --- | --- |
| Kettu | 1.4.3 (Codeberg `main` `45bc7348da5a25805a19de949577ec2eb0573b10`, 2026-10-23; build en rama `dist`) | APIs inspeccionadas en código; no ejecutado en dispositivo |
| KettuXposed | v1.4.2 (tag `1420`, commit `6ed9625998e0f9dce0b1ca8fd478fbd16b67ec16`, 2026-09-25) | Inspección estática de updater/carga de scripts; no probado |
| Discord Android | 349.9 (349009), build `34900900458755`, commit `c30c8ce4ae888b34516245156c6cab2b50fa74bd` | Bundle Hermes v98 analizado estáticamente (`index.android.bundle`, MD5 `e3ae9e110624a5ce0589e2421166bb65`, SHA-256 `141018566584fde620d8d0d638fa17286d216459c48e7053334b7af1a76e6158`) |
| React | 19.2.3 | Pruebas locales con `react@19.2.3` y `react-test-renderer@19.2.3` |
| React Native | 0.86.0 | Solo tipos/estructura esperada; `TextInput` simulado en pruebas |
| Plataforma | ARM64 · Android 13 (API 33) | No ejecutado |

## APIs de Kettu utilizadas

Origen: `Kettu-canonical` (Codeberg, commit `45bc7348…`).

| API / contrato | Procedencia en Kettu | Uso en CopyBios Kettu | Notas de compatibilidad |
| --- | --- | --- | --- |
| `plugin.storage` | `src/core/vendetta/plugins.ts` (`evalPlugin`: `storage: await createStorage(createMMKVBackend(plugin.id))`) | Guardar `enabled` (por defecto `true`) | Acceso síncrono tras `await createStorage`; el mismo patrón usan los plugins de `vd-plugins` |
| `logger` (`log/info/warn/error`) | `src/core/vendetta/plugins.ts` (`new LoggerClass("Kettu » " + name)`) | Log de parcheo, descarga y errores | `vendetta.logger` inyectado en el ámbito de `evalPlugin` |
| `vendetta.patcher.after(func, parent, cb)` | `src/lib/api/patcher.ts` → `spitroast.after` (`spitroast ^1.4.4`) | Envolver `exports.default` de `BioText` y sustituir el elemento devuelto | Devuelve `() => boolean`; el callback recibe `(args, ret)`; el retorno no nulo sustituye el resultado (`hook.call(ctxt, funcArgs, workingRetVal) ?? workingRetVal` en `spitroast/src/hook.ts`) |
| `vendetta.metro.findByProps(...props)` | `src/core/vendetta/api.tsx` → `metro.findByProps` | Localizar `TextStyleSheet`, tokens (`colors`, `unsafe_rawColors`), `ScrollView`, `TableRowGroup`/`TableSwitchRow`/`Stack`, `Text`/`LegacyText` | Solo acepta nombres de props string; no soporta `{ lazy: true }`. Puede devolver `undefined`; se envuelve en `try/catch` y se reintenta en cada render |
| `vendetta.metro.common.ReactNative` | `src/metro/common/index.ts`: `findByPropsLazy("AppRegistry")` | `TextInput` (y componentes de respaldo en ajustes) | Proxy perezoso a exports de React Native; `TextInput` existe en RN 0.86 |
| `window.React` | `src/core/vendetta/api.tsx` / build de `vd-plugins` | `createElement`, `cloneElement`, `useState`, `isValidElement`, `useReducer` | React 19.2.3 |
| `globalThis.modules` / `window.modules` | `src/metro/internals/modules.ts` (`window.modules = ...`) | Escanear `def.isInitialized`, `def.publicModule.exports`, `def.__filePath` | El registro es el mismo objeto que usa `vendetta.metro.modules`; en RN `window` es alias del global |
| `fileFinishedImporting` → `def.__filePath` | `src/metro/internals/modules.ts` (hook instalado por Kettu al ver el evento) | Detectar `modules/profile_customization/native/BioText.tsx` | Solo está presente en módulos inicializados después de instalarse el hook; por eso hay respaldo por `name`/`displayName` y escaneo periódico |
| `evalPlugin` | `src/core/vendetta/plugins.ts`: `vendetta=>{return ${plugin.js}}`, `ret?.default ?? ret` | Formato del bundle IIFE y export `default` | Requiere que el bundle sea una expresión JavaScript válida que evalúe al objeto de exports |
| `PluginManifest` legacy | `src/core/vendetta/plugins.ts` | `manifest.json` distribuido: `name`, `description`, `authors`, `main`, `hash`, `vendetta.icon` | Sin `id`, `version` ni `spec`; el ID es la URL con barra final |
| `fetchPlugin` / `installPlugin` | `src/core/vendetta/plugins.ts` | Instalación por URL de la carpeta `dist/CopyBiosKettu/` | GET a `<url>manifest.json` y `<url>index.js`; re-descarga JS si cambia `hash`; rechaza si la URL ya está instalada |
| Export `settings` | `src/core/ui/settings/pages/Plugins/components/PluginCard.tsx` y `getSettings` | Página de ajustes y diagnóstico | Debe ser un componente React (función) |
| `onLoad` / `onUnload` | `startPlugin` / `stopPlugin` | Ciclo de vida y limpieza | `onUnload` idempotente; unpatch y `clearInterval` |

## APIs de Kettu descartadas o inexistentes en la API pública

| API | Motivo |
| --- | --- |
| `vendetta.metro.findByFilePath` | Existe en `src/metro/wrappers.ts` interno, pero **no** se expone en `window.vendetta.metro` (`api.tsx`); se sustituyó por escaneo del registro |
| `vendetta.patcher.react.after` (Unbound) | No existe en Kettu; se usa `patcher.after` + `React.createElement`/`cloneElement` |
| `vendetta.patcher.unpatchAll` | No existe en Kettu (`patcher.ts` solo exporta `after`, `before`, `instead`); se guardan y ejecutan los unpatchers individuales |
| `vendetta.metro.findByName("BioText")` como único método | No se usa como único método: el componente puede estar minificado; se prefiere `__filePath` y se deja el nombre como respaldo |
| Gestor Bunny spec 3 (`repo.json`, `builds/...`) | Sin flujo UI conectado en Kettu 1.4.3 y `OFFICIAL_PLUGINS_REPO_URL = ""`; no se asume instalable por el usuario |
| `findByProps("TextStyleSheet", { lazy: true })` | La API pública de Kettu reenvía los argumentos a `byProps(...props)` como nombres de propiedades; se omitió la opción y se resuelve perezosamente con reintentos |

## Evidencia del bundle de Discord 349.9

- **Módulo 10988**: factory que captura `Pressable`, `AnalyticEvents`, `CHANGELOG_URL`, `jsxs`, `jsx`, `Fragment` y estilos `{ text, span, link }`; define closures para enlaces y el componente `BioText`; termina con `fileFinishedImporting("modules/profile_customization/native/BioText.tsx")` y `exports.default = componente`.
- **Componente 56540**: solo lee `placeholder`, `bio`, `lineClamp`, `userId`, `textVariant` (por defecto `text-md/normal`). No accede a `selectable` ni hace spread de props. Devuelve un elemento `Text` con `variant`, `color` (`text-default`/`text-muted`), `lineClamp`, `style` y `children`.
- **Módulo 10987** (`UserProfileAboutMeCard.tsx`) no es el componente de la biografía; es la tarjeta que lo consume.
- **Estilos/tokens**: `TextStyleSheet`, `TEXT_DEFAULT`, `text-default`, `text-muted`, `unsafe_rawColors` existen en el bundle. `TextStyleSheet` se busca con `findByProps("TextStyleSheet")` y los tokens con `findByProps("colors", "unsafe_rawColors")`.
- **Icono**: `CopyIcon` existe; `ic_profile_24px` (usado por CopyBios original) no aparece en las cadenas de 349.9.

## Formato del manifest y del bundle

Manifiesto fuente (`manifest.json`):

```json
{
  "name": "CopyBios Kettu",
  "description": "Selecciona y copia el texto de las biografías de perfil con una pulsación larga.",
  "authors": [{ "name": "CopyBios Kettu contributors" }],
  "main": "src/index.tsx",
  "vendetta": { "icon": "CopyIcon" }
}
```

Manifiesto distribuido (`dist/CopyBiosKettu/manifest.json`): el build reemplaza `main` por `"index.js"` y añade `"hash"` con el SHA-256 del bundle (el mismo algoritmo que `vd-plugins/scripts/build.mjs`). Kettu no valida el hash criptográficamente, pero lo usa para decidir si debe volver a descargar `index.js`.

Bundle (`dist/CopyBiosKettu/index.js`):

```js
(function(S,m,s,h,D,T){ /* ... */ return S.default=H,...,S })({},vendetta,window.React,vendetta.metro.common.ReactNative,vendetta.patcher,vendetta.metro);
```

- `format: "iife"`, `exports: "named"`, sin `name`, minificado con esbuild.
- Compatible con `(0,eval)("vendetta=>{return " + js + "}")` de Kettu.
- Externals mapeados a globals: `react` → `window.React`; `react-native` → `vendetta.metro.common.ReactNative`; `@vendetta` → `vendetta`; `@vendetta/patcher` → `vendetta.patcher`; `@vendetta/metro` → `vendetta.metro`.

## Matriz de compatibilidad

| Versión / entorno | Estado |
| --- | --- |
| Kettu 1.4.3 + Discord 349.9 + KettuXposed 1.4.2 + Android 13 ARM64 | Objetivo de diseño; verificado estáticamente y con pruebas locales de APIs simuladas; **sin prueba en dispositivo** |
| Otras versiones de Discord | No verificadas; si cambia `BioText.tsx`/props/tokens puede fallar la detección o el estilo |
| Otras versiones de Kettu | No verificadas; requiere al menos `patcher.after`, `metro.findByProps`, `plugin.storage`, `logger` y el flujo legacy de plugins |
| Kettu con gestor Bunny spec 3 únicamente | No soportado por este paquete (el manifest es legacy) |

## Señales de rotura y diagnóstico

- Si el diagnóstico permanece en **“Buscando BioText…”** tras abrir un perfil, Discord no está exponiendo un módulo inicializado con ruta `…/BioText.tsx` ni un componente llamado `BioText`.
- Si aparece **“Error de detección”** o un `lastError` con prefijo `scan:`, `patch:` o `render:`, el registro o el patcher lanzaron una excepción; el plugin sigue devolviendo el render original.
- Si el texto se selecciona pero sin color/tipografía esperados, `TextStyleSheet` o `TEXT_DEFAULT` no se resolvieron con `findByProps` en ese runtime.
