# Investigación

Fecha de revisión de fuentes: **2026-12-22**. Todo el análisis es estático (repositorios, código fuente y bundle Hermes de Discord 349.9); no hubo acceso a un dispositivo Android real ni a un APK instalado.

## 1. Ecosistema Kettu

### Repositorios y revisiones consultadas

| Fuente | URL | Revisión | Fecha | Uso |
| --- | --- | --- | --- | --- |
| Kettu canónico (Codeberg) | https://codeberg.org/cocobo1/Kettu | Rama `main`, commit `45bc7348da5a25805a19de949577ec2eb0573b10`; build 1.4.3 en rama `dist` | 2026-10-23 | Arquitectura del gestor de plugins, API pública, Metro, patcher, storage y UI de ajustes |
| Espejo GitHub de Kettu | https://github.com/C0C0B01/Kettu | `e345bb14d357093ec3ba37b660030fd466a654c3` (rama `github`) | 2026-07-04 | Contraste; espejo desactualizado frente a Codeberg |
| KettuXposed | https://github.com/C0C0B01/KettuXposed | Tag `1420` (v1.4.2), commit `6ed9625998e0f9dce0b1ca8fd478fbd16b67ec16` | 2026-09-25 | Comprobar cómo carga Kettu y si interviene en plugins |
| vd-plugins | https://github.com/kmmiio99o/vd-plugins | `20ed8ac703a43c45557115da504844621fe9c8fb` | 2026-10-04 | Plugins mantenidos, toolchain de build y formato real publicado |
| revengeplugin (CopyBios original) | https://github.com/shipwr3ckd/revengeplugin | `f08835295983d660704bbc294d4d45c16ec6c261` | 2026-03-30 | Auditoría de la implementación original |
| valenced-community-plugins | https://github.com/Valenced/valenced-community-plugins | `003c31d0ec3432ccc7a4bebede14c5ad5b88ce65` | 2026-12-22 | Alternativa clásica `selectable-bios` |
| Unbound | https://github.com/marioparaschiv/unbound | `packages/plugins/selectable-bios`, manifiesto v1.0.3; último commit de esa ruta `be013ec27bbb7d717afa10dbb0a5eede5f043dfa` | 2026-11-26 | Enfoque moderno de selección con `TextInput` |
| hermes-dec | https://github.com/P1sec/hermes-dec | `2e796663e1fedb93dca51060797ebf3327b3fedb` (v0.1.8) | 2026-10-15 | Desensamblado dirigido del bytecode Hermes de Discord 349.9 |
| KettuManager | https://github.com/C0C0B01/KettuManager | `4cea2e600078718371723bcb0b29f0e23f7096c1` | 2026-11-07 | Clon superficial; no se analizó en profundidad porque no interviene en el ciclo de plugins de Kettu |

### Gestor de plugins legacy (Vendetta) en Kettu 1.4.3

Archivos principales revisados en `Kettu-canonical`:

- `src/core/vendetta/plugins.ts`: `VdPluginManager`, persistencia en MMKV `VENDETTA_PLUGINS`, `fetchPlugin`, `installPlugin`, `startPlugin`, `stopPlugin`, `removePlugin`, `evalPlugin`, `getSettings`.
- `src/core/vendetta/api.tsx`: objeto público `window.vendetta`.
- `src/core/vendetta/storage.ts`: `plugin.storage` y `createStorage`.
- `src/core/ui/settings/pages/Plugins/index.tsx` y `components/PluginCard.tsx`: flujo de instalación y página de ajustes.
- `src/metro/internals/modules.ts`, `filters.ts`, `finders.ts`, `wrappers.ts`, `lazy.ts`: registro de módulos, `__filePath` y finders.
- `src/lib/api/patcher.ts`: fachada de `spitroast`.

Hechos comprobados:

1. **Manifiesto legacy** (`PluginManifest`): `name`, `description`, `authors: { name, id? }[]`, `main`, `hash` y `vendetta?: { icon?: string }`. No tiene `id` propio ni campos `spec`/`version`.
2. **ID del plugin**: es la URL con barra final (`if (!id.endsWith("/")) id += "/"`). `installPlugin` rechaza una URL ya instalada.
3. **Descarga**: `fetchPlugin` hace GET a `<url>manifest.json` y, si cambia el hash o no existe copia previa, GET a `<url><manifest.main || "index.js">`. El `hash` se usa como clave de caché/actualización; Kettu no lo verifica criptográficamente, pero el build lo calcula en SHA-256 igual que `vd-plugins`.
4. **Evaluación**: `evalPlugin` ejecuta `(0,eval)(\`vendetta=>{return ${plugin.js}}\n//# sourceURL=${plugin.id}\`)`, invoca el resultado si es función, inyecta `{ plugin: { id, manifest, storage }, logger }` y devuelve `ret?.default ?? ret ?? {}`.
5. **Ciclo de vida**: `startPlugin` llama `onLoad?.()`; `stopPlugin` llama `onUnload?.()` y elimina la instancia. El export `default` debe ser `{ onLoad?, onUnload?, settings? }`.
6. **Ajustes**: `PluginCard` muestra el botón de llave si `getPluginSettingsComponent()` (es decir, `settings` del plugin) existe y lo abre como componente en `PUPU_CUSTOM_PAGE`.
7. **Instalación por UI**: la acción “Install a plugin” de Kettu 1.4.3 solo usa `VdPluginManager.installPlugin(url)`. Las URLs que no usan el proxy piden confirmación salvo con ajustes de desarrollador activados.
8. **Bunny spec 3**: el código contiene un gestor (`repo.json`, `builds/<id>/manifest.json`, `builds/<id>/index.js`) con `updateRepository`/`installPlugin`, pero en 1.4.3 no tiene flujo UI conectado y `OFFICIAL_PLUGINS_REPO_URL = ""`. No es un mecanismo de distribución asumible para el usuario.
9. **API pública `window.vendetta.metro`**: expone `modules`, `find`, `findAll`, `findByProps`, `findByPropsAll`, `findByName`, `findByNameAll`, `findByDisplayName`, `findByDisplayNameAll`, `findByTypeName`, `findByTypeNameAll`, `findByStoreName`. **No expone `findByFilePath`** (existe solo como wrapper interno). Tampoco existe `patcher.react`.
10. **Metro y `__filePath`**: `globalThis.modules`/`window.modules` es el registro de Metro. Kettu envuelve las factories y usa el hook `fileFinishedImporting` para asignar `__filePath` al módulo que se está importando; el hook se instala la primera vez que ve ese evento, por lo que módulos inicializados antes pueden no tener ruta. `vendetta.metro` no ofrece `findByFilePath`, así que el descubrimiento se hace escaneando el registro.
11. **`vendetta.patcher`**: expone `after`, `before` e `instead` (y variantes `.await`), respaldados por `spitroast ^1.4.4`. **No existe `unpatchAll`**. `spitroast` 1.4.4 (`src/hook.ts`) encadena los `after` con `workingRetVal = hook.call(ctxt, funcArgs, workingRetVal) ?? workingRetVal`: si el callback devuelve algo distinto de `null`/`undefined`, sustituye el resultado. `after("default", exports, cb)` devuelve una función de limpieza.
12. **`common.ReactNative`**: en `src/metro/common/index.ts` es `findByPropsLazy("AppRegistry")`, un proxy perezoso a los exports de React Native; `TextInput`, `View`, `Text`, `ScrollView` y `Switch` están disponibles a través de él.
13. **Logger**: `vendetta.logger` es una instancia de `LoggerClass` con `.log`, `.info`, `.warn`, `.error`, `.time`, etc.

### KettuXposed 1.4.2

- `UpdaterModule` actualiza Kettu por defecto desde `https://codeberg.org/cocobo1/Kettu/raw/branch/dist/kettu.min.js` (o `.hbc`).
- `HookScriptLoaderModule` carga los scripts de Kettu; `PluginsModule` solo persiste flags en `revenge/plugins/states`.
- No redefine el gestor de plugins ni la API `vendetta` que usa este plugin: CopyBios Kettu se ejecuta dentro del runtime de Kettu 1.4.3. No se probó en dispositivo con KettuXposed.

### vd-plugins: plugins mantenidos y formato de distribución

Plugins presentes en el repositorio: Commands, Last.fm (marcado como superseded), Multi Scrobbler, ChatboxAvatar, Moyai, Server Drawer, Discovery y Geastures+. Patrón de URL: `https://rksv.kmmiio99o.dev/<Plugin>/`.

Archivos y hallazgos:

- `scripts/build.mjs`: Rollup + `rollup-plugin-esbuild`, entrada `plugins/<Plugin>/manifest.main`, salida `format: "iife"`, `exports: "named"`, `compact: true`, `inlineDynamicImports: true`, **sin `name`**, con `globals`: `react` → `window.React`, `react-native` → `vendetta.metro.common.ReactNative`, `@vendetta/*` → `vendetta.*`. Escribe `dist/<Plugin>/index.js`, calcula SHA-256 y escribe `manifest.json` con `main: "index.js"` y `hash`.
- Bundle real publicado `ChatboxAvatar.index.js` (descargado de `https://rksv.kmmiio99o.dev/ChatboxAvatar/` junto con su manifest): confirma el envoltorio `(function(...){...return exports})({}, vendetta, window.React, vendetta.metro.common.ReactNative, vendetta.patcher, vendetta.metro);`, compatible con `evalPlugin`.
- `ChatboxAvatar/src/index.tsx` y `settings.tsx`: patrón de `patches` con unpatch en `onUnload`, defaults en `plugin.storage`, `useReducer` para refrescar ajustes, `findByProps` para componentes de UI (`ScrollView`, `TableRowGroup`, `TableSwitchRow`, `Stack`, `Text`/`LegacyText`).
- `Discovery/src/index.tsx`: escaneo de `globalThis.modules` comprobando `def.isInitialized` y `def.publicModule?.exports`, `WeakSet` para no parchear dos veces, reintento periódico limitado y limpieza de timer/parches en `onUnload`.
- `GeasturesPlus`: flags booleanos contra parches duplicados y reset completo en `onUnload`.

## 2. Auditoría de CopyBios original

Repositorio: `https://github.com/shipwr3ckd/revengeplugin`, carpeta `plugins/CopyBios`. Historial relevante: `439bbd8` (2025-07-11), `dda2562` y `a4a249e` (2025-06-07). Su README declara la URL `https://shipwr3ckd.github.io/revengeplugin/CopyBios/` (no es de este proyecto).

Manifiesto original: `name: "CopyBios"`, `description: "Copy bio text"`, autor `シグマ siguma` (`737597276339437578`), `main: "src/index.ts"`, `vendetta.icon: "ic_profile_24px"`; sin `id`, `hash` ni dependencias.

Código original (resumen fiel):

```ts
const BioText = findByName("BioText", false);

const textSelection = (node: any) => {
    if (node.type === ReactNative.Text) {
        node.props.selectable = true;
        if (typeof node.props.onPress !== "function") node.props.onPress = () => {};
    }
    // recorre node.props.children ...
};

patcher.after("default", BioText, ([props], res) => {
    if (!res?.props) return res;
    res.props.selectable = true;
    if (typeof res.props.onPress !== "function") res.props.onPress = () => {};
    textSelection(res);
    return res;
});

export const onUnload = () => unpatchAll();
```

Problemas encontrados:

| Problema | Consecuencia |
| --- | --- |
| `BioText = findByName("BioText", false)` a nivel de módulo, sin validar | Si no existe o no está inicializado, `after` recibe `undefined` y falla la carga |
| Parchea en carga sin `onLoad` | No controla el ciclo de vida ni la reactivación |
| `unpatchAll()` no existe en `vendetta.patcher` de Kettu | Error al descargar; no retira el parche |
| No maneja variantes, múltiples instancias ni rutas | Puede no encontrar el componente real |
| Muta `res.props` y `node.props` directamente | Rompe inmutabilidad de React y puede afectar props compartidas |
| Añade `onPress` no-op a todo `Text` sin `onPress` | Interfiere con otros elementos interactivos |
| Asume `node.props` y estructura de árbol | Errores con resultados inesperados |
| Depende de `selectable` en `Text` | **No funciona en Discord 349.9**: `BioText` ignora por completo esa prop |
| Icono `ic_profile_24px` | No aparece en la tabla de cadenas de Discord 349.9; se sustituyó por `CopyIcon`, que sí existe |

## 3. Alternativas modernas

### Unbound `selectable-bios` (adoptado como base de UX)

- Manifiesto v1.0.3 (`unbound.selectable-bios`), autor `adrian` (`224617799434108928`).
- `packages/plugins/selectable-bios/src/patches.tsx`: localiza `BioText` con `metro.findByFilePath('modules/profile_customization/native/BioText.tsx')`, valida `BioText?.default`, registra `patcher.react.after(BioText, 'default', ({ props, result }) => isValidElement(result) ? <SelectableBio text={result} props={props ?? {}} /> : result)`.
- `components/selectable-bio.tsx`: estado `selecting`; antes de seleccionar devuelve `cloneElement(text, { onLongPress: () => setSelecting(true) })`; al seleccionar renderiza `<TextInput value={bio} multiline scrollEnabled={false} autoFocus selectTextOnFocus showSoftInputOnFocus={false} caretHidden onChangeText={() => undefined} onBlur={() => setSelecting(false)} style={[variantStyle(props.textVariant), styles.field]} />`.
- `components/selectable-bio.style.ts`: `Typography = metro.findByProps('TextStyleSheet', { lazy: true })`; `variantStyle(variant) => Typography?.TextStyleSheet?.[variant ?? 'body-md/normal']`; `field`: `color: Theme.colors.TEXT_DEFAULT`, `margin/padding` a cero, `textAlignVertical: 'top'`.
- Changelog: v1.0.1 (2026-11-18) documenta que la pulsación larga convierte la bio en texto seleccionable porque Discord ignora `selectable`, y que los enlaces siguen siendo pulsables; v1.0.3 (2026-11-26, commit `be013ec2…`) corrige los nombres de variantes de texto.

Adaptación necesaria para Kettu 1.4.3: Unbound usa `metro.findByFilePath` y `patcher.react.after`, que **no** existen en la API pública de Kettu. CopyBios Kettu replica la UX con:

- descubrimiento por escaneo de `globalThis.modules` validando `__filePath`/`isInitialized`/`exports.default`;
- `patcher.after("default", exports, cb)` devolviendo el elemento envuelto (spitroast sustituye el retorno si no es `null`/`undefined`);
- `React.createElement`/`React.cloneElement` en lugar de JSX dentro del callback;
- variante por defecto `text-md/normal` (la de Discord 349.9) con respaldo `body-md/normal`;
- resolución perezosa de `TextStyleSheet` y tokens mediante `findByProps`, sin la opción `{ lazy: true }` (la API pública de Kettu no la acepta).

### Valenced `selectable-bios` (descartado)

`plugins/selectable-bios/js/index.ts` usa el enfoque clásico: parchea `default` del módulo localizado por nombre y recorre el árbol React marcando `selectable = true` en nodos `Text`. No es portable directamente a Kettu (sus finders propias no están en la API pública) y seguiría dependiendo de `selectable`, que en Discord 349.9 no tiene efecto en `BioText`. Se descartó.

## 4. Análisis de Discord 349.9

### Fuente y metadatos

- Manifiesto oficial consultado: `https://discord.com/android/349.9/manifest.json` (revisado 2026-12-22).
- `metadata.build`: `34900900458755`; `metadata.commit`: `c30c8ce4ae888b34516245156c6cab2b50fa74bd`; `metadata.release_name`: `discord_android@349.9.458755-0+34900900458755`.
- Bundle `app/src/main/assets/index.android.bundle`: MD5 según manifiesto `e3ae9e110624a5ce0589e2421166bb65`; SHA-256 del archivo analizado `141018566584fde620d8d0d638fa17286d216459c48e7053334b7af1a76e6158`; tamaño ~65 MB; bytecode Hermes v98.
- Volcado de cadenas y desensamblado dirigido con `hermes-dec`. La decompilación global se interrumpió por timeout; el módulo 10988 y su componente se analizaron por desensamblado dirigido (`bio-text-10988.disasm.txt`, `bio-text-56540.disasm.txt`, `bio-text-decompiled.txt`).

### Evidencia sobre `BioText`

| Evidencia | Valor |
| --- | --- |
| Ruta del módulo | `modules/profile_customization/native/BioText.tsx` (cadena 186309; módulo Metro 10988) |
| Export | `exports.default = componente` (función) |
| Componente | Closure 56540 (fallback no compilador) / 56539 (React Compiler); recibe props `bio`, `lineClamp`, `userId`, `textVariant`, `placeholder` |
| Valor por defecto de `textVariant` | `text-md/normal` |
| Uso de `selectable` | **Ninguno**: no lee ni reenvía la prop; el resultado es un elemento `Text` con `variant`, `color` (`text-default`/`text-muted`), `lineClamp`, `style` y `children` |
| Módulo 10987 | `modules/user_profile/native/UserProfileAboutMeCard.tsx` (tarjeta que usa BioText), no es el componente de la bio |
| Estilos | `TextStyleSheet` y `TEXT_DEFAULT` existen en el bundle; también `text-default`, `text-muted` y `unsafe_rawColors` |
| Iconos | `CopyIcon` existe en el bundle; `ic_profile_24px` no aparece en las cadenas |

Conclusión: el parche clásico `selectable = true` no puede funcionar en 349.9. La única vía viable observada es sustituir temporalmente el resultado por un `TextInput` de solo lectura con selección nativa, como hace Unbound v1.0.1+.

## 5. Problemas no resueltos y limitaciones de la investigación

- **Sin dispositivo real:** no se verificó el comportamiento nativo de selección/copia, el foco del `TextInput`, el portapapeles ni la interacción con teclados/gestos de Android 13.
- **Sin APK de Discord 349.9:** el bundle se obtuvo del manifiesto oficial; no se ejecutó dentro de la app.
- **Decompilación parcial:** solo se inspeccionaron dirigidamente los módulos y funciones relevantes; podrían existir rutas alternativas de renderizado de biografías no detectadas (p. ej. si alguna pantalla dejara de usar `BioText`).
- **Dependencia de nombres/rutas:** el descubrimiento depende de `BioText.tsx`, de `__filePath` poblado por Kettu o del nombre `BioText`. Un cambio de ruta o minificación sin `__filePath` impediría detectarlo.
- **Tokens de estilo:** no se comprobó en ejecución real que `findByProps("TextStyleSheet")` y `findByProps("colors", "unsafe_rawColors")` devuelvan los objetos esperados en el momento del primer render; se añadieron respaldos.
- **URL de instalación:** no se publicó ninguna URL; solo existe la carpeta instalable `dist/CopyBiosKettu/`.
- **Compatibilidad futura:** cualquier versión distinta de Kettu 1.4.3 / Discord 349.9 no está verificada.

## 6. Referencias

- Kettu (canónico): https://codeberg.org/cocobo1/Kettu (revisado 2026-12-22; commit `45bc7348da5a25805a19de949577ec2eb0573b10`).
- Kettu (espejo GitHub): https://github.com/C0C0B01/Kettu (revisado 2026-12-22; commit `e345bb14d357093ec3ba37b660030fd466a654c3`).
- KettuXposed: https://github.com/C0C0B01/KettuXposed (revisado 2026-12-22; tag `1420`, commit `6ed96259…`).
- vd-plugins: https://github.com/kmmiio99o/vd-plugins (revisado 2026-12-22; commit `20ed8ac7…`); ejemplo publicado: https://rksv.kmmiio99o.dev/ChatboxAvatar/.
- CopyBios original: https://github.com/shipwr3ckd/revengeplugin/tree/f08835295983d660704bbc294d4d45c16ec6c261/plugins/CopyBios (revisado 2026-12-22); URL declarada por su README: https://shipwr3ckd.github.io/revengeplugin/CopyBios/.
- Unbound selectable-bios: https://github.com/marioparaschiv/unbound/tree/main/packages/plugins/selectable-bios (revisado 2026-12-22; v1.0.3, último commit de la ruta `be013ec27bbb7d717afa10dbb0a5eede5f043dfa`, 2026-11-26).
- Valenced community plugins: https://github.com/Valenced/valenced-community-plugins (revisado 2026-12-22; commit `003c31d0…`).
- hermes-dec: https://github.com/P1sec/hermes-dec (revisado 2026-12-22; commit `2e796663…`).
- Manifiesto de Discord 349.9: https://discord.com/android/349.9/manifest.json (revisado 2026-12-22).
