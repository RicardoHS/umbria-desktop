<script setup lang="ts">
import { computed, onMounted, onScopeDispose, ref, shallowRef } from 'vue'
import { missingRolls } from '../../core/lead'
import type { Msg } from '../../core/types'
import type { Turn } from '../../core/turns'
import { api, on } from '../lib/api'
import { sceneMenu } from '../lib/menus'
import { open, useCached } from '../lib/store'
import { when } from '../lib/util'
import Face from './Face.vue'
import Shut from './Shut.vue'

/** Lo que un director necesita saber sin abrir escena por escena. Una sola petición a la web; lo demás sale de la copia local. */
const p = defineProps<{ game: number }>()
const part = useCached(() => `/partidas/api/get-participacion-partida/${p.game}`, 600_000), pjs = useCached(() => `/partidas/api/get-pjs-cinta/${p.game}`, 600_000)
const recent = shallowRef<{ id: number; title: string; last: number; msgs: Msg[] }[]>([]), turns = ref<Turn[]>([])
const load = async () => { recent.value = await api.recent(p.game); turns.value = (await api.turns()).filter((t) => t.game === p.game) }
onMounted(() => { part.load(); pjs.load(); load() })
const players = computed(() => (pjs.data.value ?? []).filter((c: any) => c.jugadores?.length) as any[])
const people = computed(() => (part.data.value?.filas ?? []).filter((f: any) => !f.direccion).map((f: any) => {
  const chars = players.value.filter((c) => f.personajes?.includes(c.nombre)), id = chars[0]?.jugadores?.[0]?.id
  return { ...f, chars, id, days: f.ultimo ? Number(f.dias_sin_escribir) || 0 : Infinity }
}).sort((a: any, b: any) => b.days - a.days))
const top = computed(() => Math.max(1, ...people.value.map((f: any) => f.mensajes)))
const ids = computed(() => new Set<number>(players.value.map((c) => c.id)))
const rolls = computed(() => recent.value.flatMap((s) => missingRolls(s.id, s.msgs, ids.value).map((m) => ({ ...m, title: s.title }))).sort((a, b) => b.when - a.when))
/** Escenas abiertas: quién escribió por última vez y a quién le falta desde el último mensaje de dirección. */
const scenes = computed(() => recent.value.map((s) => {
  const i = s.msgs.findLastIndex((m) => !ids.value.has(m.emisor.id_personaje ?? 0)), since = new Set(s.msgs.slice(i + 1).map((m) => m.emisor.id_personaje))
  const waited = i >= 0 ? s.msgs[i].destinatarios.filter((d) => ids.value.has(d.id) && !since.has(d.id)) : []
  return { ...s, by: s.msgs.at(-1)?.emisor, waited, mine: turns.value.some((t) => t.id === s.id) }
}).sort((a, b) => Number(b.mine) - Number(a.mine) || a.last - b.last))
onScopeDispose(on('turns', load))
const write = (f: any) => open({ kind: 'inbox', title: 'Mensajes', q: new URLSearchParams({ to: String(f.id), name: f.nombre }).toString() })
const go = (id: number, title: string, message?: number) => open({ kind: 'scene', scene: id, game: p.game, title, message })
const late = (f: any) => f.retraso || f.days >= 7
</script>
<template>
  <p v-if="part.error.value" class="note">{{ part.error.value }}</p>
  <h2>Quién lleva días sin escribir</h2>
  <div class="list"><div v-for="f in people" :key="f.nombre" class="pp"><span class="fs"><Face v-for="c in f.chars.slice(0, 3)" :key="c.id" :src="c.imagen" :name="c.nombre" /><Face v-if="!f.chars.length" :name="f.nombre" /></span><span class="grow"><strong class="cut">{{ f.personajes?.join(', ') || f.nombre }}</strong><span class="soft cut">{{ f.nombre }}</span></span>
    <span class="mt" :title="`${f.mensajes} mensajes en ${part.data.value?.dias ?? 30} días`"><span :style="{ width: `${(f.mensajes / top) * 100}%` }" /></span><span class="num">{{ f.mensajes }}</span><span class="dy" :class="{ late: late(f) }">{{ f.days === Infinity ? 'Aún no ha escrito' : f.days ? `${f.days} ${f.days === 1 ? 'día' : 'días'}` : 'Hoy' }}</span><button v-if="f.id" class="btn quiet" @click="write(f)">Escribirle</button></div>
    <p v-if="part.data.value && !people.length" class="soft">Todavía no hay jugadores.</p><p v-if="!part.data.value && !part.error.value" class="soft">Cargando…</p></div>

  <h2>Tiradas que parecen pendientes</h2>
  <div v-if="rolls.length" class="list"><button v-for="r in rolls" :key="r.msg" v-menu="() => sceneMenu({ id: r.scene, game, title: r.title })" @click="go(r.scene, r.title, r.msg)"><span class="grow"><strong class="cut">{{ r.names.join(', ') }}</strong><span class="soft cut">{{ r.asked }}</span></span><span class="soft"><Shut :id="r.scene" />{{ r.title }}, {{ when(r.when) }}</span></button></div>
  <p v-else class="hint">Ninguna en lo que está guardado en este equipo. Se deduce del texto: mensajes que piden una tirada y destinatarios que no han tirado después.</p>

  <h2>Escenas en marcha</h2>
  <div v-if="scenes.length" class="list"><button v-for="s in scenes" :key="s.id" v-menu="() => sceneMenu({ id: s.id, game, title: s.title })" @click="go(s.id, s.title)"><Face :src="s.by?.url" :name="s.by?.nombre" class="by" /><span class="grow"><strong class="cut"><Shut :id="s.id" />{{ s.title }}</strong><span class="soft cut">Lo último es de {{ s.by?.nombre }}, {{ when(s.last) }}</span></span>
    <span v-if="s.waited.length" class="fs small" :title="`Sin responder a dirección: ${s.waited.map((d) => d.nombre).join(', ')}`"><Face v-for="d in s.waited.slice(0, 6)" :key="d.id" :src="d.imagen" :name="d.nombre" /></span><span v-if="s.mine" class="chip on">Te toca</span><span v-else-if="s.waited.length" class="soft">{{ s.waited.length === 1 ? 'Falta 1' : `Faltan ${s.waited.length}` }}</span></button></div>
  <p v-else class="hint">No hay escenas con movimiento guardadas en este equipo. Ábrelas o descarga la partida para verlas aquí.</p>
</template>
<style scoped>h2 { font-size: 15px; margin: 28px 0 0 } h2:first-of-type { margin-top: 8px } .cut { display: block } .grow { min-width: 0 } .fs { display: flex } .fs .face { width: 38px; height: 38px; border-radius: 50%; font-size: 13px; box-shadow: 0 0 0 2px var(--main) } .fs .face + .face { margin-left: -14px } .fs.small .face { width: 26px; height: 26px; font-size: 9px } .fs.small .face + .face { margin-left: -8px } .by { width: 38px; height: 44px; border-radius: 9px; font-size: 13px } .mt { width: 110px; height: 8px; border-radius: 4px; background: var(--hover); overflow: hidden } .mt span { display: block; height: 100%; background: var(--accent) } .num { width: 28px; text-align: right; font-variant-numeric: tabular-nums } .dy { width: 142px; text-align: right; color: var(--soft) } .late { color: var(--alert); font-weight: 600 } @container view (max-width: 700px) { .mt, .num { display: none } }</style>
