# Apéndice: endpoints de comunidadumbria.com

Extraído el 28/12/2026 del bundle `app.0c67a22a8b.js` (y constantes de `j.411ae7634e.js`) con un parser de JavaScript.

- `GET*`: método deducido, sin confirmar.
- `NAV`: el navegador abre esa URL; no es una llamada de datos.
- **Aviso:** varios `GET` modifican datos (`set-marcador`, `borrar-escena`, `set-participante`, `tableros/quitar`, `modelo-ficha/*-borrar`...). No precargar ni reintentar a ciegas.
- Los campos son los `FormData` detectados cerca de la llamada; que falten no significa que no los haya.

## Partidas, escenas y mensajes (57)

| Método | Ruta | Componente web | Campos |
|---|---|---|---|
| GET | `/partidas/api/borrar-grupo/{selected_group}` | CintaPjs |  |
| POST | `/partidas/api/borrar-personaje/{t}/{a}` |  |  |
| GET | `/partidas/api/buscar-partida/{partida}/?q={trim}` | BuscadorPartida |  |
| POST | `/partidas/api/combates/borrar/{partida_id}` | combates-listado |  |
| GET | `/partidas/api/combates/listado/{partida_id}?escena_id={escena_id}` | combates-listado |  |
| GET | `/partidas/api/combates/nuevo/{partida_id}` | combates-listado |  |
| POST | `/partidas/api/combates/nuevo/{partida_id}` | combates-listado |  |
| POST | `/partidas/api/combates/set-activo/{partida_id}` | combates-listado |  |
| GET | `/partidas/api/editar-mensaje/` |  |  |
| GET | `/partidas/api/escena/:escena_id/destinatarios` | SeleccionDestinatarios |  |
| GET | `/partidas/api/escena/:escena_id/mensajes` | Escena |  |
| POST | `/partidas/api/escena/:escena_id/mensajes/destinatarios` | Escena |  |
| POST | `/partidas/api/escena/:escena_id/mensajes/transferir` | Escena |  |
| GET | `/partidas/api/escena/get-permisos/{scene}` | SceneForm |  |
| POST | `/partidas/api/escena/set-permisos` | SceneForm |  |
| GET | `/partidas/api/escenas-enlace/{partidaId}` | EnlaceEscena |  |
| GET* | `/partidas/api/escenas-silenciadas` |  |  |
| GET | `/partidas/api/get-buscador-directores?{new URLSearchParams({e}).toString(}` | buscador-partidas |  |
| GET | `/partidas/api/get-buscador?{toString}` | buscador-partidas |  |
| GET | `/partidas/api/get-escenas/{partida}` | ExportLog, SceneForm, SceneSwitcher |  |
| GET | `/partidas/api/get-grupo/{group}` | GroupPjsFrom |  |
| GET | `/partidas/api/get-grupos/{t}` | CintaPjs |  |
| GET | `/partidas/api/get-historial?pagina={pagina}&tipo={tipo}&limite={limite}` | listado-historial-partidas |  |
| GET | `/partidas/api/get-novedades` |  |  |
| GET | `/partidas/api/get-novedades?panel=1` |  |  |
| GET | `/partidas/api/get-participacion-partida/{a}` |  |  |
| GET | `/partidas/api/get-pjs-cinta/{t}` | CintaPjs |  |
| GET | `/partidas/api/get-pjs/jugadores/{partida}` | SceneForm |  |
| GET | `/partidas/api/get-pjs/{partida}` | Chat |  |
| GET | `/partidas/api/get-ritmo-partidas?periodo={a}` |  |  |
| GET | `/partidas/api/get-ultimos-movimientos` |  |  |
| POST | `/partidas/api/mensaje` | MessageEditor |  |
| GET* | `/partidas/api/mentions/` |  |  |
| GET | `/partidas/api/nuevo-mensaje/` |  |  |
| GET | `/partidas/api/personaje-jugadores/{partidaId}/{id}` | FichaPersonajeVer |  |
| GET | `/partidas/api/personaje-jugadores/{partida_id}/{void}` | CharacterForm |  |
| GET | `/partidas/api/refresh-escenas/{partida}` | Partida |  |
| GET | `/partidas/api/refresh-sheet-assign/{partida}` | Configuracion |  |
| POST | `/partidas/api/set-grupo/{partida_id}/{group_id}` | GroupPjsFrom |  |
| GET | `/partidas/api/tiradas-mensaje/{mensajeId}` | RollsEditorPanel |  |
| GET* | `/partidas/autorol/cargar-anexos/` |  |  |
| GET* | `/partidas/autorol/listado-anexos/` |  |  |
| GET | `/partidas/borrar-escena/{delete}` | Partida |  |
| POST | `/partidas/borrar-mensaje/{message}` | MessageEditor |  |
| POST | `/partidas/borrar-mensaje/{t}` | Escena |  |
| NAV | `/partidas/buscar-texto` |  |  |
| POST | `/partidas/configurar-partida/{partidaId}/fichas/{t}/{a}` | PartidaFichasConfiguracion |  |
| POST | `/partidas/configurar-partida/{partidaId}/participantes` | PartidaParticipantesConfiguracion |  |
| GET | `/partidas/configurar-personajes/{partida_id}` |  |  |
| POST | `/partidas/nuevo-personaje` | CharacterForm |  |
| GET* | `/partidas/responder-peticion/{a}` | MensajeriaPeticionPartida |  |
| GET | `/partidas/set-marcador/{t}` | Escena |  |
| GET | `/partidas/set-participante/{partida}/{id}/{tipo}/{estado_seleccionado}` | ParticipanteForm |  |
| GET | `/partidas/tableros/cargar/{partida_id}/{tablero}` | Tableros |  |
| GET | `/partidas/tableros/gestionar/{partida_id}` | Tableros |  |
| GET | `/partidas/tableros/quitar/{partida_id}/{tablero}` | Tableros |  |
| GET | `/partidas/tableros/refrescar/{partida_id}` | Tableros |  |

## Fichas de personaje y modelos (25)

| Método | Ruta | Componente web | Campos |
|---|---|---|---|
| GET | `(/api/fichas/modelo/lectura/personaje/{personajeId}\|/api/fichas/modelo/get/{modeloId})` | FichaPersonaje |  |
| GET | `(/partidas/configurar-partida/{partidaId}/fichas/{t}/ver\|/api/fichas/modelo/listado/ver/{t})` | PartidaFichasConfiguracion |  |
| POST | `/api/fichas/campo/set-valor` | FichaCampo |  |
| POST | `/api/fichas/lista/borrar-item` | FichaPersonajeGrupo.vue |  |
| POST | `/api/fichas/lista/borrar-items` | FichaPersonajeGrupo.vue |  |
| GET | `/api/fichas/lista/destinos/{id}/{id}(?partida={partidaId}\|)` | FichaPersonajeGrupo.vue |  |
| GET | `/api/fichas/lista/get-lista/{id}/{id}` | FichaPersonajeGrupo.vue |  |
| POST | `/api/fichas/lista/importar-items` | FichaPersonajeGrupo.vue |  |
| GET | `/api/fichas/lista/nuevo-item/{id}/{id}` | FichaPersonajeGrupo.vue |  |
| POST | `/api/fichas/lista/orden-vista` | FichaPersonajeGrupo.vue |  |
| POST | `/api/fichas/lista/ordenar-items` | FichaPersonajeGrupo.vue |  |
| POST | `/api/fichas/lista/set-item` | FichaPersonajeGrupo.vue |  |
| POST | `/api/fichas/lista/trasladar-items` | FichaPersonajeGrupo.vue |  |
| POST | `/api/fichas/modelo/borrar` | FichasListado |  |
| GET | `/api/fichas/modelo/get/({arguments}\|{id})` | FichaModelo |  |
| POST | `/api/fichas/modelo/importar` | FichaImportar |  |
| GET | `/api/fichas/modelo/importar/titulo-disponible?titulo={trim}&reglamento_id={id}` | FichaImportar |  |
| GET | `/api/fichas/modelo/listado/ver/{id}` | FichasListado |  |
| GET* | `/api/fichas/modelo/migracion/previo/{modeloId}/{id}` | MigracionModelo |  |
| POST | `/api/fichas/modelo/migracion/{t}` | MigracionModelo |  |
| POST | `/api/fichas/modelo/probar/{id}` | FichasListado |  |
| GET | `/api/fichas/modelo/relaciones/{id}` | FichaModelo |  |
| POST | `/api/fichas/modelo/save` | FichaModelo |  |
| GET | `/api/fichas/modelo/valores-campos/{id}?ids={i.map(function(t){id}).join(","}` | FichaModelo |  |
| POST | `/api/fichas/personaje/actualizar-ficha/{id}` | ActualizarFicha |  |

## Personajes y biblioteca (23)

| Método | Ruta | Componente web | Campos |
|---|---|---|---|
| NAV | `/personajes/api/acciones-partida/{partidaId}/{id}?accion=exportar_json` | FichaPersonajeVer |  |
| NAV | `/personajes/api/acciones-partida/{partida_id}/{id}?accion=exportar_json` | CintaPjs |  |
| GET | `/personajes/api/personaje/0?modelo_id={id}` | FichaModelo |  |
| GET | `/personajes/api/personaje/{personajeId}` | FichaPersonaje |  |
| POST | `/personajes/avatar/{id}` | AvatarForm |  |
| POST | `/personajes/biblioteca/api/copiar` | ImportPjsDialog |  |
| GET | `/personajes/biblioteca/api/listado?reglamento={reglamentoId}&pagina={t}(&q={trim}\|)` | ImportPjsDialog |  |
| GET | `/personajes/duplicar/{id}` | FichaModelo, FichasListado |  |
| GET | `/personajes/modelo-ficha/campo-borrar/{data}` |  |  |
| GET | `/personajes/modelo-ficha/campo-duplicar/{data}` |  |  |
| GET | `/personajes/modelo-ficha/campo-editar/{data}` |  |  |
| GET | `/personajes/modelo-ficha/campo-mover/{direccion}/{data}` |  |  |
| GET | `/personajes/modelo-ficha/campo-nuevo/{grupo}` |  |  |
| GET | `/personajes/modelo-ficha/grupo-borrar/{data}` |  |  |
| GET | `/personajes/modelo-ficha/grupo-editar/{id}` |  |  |
| GET | `/personajes/modelo-ficha/grupo-mover/{direccion}/{data}` |  |  |
| GET | `/personajes/modelo-ficha/grupo-nuevo/{id}` |  |  |
| GET | `/personajes/modelo-ficha/pagina-borrar/{data}` |  |  |
| GET | `/personajes/modelo-ficha/pagina-editar/{data}` |  |  |
| GET | `/personajes/modelo-ficha/pagina-mover/{direccion}/{data}` |  |  |
| GET | `/personajes/modelo-ficha/pagina-nueva/{id}` |  |  |
| GET | `/personajes/tiradas-personaje/{t}` | Dados |  |
| GET | `/personajes/{t}` | CharacterProxy |  |

## Combates (21)

| Método | Ruta | Componente web | Campos |
|---|---|---|---|
| POST | `/combates/add-combatientes/{combateId}` | VentanaAnadirCombate |  |
| POST | `/combates/add-turno/{id}` |  |  |
| POST | `/combates/copiar-combatiente/{combateId}` | CombateFila |  |
| POST | `/combates/del-grupo/{combate_id}` |  |  |
| POST | `/combates/del-turno/{id}` |  |  |
| POST | `/combates/eliminar-participante/{id}` |  |  |
| GET | `/combates/get-combate/{id}?ligero=1&turno={turnoNumero}` |  |  |
| GET | `/combates/get-combatientes/{combateId}?biblioteca={?}&turno={turnoNumero}` | VentanaAnadirCombate |  |
| GET | `/combates/get-objetivos/{combate_id}` | TableroNatilla |  |
| POST | `/combates/guardar-grupos/{combateId}` | VentanaGruposCombate |  |
| POST | `/combates/quitar-estado` | CombateFila |  |
| POST | `/combates/renombrar-accion/{combateId}` | CombateFila |  |
| POST | `/combates/set-accion-finalizada/{id}` |  |  |
| POST | `/combates/set-accion-visible/{combateId}` | CombateFila |  |
| POST | `/combates/set-accion-visible/{combate_id}` |  |  |
| POST | `/combates/set-acciones/{combate_id}` |  |  |
| POST | `/combates/set-estado` | SelectorEstado |  |
| POST | `/combates/set-grupo/{combate_id}` |  |  |
| POST | `/combates/set-iniciativa/{id}` |  |  |
| POST | `/combates/set-vida/{id}` |  |  |
| POST | `/combates/tirar-iniciativas/{id}` |  |  |

## Objetivos de tirada (2)

| Método | Ruta | Componente web | Campos |
|---|---|---|---|
| GET | `/objetivos/get-objetivos-combate/{partida_id}/{combate_id}/{t}{contextoObjetivos}` | Dados |  |
| GET | `/objetivos/get-objetivos-combate/{partida_id}/{combate_id}/{t}{contextoObjetivos}&solo_personajes=1(&origen_campo={campo}\|)` | Dados |  |

## Tableros (VTT) (34)

| Método | Ruta | Componente web | Campos |
|---|---|---|---|
| GET | `(/tableros3/get-tableros-usuario/{usuarioId}\|/tableros3/get-tableros-partida/{partida_id})` |  |  |
| GET | `(/tableros3/personajes/{tablero_id}\|/partidas/api/get-pjs/{partida_id}?minimo=1(&escena_id={escena_id}\|))` | Dados |  |
| POST | `/tableros3/` |  |  |
| POST | `/tableros3/add-figura` | TableroNatilla | biblioteca, cantidad, personaje_id, posX, posY, tableroId, turno_id, vida |
| POST | `/tableros3/add-instancia-marcador` |  |  |
| POST | `/tableros3/bloqueo-dibujo` | TableroNatilla |  |
| POST | `/tableros3/borrar` |  |  |
| POST | `/tableros3/borrar-instancia-marcador` |  |  |
| POST | `/tableros3/borrar-marcador` |  |  |
| POST | `/tableros3/borrar-tablero` | TableroNatilla |  |
| POST | `/tableros3/borrar-trazo` | TableroNatilla |  |
| POST | `/tableros3/cargar-plantillas` |  |  |
| GET | `/tableros3/fondos?(tablero_id={id}\|partida_id={partida_id})` |  |  |
| GET | `/tableros3/get-capa-niebla/{tablero_id}/({turnoNumero}\|{t})` | TableroNatilla |  |
| GET | `/tableros3/get-figuras/{tablero_id}/({turnoNumero}\|{t})` | TableroNatilla |  |
| GET | `/tableros3/get-marcadores/{tablero_id}` | TableroNatilla |  |
| GET | `/tableros3/get-tablero/{tablero_id}` | TableroNatilla |  |
| GET | `/tableros3/get-trazos/{tablero_id}/({turnoNumero}\|{t})` | TableroNatilla |  |
| NAV | `/tableros3/mostrar/{id}` | MensajeTablero |  |
| NAV | `/tableros3/mostrar/{t}` | TableroNatilla |  |
| GET | `/tableros3/plantillas?tablero_id={tableroId}` |  |  |
| POST | `/tableros3/resize` |  |  |
| POST | `/tableros3/rotar` |  |  |
| POST | `/tableros3/set-instancia-marcador` |  |  |
| POST | `/tableros3/set-marcador` |  |  |
| POST | `/tableros3/set-movimiento` | TableroNatilla |  |
| POST | `/tableros3/set-tablero-activo` |  |  |
| POST | `/tableros3/set-tablero-visible` |  |  |
| GET | `/tableros3/tableros-mensaje?escena_id={escena}` | MessageEditor |  |
| GET | `/tableros3/tirada/{id}` | VentanaTiradas |  |
| GET* | `/tableros3/tiradas-pendientes` | MessageEditor |  |
| GET | `/tableros3/tiradas-pendientes?escena_id={escena}(&rechazadas=1\|)` | MessageEditor |  |
| POST | `/tableros3/tiradas-trasladar` | MessageEditor |  |
| POST | `/tableros3/{t}` | TableroNatilla |  |

## Tableros (antiguo) (1)

| Método | Ruta | Componente web | Campos |
|---|---|---|---|
| GET | `/tableros/administrar/borrar/{borrar}` | UserPanel |  |

## Música (4)

| Método | Ruta | Componente web | Campos |
|---|---|---|---|
| GET | `/musica/api/partida/{partidaId}/biblioteca` | InvocadorPista |  |
| GET | `/musica/api/pista/{a}` | EscenaMensaje |  |
| POST | `/musica/api/tablero/{tablero_id}/control` | TableroNatilla |  |
| GET | `/musica/api/tablero/{tablero_id}/estado` | TableroNatilla |  |

## Dados (2)

| Método | Ruta | Componente web | Campos |
|---|---|---|---|
| POST | `(/dados/tirar/previsualizacion\|(/partidas/tirada-tablero\|/partidas/tirada-mensaje))` | Dados |  |
| POST | `/dados/tirar/previsualizacion` | PruebaTirada | tiradas |

## Barajas (2)

| Método | Ruta | Componente web | Campos |
|---|---|---|---|
| GET | `/mazos/api/{t}` |  |  |
| POST | `/mazos/api/{t}` |  |  |

## Anexos (2)

| Método | Ruta | Componente web | Campos |
|---|---|---|---|
| POST | `/info/(carpeta/\|item/){id}` | anexo-preview |  |
| GET* | `/info/carpeta/{id}?vista=personajes` | anexo-preview |  |

## Ficheros (4)

| Método | Ruta | Componente web | Campos |
|---|---|---|---|
| POST | `/ficheros/api/gestor` | Ficheros |  |
| GET | `/ficheros/api/gestor?{toString}` | DialogoPista |  |
| GET* | `/ficheros/api/gestor?{toString}` | Ficheros |  |
| POST | `/ficheros/subir-imagen` | DialogoPista | imagen |

## Encuestas (2)

| Método | Ruta | Componente web | Campos |
|---|---|---|---|
| GET | `/encuestas/{id}` | Encuesta |  |
| POST | `/encuestas/{id}` | Encuesta |  |

## Foro (18)

| Método | Ruta | Componente web | Campos |
|---|---|---|---|
| GET | `/foro/api/actividad?{join}` | ForoAutonomo |  |
| GET | `/foro/api/categorias` | ForoAutonomo |  |
| POST | `/foro/api/leidos` | ForoAutonomo |  |
| POST | `/foro/api/mensajes/{id}/reaccion` | ForoAutonomo |  |
| GET | `/foro/api/mensajes/{id}/reacciones` | ForoReacciones |  |
| POST | `/foro/api/mensajes/{id}/retirar` | ForoAutonomo |  |
| GET | `/foro/api/mensajes/{i}` | ForoAutonomo |  |
| GET | `/foro/api/novedades` | ForoAutonomo |  |
| GET | `/foro/api/tema/{id}?pagina={pagina}` | ForoAutonomo |  |
| GET | `/foro/api/tema/{t}(?pagina={a}\|?entrada=1)` | ForoAutonomo |  |
| POST | `/foro/api/temas/{id}/cerrar` | ForoAutonomo |  |
| POST | `/foro/api/temas/{id}/eliminar` | ForoAutonomo |  |
| POST | `/foro/api/temas/{id}/fijar` | ForoAutonomo |  |
| POST | `/foro/api/temas/{id}/lectura` | ForoAutonomo |  |
| POST | `/foro/api/temas/{id}/mover` | ForoAutonomo |  |
| POST | `/foro/api/temas/{id}/seguimiento` | ForoAutonomo |  |
| POST | `/foro/api/temas/{id}/titulo` | ForoAutonomo |  |
| NAV | `/foro/{consulta}` | ForoAutonomo |  |

## Muro / red social (7)

| Método | Ruta | Componente web | Campos |
|---|---|---|---|
| GET* | `/red-social/api/publicacion/borrar/{thread}` | Foro |  |
| GET | `/red-social/api/publicacion/{t}` | PublicacionForm |  |
| GET* | `/red-social/borrar-respuesta/{response}` | Foro |  |
| GET* | `/red-social/cerrar-publicacion/{thread}` | Foro |  |
| GET | `/red-social/formulario-respuesta/{publicacion}/{response}` | Foro |  |
| GET | `/red-social/pagina/{id}/{t}` | Foro |  |
| POST | `/red-social/publicar` | PublicacionForm |  |

## Mensajes privados (4)

| Método | Ruta | Componente web | Campos |
|---|---|---|---|
| GET | `/conversaciones/api/{conversacion_id}` | IncidenciasCompactas |  |
| GET | `/conversaciones/api/{id}` | Conversacion |  |
| POST | `/conversaciones/api/{id}` | Conversacion |  |
| POST | `/conversaciones/api/{t}` |  |  |

## Incidencias (4)

| Método | Ruta | Componente web | Campos |
|---|---|---|---|
| GET | `/incidencias/api/pendientes` |  |  |
| DELETE | `/incidencias/api/{r}/read` | IncidenciasCompactas |  |
| POST | `/incidencias/api/{t}` |  |  |
| GET | `/incidencias/api/{t}?{toString}` |  |  |

## Usuarios y perfil (13)

| Método | Ruta | Componente web | Campos |
|---|---|---|---|
| POST | `/usuarios/alta-validar` |  |  |
| GET* | `/usuarios/api/elementos` | EleccionPerfil |  |
| GET* | `/usuarios/api/elementos?{new URLSearchParams({this}` | EleccionPerfil |  |
| GET | `/usuarios/api/notas` | PerfilPublicoEdicion |  |
| GET | `/usuarios/api/notificaciones` | UserNotifications |  |
| POST | `/usuarios/api/notificaciones/{participante}` | UserNotifications |  |
| GET* | `/usuarios/api/opiniones/{editando}` | OpinionesPerfil |  |
| GET* | `/usuarios/api/opiniones/{id}` | OpinionesPerfil, OpinionesRecibidas |  |
| GET* | `/usuarios/api/opiniones?pagina={t}` | OpinionesRecibidas |  |
| GET | `/usuarios/buscar-usuarios/{a}` | BuscadorUsuario |  |
| GET | `/usuarios/buscar-usuarios/{t}` | ParticipanteForm, UsuarioAutocomplete |  |
| GET | `/usuarios/existe?usuario={user}&email={email}` |  |  |
| POST | `/usuarios/login` | UsuarioLogin |  |

## Cuenta y preferencias (11)

| Método | Ruta | Componente web | Campos |
|---|---|---|---|
| GET | `/cuenta/fondo-web` | UserPreferences |  |
| POST | `/cuenta/fondo-web` | UserPreferences |  |
| GET | `/cuenta/get-config` | UserNotifications, UserPreferences |  |
| GET* | `/cuenta/get-config` | FichaPersonajeVer |  |
| GET | `/cuenta/get-config?campos=disable_3d_dice_rolls` |  |  |
| GET | `/cuenta/get-config?campos=disable_character_backgrounds` | FichaPersonajeVer |  |
| GET | `/cuenta/get-config?campos=panel_novedades_parada_dias` | listado-novedades-partidas |  |
| GET | `/cuenta/get-config?campos={a}` | CintaPjs, Partida |  |
| GET | `/cuenta/get-config?campos={r}` |  |  |
| POST | `/cuenta/set-config` | AutorolEditor, CintaPjs, Partida |  |
| POST | `/cuenta/set-config-if-missing` | Partida |  |

## Chat (2)

| Método | Ruta | Componente web | Campos |
|---|---|---|---|
| POST | `/chats/api/grabar-log` | ExportLog |  |
| GET | `/chats/api/usuario/{partida}` | Chat |  |

## Autorol (ficción interactiva) (68)

| Método | Ruta | Componente web | Campos |
|---|---|---|---|
| POST | `(/autorol/api/etiquetas/save\|/autorol/api/etiquetas/nueva)` | AutorolEtiquetas |  |
| GET | `/autorol/api/api/escena/escena-partida/{historiaId}` | AutorolEditorEscenas |  |
| GET | `/autorol/api/api/escena/listado/{historiaId}` | AutorolEditorEscenas, AutorolEscenasVentana |  |
| GET | `/autorol/api/api/escena/listado/{historiaId}?soloIds=1` | AutorolEditorEscenas, AutorolEscenasVentana |  |
| POST | `/autorol/api/control/borrar` | AutorolEditorControles |  |
| POST | `/autorol/api/control/save` | AutorolEditorControles |  |
| POST | `/autorol/api/enlace/borrar` | AutorolEsquema, AutorolFichaEnlace |  |
| POST | `/autorol/api/enlace/cambiar-destino` | AutorolEsquema | destinoId, enlaceId |
| POST | `/autorol/api/enlace/editar-texto` | AutorolEsquema |  |
| POST | `/autorol/api/enlace/mover` |  |  |
| POST | `/autorol/api/enlace/save` | AutorolFichaEnlace |  |
| GET | `/autorol/api/enlace/seguir/{t}/{a}` |  |  |
| POST | `/autorol/api/escena/add-enlace` | AutorolEsquema |  |
| POST | `/autorol/api/escena/borrar` | AutorolEditorEscenas, AutorolEsquema |  |
| POST | `/autorol/api/escena/duplicar` | AutorolEditorEscenas, AutorolEscenasVentana |  |
| GET | `/autorol/api/escena/grafica-data/{historiaId}` | AutorolEsquema |  |
| GET | `/autorol/api/escena/load/{escenaId}` |  |  |
| GET | `/autorol/api/escena/previsualizar/{t}(\|?frases=({arguments}\|5))` |  |  |
| POST | `/autorol/api/escena/remove-etiquetas` | AutorolEditorEscenas, AutorolEscenasVentana |  |
| POST | `/autorol/api/escena/save` |  |  |
| POST | `/autorol/api/escena/set-escenario` | AutorolEditorEscenas, AutorolEscenasVentana |  |
| POST | `/autorol/api/escena/set-estado` | AutorolEditorEscenas, AutorolEscenasVentana |  |
| POST | `/autorol/api/escena/set-etiquetas` | AutorolEditorEscenas, AutorolEscenasVentana |  |
| POST | `/autorol/api/escenario/borrar` | AutorolEscenarios |  |
| GET | `/autorol/api/escenario/listado/{historiaId}` | AutorolEditorEscenas, AutorolEscenasVentana, AutorolEsquema |  |
| POST | `/autorol/api/escenario/mover` | AutorolEscenarios |  |
| POST | `/autorol/api/escenario/save/{historiaId}` | AutolEscenariosFicha |  |
| POST | `/autorol/api/etiquetas/borrar` | AutorolEtiquetas |  |
| NAV | `/autorol/api/exportar/{tipoExportacion}/{historiaId}` | AutorolExportar |  |
| POST | `/autorol/api/frame/borrar` | AutorolFrames |  |
| GET | `/autorol/api/frame/listado/{historiaId}?tamano={mostrar}` | AutorolFrames |  |
| POST | `/autorol/api/frame/nuevo` | AutorolFrames |  |
| POST | `/autorol/api/frame/save` | AutorolFrames |  |
| GET | `/autorol/api/get-escenas/{historia}` | AutorolControl |  |
| GET | `/autorol/api/get-modulos` | AutorolControl |  |
| POST | `/autorol/api/historia/borrar` |  |  |
| GET | `/autorol/api/historia/check-titulo?titulo={titulo}` |  |  |
| GET | `/autorol/api/historia/get-historia/{id}?tamano={tamano}` |  |  |
| GET | `/autorol/api/historia/get/{historiaId}` | AutorolEscenasVentana |  |
| GET | `/autorol/api/historia/get/{id}` | AutorolEditor |  |
| GET | `/autorol/api/historia/jugar/{id}/{escena}?tamano={tamano}` |  |  |
| POST | `/autorol/api/historia/nueva` |  |  |
| POST | `/autorol/api/historia/rpe` |  |  |
| POST | `/autorol/api/historia/save` | AutorolDatosBasicos |  |
| GET | `/autorol/api/historias?historiasPorPagina={historiasPorPagina}` |  |  |
| POST | `/autorol/api/item/borrar` | AutorolItemsTipo |  |
| GET | `/autorol/api/item/buscador/{historiaId}` |  |  |
| POST | `/autorol/api/item/grupo/borrar` | AutorolItemsTipo |  |
| POST | `/autorol/api/item/grupo/save` | AutorolItems, AutorolItemsTipo |  |
| GET | `/autorol/api/item/listado/{historiaId}` | AutorolItems |  |
| POST | `/autorol/api/item/save` | AutorolItemsTipo |  |
| GET | `/autorol/api/item/usos/{historiaId}/{itemId}?todos=1` | AutorolItemUsos |  |
| POST | `/autorol/api/marcador/actualizar` |  |  |
| POST | `/autorol/api/marcador/crear` |  |  |
| POST | `/autorol/api/marcador/eliminar` |  |  |
| POST | `/autorol/api/mover-enlaces-a-texto` |  |  |
| POST | `/autorol/api/mover-texto` |  |  |
| GET | `/autorol/api/partida/get-variables-test/{partidaId}` |  |  |
| POST | `/autorol/api/partida/set-variable-test/{partidaId}` |  |  |
| POST | `/autorol/api/texto/borrar` |  |  |
| POST | `/autorol/api/texto/crear` |  |  |
| POST | `/autorol/api/texto/escena` |  |  |
| NAV | `/autorol/editor/{id}` |  |  |
| NAV | `/autorol/escenas-ventana/{historiaId}` | AutorolEscenas |  |
| NAV | `/autorol/esquema-ventana/{historiaId}?escenaId={escena}` | AutorolEsquema |  |
| NAV | `/autorol/items-ventana/{historiaId}` | AutorolItems |  |
| NAV | `/autorol/jugar/{historiaId}?editar=1` |  |  |
| NAV | `/autorol/jugar/{id}` | AutorolEditor |  |

## Reglamentos (3)

| Método | Ruta | Componente web | Campos |
|---|---|---|---|
| GET | `/reglamentos/fichas/{reglamentoId}?page={t}` | reglamento-fichas |  |
| GET | `/reglamentos/get` | FichaDatosTecnicos, FichaImportar |  |
| GET | `/reglamentos/get?titulo={busquedaReglamento}` | FichaDatosTecnicos |  |

## Migración desde la web antigua (6)

| Método | Ruta | Componente web | Campos |
|---|---|---|---|
| POST | `/yogur/api/migraciones/aceptar/{id}` | migracion-partidas |  |
| POST | `/yogur/api/migraciones/borrar/{id}` | migracion-partidas |  |
| GET | `/yogur/api/migraciones/destino?pagina={t}&busqueda={busquedaDestino}` | migracion-partidas |  |
| GET | `/yogur/api/migraciones/origen?pagina={t}&busqueda={busquedaOrigen}` | migracion-partidas |  |
| POST | `/yogur/api/migraciones/reservar/{origen}/{id}` | migracion-partidas |  |
| GET | `/yogur/api/migraciones/{t}` | partidas-yogur |  |

## Administración (3)

| Método | Ruta | Componente web | Campos |
|---|---|---|---|
| POST | `(/administrar/cuentas-virtuales/api/{id}/\|/administrar/cuentas-virtuales/api/)` | FormularioCuentaVirtual |  |
| GET | `/administrar/cuentas-virtuales/api/?{new URLSearchParams({bu}` | AdministrarCuentasVirtuales |  |
| POST | `/administrar/cuentas-virtuales/api/{id}/activa/` | AdministrarCuentasVirtuales |  |

## Comprobado con sesión

Rutas que no salían en el análisis del código, o cuyo comportamiento conviene conocer.

| Método | Ruta | Detalle |
|---|---|---|
| POST | `/usuarios/login` | `username`, `password`; responde `{"mensaje":"OK"}` incluso con datos vacíos: hay que comprobar después la sesión |
| GET | `/partidas/api/escena/{id}/mensajes` | **Marca los mensajes como leídos** |
| GET | `/partidas/set-marcador/{mensaje}` | Deja como no leído desde ese mensaje |
| POST | `/partidas/api/escena/set-permisos` | `id_escena=0` crea; `posicion` es el id de la escena anterior, 0 la primera |
| POST | `/partidas/api/mensaje` | JSON. El id llega en la cabecera `message_id`. Para escribir como Dirección hay que **omitir** `personaje`; con 0 da 400 |
| POST | `/partidas/api/escena/{id}/mensajes/transferir` | JSON: `accion` (`mover`, `copiar`), `destino`, `ids` |
| POST | `/partidas/tirada-mensaje` | `tiradas=motivo:1d20+3`; necesita `mensaje_id` |
| GET | `/mensajeria/api/bandeja?carpeta=&pagina=` | También `sin_leer=1` |
| GET | `/mensajeria/api/conversacion/{id}` | No la marca como leída |
| POST | `/mensajeria/api/leer` | `conversacion` |
| POST | `/mensajeria/api/enviar` | JSON: `asunto`, `destinatarios`, `texto`, `adjuntos` |
| POST | `/mensajeria/api/responder` | JSON: `conversacion`, `destinatarios`, `texto`, `mensaje`, `adjuntos` |
| POST | `/ficheros/subir-imagen` | Campo `imagen`. Sin carné umbriano responde 200 con `error: true` y `message` |
