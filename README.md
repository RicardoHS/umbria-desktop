# Umbría Desktop

Cliente de escritorio para [Comunidad Umbría](https://www.comunidadumbria.com), para Windows, macOS y Linux.

- Escenas en pestañas, con la portada de cada partida, y vista partida en dos.
- Mensajes con retratos grandes y las caras de quienes los han leído. Los anteriores se cargan solos al subir, y un minimapa enseña la escena entera.
- Buscador siempre a la vista, con vista previa, sobre lo descargado en el equipo.
- «Te toca»: qué escenas esperan tu respuesta, con recordatorio.
- Enciclopedia de cada partida, enlazada desde los mensajes.
- Panel de dirección: quién lleva días sin escribir y qué tiradas parecen pendientes.
- Envíos programados y mensajes escritos sin conexión, que salen al volver.
- Exportar una partida a EPUB o PDF.
- Notas y borradores cifrados, también entre tus equipos.

## Compilarlo

    npm ci
    npm run build && npm start    # abrir la aplicación
    npm run dev                   # desarrollo con recarga
    npm test && npm run check     # pruebas y tipos
    npm run dist                  # instalador del sistema en el que se ejecuta

El flujo `.github/workflows/build.yml` genera los instaladores de los tres sistemas. No van firmados: Windows y macOS avisan al abrirlos por primera vez. [Cómo publicar una versión](docs/evaluacion.md#actualizaciones).

## Más

- [Cómo está hecho](docs/evaluacion.md)
- [Resumen para los dueños de la web](docs/para-los-duenos.md)
- [Llamadas de la API](docs/api-endpoints.md)
