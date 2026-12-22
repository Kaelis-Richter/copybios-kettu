# Instalación

## Requisitos

- Dispositivo Android 13 (API 33) ARM64 con Discord 349.9 (349009) y Kettu 1.4.3 (en el entorno objetivo, cargado mediante KettuXposed 1.4.2).
- Node.js y npm solo para construir desde el código fuente (probado con Node 26.13.1 / npm 11.20.0). El paquete ya está construido en `dist/CopyBiosKettu/`.
- Un alojamiento estático accesible desde el dispositivo: **Kettu 1.4.3 instala plugins únicamente desde una URL**, no desde un archivo local.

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

## Alojar el paquete

Kettu descarga:

- `<URL>/manifest.json`
- `<URL>/index.js` (cuando no hay copia previa o cambia `manifest.hash`)

Por tanto, `manifest.json` e `index.js` deben estar en la misma carpeta pública. Ejemplos de alojamiento: GitHub Pages, GitLab Pages, Cloudflare Pages, Netlify o cualquier servidor web estático con HTTPS. Kettu usa `safeFetch` con `cache: "no-store"`; no se necesitan cabeceras especiales.

Ejemplo de URL (plantilla, **no publicada por este proyecto**):

```text
https://tu-dominio.example/CopyBiosKettu/
```

La barra final es recomendable; Kettu la añade automáticamente si falta. **No hay una URL pública lista para usar**: este proyecto no publica el plugin en ningún hosting.

## Instalar en Kettu

1. Copia el contenido de `dist/CopyBiosKettu/` a tu alojamiento estático.
2. Abre Kettu → Ajustes → Plugins.
3. Pulsa la acción para instalar un plugin e introduce la URL con barra final.
4. Confirma la instalación. En Kettu 1.4.3, las URLs que no usan su proxy piden confirmación salvo que estén activados los ajustes de desarrollador.
5. Activa el plugin si no queda activado tras instalarlo.

La tarjeta del plugin muestra el nombre **CopyBios Kettu**, la descripción, el icono `CopyIcon` y el botón de ajustes (llave inglesa). El identificador interno del plugin es la URL completa con barra final.

## Primer uso y verificación

1. Abre cualquier perfil con biografía (propio o ajeno).
2. Pulsa largamente sobre el texto de la biografía.
3. Debe aparecer el texto seleccionado en un campo de solo lectura sin teclado; usa los controles nativos de Android para copiar.
4. Toca fuera del texto para volver al diseño normal; los enlaces siguen siendo pulsables antes de la pulsación larga.
5. Abre los ajustes del plugin: el diagnóstico debe mostrar `Estado: Activo`, `Parches activos: 1` y un módulo con ruta `modules/profile_customization/native/BioText.tsx` (o el método de detección disponible).

Si el diagnóstico se queda en `Buscando BioText…`, abre un perfil para forzar la inicialización perezosa del módulo; el plugin reintenta cada 2 segundos mientras está cargado. Si aparece un error, revisa `Último error` y los logs de Kettu (`Kettu » CopyBios Kettu`).

## Actualizar

- Vuelve a construir (`npm run build` sube el `hash` al cambiar el bundle) y reemplaza `manifest.json` e `index.js` en el mismo alojamiento.
- En Kettu, actualiza/recarga el plugin para que `fetchPlugin` detecte el nuevo `hash` y descargue `index.js`.
- Reinstalar la misma URL con `installPlugin` no funciona (`Plugin already installed`): para una instalación limpia, elimina el plugin y vuelve a instalarlo, o usa una URL distinta.

## Desinstalar

- Desactiva o elimina el plugin desde Ajustes → Plugins de Kettu.
- Al desactivar/eliminar, Kettu llama `onUnload`: se cancelan el intervalo de escaneo y todos los parches de `BioText`, y se vacía el diagnóstico. `removePlugin` además purga el storage del plugin (incluido `enabled`).

## Limitaciones de instalación

- No se incluye URL pública; el alojamiento corre a cargo del usuario.
- Las pruebas locales no cubren la instalación real desde una URL ni el dispositivo Android; consulta la lista de verificación manual en [TESTING.md](TESTING.md).
- Solo se admite el flujo legacy de Kettu 1.4.3; el paquete no es un plugin Bunny spec 3.
