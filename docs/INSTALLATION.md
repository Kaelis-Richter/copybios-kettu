# Instalación

## Requisitos

- Dispositivo Android 13 (API 33) ARM64 con Discord 349.9 (349009) y Kettu 1.4.3 (en el entorno objetivo, cargado mediante KettuXposed 1.4.2).
- Acceso a la URL publicada o, para construir desde el código fuente, Node.js y npm (probado con Node 26.13.1 / npm 11.20.0). El paquete ya está construido en `dist/CopyBiosKettu/`.
- **Kettu 1.4.3 instala plugins únicamente desde una URL**, no desde un archivo local.

## Construir desde el código fuente

```bash
npm install
npm run typecheck
npm test
npm run build
```

Resultado:

```text
dist/CopyBiosKettu/
├── index.js       # bundle de producción IIFE minificado
└── manifest.json  # manifest legacy con main: "index.js" y hash SHA-256
```

`manifest.json` en la raíz del proyecto es el manifiesto fuente (`main: "src/index.tsx"`). El build lo transforma: cambia `main` a `"index.js"` y añade `hash` (SHA-256 del `index.js` generado).

## URL publicada

- **Instalación en Kettu:** `https://kaelis-richter.github.io/copybios-kettu/`
- **Repositorio:** https://github.com/Kaelis-Richter/copybios-kettu
- **Rama de publicación:** `gh-pages` (contiene `manifest.json` e `index.js` en la raíz; GitHub Pages sirve esa rama).

Kettu descarga:

- `https://kaelis-richter.github.io/copybios-kettu/manifest.json`
- `https://kaelis-richter.github.io/copybios-kettu/index.js` (cuando no hay copia previa o cambia `manifest.hash`)

Verificado el 2026-12-22: ambas URLs responden `200` y el SHA-256 de `index.js` publicado coincide con `dist/CopyBiosKettu/index.js` (`4faa859195388cfcc806ebf59b0329ad32cef2597d293262a95f0a879083ddaf`).

## Alojamiento propio (alternativa)

`manifest.json` e `index.js` deben estar en la misma carpeta pública. Sirve cualquier servidor estático con HTTPS (GitHub Pages, GitLab Pages, Cloudflare Pages, Netlify, etc.). Kettu usa `safeFetch` con `cache: "no-store"`; no se necesitan cabeceras especiales. Sube el contenido de `dist/CopyBiosKettu/` y usa esa URL con barra final.

## Instalar en Kettu

1. Abre Kettu → Ajustes → Plugins.
2. Pulsa la acción para instalar un plugin e introduce `https://kaelis-richter.github.io/copybios-kettu/` (con barra final).
3. Confirma la instalación. En Kettu 1.4.3, las URLs que no usan su proxy piden confirmación salvo que estén activados los ajustes de desarrollador.
4. Activa el plugin si no queda activado tras instalarlo.

La tarjeta del plugin muestra el nombre **CopyBios Kettu**, la descripción, el icono `CopyIcon` y el botón de ajustes (llave inglesa). El identificador interno del plugin es la URL completa con barra final.

## Primer uso y verificación

1. Abre cualquier perfil con biografía (propio o ajeno).
2. Pulsa largamente sobre el texto de la biografía.
3. Debe aparecer el texto seleccionado en un campo de solo lectura sin teclado; usa los controles nativos de Android para copiar.
4. Toca fuera del texto para volver al diseño normal; los enlaces siguen siendo pulsables antes de la pulsación larga.
5. Abre los ajustes del plugin: el diagnóstico debe mostrar `Estado: Activo`, `Parches activos: 1` y un módulo con ruta `modules/profile_customization/native/BioText.tsx` (o el método de detección disponible).

Si el diagnóstico se queda en `Buscando BioText…`, abre un perfil para forzar la inicialización perezosa del módulo; el plugin reintenta cada 2 segundos mientras está cargado. Si aparece un error, revisa `Último error` y los logs de Kettu (`Kettu » CopyBios Kettu`).

## Actualizar

- Para publicar una actualización en GitHub Pages: vuelve a construir (`npm run build` sube el `hash` al cambiar el bundle), sustituye `manifest.json` e `index.js` en la rama `gh-pages` y haz push. No hace falta tocar la rama `main` para publicar.
- En Kettu, actualiza/recarga el plugin para que `fetchPlugin` detecte el nuevo `hash` y descargue `index.js`.
- Reinstalar la misma URL con `installPlugin` no funciona (`Plugin already installed`): para una instalación limpia, elimina el plugin y vuelve a instalarlo, o usa una URL distinta.

## Desinstalar

- Desactiva o elimina el plugin desde Ajustes → Plugins de Kettu.
- Al desactivar/eliminar, Kettu llama `onUnload`: se cancelan el intervalo de escaneo y todos los parches de `BioText`, y se vacía el diagnóstico. `removePlugin` además purga el storage del plugin (incluido `enabled`).

## Limitaciones de instalación

- Las pruebas locales no cubren la instalación real desde la URL publicada ni el dispositivo Android; consulta la lista de verificación manual en [TESTING.md](TESTING.md).
- Solo se admite el flujo legacy de Kettu 1.4.3; el paquete no es un plugin Bunny spec 3.
