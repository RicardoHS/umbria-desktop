<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, reactive, ref } from 'vue'
import { act, api } from '../lib/api'
import { said, type Board } from '../lib/board'
import { abs } from '../lib/sanitize'
import { toast, useCached } from '../lib/store'
import { look } from '../lib/look'
import { rankBy } from '../lib/util'

/** Crear un tablero o cambiar uno. Es la misma pantalla que en la web. */
const p = defineProps<{ game: number; board?: Board }>(), emit = defineEmits<{ close: []; saved: [id: number] }>()
const COLORS: [string, string][] = [['#00FFFF', 'Agua'], ['#FFFF00', 'Amarillo'], ['#0000FF', 'Azul'], ['#FFFFFF', 'Blanco'], ['#808080', 'Gris'], ['#800080', 'Morado'], ['#FF0000', 'Rojo'], ['#FA8072', 'Salmón'], ['#000000', 'Negro'], ['#008000', 'Verde'], ['#EE82EE', 'Violeta']]
const b = p.board
const f = reactive({
  id: b?.id ?? 0, titulo: b?.titulo ?? '', escena_id: b?.escena_id ?? 0, visible: true, grid_ancho: b?.grid_ancho ?? 50, grid_alto: b?.grid_alto ?? 50, grid_left: b?.grid_left ?? 0, grid_top: b?.grid_top ?? 0, grid_color: b?.grid_color ?? '#00FFFF', grid_mostrar: b?.grid_mostrar ?? true, grid_snap: b?.grid_snap ?? true,
  tipo_fondo: (b?.tipo_fondo ?? 'B') as 'F' | 'B' | 'U', imagenURL: b?.imagenURL || (b?.tipo_fondo === 'U' ? b.url_fondo : ''), fondo_biblioteca_id: b?.fondo_biblioteca_id ?? 0, url_biblioteca: b?.url_biblioteca ?? '',
})
const file = ref<File | null>(null), blob = ref(''), busy = ref(false), error = ref(''), q = ref(''), group = ref(0), scene = ref(0), ready = ref(!b), px = reactive({ w: 0, h: 0 }), shown = ref(1)
const back = useCached<any>(() => `/tableros3/fondos?${b ? `tablero_id=${b.id}` : `partida_id=${p.game}`}`, 86_400_000), boards = useCached<any>(() => `/tableros3/get-tableros-partida/${p.game}`, 60_000)
onMounted(async () => {
  back.load()
  if (!b) { boards.load(); return }
  // La web no dice en el propio tablero si es visible. Si no se sabe, no se deja guardar: a ciegas podría enseñarse a los jugadores, u ocultárselo.
  try {
    const mine = (await api.fresh(`/tableros3/get-tableros-partida/${p.game}`)).tableros.find((x: any) => x.id === b.id)
    if (!mine) throw new Error('El tablero ya no está en la partida.')
    f.visible = !!mine.visible; f.escena_id = mine.escenaId || 0; f.imagenURL ||= mine.imagenURL || ''; ready.value = true
  } catch (e: any) { error.value = `No se ha podido comprobar quién ve ahora el tablero: ${e.message} Cierra y vuelve a intentarlo.` }
})
const items = computed(() => rankBy((back.data.value?.grupos ?? []).filter((g: any) => !group.value || g.id === group.value).flatMap((g: any) => g.items), q.value, (x: any) => x.titulo.replace(/_/g, ' '), undefined, undefined, look.scene.approximate))
const thumb = (x: any) => abs(`/static/user/${x.imagen}`)
const src = computed(() => (f.tipo_fondo === 'F' ? blob.value || (b?.tipo_fondo === 'F' ? abs(b.url_fondo) : '') : f.tipo_fondo === 'B' ? abs(f.url_biblioteca) : /^https?:\/\//.test(f.imagenURL) ? f.imagenURL : ''))
function choose(e: Event) { file.value = (e.target as HTMLInputElement).files?.[0] ?? null; URL.revokeObjectURL(blob.value); blob.value = file.value ? URL.createObjectURL(file.value) : '' }
onBeforeUnmount(() => URL.revokeObjectURL(blob.value))
function sized(e: Event) { const i = e.target as HTMLImageElement; px.w = i.naturalWidth; px.h = i.naturalHeight; shown.value = i.clientWidth / i.naturalWidth || 1 }
const grid = computed(() => { const k = shown.value, c = f.grid_color; return { backgroundImage: `linear-gradient(to right, ${c} 1px, transparent 1px), linear-gradient(to bottom, ${c} 1px, transparent 1px)`, backgroundSize: `${Math.max(1, f.grid_ancho * k)}px ${Math.max(1, f.grid_alto * k)}px`, backgroundPosition: `${f.grid_left * k}px ${f.grid_top * k}px` } })
async function save() {
  error.value = ''
  if (f.tipo_fondo === 'B' && !f.fondo_biblioteca_id && !f.url_biblioteca) { error.value = 'Elige un fondo de la biblioteca.'; return }
  if (f.tipo_fondo === 'F' && !file.value && b?.tipo_fondo !== 'F') { error.value = 'Elige una imagen.'; return }
  if (f.tipo_fondo === 'U' && !/^https?:\/\//.test(f.imagenURL)) { error.value = 'La dirección de la imagen tiene que empezar por https://'; return }
  busy.value = true
  try {
    const x = f.tipo_fondo === 'F' ? file.value : null, data = { ...f, imagenURL: f.tipo_fondo === 'B' ? f.url_biblioteca : f.imagenURL, fondo_biblioteca_id: f.tipo_fondo === 'B' ? f.fondo_biblioteca_id : 0 }
    const r = said(await act('board.save', p.game, data, x?.name, x?.type, x ? new Uint8Array(await x.arrayBuffer()) : undefined), b ? 'tablero' : 'tablero_id'), id = Number(b?.id ?? r.tablero_id)
    // Al crear, la web no hace caso del ajuste a las casillas: hay que guardarlo una segunda vez.
    if (!b && f.grid_snap) await act('board.save', p.game, { ...data, id }).then((a) => said(a, 'tablero')).catch((e) => toast(`Tablero creado, pero sin ajuste a las casillas: ${e.message}`, true))
    // El tablero ya está guardado: si falla solo la escena, se avisa pero no se repite.
    if (!b && scene.value) await act('board.active', id, true, scene.value).then((a) => said(a, 'activo')).catch((e) => toast(`Tablero creado, pero no se ha podido activar: ${e.message}`, true))
    await api.fresh(`/tableros3/get-tableros-partida/${p.game}`).catch(() => {}) // así lo ven ya las demás listas
    emit('saved', id)
  } catch (e: any) { error.value = e.message } finally { busy.value = false }
}
</script>
<template>
  <div class="veil" style="padding-top: 6vh" @keydown.esc="emit('close')"><div class="modal" role="dialog" aria-modal="true" :aria-label="b ? 'Configurar tablero' : 'Nuevo tablero'" style="width: min(920px, 94vw); max-height: 86vh">
    <h2>{{ b ? 'Configurar tablero' : 'Nuevo tablero' }}</h2>
    <form class="two" @submit.prevent="save">
      <div class="col">
        <label class="f">Título<input v-model="f.titulo" class="field" required maxlength="100" @vue:mounted="!b && $event.el.focus()" /></label>
        <div class="f"><strong style="font-weight: 500">Fondo</strong><div class="seg"><button v-for="[k, t] in ([['B', 'Biblioteca'], ['F', 'Desde el equipo'], ['U', 'Dirección web']] as const)" :key="k" type="button" :class="{ on: f.tipo_fondo === k }" @click="f.tipo_fondo = k">{{ t }}</button></div></div>
        <input v-if="f.tipo_fondo === 'F'" type="file" accept="image/*" aria-label="Imagen de fondo" @change="choose" />
        <input v-else-if="f.tipo_fondo === 'U'" v-model.trim="f.imagenURL" type="url" class="field" placeholder="https://…" aria-label="Dirección de la imagen" />
        <template v-else>
          <div class="row"><select v-model="group" class="field" aria-label="Colección"><option :value="0">Todas</option><option v-for="g in back.data.value?.grupos ?? []" :key="g.id" :value="g.id">{{ g.descripcion }}</option></select><input v-model="q" type="search" class="field grow" placeholder="Buscar fondo" aria-label="Buscar fondo" /></div>
          <p v-if="back.error.value" class="note">{{ back.error.value }}</p>
          <div class="pics"><button v-for="x in items" :key="x.id" type="button" :class="{ on: f.fondo_biblioteca_id === x.id }" :title="x.titulo.replace(/_/g, ' ')" :aria-pressed="f.fondo_biblioteca_id === x.id" @click="f.fondo_biblioteca_id = x.id; f.url_biblioteca = `/static/user/${x.imagen}`"><img :src="thumb(x)" alt="" loading="lazy" decoding="async" /><span class="cut">{{ x.titulo.replace(/_/g, ' ') }}</span></button></div>
        </template>
        <div class="row even"><label class="f">Casilla: ancho<input v-model.number="f.grid_ancho" type="number" min="10" class="field" required /></label><label class="f">Alto<input v-model.number="f.grid_alto" type="number" min="10" class="field" required /></label><label class="f">Margen izq.<input v-model.number="f.grid_left" type="number" class="field" required /></label><label class="f">Arriba<input v-model.number="f.grid_top" type="number" class="field" required /></label></div>
        <label class="row">Color de la cuadrícula<select v-model="f.grid_color" class="field"><option v-for="[c, t] in COLORS" :key="c" :value="c">{{ t }}</option><option v-if="!COLORS.some(([c]) => c === f.grid_color)" :value="f.grid_color">{{ f.grid_color }}</option></select></label>
        <label class="c"><input v-model="f.grid_mostrar" type="checkbox" />Mostrar la cuadrícula</label><label class="c"><input v-model="f.grid_snap" type="checkbox" />Ajustar las figuras a las casillas</label><label class="c"><input v-model="f.visible" type="checkbox" />Los jugadores pueden verlo</label>
        <label v-if="!b" class="f">Usarlo ya en una escena<select v-model="scene" class="field"><option :value="0">Más adelante</option><option v-for="x in boards.data.value?.escenas ?? []" :key="x.id" :value="x.id">{{ x.titulo }}</option></select><small>Si la escena ya tiene un tablero activo, este lo sustituye.</small></label>
      </div>
      <div class="col"><div class="prev"><div v-if="src" class="stage"><img :src="src" alt="Vista previa del fondo" @load="sized" @error="px.w = 0" /><div v-if="f.grid_mostrar && px.w" class="grid0" :style="grid" /></div><p v-else class="hint" style="padding: 40px 20px">Elige una imagen para ver cómo queda.</p></div><p v-if="px.w && src" class="hint">{{ px.w }} × {{ px.h }} píxeles, unas {{ Math.floor(px.w / f.grid_ancho) || 0 }} × {{ Math.floor(px.h / f.grid_alto) || 0 }} casillas.</p></div>
      <p v-if="error" class="note wide" role="alert">{{ error }}</p>
      <div class="row wide"><span class="grow" /><button type="button" class="btn quiet" @click="emit('close')">Cancelar</button><button class="btn main" :disabled="busy || !ready">{{ busy ? 'Guardando…' : b ? 'Guardar' : 'Crear tablero' }}</button></div>
    </form>
  </div></div>
</template>
<style scoped>
.modal form.two { grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 20px } .col { display: grid; gap: 12px; align-content: start; min-width: 0 } .wide { grid-column: 1 / -1; margin: 0 } .even > * { flex: 1; min-width: 0 } div.f { display: grid; gap: 4px }
.pics { display: grid; grid-template-columns: repeat(auto-fill, minmax(88px, 1fr)); gap: 6px; max-height: 210px; overflow: auto } .pics button { border: 2px solid transparent; border-radius: 8px; padding: 3px; font-size: 11.5px; min-width: 0 } .pics button.on { border-color: var(--accent); background: var(--tint) } .pics img { width: 100%; height: 58px; object-fit: cover; border-radius: 5px; background: var(--line); display: block } .pics span { display: block }
.prev { border: 1px solid var(--line); border-radius: 10px; background: var(--bg); display: grid; place-items: center; overflow: hidden; min-height: 200px } .stage { position: relative; line-height: 0 } .stage img { max-width: 100%; max-height: 52vh } .grid0 { position: absolute; inset: 0; opacity: .7 }
</style>
