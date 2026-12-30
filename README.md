# Umbría Desktop

Cliente de escritorio para [Comunidad Umbría](https://www.comunidadumbria.com), para Windows, macOS y Linux.

- Escenas en pestañas, con la portada de cada partida, y vista partida en dos.
- Mensajes con retratos grandes y las caras de quienes los han leído. Los anteriores se cargan solos al subir, y un minimapa enseña la escena entera.
- Inicio de partida con últimas intervenciones, estadísticas, borradores y escenas abiertas o cerradas.
- Indexación automática al entrar y búsqueda local que admite erratas. Entre comillas se buscan frases exactas.
- «Te toca»: qué escenas esperan tu respuesta, con recordatorio.
- Enciclopedia con PJ, PNJ y sugerencias de lugares, objetos, pistas, grupos y términos de la partida. Se abre desde el panel derecho y los mensajes.
- Historial y marcadores personales en el inicio de la partida. El menú de cada escena permite fijarla o añadirla a favoritas.
- Filtros de búsqueda guardados. Al elegir una partida, puedes buscar también en la web para encontrar contenido que aún no hayas descargado.
- F5 o Ctrl+R (⌘R en Mac) para recargar. Ctrl+Mayús+T (⌘⇧T en Mac) recupera la pestaña en su posición.
- Panel de dirección: quién lleva días sin escribir y qué tiradas parecen pendientes.
- Envíos programados y mensajes escritos sin conexión, que salen al volver.
- Exportación de partidas y aventuras de Autorol a EPUB o PDF.
- Adjuntos en mensajes privados, copias de anexos y música compartida en los mensajes.
- Tableros con cartas por turno y música dirigida desde la partida. Cada jugador controla el volumen en su equipo.
- Fondos de ficha y vista previa de los datos que cambiarían al pasar un personaje a una versión nueva del modelo.
- Notas y borradores cifrados, también entre tus equipos.

Las opciones de lectura, la enciclopedia automática y los atajos se configuran en **Ajustes → Aspecto y navegación**.

## Novedades de la 0.2.5

- **Escenas.** El editor avisa de quién ha empezado a escribir. Si alguien publica mientras redactas, puedes elegir dónde colocar tu mensaje. Dirección puede [preparar una cadena de mensajes ocultos](docs/evaluacion.md#cadenas-de-mensajes-y-orden-de-publicación), añadir más, publicarlos juntos o descartarlos.
- **Combates.** Puedes consultar el turno guardado en un mensaje tal como estaba al enviarlo.
- **Tiradas.** Puedes pasar a un mensaje las tiradas hechas en el tablero con su resultado original.
- **Anexos.** Puedes crear listas de equipo para copiarlas a las fichas y reunir en una carpeta a los personajes de un grupo.
- **Tableros.** En **Añadir figuras → De los anexos**, elige una carpeta para colocar sus personajes de una vez.
- **Foro.** Puedes reaccionar a un mensaje y consultar la lista de participantes por reacción con **Ver quién**. El envío solo se ha comprobado en pruebas automáticas.
- **Inicio.** Puedes ocultar escenas de **Te toca escribir** y recuperarlas en **Escenas ocultas**, al final de Inicio.
- **Retratos.** Se amplían al pasar el puntero. Puedes desactivarlo en **Ajustes → Aspecto y navegación → Mensajes**.

## Novedades de la 0.2.4

Un candado delante del título identifica las [escenas cerradas](docs/evaluacion.md#escenas-cerradas). Puedes reconocerlas desde las pestañas, las listas y el buscador sin abrirlas.

## Novedades de la 0.2.3

En una [escena abierta](docs/evaluacion.md#buscar-y-navegar-en-una-escena), **Ctrl+F** (⌘F en Mac) busca en los mensajes guardados. Puedes cambiarlo en **Atajos**. El mensaje que lees mantiene su posición mientras cargan imágenes y mensajes anteriores. La barra flotante de escritura se aparta al subir y vuelve al bajar. Pasa el puntero por el número de un mensaje en la escena para ver su posición en la partida.

En el [editor de mensajes](docs/evaluacion.md#editor-de-mensajes), tienes el formato sobre el texto y las herramientas de partida debajo. **Las notas se envían con el mensaje aunque cierres su panel.** El punto junto a **Notas** indica que hay contenido. Para apuntes personales, usa las notas privadas del panel derecho.

En **Dados** del editor o en **Tiradas** del tablero, pulsa [**Guardar tirada**](docs/evaluacion.md#tiradas-guardadas) para ponerle nombre y usarla en una partida o en todas. **Pulsa el nombre para prepararla o el icono del dado para tirar al instante.** Desde **···** puedes cambiarle el nombre o borrarla. Las tiradas guardadas se quedan en este equipo y no se sincronizan. Las ocultas aparecen desactivadas en los tableros.

Abre la [enciclopedia](docs/evaluacion.md#consultar-la-enciclopedia) junto a la escena o en una pestaña. Cada personaje tiene listas separadas de lo que ha escrito y de los mensajes donde lo mencionan. Puedes filtrarlas y marcar mensajes con una estrella. Para ampliar la ficha de personaje, pulsa **Ver la ficha en grande**.

Al apuntar algo en la enciclopedia, elige cómo [asociarlo con otras entradas](docs/evaluacion.md#asociar-entradas). **Relacionada** crea un enlace en ambos sentidos. **Sinónimo** reúne los nombres, las notas y los mensajes enlazados en la entrada que elijas. Las asociaciones se guardan en el equipo y se sincronizan si tienes activada esa opción.

## Descargar

**[Última versión para Windows, macOS y Linux](https://github.com/RicardoHS/umbria-desktop/releases/latest)**

| Sistema | Archivo |
|---|---|
| Windows | `.exe` |
| Mac con Apple Silicon (M1 o posterior) | `.dmg` arm64 |
| Mac con Intel | `.dmg` x64 |
| Linux | `.AppImage` o `.deb` |

Windows y macOS avisan al abrirla por primera vez, porque no va firmada con un certificado de pago.

## Compilarlo

    npm ci --ignore-scripts
    npm run build && npm start    # abrir la aplicación
    npm run dev                   # desarrollo con recarga
    npm test && npm run check     # pruebas y tipos
    npm run dist                  # instalador del sistema en el que se ejecuta

El flujo de GitHub Actions genera instaladores para Windows, Linux y macOS Intel y Apple Silicon. La firma de Apple y la instalación automática en Mac dependen de la configuración de la compilación. [Cómo publicar una versión](docs/evaluacion.md#actualizaciones).

## Más

Los nuevos iconos del editor son de [Lucide](https://lucide.dev/license) (ISC). Los derivados de Feather se distribuyen bajo la licencia MIT. La aplicación incluye [ambos avisos](src/ui/public/licenses/lucide.txt).

- [Cómo está hecho](docs/evaluacion.md)
- [Qué se ha probado y qué queda pendiente](docs/evaluacion.md#pruebas-de-la-022)
- [Resumen para los dueños de la web](docs/para-los-duenos.md)
- [Llamadas de la API](docs/api-endpoints.md)
