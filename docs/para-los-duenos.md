# Umbría Desktop, para el equipo de Comunidad Umbría

Un cliente de escritorio que usa vuestra API interna con la sesión de cada usuario. No tiene servidor propio.

## Qué aporta
- Escenas en pestañas, con las fichas a la vista mientras se escribe.
- Búsqueda instantánea en lo ya descargado, sin cargar vuestro servidor.
- Borradores que no se pierden, con historial.
- Avisa de las escenas que esperan respuesta, y al director de quién lleva días sin escribir.
- Exporta partidas a EPUB y PDF desde la copia local.
- Línea temporal con capítulos y fechas de la ficción, que pone el director y ven todos sus jugadores.

## Qué hace en vuestro servidor
- Usa vuestro socket para enterarse de lo nuevo. Con él abierto consulta novedades cada 5 min, o cada 15 en segundo plano.
- Nunca hace más de 5 peticiones de datos a la vez, y solo una de ellas automática. Si vais lentos o respondéis 429 o 5xx, lo automático se para.
- Un recorrido por 28 pantallas distintas hizo 28 peticiones de datos.
- Guarda un comentario HTML en la descripción de las escenas que el director edita. Formato en [evaluacion.md](evaluacion.md).
- Al abrir una partida descarga sus escenas en segundo plano, para poder buscar en ellas. Va de una en una, con al menos un segundo entre peticiones, y se detiene si vais lentos. Después solo vuelve a las que tienen novedades, y a las demás una vez por semana. Se puede apagar en Ajustes.

## Qué nos ayudaría
1. Un campo de metadatos por escena, para no usar la descripción.
2. Una forma de leer mensajes sin marcarlos como leídos.
3. Un «cambios desde la fecha X» por partida: reduciría mucho las peticiones.
4. `ETag` o `Last-Modified` en la API: evitaría enviar lo que no ha cambiado.
5. Un aviso cuando vaya a cambiar la API.

## Fallos que hemos visto
- `set-movimiento` pone a cero el giro de la figura. Obliga a hacer una segunda petición.
- `nuevo-tablero` no hace caso de `grid_snap` ni de la escena.
- Crear enlaces en bloque desde texto en el editor de Autorol responde 500.
- El avatar por defecto da 404: la API devuelve `/static/user/static/umbria/imgs/goblin_novato.png` y la imagen está en `/static/umbria/imgs/goblin_novato.png`.
- `buscar-partida` tardó 61 s en una partida.

## Llevarlo a la web
La interfaz es Vue 3 y el núcleo no depende de Electron. Harían falta dos piezas: un transporte con `fetch` en vuestro dominio y un almacén local en el navegador.
