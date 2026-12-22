# Arquitectura

## Visión general

CopyBios Kettu es un plugin legacy de Kettu (un único bundle IIFE) con un núcleo independiente de React/Kettu para poder probarlo con dobles. Se divide en capas pequeñas:

```text
Kettu evalPlugin
  └─ src/index.tsx (export default { onLoad, onUnload, settings })
       ├─ src/runtime.ts
       │    ├─ createSelectableBio({ TextInput, getStyle, isEnabled })
       │    ├─ getBioInputStyle (resolución perezosa TextStyleSheet/tokens)
       │    └─ createCopyBiosCore({ getRegistry, after, createElement, ... })
       │         ├─ findBioTextTargets(globalThis.modules)
       │         ├─ patcher.after("default", exports, renderPatch)
       │         └─ setInterval(scan, 2000)
       └─ src/settings.tsx (interruptor + diagnóstico)
```

Flujo en tiempo de render:

```text
<BioText {...props}> original (Discord)
   │  función exports.default parcheada por spitroast (after)
   ▼
renderPatch(args, ret)
   ├─ ajuste desactivado / sin bio / ret no es elemento React → devuelve ret intacto
   └─ React.createElement(SelectableBio, { text: ret, bio, textVariant, userId })
          ├─ antes de pulsación larga: cloneElement(ret, { onLongPress })
          └─ tras pulsación larga: <TextInput ... /> de solo lectura con selección nativa
```

## Módulos

### `src/types.ts`

Tipos del registro de Metro (`ModuleDefinitionLike`, `ModulesRegistry`), del namespace de `BioText` y del resultado del descubrimiento (`BioTextTarget`).

### `src/discovery.ts`

Responsable de encontrar módulos `BioText` ya inicializados sin asumir que existan.

Algoritmo por cada entrada enumerable de `globalThis.modules`:

1. Lee `def` dentro de `try/catch` (una entrada con getter que lanza no aborta el escaneo).
2. Exige `def.isInitialized === true` y `def.publicModule?.exports`.
3. Valida que `exports` sea un objeto con `exports.default` de tipo función (`isBioTextNamespace`).
4. Clasifica el objetivo:
   - `filePath`: `def.__filePath` coincide con `/(?:^|\/)BioText\.tsx$/`.
   - `name` / `displayName`: respaldo si `default.name === "BioText"` o `default.displayName === "BioText"` (cubre módulos sin `__filePath`).
5. Deduplica por identidad del objeto `exports` con un `Set` local (varias entradas pueden compartir exports).
6. Devuelve `{ id, filePath?, via, exports }[]`.

No usa APIs no públicas de Kettu: `vendetta.metro.findByFilePath` no es pública en 1.4.3. El escaneo es barato (solo propiedades) y se repite cada 2 s mientras el plugin está cargado porque el módulo `BioText` es perezoso y solo se inicializa al abrir un perfil.

### `src/plugin.ts`

Núcleo sin dependencias de React Native ni de las APIs globales; recibe todas las dependencias por `CopyBiosDeps`.

Estado:

- `patched: WeakSet<object>`: evita parchear dos veces el mismo objeto `exports`.
- `active: { exports, unpatch }[]`: parches vivos para retirarlos en `onUnload`.
- `diagnostics`: `{ status, attempts, patches, modules, lastError }`.
- `loggedErrors: Set<string>`: evita inundar el log con el mismo error; se limita a ~20 entradas.
- `timer` y `loaded`: control del intervalo y del ciclo de vida.

Comportamientos:

- **Descubrimiento periódico:** `onLoad` hace un escaneo inmediato y programa un `setInterval` de 2000 ms que sigue escaneando mientras esté cargado. Así detecta tanto el `BioText` que aparece al abrir un perfil como instancias adicionales que se inicialicen después.
- **Parcheo:** por cada objetivo nuevo llama `after("default", target.exports, renderPatch)`, valida que el patcher devuelva una función de limpieza, lo registra y actualiza diagnóstico/log. Si el patcher lanza, no marca el objetivo y lo reintenta en el siguiente escaneo.
- **Render (`renderPatch`):**
  - Si `isEnabled()` es falso, devuelve `ret`.
  - Si `ret` es nulo o `!isValidElement(ret)`, devuelve `ret`.
  - Extrae `bio` solo si es string y exige `bio.trim().length > 0`; si no, devuelve `ret` (perfil sin bio, placeholder o props inesperadas).
  - Sanea `textVariant` y `userId` (solo string/número); envuelve con `React.createElement(SelectableBio, { text: ret, bio, textVariant, userId })`.
  - Cualquier excepción se registra como `render: ...` y devuelve `ret`, de modo que Discord sigue funcionando.
- **Diagnóstico:** `status` pasa por `idle`, `searching`, `active`, `error` (fallo de escaneo sin parches) y `unloaded`. `getDiagnostics()` devuelve una copia superficial con array de módulos copiado.
- **Descarga (`onUnload`):** idempotente; limpia el intervalo, ejecuta todos los `unpatch()` aunque alguno lance (cada uno en su `try/catch`), limpia `patched` y `active`, vacía diagnósticos y marca `unloaded`. Un `onLoad` posterior vuelve a funcionar.
- **Errores:** fases `scan`, `patch`, `render`, `unpatch` y `timer`; se guardan en `lastError` y se registran una vez por mensaje.

### `src/selectable-bio.tsx`

`createSelectableBio({ TextInput, getStyle, isEnabled })` devuelve el componente `SelectableBio`.

- Llama a `React.useState<string | null>(null)` siempre antes de cualquier retorno (reglas de hooks).
- Si `text` no es un elemento React válido, devuelve `text` tal cual.
- Calcula `bioText` (solo string), `variant` (solo string) y una clave de selección `${userId}\u0000${bioText}`. Así un cambio de `bio` o `userId` invalida la selección sin efectos ni renders extra.
- Si no hay bio o solo espacios, nunca entra en modo selección.
- **Modo normal:** clona el elemento original con `React.cloneElement` añadiendo `onLongPress`. El handler llama primero al `onLongPress` original si existía, comprueba `isEnabled()` (para que desactivar afecte incluso a bios ya montadas) y activa la selección. No muta `props` ni el elemento original; los hijos interactivos (enlaces) conservan sus `onPress`.
- **Modo selección:** renderiza `TextInput` con:
  - `value={bioText}`, `multiline`, `scrollEnabled={false}`;
  - `autoFocus`, `selectTextOnFocus`, `showSoftInputOnFocus={false}`, `caretHidden`;
  - `onChangeText={() => undefined}` (solo lectura controlada);
  - `onBlur` limpia la selección;
  - `style={getStyle?.(variant)}`.

### `src/theme.ts`

`getBioInputStyle(textVariant?)` resuelve de forma perezosa (y reintenta si no encuentra) dos módulos:

- `findByProps("TextStyleSheet")` → `TextStyleSheet[variant]`, con orden: variante recibida → `text-md/normal` (Discord 349.9) → `body-md/normal` (Unbound).
- `findByProps("colors", "unsafe_rawColors")` → `colors.TEXT_DEFAULT` (respaldo `textDefault`).

Devuelve `[variantStyle, { color, margin: 0, padding: 0, paddingTop: 0, paddingBottom: 0, textAlignVertical: "top" }]`. Los `findByProps` van en `try/catch`; si los módulos no existen, el estilo queda sin variante y sin color explícito.

### `src/runtime.ts`

Conecta las dependencias reales:

| Dependencia | Valor |
| --- | --- |
| `getRegistry` | `globalThis.modules` |
| `after` | `vendetta.patcher.after` (`@vendetta/patcher`) |
| `createElement` / `isValidElement` | `window.React` (`react`) |
| `SelectableBio` | `createSelectableBio` con `TextInput` de `vendetta.metro.common.ReactNative`, `getBioInputStyle` e `isEnabled` |
| `isEnabled` | `plugin.storage.enabled !== false` |
| `logger` | `vendetta.logger` (`@vendetta`) |
| `TextInput`/`getStyle` | React Native y `theme.ts` |

Exporta también `core` y `getDiagnostics` (este último no forma parte del contrato del plugin, pero queda accesible en el bundle para depuración).

### `src/settings.tsx`

Componente de ajustes. Usa `useReducer` para forzar render tras cambiar `plugin.storage.enabled`. Resuelve perezosamente la UI de Discord (`ScrollView`, `Stack`, `TableRowGroup`, `TableSwitchRow`, `Text`) con `findByProps`; si no están todos, usa componentes de `react-native` (`ScrollView`, `View`, `Text`, `Switch`). Muestra estado, parches activos, intentos, módulos detectados y último error.

### `src/index.tsx` y `manifest.json`

- `index.tsx` exporta `default { onLoad, onUnload, settings }`. `onLoad` inicializa `plugin.storage.enabled = true` si no es booleano y llama `core.onLoad()`. `onUnload` delega en `core.onUnload()`.
- `manifest.json` raíz es el manifiesto fuente (`main: "src/index.tsx"`, `vendetta.icon: "CopyIcon"`). El build copia el manifest, cambia `main` a `"index.js"` y añade `hash` SHA-256 del bundle.

### `scripts/build.mjs`

Réplica el esquema de `vd-plugins/scripts/build.mjs` con Node:

- Rollup 4 + `rollup-plugin-esbuild` (minificado, target ES2020).
- Externals: `react`, `react-native`, `@vendetta`, `@vendetta/*`.
- Salida IIFE con `exports: "named"`, `compact: true`, `inlineDynamicImports: true`, sin `name`.
- Globals: `react` → `window.React`; `react-native` → `vendetta.metro.common.ReactNative`; `@vendetta` → `vendetta`; `@vendetta/patcher` → `vendetta.patcher`; `@vendetta/metro` → `vendetta.metro`.
- Escribe `dist/CopyBiosKettu/index.js` y `dist/CopyBiosKettu/manifest.json` con el hash.

## Decisiones y garantías

- **Sin mutación de elementos/props de Discord:** se clona el elemento; `renderPatch` no modifica `props` ni `ret`.
- **Sin parches globales ni prototipos:** solo se envuelve `exports.default` del módulo `BioText` detectado.
- **Sin dobles parches:** `WeakSet` por objeto `exports` + deduplicación en el descubrimiento; los escaneos repetidos son inocuos.
- **Sin listeners ni timers huérfanos:** un único intervalo por carga, cancelado en `onUnload`; el `TextInput` solo existe mientras el componente está montado y se desmonta al salir de selección o del perfil.
- **Privacidad:** no se hacen peticiones de red, no se leen tokens ni datos de cuenta, no se persiste el texto de la biografía; solo se guarda el booleano `enabled` en `plugin.storage`.
- **Degradación segura:** cualquier fallo de detección, parcheo o render devuelve el comportamiento original de Discord.

## Limitaciones arquitectónicas

- Si una pantalla dejara de usar el módulo `BioText.tsx` o este cambiara de ruta/nombre y no tuviera `__filePath`, el plugin no la cubriría.
- El `TextInput` de selección no reproduce children enriquecidos (enlaces/emojis como nodos): muestra el texto plano `bio` con los estilos de variante, igual que Unbound. Los enlaces solo están activos antes de entrar en modo selección.
- La detección de duplicados es por carga del plugin; si Kettu dejara cargada una instancia antigua y cargara otra sin `onUnload`, cada núcleo tiene su propio `WeakSet`. El flujo normal de Kettu (`stopPlugin` → `onUnload`) evita ese caso.
