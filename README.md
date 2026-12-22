# CopyBios Kettu

Plugin independiente para **Kettu 1.4.3** que permite seleccionar y copiar el texto de las biografías de perfil de Discord (Android) mediante selección nativa.

- **Objetivo verificado estáticamente:** Kettu 1.4.3 · Discord 349.9 (349009) · KettuXposed 1.4.2 · React 19.2.3 · React Native 0.86.0 · ARM64 · Android 13 (API 33).
- **Estado:** código, build de producción y pruebas locales completados. **No se ha probado en un dispositivo Android real** (ver [docs/TESTING.md](docs/TESTING.md)).
- **Paquete instalable:** [`dist/CopyBiosKettu/`](dist/CopyBiosKettu) (`manifest.json` + `index.js`). No se publica ninguna URL pública; Kettu solo instala plugins introduciendo una URL, así que debes alojar esa carpeta (ver [docs/INSTALLATION.md](docs/INSTALLATION.md)).

## Qué hace

1. En un perfil (propio o ajeno), mantén pulsada la biografía.
2. La biografía se sustituye en el mismo lugar por un `TextInput` de solo lectura, enfocado y con el texto seleccionado, sin abrir el teclado.
3. Usa los tiradores/menú nativos de Android para seleccionar y copiar.
4. Al perder el foco del `TextInput` se vuelve al texto normal.

Detalles:

- Antes de la pulsación larga se conserva el elemento original renderizado por Discord (mismo diseño, enlaces pulsables y `onLongPress` previo si existía).
- Si la biografía está vacía o solo tiene espacios, o el perfil no tiene bio, no se envuelve ni se modifica nada.
- Se adapta la variante tipográfica original (`textVariant`) usando `TextStyleSheet` y el color `TEXT_DEFAULT` cuando están disponibles; si no, aplica un estilo de respaldo.
- Si el ajuste está desactivado, se devuelve el elemento original y la pulsación larga no entra en modo selección (incluso en bios ya montadas).
- Descubre todas las instancias inicializadas de `BioText` y evita parches duplicados.

## Instalación

Kettu 1.4.3 instala plugins **Vendetta legacy por URL**. El paquete ya está construido en `dist/CopyBiosKettu/`:

```text
dist/CopyBiosKettu/
├── index.js       # bundle IIFE compatible con evalPlugin de Kettu
└── manifest.json  # manifest legacy con main y hash SHA-256
```

1. Aloja el contenido de `dist/CopyBiosKettu/` en un servidor estático accesible por el dispositivo, de modo que `https://tu-dominio.example/CopyBiosKettu/manifest.json` e `.../index.js` existan.
2. En Kettu: Ajustes → Plugins → instalar plugin → introduce la URL con barra final (`https://tu-dominio.example/CopyBiosKettu/`).
3. Activa el plugin; el icono y la página de ajustes aparecerán en su tarjeta.

No hay ninguna URL pública publicada por este proyecto. La URL anterior es solo una plantilla. Más detalle en [docs/INSTALLATION.md](docs/INSTALLATION.md).

## Ajustes y diagnóstico

La página de ajustes del plugin (botón de llave inglesa en la tarjeta del plugin) incluye:

- Interruptor **Pulsación larga para seleccionar** (`plugin.storage.enabled`, por defecto `true`).
- Diagnóstico interno: estado (`Inactivo`, `Buscando BioText…`, `Activo`, `Error de detección`, `Descargado`), parches activos, intentos de búsqueda, módulos detectados (ID, ruta y método de detección) y último error.

## Desarrollo

Requisitos locales usados: Node 26.13.1, npm 11.20.0. No se necesita `bun`.

```bash
npm install
npm run typecheck   # TypeScript estricto, sin emisión
npm test            # build + 33 pruebas locales
npm run build       # genera dist/CopyBiosKettu/{index.js,manifest.json}
```

Salida del build actual: `index.js` de 6954 bytes, SHA-256 `4faa859195388cfcc806ebf59b0329ad32cef2597d293262a95f0a879083ddaf`.

Estructura:

```text
src/
├── discovery.ts       # búsqueda segura de módulos BioText en el registro Metro
├── plugin.ts          # núcleo testeable: parches, reintentos, diagnóstico, limpieza
├── selectable-bio.tsx # componente React que alterna texto original / TextInput
├── theme.ts           # resolución perezosa de TextStyleSheet y tokens de color
├── runtime.ts         # conecta el núcleo con las APIs reales de Kettu
├── settings.tsx       # pantalla de ajustes y diagnóstico
├── index.tsx          # export default { onLoad, onUnload, settings }
├── types.ts           # tipos del registro de módulos
└── vendetta.d.ts      # declaraciones mínimas de módulos externos
scripts/build.mjs      # Rollup + esbuild, formato de vd-plugins
tests/                 # node:test + tsx + react-test-renderer
docs/                  # investigación, arquitectura, compatibilidad, pruebas, instalación
```

## Compatibilidad y limitaciones conocidas

- Cualquier cambio futuro de Discord que renombre `BioText.tsx`, cambie su ruta o minifique el nombre del componente hará que deje de detectarse; el diagnóstico lo mostrará como “Buscando BioText…”. Ver [docs/API-COMPATIBILITY.md](docs/API-COMPATIBILITY.md).
- El estilo del `TextInput` depende de que `TextStyleSheet` y los tokens `TEXT_DEFAULT` existan en el runtime; si faltan, se usa un estilo básico sin color explícito.
- Si otra versión de Discord/Kettu cambia la API de `vendetta.metro` o `vendetta.patcher`, el plugin podría requerir ajustes.
- Desactivar el ajuste bloquea nuevas selecciones inmediatamente; si una bio ya estaba en modo selección, vuelve al texto al perder el foco.
- Las pruebas son locales con mocks y `react-test-renderer`; no cubren dispositivo real, portapapeles nativo ni instalación remota.

## Documentación

- [docs/RESEARCH.md](docs/RESEARCH.md): ecosistema Kettu, repositorios y commits analizados, auditoría de CopyBios original, alternativas y análisis del bundle de Discord 349.9.
- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md): diseño, flujo de datos, ciclo de vida y manejo de errores.
- [docs/API-COMPATIBILITY.md](docs/API-COMPATIBILITY.md): APIs utilizadas, procedencia, formato de manifest y compatibilidad.
- [docs/TESTING.md](docs/TESTING.md): pruebas ejecutadas, cobertura de requisitos y lo que queda pendiente en dispositivo.
- [docs/INSTALLATION.md](docs/INSTALLATION.md): construcción, alojamiento, instalación, actualización y desinstalación.
- [docs/CHANGELOG.md](docs/CHANGELOG.md): historial de cambios.
