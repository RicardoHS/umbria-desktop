<script setup lang="ts">
import { computed, ref } from 'vue'
import { act, api } from '../lib/api'
import { attempt, toast } from '../lib/store'
import DeckCard from './DeckCard.vue'
import DeckPerms from './DeckPerms.vue'
import Icon from './Icon.vue'
import PlayAsk from './PlayAsk.vue'

/** Un mazo sobre la mesa: robar, jugar, descartar y barajar. Lo que no se permite no aparece. */
const p = defineProps<{ pile: any; gm: boolean; place?: boolean; placed?: Record<string, number[]>; placing?: string }>()
const emit = defineEmits<{ change: [any]; gone: []; place: [card: number, name: string] }>()
const since = (c: number) => p.placed?.[`${m.value.id}_${c}`] ?? []
const m = computed(() => p.pile), can = computed(() => m.value.permisos ?? {})
const count = ref(1), to = ref(''), where = ref('ultima'), sel = ref<{ hand: string; card: number } | null>(null), busy = ref(false), tools = ref(false), perms = ref(false), name = ref<string | null>(null)
const card = (id: number) => m.value.cartas?.[id], top = computed(() => m.value.descartes?.at(-1)), pile = ref(false)
const picked = computed(() => sel.value && card(sel.value.card))
async function run(key: string, ...a: unknown[]) {
  if (busy.value) return
  busy.value = true
  const r = await attempt(act(`play.${key}`, m.value.id, ...a))
  busy.value = false
  if (r?.mazo) { emit('change', r.mazo); if (r.resumen?.vacio) toast('El mazo se ha quedado sin cartas.') }
  return r
}
const draw = () => run('moveCards', { from: 'mazo', to: 'mano', count: count.value, where: where.value, hand: p.gm ? to.value || m.value.manos?.find((h: any) => h.propia)?.clave : undefined })
async function play(dest: string, pos = 'arriba') { const s = sel.value; if (s && await run('moveCards', { from: 'mano', to: dest, card: s.card, fromHand: s.hand, where: pos })) sel.value = null }
const rename = async () => { const v = name.value?.trim(); if (v && v !== m.value.nombre) { if (!await run('namePile', v)) return; const r = await attempt(api.fresh(`/mazos/api/mazo/${m.value.id}`)); if (r?.mazo) emit('change', r.mazo) } name.value = null }
const remove = async () => { busy.value = true; if (await attempt(act('play.pile', m.value.id, 'quitar'))) emit('gone'); busy.value = false }
</script>
<template>
  <section class="card pile" :aria-label="`Mazo ${m.nombre}`">
    <div class="row"><form v-if="name !== null" class="row grow" @submit.prevent="rename"><input v-model="name" class="field" maxlength="120" aria-label="Nombre del mazo" /><button class="btn main" :disabled="busy">Guardar</button><button type="button" class="btn quiet" @click="name = null">Cancelar</button></form>
      <h3 v-else class="grow cut">{{ m.nombre }} <small v-if="m.baraja?.titulo && m.baraja.titulo !== m.nombre" class="soft">· {{ m.baraja.titulo }}</small></h3>
      <button v-if="gm" class="ico" :class="{ on: tools }" title="Opciones del mazo" aria-label="Opciones del mazo" :aria-expanded="tools" @click="tools = !tools"><Icon n="gear" /></button></div>
    <p v-if="m.pendiente" class="note" style="margin: 0">Ha salido una carta que obliga a barajar: antes de la próxima se recogerán todas. <button v-if="can.barajar" class="btn" :disabled="busy" @click="run('pile', 'recoger')">Recoger y barajar ahora</button></p>
    <p v-if="m.reinicio" class="note" style="margin: 0">Ha salido una carta que reinicia el mazo al acabar el turno.</p>
    <div class="table">
      <div class="stack"><div class="w"><DeckCard :back="m.baraja?.reverso" /></div><span class="soft">{{ m.restantes === null ? 'Mazo' : `Quedan ${m.restantes}` }}</span></div>
      <div v-if="m.num_descartes !== null || top" class="stack"><button class="w" :disabled="!m.descartes?.length" :aria-expanded="pile" title="Ver los descartes" @click="pile = !pile"><DeckCard v-if="top" :card="card(top)" /><span v-else class="slot" /></button><span class="soft">Descartes{{ m.num_descartes ? ` · ${m.num_descartes}` : '' }}</span></div>
      <div class="grow acts">
        <form v-if="can.sacar" class="row wrap" @submit.prevent="draw">
          <button class="btn main" :disabled="busy || m.restantes === 0">Robar</button><input v-model.number="count" class="field n" type="number" min="1" max="54" aria-label="Cuántas cartas" />
          <select v-if="gm && m.destinatarios?.length > 1" v-model="to" class="field" aria-label="Para quién"><option value="">para mí</option><option v-for="d in m.destinatarios.filter((x: any) => !m.manos?.some((h: any) => h.propia && h.clave === x.clave))" :key="d.clave" :value="d.clave">para {{ d.nombre }}</option></select>
          <button type="button" class="btn" :disabled="busy || m.restantes === 0" title="Del mazo a los descartes, sin pasar por ninguna mano" @click="run('moveCards', { from: 'mazo', to: 'descartes', count, pick: 'arriba' })">Descubrir</button>
        </form>
        <div class="row wrap">
          <button v-if="can.barajar" class="btn" :disabled="busy" @click="run('shuffle', 'mazo')">Barajar</button>
          <button v-if="can.descartes && can.sacar && m.num_descartes" class="btn" :disabled="busy" title="La última carta descartada pasa a tu mano" @click="run('moveCards', { from: 'descartes', to: 'mano', count: 1, where: 'ultima' })">Recuperar descarte</button>
          <button v-if="can.devolver && m.num_descartes" class="btn" :disabled="busy" @click="run('pile', 'reciclar')">Devolver descartes al mazo</button>
        </div>
      </div>
    </div>
    <div v-if="tools" class="row wrap tools2">
      <button class="btn" @click="name = m.nombre"><Icon n="edit" />Nombre</button><button class="btn" @click="perms = true"><Icon n="user" />Permisos</button>
      <PlayAsk quiet label="Reiniciar mazo" ask="¿Devolver al mazo las manos y los descartes, y barajar?" yes="Reiniciar" :disabled="busy" @yes="run('pile', 'reiniciar')" />
      <PlayAsk quiet label="Quitar de la mesa" ask="¿Quitar este mazo de la partida?" yes="Quitar" icon="trash" :disabled="busy" @yes="remove" />
    </div>
    <div v-if="pile && m.descartes?.length" class="hand"><strong>Descartes</strong><div class="cards"><div v-for="(c, i) in [...m.descartes].reverse()" :key="i" class="k"><DeckCard :card="card(c)" /></div></div></div>
    <div v-for="h in m.manos ?? []" :key="h.clave" class="hand">
      <strong>{{ h.nombre }} <span class="soft">{{ h.cartas.length || 'sin cartas' }}</span></strong>
      <div v-if="h.cartas.length" class="cards"><button v-for="x in h.cartas" :key="x.c" class="k" :class="{ on: sel?.card === x.c && sel?.hand === h.clave }" :title="card(x.c)?.nombre" :aria-pressed="sel?.card === x.c" @click="sel = sel?.card === x.c ? null : { hand: h.clave, card: x.c }"><DeckCard :card="card(x.c)" :back="m.baraja?.reverso" /></button></div>
      <div v-if="sel?.hand === h.clave && picked" class="row wrap"><b class="cut">{{ picked.nombre || 'Carta' }}</b><button class="btn main" :disabled="busy" @click="play('descartes')">Jugar</button>
        <button v-if="place" class="btn" :class="{ on: placing === `${m.id}_${sel?.card}` }" :aria-pressed="placing === `${m.id}_${sel?.card}`" @click="emit('place', sel!.card, picked.nombre || 'Carta')">Poner en el tablero</button><span v-if="since(sel!.card).length" class="soft">En el tablero desde el turno {{ since(sel!.card).join(' y el ') }}</span>
        <template v-if="can.devolver"><span class="soft">Devolver al mazo:</span><button class="btn" :disabled="busy" @click="play('mazo', 'arriba')">Arriba</button><button class="btn" :disabled="busy" @click="play('mazo', 'abajo')">Abajo</button><button class="btn" :disabled="busy" @click="play('mazo', 'azar')">Al azar</button></template></div>
    </div>
    <div v-for="h in m.otras_manos ?? []" :key="h.clave" class="hand"><strong>{{ h.nombre }} <span class="soft">{{ h.n ?? '' }}</span></strong>
      <div class="cards"><div v-for="c in h.visibles ?? []" :key="c" class="k" :title="card(c)?.nombre"><DeckCard :card="card(c)" :back="m.baraja?.reverso" /></div><div v-for="i in Math.min(12, Array.isArray(h.ocultas) ? h.ocultas.length : h.ocultas || 0)" :key="`o${i}`" class="k"><DeckCard :back="m.baraja?.reverso" /></div></div></div>
    <DeckPerms v-if="perms" :id="m.id" @close="perms = false" @done="perms = false; $event && emit('change', $event)" />
  </section>
</template>
<style scoped>
.table { display: flex; gap: 14px; align-items: flex-start; flex-wrap: wrap } .stack { display: grid; gap: 5px; justify-items: center; font-size: 12px } .w { width: 82px; display: block } .slot { display: block; aspect-ratio: 5/7; border: 2px dashed var(--line); border-radius: 8px } .acts { display: grid; gap: 8px; min-width: 230px } .wrap { flex-wrap: wrap } .n { width: 60px }
.hand { display: grid; gap: 7px; border-top: 1px solid var(--line); padding-top: 9px } .cards { display: flex; flex-wrap: wrap; gap: 7px } .k { width: 68px; border-radius: 6px } .k.on { outline: 3px solid var(--accent); outline-offset: 2px } button.k:hover { transform: translateY(-3px) } .tools2 { padding: 8px; border-radius: 9px; background: var(--hover) }
</style>
