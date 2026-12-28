/** Secciones de la web que no tienen botón propio. Lo usan la paleta y la página «Todo Umbría». */
export interface Link { t: string; u: string; d: string }
export const WEB: { t: string; l: Link[] }[] = [
  { t: 'Jugar en solitario', l: [
    { t: 'Autorol', u: '/autorol', d: 'Aventuras para jugar por tu cuenta' }, { t: 'Diseñar un Autorol', u: '/autorol/editor/0', d: 'Editor de historias y escenas' },
    { t: 'Certámenes de Autorol', u: '/autorol/certamen', d: 'Concursos y ganadores' }, { t: 'Tutoriales de Autorol', u: '/autorol/tutoriales', d: 'Cómo escribir el tuyo' }] },
  { t: 'Herramientas de juego', l: [
    { t: 'Mis fichas y modelos', u: '/personajes/listado-fichas', d: 'Personajes y plantillas de ficha' }, { t: 'Biblioteca de personajes', u: '/personajes/biblioteca/listado', d: 'Guarda y reutiliza personajes' },
    { t: 'Barajas', u: '/mazos/', d: 'Mazos de cartas para tus partidas' }, { t: 'Reglamentos', u: '/reglamentos/', d: 'Sistemas de juego y sus fichas' }, { t: 'Manuales online', u: '/reglamentos/online', d: 'Reglas que se pueden leer en la web' },
    { t: 'Buscar texto en el servidor', u: '/partidas/buscar-texto', d: 'Lento, pero busca sin descargar nada' }] },
  { t: 'Comunidad', l: [
    { t: 'Noticias', u: '/noticias', d: 'Novedades de la web' }, { t: 'Artículos', u: '/articulos', d: 'Escritos por la comunidad' }, { t: 'Usuarios', u: '/usuarios/', d: 'Encuentra a otra gente' },
    { t: 'Libros', u: '/libros', d: 'Fichas y opiniones' }, { t: 'Cómics', u: '/comics', d: 'Fichas y opiniones' }, { t: 'Películas', u: '/peliculas', d: 'Fichas y opiniones' }, { t: 'Series', u: '/series', d: 'Fichas y opiniones' }, { t: 'Videojuegos', u: '/videojuegos', d: 'Fichas y opiniones' }] },
  { t: 'Tu cuenta', l: [
    { t: 'Mi perfil', u: '/usuarios/perfil', d: 'Datos, imagen y opiniones' }, { t: 'Panel de la web', u: '/usuarios/panel', d: 'Ficheros, partidas e incidencias' }, { t: 'Novedades de la web', u: '/usuarios/novedades', d: 'Cambios y mejoras publicados' }, { t: 'Carné umbriano', u: '/usuarios/carne-umbriano', d: 'Apoya a la web y sus ventajas' },
    { t: 'Manual de Umbría', u: '/partidas/jugar/100172', d: 'Ayuda oficial, en forma de partida' }, { t: 'Contacto', u: '/contacto', d: 'Habla con la administración' }] },
]
