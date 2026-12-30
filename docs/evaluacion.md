# Cliente de escritorio para Comunidad Umbría: cómo está hecho

Actualizado el 30/12/2026.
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

El alta y la solicitud de recuperación de contraseña empiezan en la pantalla de acceso. La contraseña nueva se elige con el enlace que llega por correo. La baja se revisa desde el área privada. El formulario de confirmación lo sirve Umbría dentro de una ventana que desaparece al cerrarla y que no se restaura con las pestañas.

En la partida se pueden guardar filtros locales o pedir una búsqueda al servidor. Esa segunda búsqueda se inicia solo al pulsar el botón. La administración puede unir incidencias cuando el servidor lo permite. Los adjuntos de los privados y los libros PDF o EPUB de Autorol se descargan con la sesión de la aplicación. La importación de anexos muestra el destino antes de enviar el archivo. Los enlaces públicos se solicitan desde el menú del anexo.

El editor de modelos de ficha admite fondos y la revisión de cambios antes de migrar personajes. En los tableros, las cartas se asocian a los turnos del combate. Dirección controla la música y cada persona elige si quiere escucharla. La biblioteca solo está disponible para dirección. Los jugadores pueden acceder a pistas públicas compartidas en los mensajes ya descargados.

Desde cualquier pestaña, el botón de arriba a la derecha abre esa misma página en el navegador.
Las páginas incrustadas usan la misma sesión y no tienen acceso al equipo.

## Novedades de la 0.2.5

### Cadenas de mensajes y orden de publicación

Al escribir en una escena, el editor indica quién empezó a escribir antes que tú y a qué hora. Si alguien publica mientras redactas, puedes elegir **Dejarlo donde le toca** para colocar tu mensaje según la hora a la que empezaste, **Ponerlo al final** para que vaya después de los nuevos mensajes o **Seguir escribiendo** para revisar el texto antes de decidir.

Si diriges la partida y la escena permite encadenar mensajes, activa **Cadena** en un mensaje nuevo y pulsa **Añadir a la cadena**. El mensaje queda oculto para los jugadores y el editor se vacía para que escribas el siguiente.

El aviso **Cadena sin publicar** ofrece tres opciones.

- **Continuar** abre el editor para añadir otro mensaje.
- **Publicar** muestra juntos los mensajes preparados. Si quieres incluir un último mensaje desde el editor, desactiva **Cadena** y pulsa **Publicar la cadena**. Se enviará un único aviso.
- **Descartar** pide confirmación antes de **borrar definitivamente todos los mensajes ocultos de esa cadena**.

### Turnos de combate y tiradas del tablero

Cuando un mensaje incluye un turno, pulsa **Turno … del combate** para consultar el orden de iniciativa, quién había actuado y, si están disponibles, los estados y la vida de cada personaje. El mensaje conserva los datos del momento del envío aunque el combate avance.

Si hay tiradas del tablero pendientes, pulsa **Elegir** en el editor, marca las que quieras incluir y pulsa **Añadir**. Conservan el resultado original. **Decidir más tarde** aplaza la elección. Al confirmar, las que dejes sin marcar dejan de ofrecerse automáticamente. Puedes recuperarlas con **Ver también las descartadas** o, si ya no quedan pendientes, desde **Dados → Recuperar tiradas del tablero que descartaste**.

### Listas y grupos en los anexos

Si tienes permiso para crear contenido, abre una carpeta de los anexos y busca **Añadir aquí**.

- **Lista para fichas** permite elegir un modelo y el grupo de campos que tendrá la lista. Añade equipo, armas o conjuros. En las opciones de un elemento, pulsa **Dar a un personaje**, selecciona las fichas de destino y confirma con **Copiar**. Solo aparecen fichas que puedes editar y que tienen esa lista. Para copiar varios elementos juntos, usa **Opciones de la lista → Elegir varios**.
- **Grupo de personajes** crea una carpeta a partir de un grupo de la partida. En el tablero, abre **Añadir figuras → De los anexos**, elige la carpeta, revisa los personajes seleccionados y pulsa **Añadir**. Los personajes que ya están en el combate quedan fuera de la selección.

### Foro, Inicio y retratos

- En el foro, pulsa **Reaccionar** y elige una reacción. Puedes cambiarla o volver a elegir la misma para quitarla. **Ver quién** agrupa a las personas por reacción. **El envío de reacciones solo se ha probado con respuestas simuladas. Queda pendiente comprobarlo en el foro real.**
- En **Inicio → Te toca escribir**, haz clic derecho en una escena o pulsa **Más tarde** y elige **Ocultar siempre de esta lista**. La preferencia también se aplica en la web. Para deshacerla, abre **Escenas ocultas** al final de Inicio y pulsa **Volver a mostrar**. La escena reaparecerá cuando esperen tu respuesta.
- Pasa el puntero sobre un retrato para ampliarlo junto al mensaje. Para desactivar la vista previa, desmarca **Ampliar el retrato al señalarlo** en **Ajustes → Aspecto y navegación → Mensajes**.

## Pruebas de la 0.2.2

El 29/12/2026, en Linux, la revisión `f7d1518` superó las 226 pruebas automatizadas, la comprobación de tipos y la compilación. Las comprobaciones con Umbría se hicieron en partidas de prueba con dos cuentas, una de dirección y otra de jugador. Al terminar se borraron todos los datos temporales creados en Umbría para estas comprobaciones.

| Función | Verificado en vivo | Sin verificar |
|---|---|---|
| Cartas en el tablero | En Electron, dirección colocó, movió y retiró cartas. El jugador recibió los cambios incluso sin participar en el combate. | — |
| Música del tablero | En Electron, el jugador recibió las órdenes de reproducir, pausar y parar vídeos de YouTube. | Subir y reproducir pistas de audio con una cuenta con carné. |
| Modelos de ficha | En Electron se probaron los fondos en los temas claro y oscuro, la duplicación del modelo y el inicio y la cancelación de una migración sin personajes. | Migrar un personaje con datos y comprobar los campos resultantes. |
| Autorol | Se descargó una historia propia sin publicar en PDF y EPUB y se comprobaron las cabeceras de ambos archivos. | Revisar el contenido y la maquetación en lectores de ambos formatos. |
| Búsqueda en la web | Se buscó texto en una partida desde la interfaz de Electron. En esa consulta el servidor tardó 13 s en responder. | — |
| Anexos | Se abrió el panel de anexos en Electron. Se probaron la exportación, la importación y el enlace público por API. | Completar las tres operaciones desde la interfaz. |
| Recuperación de contraseña | Desde la pantalla de acceso se abrió el formulario «He olvidado la contraseña». La web aceptó la solicitud por API. | Confirmar la recepción del correo y completar el cambio de contraseña. |
| Adjuntos en privados | Se abrió el redactor de mensajes privados y se comprobó que mostraba el botón para adjuntar archivos. | Subir y enviar un adjunto con una cuenta con carné y comprobar la descarga. |
| Unión de incidencias | — | Unir dos incidencias con permisos de administración. |

En las partidas consultadas, el listado de dirección indicaba que todas las escenas estaban abiertas. El de jugador omitía el estado. En Electron se simuló el cierre y la reapertura con el editor abierto, además de una escena abierta de solo lectura. Queda contrastar una escena cerrada real con ambos perfiles.

Cuando un jugador puede ver el tablero pero el combate no le devuelve el turno, la aplicación usa el último turno que indica el tablero para cargar la niebla, los dibujos y las cartas.

## Editor de mensajes

La barra superior reúne los formatos de texto. Debajo del mensaje están **Dados**, **Notas**, **Música**, **Encuesta** e **Historial**. El botón junto a **Enviar** permite programar el envío.

**Las notas del mensaje se envían a sus destinatarios aunque cierres el panel o cambies de herramienta.** Aparecen en un bloque aparte, fuera del relato. Un punto junto a **Notas** indica que hay contenido. Para quitarlo, vuelve a abrir el panel y borra su contenido antes de enviar o programar el mensaje. Para apuntes personales, usa las notas privadas de la partida en el panel derecho.

Los iconos nuevos del editor proceden de [Lucide](https://lucide.dev/license) (ISC). Algunos derivan de Feather (MIT). El componente de iconos identifica su procedencia y la compilación incluye los [avisos de licencia completos](../src/ui/public/licenses/lucide.txt).

## Tiradas guardadas

Puedes guardar una fórmula con su motivo y reutilizarla sin volver a escribirla.

1. Abre **Dados** en el editor de mensajes o **Tiradas** en el tablero. Prepara la fórmula, por ejemplo `1d20+5`.
2. Pulsa **Guardar tirada** y ponle un nombre, como «Sigilo».
3. Marca **Solo en esta partida** para limitar dónde aparece. Déjala sin marcar para usarla en todas tus partidas. Pulsa **Guardar**. Si ya hay una tirada con ese nombre y el mismo alcance, el botón cambia a **Reemplazar**.

Pulsa **el nombre** para cargar la fórmula y revisar o ajustar el motivo antes de tirar. Si dejaste el motivo vacío, se usará el nombre. Pulsa **el icono del dado** para tirar de inmediato. En **···** puedes elegir **Cambiar nombre** o **Borrar**.

Las tiradas guardadas como ocultas llevan un candado y no se pueden usar en tableros. La lista se guarda en este equipo y no se sincroniza, incluso si tienes activada la sincronización entre equipos.

## Lectura y enciclopedia

- En **Ajustes → Aspecto y navegación** se configuran el historial, los marcadores, las escenas favoritas y fijadas, el progreso de descarga, las búsquedas guardadas, la enciclopedia y los atajos. Las preferencias de aspecto pertenecen al equipo. Los datos personales de lectura se guardan por cuenta.
- **Continuar** abre la última posición registrada en esa partida. El historial conserva una posición por escena, hasta 200 escenas. Los marcadores personales de la estrella son independientes de la marca de no leído en Umbría.
- La enciclopedia combina las anotaciones con el reparto visible. Analiza por lotes los mensajes ya descargados, da más peso a lo que se repite en escenas diferentes y deja abrir los mensajes de origen. Puedes ocultar y recuperar sugerencias. Al guardar o asociar una sugerencia, lo que hayas incorporado se conserva aunque deje de aparecer entre las propuestas.
- Si se activa la comparación de retratos, se da prioridad al identificador de personaje. Para los alias sin identificador se comparan las imágenes conocidas y, en caso de duda, miniaturas de Umbría en el propio equipo. No se envían los mensajes ni los retratos a un servicio de análisis. Las coincidencias ambiguas se mantienen separadas.

### Escenas cerradas

Desde la 0.2.4, el candado aparece delante del título de las escenas cerradas. Se ve en las pestañas, la cabecera de la escena, las listas, el inicio, el buscador, la historia de la partida, la selección de escenas para exportar, la enciclopedia y los desplegables de escenas.

El HTML de las escenas no siempre indica el cierre. Dirección dispone de un listado adicional con el indicador de finalización. También se usa el estado que acompaña a los mensajes. Si falta, se mantiene el último estado explícito. Tanto las escenas abiertas como las que figuran **Sin confirmar** aparecen sin candado. El permiso para escribir se comprueba por separado.

La interfaz consulta las escenas cerradas de todas las partidas en la copia local mediante `api.closedScenes()`. Cuando cambia el estado de una escena, el evento `scenes` actualiza los indicadores sin pedir cada título a la web.

### Buscar y navegar en una escena

Pulsa **Ctrl+F** (⌘F en Mac) para buscar en la escena abierta. La búsqueda incluye los mensajes de otras páginas guardadas en el equipo e ignora las mayúsculas y las tildes. Si faltan mensajes, el buscador indica cuántos y ofrece **Descargar la partida**.

- **Intro** o **↓** avanza al siguiente mensaje que contiene el texto. **Mayús+Intro** o **↑** retrocede. **Esc** cierra el buscador.
- Para cambiar el atajo, ve a **Ajustes → Aspecto y navegación → Atajos → Buscar en la escena abierta**. Si ya habías asignado Ctrl+F a otra acción, se conserva tu elección.
- Mientras se cargan imágenes o mensajes anteriores, la escena mantiene en su sitio el párrafo que estás leyendo. Si estás al final de la escena, mantiene a la vista el último mensaje.
- La barra de escritura y navegación flota sobre la escena. Se aparta al subir para leer mensajes anteriores y reaparece al bajar, al llegar al final o al saltar a otro mensaje.
- El número junto al mensaje indica su posición en la escena. Pasa el puntero por ese número para consultar la posición en la partida. Si aparece **≥**, quedan mensajes por descargar y la cifra es el mínimo conocido. Puedes configurar ambos números en **Ajustes → Aspecto y navegación → Mensajes**.

### Consultar la enciclopedia

Con una escena abierta, el menú de la partida ofrece **Enciclopedia al lado** y **Enciclopedia en una pestaña**. Si estás leyendo una entrada en el panel derecho, pulsa **Abrir en una pestaña** para dedicarle más espacio.

En la entrada de un personaje, **Mensajes de…** reúne sus intervenciones y **Dónde aparece** muestra los mensajes de otros que mencionan su nombre o sus alias. Cada lista consulta los mensajes guardados en el equipo. Puedes plegarla, buscar texto, elegir una escena y ordenar por fecha. En **Dónde aparece** también puedes filtrar por autor.

Pulsa un resultado para ir al mensaje en su escena. La estrella de cada resultado pone o quita un marcador personal. La estrella de la cabecera filtra la lista para mostrar solo los marcados. Si faltan las estrellas, activa **Marcadores personales** en **Ajustes → Aspecto y navegación → Partida**.

Para consultar los datos de juego, abre la ficha del personaje y pulsa **Ver la ficha en grande** en la barra superior. Si tiene varias páginas, puedes cambiar de una a otra desde la propia ficha.

### Asociar entradas

Haz clic derecho en un mensaje y elige **Apuntar en la enciclopedia**. En **Asociar con**, busca una o varias entradas de la partida. Para cada una, elige qué tiene que ver con lo que estás apuntando.

- **Relacionada** conserva las dos entradas y permite saltar de una a otra desde **Relacionado con**. La **×** quita el enlace en ambos sentidos y conserva ambas entradas.
- **Sinónimo** guarda el nombre como alias de la entrada elegida y reúne allí las notas y los enlaces a mensajes, sin repetir mensajes. Solo puedes elegir un destino para el sinónimo. Si solo quieres añadir una nota o enlazar el mensaje original, deja **Nombre** en blanco.

Por ejemplo, si descubres que «El Vigía» es Mauro y que trabaja en el Faro, escribe «El Vigía» en **Nombre**. Marca **Sinónimo** junto a «Mauro» y **Relacionada** junto a «Faro». Al pulsar **Guardar en «Mauro»**, su entrada tendrá el nuevo alias y un enlace al Faro.

Para asociar entradas existentes, pulsa **Asociar** dentro de una entrada o haz clic derecho sobre ella y elige **Asociar…**. Las opciones son **Es un sinónimo de…** y **Está relacionada con…**. Los personajes del reparto pueden recibir alias. Para añadirles uno, empieza desde la entrada del alias. Si la unión supera los límites de almacenamiento, la aplicación avisa y conserva ambas entradas por separado.

Los alias y las relaciones se guardan en la enciclopedia local. Si activas la [sincronización entre equipos](#entre-los-equipos-de-una-persona), viajan con las notas y las referencias a mensajes.

## Caché y carga sobre el servidor

Todas las llamadas de datos pasan por `src/core/net.ts`:

- Como mucho 4 peticiones del usuario a la vez y 1 automática. 60 por minuto de media, con ráfagas de 20.
- Lo automático espera a que acabe lo del usuario, y deja al menos 1 s entre peticiones, o el doble de lo que tarda el servidor.
- Dos lecturas iguales a la vez son una sola petición.
- Si el servidor falla, responde 429 o no contesta, lo automático se detiene entre 5 s y 5 min, cada vez más. Respeta `Retry-After`.

Además:

- Se pinta desde SQLite y después se comprueba con el servidor. Las páginas que cambian poco no se vuelven a pedir en minutos u horas, según el tipo.
- Con el socket abierto, los avisos llegan solos: se consulta cada 5 min, o cada 15 con la ventana detrás. Sin socket, cada 1 o 5 min.
- Al entrar en una partida o en una de sus escenas, se indexan en segundo plano todas las escenas visibles. Se reutilizan las páginas guardadas y se completan los huecos. Las novedades se piden según llegan y cada página se vuelve a comprobar al cabo de una semana para recoger textos corregidos o borrados. **Actualizar índice** vuelve a comprobar todas las páginas, incluidas las recientes. Una escena que falla no se reintenta sola hasta pasada una hora. Se puede desactivar en Ajustes → Aspecto y navegación → Partida.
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

La aplicación empaquetada consulta [las versiones publicadas en este repositorio](https://github.com/RicardoHS/umbria-desktop/releases) a los 30 segundos y cada seis horas. En Ajustes se puede elegir descarga automática, aviso previo o comprobación manual. Tras descargar, la instalación se realiza al salir por completo o al pulsar el botón de reinicio. Si cerrar solo oculta la ventana, se puede salir desde la bandeja.

La 0.2.1 consulta todavía [umbria-desktop-releases](https://github.com/RicardoHS/umbria-desktop-releases/releases), donde se publicó. La 0.2.2 está también allí para que se actualice sola; las siguientes solo se publican en este repositorio. La versión de desarrollo no comprueba actualizaciones.

### Preparar una versión

Las versiones se agrupan: no se sube una etiqueta por cada cambio, porque cada una compila para los tres sistemas.

1. Cambiar la versión de `package.json` y probarla con una compilación local (`npm run dist`).
2. Con el visto bueno, subir una etiqueta `vX.Y.Z` que coincida. El flujo valida tipos, pruebas y paquetes, y comprueba nombres, tamaños y sumas SHA-512 frente a los manifiestos `latest*.yml`.
3. El flujo deja un **borrador** en este repositorio con su propio permiso, sin secretos. Nadie se actualiza hasta que se revisa y se publica.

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
