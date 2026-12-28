# Cliente de escritorio para Comunidad Umbría: cómo está hecho

Actualizado el 28/12/2026, con dos cuentas de prueba (dirección y jugador).
Llamadas de la web: [api-endpoints.md](api-endpoints.md).

## Piezas

    Interfaz Vue 3 (src/ui)
        │  window.desktop: lista cerrada de métodos
    Núcleo (src/core): caché, sincronización, borradores, buscador
        │  Transport + Sql: dos interfaces pequeñas
    Electron (src/main): red, cifrado, avisos, corrector, tiempo real, actualizaciones

El núcleo no sabe que está en Electron. Para llevar la aplicación a la web, los dueños solo tendrían que escribir otro `Transport` (un `fetch` en su propio dominio) y otro `Sql`.

**Electron y no Tauri.** El código de Tauri para Linux no expone el corrector ortográfico, dependería de los diccionarios de cada equipo, y cada sistema pinta de forma distinta. No se llegó a hacer un prototipo con Tauri; el de Electron sí funcionó con el corrector en español. Electron pesa más (unos 125 MB el instalador), pero se comporta igual en Windows, macOS y Linux. SQLite cifrado viene ya compilado para cada sistema.

## Qué es propio y qué sigue en la web

Casi todo tiene interfaz propia: escenas, mensajes con encuestas, dados y música, fichas y sus modelos, configuración de partida, participantes, combates, tableros, barajas, anexos, Autorol (jugar y editar), mensajes privados, foro, chat, artículos y reseñas, perfiles y área privada.

Lo siguiente se abre en la página original, dentro de una pestaña:

| Zona | Qué falta |
|---|---|
| Cuenta | Darse de alta, recuperar la contraseña, borrar la cuenta |
| Partida | Buscar texto en el servidor |
| Fichas | Fondos gráficos, pasar un personaje de un modelo a otro |
| Anexos | Importar, exportar y enlaces públicos |
| Tableros | Música y barajas sobre el tablero |
| Mensajes privados | Ver adjuntos |
| Incidencias | Unir dos incidencias (administración) |

Desde cualquier pestaña, el botón de arriba a la derecha abre esa misma página en el navegador.
Las páginas incrustadas usan la misma sesión y no tienen acceso al equipo.

## Caché y carga sobre el servidor

Todas las llamadas de datos pasan por `src/core/net.ts`:

- Como mucho 4 peticiones del usuario a la vez y 1 automática. 60 por minuto de media, con ráfagas de 20.
- Lo automático espera a que acabe lo del usuario, y deja al menos 1 s entre peticiones, o el doble de lo que tarda el servidor.
- Dos lecturas iguales a la vez son una sola petición.
- Si el servidor falla, responde 429 o no contesta, lo automático se detiene entre 5 s y 5 min, cada vez más. Respeta `Retry-After`.

Además:

- Se pinta desde SQLite y después se comprueba con el servidor. Las páginas que cambian poco no se vuelven a pedir en minutos u horas, según el tipo.
- Con el socket abierto, los avisos llegan solos: se consulta cada 5 min, o cada 15 con la ventana detrás. Sin socket, cada 1 o 5 min.
- Al entrar en una partida o en una de sus escenas, se indexan en segundo plano todas las escenas visibles. Se reutilizan las páginas guardadas y se completan los huecos. Después solo se vuelve a las escenas con novedades, y a las demás una vez por semana, para recoger textos corregidos o borrados. Una escena que falla no se reintenta sola hasta pasada una hora. Se puede desactivar en Ajustes → Aspecto y navegación → Interfaz.
- Las novedades fuera de esa descarga se adelantan para escenas consultadas en las dos últimas semanas. Las posiciones de partida siguen el orden de fecha e identificador entre los mensajes visibles. El símbolo ≥ indica un mínimo mientras falten páginas.
- Ajustes enseña cuántas peticiones se han hecho en la última hora. Las imágenes y los reproductores no pasan por este control ni cuentan ahí.
- **Leer mensajes por la API los marca como leídos.** Cuando la aplicación los descarga por su cuenta, restaura después la marca (`set-marcador`). La restauración pendiente se guarda en disco por si se cierra antes, y se anula si el usuario abre la escena mientras tanto.
- Algunos GET modifican datos. Solo se leen por la caché las rutas de una lista cerrada (`SAFE_GET` y las de cada área).
- Un borrador no se borra hasta que el servidor confirma el envío, y queda en el historial.

## Seguridad en el equipo

- La base local está cifrada entera (ChaCha20-Poly1305): mensajes, borradores, sesión y clave del modelo de IA. La contraseña de Umbría no se guarda.
- La clave de cifrado la guarda el llavero del sistema. Con una contraseña propia (scrypt y AES-256-GCM), hace falta escribirla al abrir, y se puede bloquear a mano o con la pantalla.
- En un Linux sin llavero, la clave queda en un archivo que solo puede leer su usuario. Ajustes lo advierte y propone poner contraseña.
- La sesión no se escribe en las cookies del navegador interno. La caché de imágenes sí queda sin cifrar.
- El HTML de otras personas se limpia siempre. Los reproductores de YouTube, Vimeo, Spotify y SoundCloud no se cargan hasta pulsarlos.
- El programa empaquetado no admite ejecutarse como Node ni que le cambien el código.

## Avisos

La web no tiene notificaciones push, así que los avisos necesitan la aplicación abierta. Al cerrar la ventana sigue en la bandeja. Con ella cerrada del todo no llega nada.

## Actualizaciones

La aplicación empaquetada consulta [el canal de instaladores](https://github.com/RicardoHS/umbria-desktop-releases/releases) a los 30 segundos y cada seis horas. En Ajustes se puede elegir descarga automática, aviso previo o comprobación manual. Tras descargar, la instalación se realiza al salir por completo o al pulsar el botón de reinicio. Si cerrar solo oculta la ventana, se puede salir desde la bandeja.

Las instalaciones 0.2.0 apuntan al repositorio privado y necesitan instalar una vez la versión 0.2.1 o posterior del nuevo canal. La versión de desarrollo no comprueba actualizaciones.

### Preparar una versión

1. Cambiar la versión de `package.json`, guardar los cambios en el repositorio privado y subir una etiqueta `vX.Y.Z` que coincida. El disparo manual de Actions permite probar la compilación sin crear un borrador.
2. El flujo valida tipos, pruebas y paquetes de Windows, Linux y macOS. El paso final verifica que los tres manifiestos `latest*.yml` contienen los nombres, versiones, tamaños y sumas SHA-512 de los instaladores correspondientes.
3. Con el secreto de Actions `RELEASES_TOKEN` restringido a escritura de contenidos en el repositorio de instaladores, el flujo crea un borrador. Sin ese secreto, se puede preparar desde el mismo commit con GitHub CLI autenticado y `npm run release:draft -- ID_DE_EJECUCION`. Los artefactos de Actions se conservan siete días. El token nunca forma parte de la aplicación.
4. Revisar los archivos y publicar el borrador como versión estable más reciente en el repositorio de instaladores. Los borradores permanecen fuera del canal. El repositorio de código sigue siendo privado.

### Plataformas

- Windows usa NSIS. Linux utiliza AppImage o un paquete DEB. La instalación de paquetes del sistema puede pedir permisos de administrador.
- macOS genera un DMG y un ZIP para cada arquitectura. Sin Developer ID, la aplicación comprueba versiones, avisa y abre la descarga en el navegador. Para la instalación automática, configurar en Actions `CSC_LINK`, `CSC_KEY_PASSWORD`, `APPLE_ID`, `APPLE_TEAM_ID` y `APPLE_APP_SPECIFIC_PASSWORD`. El flujo comprueba la firma y la notarización. Los usuarios de una compilación sin Developer ID tendrán que instalar manualmente la primera versión firmada.

## Datos que se dejan en el servidor

La línea temporal se guarda en la descripción de cada escena, como comentario HTML:

    <!--umbria-desktop:v1:BASE64-->   { chapter, date, at, color, tags, summary }

La web no lo muestra, y lo puede leer quien pueda ver la escena. Por eso **no debe contener secretos**. Se valida campo a campo al leerlo. El orden manual usa el de la propia web (`posicion`), así que también se ve allí.

Las notas privadas, los borradores y la enciclopedia no se envían a la web.

## Entre los equipos de una persona

Se activa en Ajustes, con una carpeta que ya se comparta por otro medio (Syncthing, Dropbox, una memoria USB) y una contraseña. No hay servidor.

- Cada equipo escribe un solo archivo, `umbria-<equipo>.sync`, y lee los demás. Lleva notas, borradores y enciclopedia, no la sesión ni los mensajes.
- Va comprimido y cifrado con AES-256-GCM. La clave sale de la contraseña con scrypt.
- Gana lo último que se escribió. El texto de un borrador sustituido queda en su historial.
- Solo se escribe cuando algo cambia. No hace peticiones a Umbría.

## Envíos en cola

Un mensaje programado o escrito sin conexión se guarda en la base cifrada y sale con la aplicación abierta, también en la bandeja. Si un envío se queda sin respuesta, antes de repetirlo se comprueba si llegó, para no publicarlo dos veces. Si la web lo rechaza, no se insiste: queda a la vista para corregirlo.

## Errores

El botón de abajo a la izquierda prepara un informe y lo abre en GitHub. Se enseña entero antes, no lleva nombres ni textos de partidas, y no se envía nada por su cuenta.

## Medidas

Linux, sin empaquetar, base cifrada con 100.000 mensajes inventados (225 MB), 28/12/2026.

| Qué | Resultado |
|---|---|
| Del arranque a la interfaz con datos | 0,3 s |
| Buscar palabras, frases o principios de palabra | 30–110 ms |
| Leer una página guardada | 0,4 ms |
| Memoria de todos los procesos, en Inicio | 358 MB |
| La búsqueda de la propia web, como referencia | 61 s una vez; otras dos sin respuesta a los 25 s |

## Riesgos

| Riesgo | Respuesta |
|---|---|
| La API interna cambia sin aviso | Todas las llamadas están en `src/core`; si algo falla, la página original sigue a un clic |
| La web deja de admitir comentarios HTML | Se pierde la línea temporal compartida, no los mensajes. Lo ideal sería un campo propio en la API |
| Condiciones de uso: no permiten copias permanentes | La copia local se vacía desde Ajustes. Hace falta permiso escrito antes de distribuir |
