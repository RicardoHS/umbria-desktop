<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { change, read, type Open } from '../lib/autorol'
import { blank, boxes, field, flatten, height, inside, shift, SIZES } from '../lib/autorolFrames'
import { toast } from '../lib/store'
import AutorolPick from './AutorolPick.vue'
import Icon from './Icon.vue'

const p = defineProps<{ st: Open }>()
const size = ref('ordenador'), all = ref<any[]>([]), saved = ref(''), gone = ref<number[]>([]), at = ref<any>(null), error = ref(''), ready = ref(false), busy = ref(false), sure = ref(false)
const take = (r: any) => { all.value = flatten(r.frames); saved.value = JSON.stringify(all.value); gone.value = []; at.value = all.value.find((f) => f.id === at.value?.id) ?? all.value[0] ?? null; if (p.st.story.value) p.st.story.value.frames = r.frames }
async function load() { error.value = ''; try { take(await read(`frame/listado/${p.st.id}?tamano=ordenador`)); ready.value = true } catch (e: any) { error.value = e.message } }
onMounted(load)
const dirty = computed(() => ready.value && (gone.value.length > 0 || JSON.stringify(all.value) !== saved.value))
const F = (k: Parameters<typeof field>[0]) => field(k, size.value), wide = (f: any) => Number(f[F('ancho')]) || 0, off = (f: any) => Number(f[F('desplazamiento')]) || 0
const setWide = (n: number) => { at.value[F('ancho')] = String(n); at.value[F('desplazamiento')] = Math.min(off(at.value), 12 - n) }
const setHigh = (e: Event) => { const h = height((e.target as HTMLInputElement).value); if (h === null) toast('Escribe un alto como 50% o 300px.', true); else at.value[F('alto')] = h; (e.target as HTMLInputElement).value = at.value[F('alto')] === '0' ? 'auto' : at.value[F('alto')] }
const start = computed({ get: () => Number(at.value?.escenaInicial) || 0, set: (id: number) => { at.value.escenaInicial = id; at.value.escenaInicialTitulo = p.st.byId.value.get(id)?.titulo ?? '' } })
function add() { let n = all.value.length + 1; while (all.value.some((f) => f.codigo === `frame${n}`)) n++; const f = blank(`frame${n}`, all.value.length + 1); all.value.push(f); at.value = all.value.at(-1) }
function drop() { const f = at.value; sure.value = false; for (const x of all.value) if (String(x.contenedor) === String(f.id)) x.contenedor = ''; if (typeof f.id === 'number') gone.value.push(f.id); all.value = all.value.filter((x) => x !== f); at.value = all.value[0] ?? null }
async function save() {
  if (all.value.some((f) => !f.codigo.trim())) return toast('Todos los marcos necesitan un nombre.', true)
  busy.value = true
  try { const r = await change('saveFrames', p.st.id, size.value, all.value.map((f) => ({ ...f, posicion: f[F('posicion')] })), gone.value); if (r?.error) throw new Error(r.error); if (!Array.isArray(r?.frames)) throw new Error('La web no ha confirmado los marcos.'); take(r); toast('Marcos guardados.') } catch (e: any) { toast(e.message, true) } finally { busy.value = false }
}
// Al cerrar la pestaña ya no se puede preguntar: se guarda lo que haya.
onBeforeUnmount(() => { if (dirty.value && !busy.value) save() })
defineExpose({ settle: async () => { if (dirty.value) toast('Guarda o descarta antes los cambios de los marcos.', true); return !dirty.value } })
</script>
<template>
  <div class="scroll"><div class="page"><div class="row"><h1 class="grow" style="font-size: 22px">Marcos</h1><template v-if="dirty"><button class="btn quiet" :disabled="busy" @click="all = JSON.parse(saved); gone = []; at = all[0] ?? null">Descartar</button><button class="btn main" :disabled="busy" @click="save">{{ busy ? 'Guardando…' : 'Guardar cambios' }}</button></template></div>
    <p class="hint">Dividen la pantalla de juego: por ejemplo, la historia a un lado y el inventario al otro. Con uno solo, la historia ocupa todo el ancho.</p><p v-if="error" class="empty">{{ error }}<br /><button class="btn" @click="load">Reintentar</button></p><p v-else-if="!ready" class="empty">Cargando…</p>
    <template v-else><div class="seg" style="margin: 14px 0; max-width: 640px"><button v-for="[k, t] in SIZES" :key="k" :class="{ on: size === k }" @click="size = k">{{ t }}</button></div>
      <div class="two"><div><div class="gr"><template v-for="f in inside(all, '', size)" :key="f.id"><div class="fm" :class="{ on: at === f, off: !wide(f) }" :style="{ gridColumn: `${off(f) ? off(f) + 1 : 'auto'} / span ${wide(f) || 12}` }"><button class="hd" @click="at = f"><strong>{{ f.codigo }}</strong><span class="soft cut">{{ f.escenaInicialTitulo }}</span><small class="soft">{{ wide(f) ? `${wide(f)} de 12 columnas` : 'Oculto en esta pantalla' }}</small></button>
          <div v-if="inside(all, f.id, size).length" class="gr in"><button v-for="c in inside(all, f.id, size)" :key="c.id" class="fm hd" :class="{ on: at === c, off: !wide(c) }" :style="{ gridColumn: `${off(c) ? off(c) + 1 : 'auto'} / span ${wide(c) || 12}` }" @click="at = c"><strong>{{ c.codigo }}</strong><span class="soft cut">{{ c.escenaInicialTitulo }}</span></button></div></div></template></div><button class="btn" style="margin-top: 12px" @click="add"><Icon n="plus" />Añadir marco</button></div>
        <div v-if="at" class="g"><label class="f">Nombre<input v-model="at.codigo" class="field" /></label><div class="f">Escena inicial<AutorolPick v-model="start" :scenes="st.graph.value?.escenas ?? []" label="Escena inicial" /></div>
          <label class="c"><input type="checkbox" :checked="wide(at) > 0" @change="setWide(wide(at) ? 0 : 12)" />Visible en esta pantalla</label><template v-if="wide(at)"><label class="f">Ancho: {{ wide(at) }} de 12<input type="range" min="1" max="12" :value="wide(at)" @input="setWide(Number(($event.target as HTMLInputElement).value))" /></label><label v-if="wide(at) < 12" class="f">Espacio a la izquierda: {{ off(at) }}<input type="range" min="0" :max="12 - wide(at)" :value="off(at)" @input="at[F('desplazamiento')] = Number(($event.target as HTMLInputElement).value)" /></label><label class="f">Alto<input class="field" :value="at[F('alto')] === '0' ? 'auto' : at[F('alto')]" placeholder="auto, 50% o 300px" @change="setHigh" /></label></template>
          <label class="f">Dentro de<select v-model="at.contenedor" class="field"><option value="">Ningún marco</option><option v-for="b in boxes(all, at)" :key="b.id" :value="b.id">{{ b.codigo }}</option></select></label>
          <div class="row"><button class="btn" @click="shift(all, at, -1, size)">Mover antes</button><button class="btn" @click="shift(all, at, 1, size)">Después</button></div><button v-if="all.length > 1" class="btn danger" style="justify-self: start" @click="sure ? drop() : (sure = true)" @blur="sure = false">{{ sure ? 'Pulsa otra vez para borrar' : 'Borrar marco' }}</button></div></div></template>
  </div></div>
</template>
<style scoped>input[type=range] { accent-color: var(--accent) } .two { display: grid; grid-template-columns: minmax(0, 1fr) 260px; gap: 26px } .gr { display: grid; grid-template-columns: repeat(12, minmax(0, 1fr)); gap: 8px; padding: 10px; border: 1px dashed var(--line); border-radius: 12px } .in { margin: 0 8px 8px; padding: 6px } .fm { border: 1px solid var(--line); border-radius: 9px; background: var(--raise); min-width: 0 } .fm.on { border-color: var(--accent); box-shadow: 0 0 0 1px var(--accent) } .fm.off { opacity: .5; border-style: dashed } .hd { display: grid; gap: 2px; padding: 10px 12px; width: 100%; min-height: 76px; align-content: start } .in .hd { min-height: 54px } .g { display: grid; gap: 14px; align-content: start } .f { display: grid; gap: 4px; font-weight: 500 }</style>
