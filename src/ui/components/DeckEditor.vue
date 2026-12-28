<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { act, api } from '../lib/api'
import { abs } from '../lib/sanitize'
import { attempt, toast } from '../lib/store'
import DeckCard from './DeckCard.vue'
import DeckCardForm from './DeckCardForm.vue'
import Icon from './Icon.vue'
import PlayAsk from './PlayAsk.vue'

/** Una baraja propia: sus datos y sus cartas. `id` 0 crea una nueva. */
const p = defineProps<{ id: number; pub?: boolean }>()
const emit = defineEmits<{ back: []; changed: []; made: [number] }>()
const d = ref<any>(null), f = ref({ title: '', desc: '', notes: '' }), back = ref<File | null>(null), backUrl = ref(''), error = ref(''), busy = ref(''), editing = ref<any>(null), info = ref(!p.id), order = ref(false)
const take = (b: any) => { d.value = b; f.value = { title: b.titulo, desc: b.descripcion ?? '', notes: b.observaciones ?? '' } }
async function load() { error.value = ''; if (!p.id) { d.value = { cartas: [], editable: true }; return } try { take((await api.fresh(`/mazos/api/${p.pub ? 'publico/' : ''}baraja/${p.id}`)).baraja) } catch (e: any) { error.value = e.message } }
watch(() => p.id, (v) => { if (v !== d.value?.id) load() }, { immediate: true })
const mine = computed(() => !!d.value?.editable)
function pickBack(e: Event) { const x = (e.target as HTMLInputElement).files?.[0]; if (!x) return; if (x.size > 10e6) { error.value = 'La imagen pesa más de 10 MB.'; return } back.value = x; if (backUrl.value) URL.revokeObjectURL(backUrl.value); backUrl.value = URL.createObjectURL(x) }
async function save() {
  busy.value = 'save'; error.value = ''
  try {
    const b = back.value, r = await act('play.saveDeck', { id: p.id, ...f.value, file: b && { name: b.name, type: b.type } }, b ? new Uint8Array(await b.arrayBuffer()) : undefined)
    const cards = d.value.cartas; take({ ...r.baraja, cartas: r.baraja.cartas ?? cards }); back.value = null; backUrl.value = ''; info.value = false
    toast('Baraja guardada.'); emit('changed'); if (!p.id) emit('made', r.baraja.id)
  } catch (e: any) { error.value = e.message } finally { busy.value = '' }
}
const put = (c: any) => { const i = d.value.cartas.findIndex((x: any) => x.id === c.id); if (i < 0) d.value.cartas.push(c); else d.value.cartas[i] = c }
/** Varias imágenes de una vez: una carta por archivo. */
async function many(e: Event) {
  const el = e.target as HTMLInputElement, fs = [...(el.files ?? [])].filter((x) => x.size <= 10e6), big = (el.files?.length ?? 0) - fs.length
  if (big) toast(`${big} ${big === 1 ? 'imagen pesa' : 'imágenes pesan'} más de 10 MB y no se ${big === 1 ? 'sube' : 'suben'}.`, true)
  if (fs.length) {
    busy.value = 'cards'
    const r = await attempt(act('play.addCards', p.id, fs.map((x) => ({ name: x.name, type: x.type })), ...(await Promise.all(fs.map(async (x) => new Uint8Array(await x.arrayBuffer()))))))
    busy.value = ''; if (r?.cartas) { r.cartas.forEach(put); emit('changed') }
  }
  el.value = ''
}
const move = (i: number, to: number) => { const [c] = d.value.cartas.splice(i, 1); d.value.cartas.splice(to, 0, c); order.value = true }
const saveOrder = async () => { if (await attempt(act('play.orderCards', p.id, d.value.cartas.map((c: any) => c.id)))) { order.value = false; toast('Orden guardado.') } }
const remove = async () => { if (await attempt(act('play.delDeck', p.id))) { toast('Baraja borrada.'); emit('changed'); emit('back') } }
const submit = async () => { const r = await attempt(act('play.submitDeck', p.id)); if (r) { toast('Baraja enviada a revisión.'); emit('changed'); r.baraja ? take({ ...r.baraja, cartas: r.baraja.cartas ?? d.value.cartas }) : load() } }
let from = -1
</script>
<template>
  <div class="row"><button class="ico" title="Volver" aria-label="Volver a mis barajas" @click="emit('back')"><Icon n="back" /></button><h1 class="grow cut">{{ d?.titulo ?? (id ? 'Baraja' : 'Nueva baraja') }}</h1><span v-if="d?.estado_texto" class="chip">{{ d.estado_texto }}</span><button v-if="id && mine" class="btn" :aria-expanded="info" @click="info = !info"><Icon n="edit" />Datos</button></div>
  <p v-if="error" class="note" role="alert">{{ error }} <button v-if="!d" class="btn" @click="load">Reintentar</button></p>
  <p v-if="!d && !error" class="soft">Cargando baraja…</p>
  <template v-if="d">
    <p v-if="d.motivo_rechazo" class="note">No se aprobó: {{ d.motivo_rechazo }}</p>
    <p v-if="!mine && id" class="soft" style="margin-top: 6px">{{ d.descripcion }}</p>
    <form v-if="info && mine" class="card inf" @submit.prevent="save">
      <label class="f">Título<input v-model="f.title" class="field" maxlength="120" required /></label><label class="f">Descripción<textarea v-model="f.desc" class="field" spellcheck="true" lang="es" /></label>
      <label class="f">Notas para quien revisa<textarea v-model="f.notes" class="field" rows="2" spellcheck="true" lang="es" /><small>Origen y licencia de las ilustraciones, reglas especiales…</small></label>
      <div class="row"><div style="width: 64px"><DeckCard :back="backUrl || d.reverso" /></div><label class="btn">{{ d.reverso || backUrl ? 'Cambiar reverso' : 'Elegir reverso' }}<input type="file" accept="image/*" class="fi" @change="pickBack" /></label></div>
      <div class="row"><button class="btn main" :disabled="!!busy">{{ busy === 'save' ? 'Guardando…' : id ? 'Guardar' : 'Crear baraja' }}</button><button type="button" class="btn quiet" @click="id ? (info = false) : emit('back')">Cancelar</button></div>
    </form>
    <template v-if="id">
      <div v-if="mine" class="row wrap" style="margin-top: 14px"><button class="btn main" @click="editing = {}"><Icon n="plus" />Carta</button><label class="btn" :class="{ dis: busy }"><Icon n="image" />{{ busy === 'cards' ? 'Subiendo…' : 'Varias desde imágenes' }}<input type="file" accept="image/*" multiple class="fi" :disabled="!!busy" @change="many" /></label><button v-if="order" class="btn" @click="saveOrder">Guardar el orden</button><span class="grow" />
        <PlayAsk v-if="d.puede_enviar" quiet label="Enviar a revisión" ask="El equipo de Umbría la revisará y mientras no podrás cambiarla." yes="Enviar" @yes="submit" /><PlayAsk quiet icon="trash" label="Borrar baraja" ask="¿Borrar la baraja y todas sus cartas?" yes="Borrar" @yes="remove" /></div>
      <p v-if="mine && d.estado !== 'A'" class="hint" style="margin-top: 8px">Para usarla en una partida, el equipo de Umbría tiene que aprobarla.</p>
      <ul class="cs"><li v-for="(c, i) in (d.cartas as any[])" :key="c.id" :draggable="mine" @dragstart="from = i" @dragover.prevent @drop.prevent="from >= 0 && from !== i && move(from, i); from = -1">
        <button :disabled="!mine" :title="mine ? `Editar ${c.nombre}` : c.nombre" @click="editing = c" @keydown.alt.left.prevent="i && move(i, i - 1)" @keydown.alt.right.prevent="i < d.cartas.length - 1 && move(i, i + 1)"><DeckCard :card="c" /></button><span class="cut">{{ c.nombre }}</span></li></ul>
      <p v-if="!d.cartas?.length" class="empty">Esta baraja aún no tiene cartas.</p>
    </template>
    <DeckCardForm v-if="editing" :deck="id" :card="editing.id ? editing : undefined" @close="editing = null" @saved="put($event); emit('changed')" @gone="d.cartas = d.cartas.filter((x: any) => x.id !== $event); emit('changed')" />
  </template>
</template>
<style scoped>.inf { margin-top: 14px } .wrap { flex-wrap: wrap } .fi { position: absolute; width: 1px; height: 1px; opacity: 0 } label.btn { position: relative; cursor: pointer } .dis { opacity: .5 } .cs { list-style: none; margin: 16px 0 0; padding: 0; display: grid; grid-template-columns: repeat(auto-fill, minmax(112px, 1fr)); gap: 14px } .cs li { display: grid; gap: 5px; text-align: center; font-size: 12.5px; min-width: 0 } .cs button { width: 100%; opacity: 1 } .cs button:not(:disabled):hover { transform: translateY(-2px) }</style>
