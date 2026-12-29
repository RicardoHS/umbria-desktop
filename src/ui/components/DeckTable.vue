<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { act, api } from '../lib/api'
import { attempt, open, useCached } from '../lib/store'
import DeckPile from './DeckPile.vue'
import Icon from './Icon.vue'

/** Con `place`, las cartas de la mano se pueden llevar a un tablero. `placed`: turnos desde los que ya están en él. */
const p = defineProps<{ game: number; active: boolean; place?: boolean; placed?: Record<string, number[]>; placing?: string }>()
const emit = defineEmits<{ place: [pile: number, card: number, name: string] }>()
const url = () => `/mazos/api/partida/${p.game}`
const t = useCached(url, 5000), piles = ref<any[]>([]), add = ref<{ deck: number; name: string } | null>(null), busy = ref(false)
watch(t.data, (d) => { piles.value = d?.mazos ?? [] })
const gm = computed(() => !!t.data.value?.direccion), decks = computed<any[]>(() => t.data.value?.barajas ?? [])
let seen = 0, checking = false
/** Las cartas se mueven poco: se pregunta por el número de versión y solo se pide el mazo que ha cambiado. */
async function check() {
  if (checking || !p.active || document.visibilityState !== 'visible' || !t.data.value) return
  seen = Date.now()
  checking = true
  try {
    const { versiones } = await api.fresh(`/mazos/api/partida/${p.game}/versiones`, true), ids = Object.keys(versiones ?? {}).map(Number)
    if (ids.length !== piles.value.length || ids.some((i) => !piles.value.some((m) => m.id === i))) return await reload(true)
    for (const m of piles.value) if (versiones[m.id] !== m.version) { const r = await api.fresh(`/mazos/api/mazo/${m.id}`, true); if (r.mazo) put(r.mazo) }
  } catch { /* se intentará en la siguiente vuelta */ } finally { checking = false }
}
const reload = async (bg = false) => { const d = await attempt(api.fresh(url(), bg)); if (d) { t.data.value = d; seen = Date.now() } }
const put = (m: any) => { piles.value = piles.value.map((x) => (x.id === m.id ? m : x)) }
watch(() => [p.active, p.game], ([on], old) => { if (!on) return; if (!t.data.value || old?.[1] !== p.game) { t.load(); seen = Date.now() } else if (Date.now() - seen > 15_000) check() }, { immediate: true })
const timer = setInterval(() => { if (Date.now() - seen > 55_000) check() }, 60_000)
onBeforeUnmount(() => clearInterval(timer))
async function save() {
  const d = decks.value.find((x) => x.id === add.value!.deck)
  busy.value = true
  const r = await attempt(act('play.addPile', p.game, add.value!.deck, add.value!.name.trim() || d?.titulo))
  busy.value = false
  if (r?.mazo) { add.value = null; piles.value = [...piles.value, { cartas: {}, ...r.mazo }] }
}
</script>
<template>
  <p v-if="t.error.value && !t.data.value" class="empty">{{ t.error.value }}<br /><button class="btn" @click="t.load()">Reintentar</button></p>
  <p v-else-if="!t.data.value" class="soft">Cargando la mesa…</p>
  <template v-else>
    <div class="row wrap top"><button v-if="gm && !add" class="btn main" :disabled="!decks.length" @click="add = { deck: decks[0]?.id, name: '' }"><Icon n="plus" />Poner un mazo</button>
      <form v-if="add" class="row wrap" @submit.prevent="save"><select v-model="add.deck" class="field" aria-label="Baraja"><option v-for="d in decks" :key="d.id" :value="d.id">{{ d.titulo }} ({{ d.total_cartas }} cartas)</option></select><input v-model="add.name" class="field" style="width: 200px" maxlength="120" placeholder="Nombre (opcional)" aria-label="Nombre del mazo" /><button class="btn main" :disabled="busy">Poner en la mesa</button><button type="button" class="btn quiet" @click="add = null">Cancelar</button></form>
      <span class="grow" /><button class="ico" title="Actualizar" aria-label="Actualizar" @click="reload()"><Icon n="clock" /></button><button class="btn quiet" @click="open({ kind: 'decks', title: 'Mis barajas' })"><Icon n="cards" />Mis barajas</button></div>
    <div class="piles"><DeckPile v-for="m in piles" :key="m.id" :pile="m" :gm="gm" :place="place" :placed="placed" :placing="placing" @place="(c, t) => emit('place', m.id, c, t)" @change="put" @gone="piles = piles.filter((x) => x.id !== m.id)" /></div>
    <p v-if="!piles.length" class="empty">{{ gm ? 'No hay cartas en la mesa. Pon un mazo para repartir y jugar.' : 'Dirección todavía no ha puesto ningún mazo en la mesa.' }}</p>
  </template>
</template>
<style scoped>.piles { display: grid; gap: 14px; margin-top: 14px } .wrap { flex-wrap: wrap }</style>
