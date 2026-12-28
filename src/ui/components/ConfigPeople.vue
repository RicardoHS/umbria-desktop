<script setup lang="ts">
import { onMounted, reactive, ref } from 'vue'
import { act, api } from '../lib/api'
import { page, prop } from '../lib/game'
import { toast } from '../lib/store'
import { debounce } from '../lib/util'
import Icon from './Icon.vue'

const p = defineProps<{ game: number }>()
type Kind = 'J' | 'V' | 'D'
const KINDS: [Kind, string, string, string][] = [['J', 'Jugadores', 'usuarios-iniciales', 'Todavía no hay jugadores.'], ['V', 'VIP', 'vips-iniciales', 'Nadie tiene pase VIP.'], ['D', 'Dirección', 'directores-iniciales', '']]
const STATES: [string, string][] = [['A', 'Activo'], ['E', 'En espera'], ['S', 'Suplencia'], ['X', 'Abandono'], ['M', 'Personaje muerto'], ['R', 'Rechazado']]
const people = reactive<Record<Kind, any[]>>({ J: [], V: [], D: [] })
const ready = ref(false), error = ref(''), busy = ref(false), ask = ref(''), wanted = reactive<Record<number, string>>({})
async function load() {
  error.value = ''
  try {
    const doc = page(await api.html(`/partidas/configurar-partida/${p.game}?paso=participantes`, 0)), tag = 'partida-participantes-configuracion'
    if (!doc.querySelector(tag)) throw new Error('No tienes permiso para gestionar los participantes, o la web ha cambiado.')
    for (const [k, , attr] of KINDS) people[k] = prop<any[]>(doc, tag, attr, [])
    ready.value = true
  } catch (e: any) { error.value = e.message }
}
onMounted(load)
const status = (u: any) => (u.abandono ? 'X' : u.suplente ? 'S' : u.en_espera ? 'E' : 'A')
async function run(f: () => Promise<any>, done: string) {
  if (busy.value) return false
  busy.value = true
  try { await f(); toast(done); return true } catch (e: any) { toast(e.message, true); return false } finally { busy.value = false; ask.value = '' }
}
async function add(k: Kind, u: any) {
  let r: any
  if (await run(async () => { r = await act('game.addPerson', p.game, k, u.id) }, `${u.username} se ha añadido a la partida.`)) { people[k] = [...people[k].filter((x) => x.id !== u.id), r?.usuario ?? { id: u.id, username: u.username }]; q[k] = ''; found[k] = null }
}
const drop = async (k: Kind, u: any) => { if (await run(() => act('game.dropPerson', p.game, k, u.id), `${u.username} ya no está en la partida.`)) people[k] = people[k].filter((x) => x.id !== u.id) }
/** La respuesta no detalla cómo queda la persona: se vuelve a leer la página. */
const setState = async (k: Kind, u: any) => { if (await run(() => act('game.setPerson', p.game, u.id, k, wanted[u.id]), 'Estado cambiado.')) await load(); delete wanted[u.id] }

const q = reactive<Record<Kind, string>>({ J: '', V: '', D: '' }), found = reactive<Record<Kind, any[] | null>>({ J: null, V: null, D: null })
const search = debounce(async (k: Kind) => {
  const t = q[k].trim()
  if (t.length < 3) { found[k] = null; return }
  try { const r = (await api.cached(`/usuarios/buscar-usuarios/${encodeURIComponent(t)}`, 600_000)).data; if (q[k].trim() === t) found[k] = r } catch (e: any) { toast(e.message, true) }
}, 450)
</script>
<template>
  <p v-if="error" class="note" role="alert">{{ error }} <button class="btn quiet" @click="load">Reintentar</button></p>
  <p v-else-if="!ready" class="empty" role="status">Cargando los participantes…</p>
  <section v-for="[k, t, , none] in ready ? KINDS : []" :key="k" class="kind"><h2>{{ t }}</h2>
    <div v-if="people[k].length" class="list"><div v-for="u in people[k]" :key="u.id"><Icon n="user" /><span class="grow cut"><strong>{{ u.username }}</strong><small v-if="u.bloqueado || u.no_reclutar" class="hint"> · no quiere volver a esta partida</small><small v-else-if="u.en_espera && k !== 'J'" class="hint"> · en espera</small></span>
      <template v-if="ask === `${k}${u.id}`"><span class="soft">¿Quitar de la partida?</span><button class="btn danger" :disabled="busy" @click="drop(k, u)">Quitar</button><button class="btn quiet" @click="ask = ''">Cancelar</button></template>
      <template v-else-if="wanted[u.id] && wanted[u.id] !== status(u) && k === 'J'"><span class="soft">¿Cambiar a «{{ STATES.find(([v]) => v === wanted[u.id])?.[1] }}»?</span><button class="btn" :disabled="busy" @click="setState(k, u)">Cambiar</button><button class="btn quiet" @click="delete wanted[u.id]">Cancelar</button></template>
      <template v-else-if="!u.bloqueado">
        <select v-if="k === 'J'" class="field" :aria-label="`Estado de ${u.username}`" :value="status(u)" @change="wanted[u.id] = ($event.target as HTMLSelectElement).value"><option v-for="[v, l] in STATES" :key="v" :value="v">{{ l }}</option></select>
        <button class="btn quiet" :disabled="k === 'D' && people.D.length < 2" :title="k === 'D' && people.D.length < 2 ? 'Tiene que quedar al menos una persona en la dirección' : ''" @click="ask = `${k}${u.id}`">Quitar</button></template></div></div>
    <p v-else class="hint">{{ none }}</p>
    <div class="who"><input v-model="q[k]" class="field" type="search" :placeholder="`Añadir a ${t}: escribe al menos 3 letras del nombre`" :aria-label="`Buscar a quién añadir a ${t}`" @input="search(k)" />
      <div v-if="found[k]" class="list"><button v-for="u in found[k]!.slice(0, 12)" :key="u.id" :disabled="busy || people[k].some((x) => x.id === u.id && status(x) === 'A')" @click="add(k, u)"><Icon n="plus" /><span class="grow cut">{{ u.username }}</span></button><p v-if="!found[k]!.length" class="soft">No hay nadie con ese nombre.</p></div></div>
  </section>
  <p v-if="ready" class="hint" style="margin-top: 18px">Quien pide plaza te escribe por mensaje privado: se acepta o rechaza desde ese mensaje.</p>
</template>
<style scoped>.kind + .kind { margin-top: 28px } h2 { font-size: 15px } .who { margin-top: 10px; max-width: 460px } .kind .list { margin-top: 8px }</style>
