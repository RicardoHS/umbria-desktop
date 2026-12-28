<script setup lang="ts">
import { computed, onBeforeUnmount, ref } from 'vue'
import { act } from '../lib/api'
import { attempt, toast } from '../lib/store'
import DeckCard from './DeckCard.vue'
import Icon from './Icon.vue'
import PlayAsk from './PlayAsk.vue'
import PlayModal from './PlayModal.vue'

/** Una carta con vista previa: los textos y las ilustraciones se colocan arrastrándolos. */
const p = defineProps<{ deck: number; card?: any }>()
const emit = defineEmits<{ close: []; saved: [any]; gone: [number] }>()
const c = ref<any>({ id: 0, nombre: '', codigo: '', obliga_barajar: false, reinicia_turno: false, fondo: '', frontal: '', textos: [], imagenes: [], ...JSON.parse(JSON.stringify(p.card ?? {})) })
const files: Record<'fondo' | 'frontal', File | null> = { fondo: null, frontal: null }, off = ref({ fondo: false, frontal: false })
const url = ref<Record<string, string>>({}), error = ref(''), busy = ref(false), at = ref(-1), box = ref<HTMLElement>()
const view = computed(() => ({ ...c.value, fondo: url.value.fondo || (off.value.fondo ? '' : c.value.fondo), frontal: url.value.frontal || (off.value.frontal ? '' : c.value.frontal) }))
onBeforeUnmount(() => Object.values(url.value).forEach((u) => u && URL.revokeObjectURL(u)))
const fits = (f?: File) => { if (f && f.size > 10e6) { error.value = 'La imagen pesa más de 10 MB.'; return } return f }
function take(k: 'fondo' | 'frontal', e: Event) { const f = fits((e.target as HTMLInputElement).files?.[0]); if (!f) return; files[k] = f; if (url.value[k]) URL.revokeObjectURL(url.value[k]); url.value[k] = URL.createObjectURL(f); off.value[k] = false; error.value = '' }
function clear(k: 'fondo' | 'frontal') { files[k] = null; if (url.value[k]) URL.revokeObjectURL(url.value[k]); url.value[k] = ''; off.value[k] = !!c.value[k] }
const addText = () => { c.value.textos.push({ texto: 'Texto', x: 50, y: 40, ancho: 80, tamano: 9, color: '#111111', alineacion: 'C', fuente: 'sans' }); at.value = c.value.textos.length - 1 }
const bytes = async (f: File | null) => (f ? new Uint8Array(await f.arrayBuffer()) : undefined), meta = (f: File | null) => (f ? { name: f.name, type: f.type } : undefined)
async function save(stay = false) {
  busy.value = true; error.value = ''
  const x = c.value
  try {
    const r = await act('play.saveCard', { id: x.id, deck: p.deck, name: x.nombre, code: x.codigo, shuffle: x.obliga_barajar, restart: x.reinicia_turno, noBg: off.value.fondo, noFront: off.value.frontal, texts: x.textos, bgFile: meta(files.fondo), frontFile: meta(files.frontal) }, await bytes(files.fondo), await bytes(files.frontal))
    if (!r?.carta) throw new Error('La web no ha devuelto la carta guardada.')
    clear('fondo'); clear('frontal'); off.value = { fondo: false, frontal: false }
    c.value = JSON.parse(JSON.stringify(r.carta)); emit('saved', r.carta)
    if (!stay) emit('close')
    return true
  } catch (e: any) { error.value = e.message } finally { busy.value = false }
}
async function addImage(e: Event) {
  const f = fits((e.target as HTMLInputElement).files?.[0]); (e.target as HTMLInputElement).value = ''
  // La ilustración se guarda dentro de una carta que ya exista.
  if (!f || (!c.value.id && !await save(true))) return
  busy.value = true
  const r = await attempt(act('play.addCardImage', c.value.id, { x: 20, y: 20, ancho: 60, alto: 45 }, meta(f), await bytes(f)))
  busy.value = false
  if (r?.imagen) { c.value.imagenes.push(r.imagen); emit('saved', JSON.parse(JSON.stringify(c.value))) }
}
async function putImage(i: any) { if (await attempt(act('play.saveCardImage', i.id, i, c.value.imagenes.indexOf(i)))) emit('saved', JSON.parse(JSON.stringify(c.value))) }
async function dropImage(i: any) { if (await attempt(act('play.delCardImage', i.id))) { c.value.imagenes = c.value.imagenes.filter((x: any) => x !== i); emit('saved', JSON.parse(JSON.stringify(c.value))) } }
async function remove() { if (await attempt(act('play.delCard', c.value.id))) { toast('Carta borrada.'); emit('gone', c.value.id); emit('close') } }
/** Arrastrar sobre la vista previa; en porcentaje, como lo guarda la web. */
function drag(e: PointerEvent, o: any, done?: () => void) {
  const r = box.value!.getBoundingClientRect(), x0 = o.x, y0 = o.y, sx = e.clientX, sy = e.clientY, el = e.currentTarget as HTMLElement
  el.setPointerCapture(e.pointerId)
  const mv = (m: PointerEvent) => { o.x = Math.round(Math.max(0, Math.min(100, x0 + ((m.clientX - sx) / r.width) * 100))); o.y = Math.round(Math.max(0, Math.min(100, y0 + ((m.clientY - sy) / r.height) * 100))) }
  el.addEventListener('pointermove', mv)
  el.addEventListener('pointerup', () => { el.removeEventListener('pointermove', mv); if (o.x !== x0 || o.y !== y0) done?.() }, { once: true })
}
</script>
<template>
  <PlayModal :title="c.id ? 'Editar carta' : 'Nueva carta'" wide @close="emit('close')">
    <form class="cf" @submit.prevent="save()">
      <div ref="box" class="pv"><DeckCard :card="view" />
        <button v-for="(t, i) in (c.textos as any[])" :key="`t${i}`" type="button" class="h" :class="{ on: at === i }" :aria-label="`Mover el texto ${t.texto}`" :style="{ left: `${t.x - t.ancho / 2}%`, top: `${t.y}%`, width: `${t.ancho}%`, height: `${t.tamano * 1.15 * 5 / 7}%` }" @pointerdown.prevent="at = i; drag($event, t)" />
        <button v-for="i in c.imagenes" :key="`i${i.id}`" type="button" class="h" aria-label="Mover la ilustración" :style="{ left: `${i.x}%`, top: `${i.y}%`, width: `${i.ancho}%`, height: `${i.alto}%` }" @pointerdown.prevent="drag($event, i, () => putImage(i))" /></div>
      <div class="fs">
        <div class="row"><label class="f grow">Nombre<input v-model="c.nombre" class="field" maxlength="90" required /></label><label class="f" style="width: 130px">Código<input v-model="c.codigo" class="field" maxlength="30" title="Abreviatura para reconocerla, por ejemplo 9P" /></label></div>
        <div class="row wrap"><label class="c"><input v-model="c.obliga_barajar" type="checkbox" />Al salir obliga a barajar</label><label class="c"><input v-model="c.reinicia_turno" type="checkbox" />Reinicia el turno</label></div>
        <div v-for="[k, t] in ([['fondo', 'Fondo'], ['frontal', 'Imagen de la carta']] as const)" :key="k" class="row"><span style="width: 130px">{{ t }}</span><label class="btn">{{ view[k] ? 'Cambiar' : 'Elegir imagen' }}<input type="file" accept="image/*" class="fi" @change="take(k, $event)" /></label><button v-if="view[k]" type="button" class="btn quiet" @click="clear(k)">Quitar</button></div>
        <div class="row"><strong class="grow">Textos</strong><button type="button" class="btn" :disabled="c.textos.length >= 12" @click="addText"><Icon n="plus" />Texto</button></div>
        <div v-for="(t, i) in (c.textos as any[])" :key="i" class="tx" :class="{ on: at === i }" @focusin="at = i">
          <textarea v-model="t.texto" class="field" rows="1" aria-label="Texto" /><button type="button" class="ico" title="Quitar texto" aria-label="Quitar texto" @click="c.textos.splice(i, 1); at = -1"><Icon n="x" /></button>
          <div v-if="at === i" class="row wrap"><label class="c">Tamaño<input v-model.number="t.tamano" class="field n" type="number" min="2" max="40" step="0.5" /></label><label class="c">Ancho<input v-model.number="t.ancho" class="field n" type="number" min="5" max="100" /></label><input v-model="t.color" type="color" aria-label="Color" /><select v-model="t.alineacion" class="field" aria-label="Alineación"><option value="I">Izquierda</option><option value="C">Centro</option><option value="D">Derecha</option></select><select v-model="t.fuente" class="field" aria-label="Letra"><option value="sans">Lisa</option><option value="serif">Con remates</option><option value="mono">De máquina</option></select></div>
        </div>
        <div class="row"><strong class="grow">Ilustraciones</strong><label class="btn" :class="{ dis: busy || c.imagenes.length >= 12 }"><Icon n="image" />Añadir<input type="file" accept="image/*" class="fi" :disabled="busy || c.imagenes.length >= 12" @change="addImage" /></label></div>
        <div v-for="i in c.imagenes" :key="i.id" class="row wrap"><label class="c">Ancho<input v-model.number="i.ancho" class="field n" type="number" min="1" max="100" @change="putImage(i)" /></label><label class="c">Alto<input v-model.number="i.alto" class="field n" type="number" min="1" max="100" @change="putImage(i)" /></label><PlayAsk quiet label="Quitar" ask="¿Quitar la ilustración?" yes="Quitar" @yes="dropImage(i)" /></div>
        <p class="hint">Arrastra los textos y las ilustraciones sobre la carta para colocarlos.</p>
        <p v-if="error" class="note" role="alert">{{ error }}</p>
        <div class="row"><button class="btn main" :disabled="busy">{{ busy ? 'Guardando…' : 'Guardar carta' }}</button><button type="button" class="btn quiet" @click="emit('close')">Cancelar</button><span class="grow" /><PlayAsk v-if="c.id" quiet label="Borrar carta" ask="¿Borrar esta carta?" yes="Borrar" @yes="remove" /></div>
      </div>
    </form>
  </PlayModal>
</template>
<style scoped>
form.cf { grid-template-columns: 260px minmax(0, 1fr); gap: 22px; align-items: start } .pv { position: sticky; top: 0 } .fs { display: grid; gap: 12px } .wrap { flex-wrap: wrap } .n { width: 66px } .fi { position: absolute; width: 1px; height: 1px; opacity: 0 } label.btn { position: relative; cursor: pointer } label.btn:focus-within { outline: 2px solid var(--accent) } .dis { opacity: .45 }
.h { position: absolute; border: 1px dashed #6a4a9966; cursor: move; touch-action: none } .h:hover, .h.on { border-color: #6a4a99; background: #6a4a9922 } .tx { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 6px } .tx .row { grid-column: 1 / -1 } .tx textarea { min-height: 34px }
@container view (max-width: 700px) { form.cf { grid-template-columns: 1fr } }
</style>
