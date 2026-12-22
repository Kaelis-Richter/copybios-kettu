# Pruebas

Fecha de ejecución: **2026-12-22**. Entorno local Linux x86_64 con Node 26.13.1, npm 11.20.0, TypeScript 5.9.3, `tsx` 4.23.16, React 19.2.3, `react-test-renderer` 19.2.3, Rollup 4.71.1 y `rollup-plugin-esbuild` 6.2.1.

**No hay dispositivo Android/Kettu real disponible.** Todas las pruebas son locales, con mocks de Kettu/React Native y `react-test-renderer`; el bundle de producción sí se evalúa con el mismo envoltorio de `evalPlugin` de Kettu y React real.

## Comandos ejecutados y resultado

| Comando | Resultado |
| --- | --- |
| `npm install --no-audit --no-fund` | Instalación correcta de dependencias de desarrollo (27 paquetes) |
| `npx tsc --noEmit` | 0 errores |
| `npm test` | Build + **33 pruebas: 33 pass, 0 fail** |
| `npm run build` | `dist/CopyBiosKettu/index.js` (6954 bytes, SHA-256 `4faa859195388cfcc806ebf59b0329ad32cef2597d293262a95f0a879083ddaf`) + `manifest.json` |

`npm test` ejecuta `npm run build` antes de las pruebas, por lo que el test de integración del bundle siempre prueba el artefacto recién construido.

## Archivos de prueba

| Archivo | Pruebas | Qué cubre |
| --- | --- | --- |
| `tests/discovery.test.ts` | 8 | Validación del namespace, detección por `__filePath`, rutas parecidas rechazadas, módulos no inicializados/inválidos, respaldo por `name`/`displayName`, múltiples instancias y deduplicación, registro ausente/vacío y entradas que lanzan al leerse |
| `tests/plugin.test.ts` | 15 | Núcleo con dobles: parcheo y envoltura, bio ausente/tardía, fallos de escaneo/patcher/render/unpatch, recuperación, props inesperadas, perfiles propios/ajenos, bio larga, renders repetidos, activar/desactivar, `onUnload`/`onLoad`, múltiples instancias y deduplicación |
| `tests/selectable-bio.test.tsx` | 8 | Componente React real: texto original antes de pulsar, apertura del `TextInput`, blur, bio vacía/solo espacios, bio larga, propio/ajeno, renders repetidos, cambio de bio/usuario, props raras, ajuste desactivado en bio montada, conservación de `onLongPress`/enlaces y no mutación |
| `tests/bundle.test.ts` | 2 | Manifest distribuido y hash; evaluación del bundle real con el envoltorio de Kettu, render de extremo a extremo, página de ajustes, toggle y limpieza al descargar |

## Mapa con los requisitos obligatorios

| Requisito | Prueba(s) representativa(s) | Estado |
| --- | --- | --- |
| Biografía encontrada | `discovery`: “encuentra BioText por __filePath…”, `plugin`: “encuentra y parchea BioText…”, `bundle`: extremo a extremo | Cubierto |
| Biografía inexistente | `plugin`: “si BioText aún no existe, reintenta y lo parchea cuando aparece”, “un registry global ausente se mantiene buscando sin errores”, “módulos con forma inválida se ignoran…” | Cubierto |
| Perfil sin bio | `selectable-bio`: “un perfil sin bio o con espacios no entra en modo selección”; `plugin`: “perfil sin bio, props inesperadas o resultado inválido devuelven el render original” | Cubierto |
| Biografía larga | `selectable-bio`: “funciona en perfiles propios y ajenos con una biografía larga”; `plugin`: “perfil propio y ajeno, biografía larga y variantes de props se propagan sin mutar nada” | Cubierto |
| Perfil propio | Mismas pruebas con `userId` propio (`"propio-123"`, `"yo-1"`, `"u1"`) | Cubierto |
| Perfil ajeno | Mismas pruebas con `userId` ajeno (`"ajeno-456"`, `"otro-2"`, `789`) | Cubierto |
| Render repetido | `plugin`: “renders repetidos no duplican parches y devuelven un wrapper fresco cada vez”; `selectable-bio`: “varios renders mantienen la selección y un cambio de bio o usuario la reinicia” | Cubierto |
| Activar/desactivar | `plugin`: “activar y desactivar el ajuste cambia el render sin recargar el plugin”; `selectable-bio`: “el ajuste desactivado bloquea la pulsación larga incluso en una bio ya montada”; `bundle`: toggle en ajustes | Cubierto |
| Limpieza de parches | `plugin`: “onUnload retira todos los parches, limpia el timer y es idempotente”, “un fallo en un unpatch no impide retirar los demás parches”; `bundle`: `onUnload` restaura `default` y llama `clearInterval` | Cubierto |
| Cambios inesperados de props | `selectable-bio`: “props inesperadas o un resultado inválido no rompen el componente”; `plugin`: props nulas/número/objeto/array, `userId` objeto, `textVariant` número, resultado no elemento | Cubierto |
| Errores de detección | `discovery`: entradas inaccesibles; `plugin`: “un fallo al leer el registro se diagnostica, no lanza y se recupera”, “un fallo del patcher se registra…”, “un error al crear el elemento durante el render devuelve el original y se recupera” | Cubierto |
| Regresión de funcionalidad original | `plugin`: devuelve `ret`/elemento original cuando está desactivado, sin bio, props inválidas o error; `selectable-bio`: no muta el elemento original, conserva enlaces y `onLongPress`; `bundle`: desactivado devuelve `Text` sin `onLongPress` | Cubierto |

## Detalle del test de integración del bundle

`tests/bundle.test.ts` hace lo siguiente:

1. Comprueba que `manifest.json` tiene los campos legacy esperados (`name`, `description`, `authors`, `main: "index.js"`, `vendetta.icon`, `hash`) y que no mezcla campos `id`/`spec`; recalcula el SHA-256 de `index.js` y lo compara con `hash`.
2. Evalúa el bundle con el mismo envoltorio que `VdPluginManager.evalPlugin`: `(0,eval)("vendetta=>{return " + code + "}")`, con un `vendetta` falso (`patcher.after` con la misma semántica de sustitución de retorno de spitroast, `metro.findByProps` devolviendo `undefined` para usar el respaldo de React Native, `logger`, `plugin.storage`, `metro.common.ReactNative` con componentes host de prueba) y `window.React` real.
3. Registra un módulo falso `10988` con `__filePath` de `BioText.tsx` y un `default` que devuelve un elemento `Text`; llama `onLoad` y comprueba que el `default` queda envuelto.
4. Renderiza con `react-test-renderer`: verifica el texto original, dispara `onLongPress`, comprueba el `TextInput` (`value`, `multiline`, `showSoftInputOnFocus`, `selectTextOnFocus`, estilo), dispara `onBlur` y verifica que vuelve el texto.
5. Renderiza `plugin.settings`, comprueba el diagnóstico (“Estado: Activo”, “Parches activos: 1”, “Módulo 10988”), desactiva el interruptor y verifica que el render vuelve al elemento original sin `onLongPress`; vuelve a activarlo.
6. Intercepta `clearInterval` en `onUnload` para comprobar que el temporizador se limpia, que `default` se restaura y que el log de parcheo se emitió.
7. En `finally` llama `onUnload` de nuevo por si falló una aserción y restaura `window`/`modules`.

## Cobertura no incluida / pendiente en dispositivo

Estas comprobaciones **no** se han ejecutado y deben hacerse manualmente en un dispositivo Android 13 ARM64 con Discord 349.9, Kettu 1.4.3 y KettuXposed 1.4.2:

- [ ] Instalar el plugin desde una URL estática real y confirmar que la tarjeta muestra nombre e icono `CopyIcon`.
- [ ] Abrir un perfil ajeno con bio: pulsación larga → aparece selección nativa con tiradores y menú “Copiar”; verificar que el portapapeles recibe el texto correcto.
- [ ] Abrir el perfil propio: mismo comportamiento.
- [ ] Verificar que los enlaces de la bio siguen siendo pulsables antes de la pulsación larga.
- [ ] Verificar que al tocar fuera del `TextInput` (blur) vuelve el diseño original, y que no se abre el teclado.
- [ ] Probar bio larga con saltos de línea y emojis; comprobar que no hay recortes inesperados ni scroll raro.
- [ ] Abrir la página de ajustes, desactivar el interruptor y comprobar que la pulsación larga deja de funcionar; reactivar y comprobar que vuelve.
- [ ] Desactivar/descargar el plugin y confirmar que la pulsación larga vuelve al comportamiento normal sin errores ni parches residuales; volver a activarlo y comprobar que se repara.
- [ ] Revisar el diagnóstico interno tras abrir un perfil (debe pasar a “Activo” con módulo `BioText.tsx`).
- [ ] Comprobar colores/tipografía con tema claro y oscuro (depende de `TextStyleSheet` y `TEXT_DEFAULT`).

## Limitaciones de las pruebas locales

- No validan la resolución real de `globalThis.modules` ni los `__filePath` de Kettu en ejecución; solo la lógica con registros simulados.
- No validan `findByProps("TextStyleSheet")` ni `findByProps("colors", "unsafe_rawColors")` contra el runtime real; el bundle test usa `findByProps` devolviendo `undefined` para probar el respaldo.
- `react-test-renderer` está deprecado por React (emite un aviso durante `npm test`), pero es adecuado para estas pruebas locales sin DOM ni React Native real.
- No se prueba el portapapeles nativo, la selección de texto del `TextInput` de Android, la instalación por URL ni el rendimiento en Hermes.
- Otras versiones de Discord o Kettu no están cubiertas.
