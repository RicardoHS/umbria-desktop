<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { act, api } from '../lib/api'
import { CARDS, fighterName, initCard, life, lifeEdit, stateSpan } from '../lib/play-combat'
import { abs, text } from '../lib/sanitize'
import { attempt, toast, useCached } from '../lib/store'
import CombatAdd from './CombatAdd.vue'
import CombatGroups from './CombatGroups.vue'
import CombatState from './CombatState.vue'
import Icon from './Icon.vue'
import PlayAsk from './PlayAsk.vue'

/** Combate completo en 340 px: lista de la escena, turnos, iniciativas, vida y estados. */
const p = withDefaults(defineProps<{ game: number; scene?: number; id?: number; compact?: boolean; active?: boolean }>(), { active: true })
const emit = defineEmits<{ sheet: [number]; title: [string]; pick: [number] }>()
const cur = ref(p.id ?? 0), turn = ref(0), data = ref<any>(null), error = ref(''), busy = ref(false), loading = ref(false)
const more = ref(0), adding = ref(false), grouping = ref(false), create = ref<{ title: string; pcs: boolean; fixed: boolean } | null>(null), draft = ref<Record<string, string>>({}), asCard = ref<Record<number, boolean>>({})
const list = useCached(() => (p.scene ? `/partidas/api/combates/listado/${p.game}?escena_id=${p.scene}` : null), 30_000)
const L = computed(() => list.data.value), c = computed(() => data.value?.combate), gm = computed(() => !!data.value?.director), last = computed(() => !turn.value || turn.value === c.value?.ultimo_turno)
const can = (a: any) => gm.value || a.permiso
const rows = computed(() => (c.value?.turno?.iniciativas ?? []).map((i: any) => ({ ...i, card: initCard(i), list: i.acciones.filter((a: any) => a.visible || can(a)) })).filter((i: any) => i.list.length))
const all = computed<any[]>(() => (c.value?.turno?.iniciativas ?? []).flatMap((i: any) => i.acciones)), now = computed(() => rows.value.flatMap((i: any) => i.list).find((a: any) => !a.finalizada)?.id)
const item = computed(() => L.value?.combates?.find((x: any) => x.id === cur.value))
const at = computed(() => Number(c.value?.turno?.numero ?? 0)), nums = computed<number[]>(() => c.value?.numeros ?? [])

const path = (t = turn.value) => `/combates/get-combate/${cur.value}?ligero=1&turno=${t}`
// La vida se toca a golpes seguidos: se junta todo en una sola petición.
const saving = new Map<number, { t: any; a: any; old: [any, any] }>()
let got = 0
function take(d: any) { data.value = d; error.value = ''; got = Date.now(); if (d?.combate?.titulo) emit('title', d.combate.titulo) }
/** Primero lo guardado, para abrir al instante; después lo del servidor. */
async function load(quiet = false) {
  const url = cur.value && path()
  if (!url || (quiet && (saving.size || loading.value))) return
  loading.value = true
  try {
    if (!data.value) { const r = await api.cached(url, 1e12, quiet); if (url === path()) take(r.data); if (Date.now() - r.ts < 3000) return }
    const d = await api.fresh(url, quiet)
    if (url === path() && !saving.size) take(d)
  } catch (e: any) { if (!quiet || !data.value) error.value = e.message } finally { loading.value = false }
}
function go(id: number) { flush(); cur.value = id; turn.value = 0; data.value = null; error.value = ''; more.value = 0; emit('pick', id); id ? load() : list.load() }
function show(n: number) { flush(); turn.value = n === c.value?.ultimo_turno ? 0 : n; load() }
const wake = () => { if (!p.active) return; if (!cur.value || !L.value) list.load(); if (cur.value && Date.now() - got > 10_000) load(true) }
watch(() => p.active, wake, { immediate: true })
watch(() => [p.scene, p.game], () => { if (!p.id) go(0) })
watch(() => p.id, (v) => { if (v && v !== cur.value) go(v) })
// Un combate cambia mientras se mira, pero una vez por minuto basta y la web no lo nota.
let timer: any
onMounted(() => { timer = setInterval(() => { if (p.active && cur.value && document.visibilityState === 'visible' && Date.now() - got > 55_000) load(true) }, 60_000) })
onBeforeUnmount(() => { clearInterval(timer); flush() })

async function run<T>(f: () => Promise<T>): Promise<T | undefined> { if (busy.value) return; busy.value = true; try { return await attempt(f()) } finally { busy.value = false } }
const and = async (f: Promise<any>) => { const r = await f; await load(); return r ?? true }

function setLife(a: any, field: 'now' | 'max', v: number | null) {
  delete draft.value[`${field}${a.participante_id}`]
  if (v === null || (field === 'max' && v <= 0)) return
  const n = life(a.vida_actual ?? 0, a.vida_maxima ?? 0, field, v), s = saving.get(a.participante_id)
  if (n.now === a.vida_actual && n.max === a.vida_maxima) return
  if (n.max <= 0) return toast('La vida máxima tiene que ser mayor que cero.', true)
  clearTimeout(s?.t)
  saving.set(a.participante_id, { a, old: s?.old ?? [a.vida_actual, a.vida_maxima], t: setTimeout(() => sendLife(a.participante_id), 700) })
  a.vida_actual = n.now; a.vida_maxima = n.max
}
async function sendLife(who: number) {
  const s = saving.get(who)
  if (!s) return
  clearTimeout(s.t)
  const sent = [s.a.vida_actual, s.a.vida_maxima]
  try { await act('play.setLife', cur.value, who, ...sent) } catch (e: any) { if (saving.get(who) === s) [s.a.vida_actual, s.a.vida_maxima] = s.old; toast(`No se ha guardado la vida de ${s.a.descripcion}: ${e.message}`, true) }
  if (saving.get(who) === s) saving.delete(who)
}
function flush() { for (const k of [...saving.keys()]) sendLife(k) }
const key = (f: string, a: any) => `${f}${a.participante_id ?? a.id}`
const lifeKey = (a: any, f: 'now' | 'max', e: Event) => setLife(a, f, lifeEdit((e.target as HTMLInputElement).value, (f === 'now' ? a.vida_actual : a.vida_maxima) ?? 0))

const done = (a: any) => run(async () => { await act('play.actDone', cur.value, a.id, !a.finalizada); a.finalizada = !a.finalizada })
const visible = (a: any) => run(async () => { await act('play.actVisible', cur.value, a.id, !a.visible); a.visible = !a.visible })
const rename = (a: any, v: string) => { const t = v.trim(); if (t && t !== a.descripcion) run(async () => { await act('play.actName', cur.value, a.id, t); a.descripcion = t }) }
const setInit = (i: any, v: string, card = false) => { if (v !== '' && Number(v) !== Number(i.numero)) run(() => and(act('play.setInit', cur.value, i.id, Number(v), card ? 'carta' : 'numero'))) }
const roll = () => run(async () => { flush(); take(await act('play.rollInit', cur.value, at.value)) })
const addTurn = () => run(async () => { flush(); await act('play.addTurn', cur.value); turn.value = 0; await load() })
const delTurn = () => run(async () => { flush(); await act('play.delTurn', cur.value, at.value); turn.value = 0; await load() })
const kill = (id: number) => run(async () => { await act('play.delCombat', p.game, id); toast('Combate borrado.'); if (cur.value === id) go(0); else await list.load() })
const activate = (id: number) => run(async () => { await act('play.activeCombat', p.game, p.scene, id); const l = L.value; list.data.value = { ...l, combate_activo_id: id, combates: l.combates.map((x: any) => ({ ...x, activo: x.id === id })) } })
const make = () => run(async () => {
  const f = create.value!, r = await act('play.newCombat', p.game, f.title.trim() || 'Combate', p.scene, f)
  if (!r?.combateId) throw new Error(r?.mensaje || 'No se ha podido crear el combate.')
  create.value = null; api.fresh(`/partidas/api/combates/listado/${p.game}?escena_id=${p.scene}`).then((d) => { list.data.value = d }).catch(() => {}); go(r.combateId)
})
const pct = (a: any) => `${Math.max(0, Math.min(100, (a.vida_actual / a.vida_maxima) * 100))}%`
</script>
<template>
  <div class="fight" :class="{ compact }" :aria-busy="loading">
    <!-- Lista de la escena -->
    <template v-if="!cur">
      <p v-if="!scene" class="empty">Los combates pertenecen a una escena. Elige una para verlos.</p>
      <template v-else>
        <p v-if="list.error.value" class="note" role="alert">{{ list.error.value }} <button class="btn" @click="list.load()">Reintentar</button></p>
        <p v-if="!L && list.loading.value" class="soft">Cargando combates…</p>
        <div v-if="L?.combates?.length" class="list" style="margin-top: 0">
          <div v-for="x in L.combates" :key="x.id" class="it">
            <button class="row grow" @click="go(x.id)"><Icon n="sword" /><span class="grow cut">{{ x.titulo || 'Combate' }}</span><span v-if="x.activo" class="chip on">Activo</span></button>
            <template v-if="L.director && !L.combate_controlado_por_tablero">
              <button class="ico" :title="x.activo ? 'Desactivar' : 'Activar en la escena'" :aria-label="x.activo ? 'Desactivar' : 'Activar'" :disabled="busy" @click="activate(x.activo ? 0 : x.id)"><Icon :n="x.activo ? 'star' : 'check'" /></button>
              <PlayAsk icon-only label="Borrar combate" ask="¿Borrar el combate y sus turnos?" yes="Borrar" :disabled="busy" @yes="kill(x.id)" />
            </template>
          </div>
        </div>
        <p v-else-if="L" class="empty">No hay combates en esta escena.</p>
        <p v-if="L?.director && L.combate_controlado_por_tablero" class="hint" style="margin-top: 8px">Un tablero abierto en la escena decide qué combate está activo.</p>
        <form v-if="create" class="new" @submit.prevent="make">
          <label class="f">Título<input v-model="create.title" class="field" maxlength="250" placeholder="Emboscada en el puente" /></label>
          <label class="c"><input v-model="create.pcs" type="checkbox" />Añadir a los personajes jugadores</label>
          <label class="c"><input v-model="create.fixed" type="checkbox" />Conservar la iniciativa en todos los turnos</label>
          <div class="row"><button class="btn main" :disabled="busy">Crear</button><button type="button" class="btn quiet" @click="create = null">Cancelar</button></div>
        </form>
        <button v-else-if="L?.director && !L.tablero_activo" class="btn" style="margin-top: 10px" @click="create = { title: '', pcs: true, fixed: false }"><Icon n="plus" />Nuevo combate</button>
      </template>
    </template>

    <!-- Un combate -->
    <template v-else>
      <div class="row head">
        <button v-if="scene" class="ico" title="Todos los combates" aria-label="Volver a la lista" @click="go(0)"><Icon n="back" /></button>
        <strong class="grow cut">{{ c?.titulo ?? 'Combate' }}</strong><span v-if="item?.activo" class="chip on">Activo</span>
        <button class="ico" title="Actualizar" aria-label="Actualizar" :disabled="loading" @click="flush(); load()"><Icon n="clock" /></button>
      </div>
      <p v-if="error" class="note" role="alert">{{ error }} <button class="btn" @click="load()">Reintentar</button></p>
      <p v-else-if="!c" class="soft">Cargando combate…</p>
      <template v-if="c">
        <div class="row turns">
          <button class="ico" aria-label="Turno anterior" title="Turno anterior" :disabled="nums.indexOf(at) <= 0" @click="show(nums[nums.indexOf(at) - 1])"><Icon n="back" /></button>
          <span aria-live="polite">Turno <b>{{ at }}</b><span v-if="!last" class="soft"> de {{ c.ultimo_turno }}</span></span>
          <button class="ico" aria-label="Turno siguiente" title="Turno siguiente" :disabled="nums.indexOf(at) >= nums.length - 1" @click="show(nums[nums.indexOf(at) + 1])"><Icon n="next" /></button>
          <span class="grow" />
          <template v-if="gm"><button class="btn" :disabled="busy" title="Tirar iniciativas" aria-label="Tirar iniciativas" @click="roll"><Icon n="dice" /><template v-if="!compact">Iniciativas</template></button><button class="btn main" :disabled="busy" title="Empezar un turno nuevo" @click="addTurn">Turno nuevo</button></template>
        </div>
        <ol class="inits">
          <li v-for="i in rows" :key="i.id">
            <div class="ini">
              <template v-if="i.permiso_editar">
                <select v-if="i.card || asCard[i.id]" class="field" aria-label="Carta de iniciativa" :disabled="busy" :value="i.card?.value ?? ''" @change="setInit(i, ($event.target as HTMLSelectElement).value, true)"><option value="" disabled>Carta…</option><option v-for="k in CARDS" :key="k.value" :value="k.value">{{ k.name }}</option></select>
                <input v-else class="field" inputmode="decimal" aria-label="Iniciativa" :title="text(i.descripcion)" placeholder="Ini" :value="i.descripcion === 'Sin INI' ? '' : Number(i.numero)" :disabled="busy" @focus="($event.target as HTMLInputElement).select()" @keydown.enter="($event.target as HTMLElement).blur()" @change="setInit(i, ($event.target as HTMLInputElement).value.trim())" />
                <button v-if="gm && !i.card" class="ico" :title="asCard[i.id] ? 'Usar un número' : 'Usar una carta'" :aria-label="asCard[i.id] ? 'Usar un número' : 'Usar una carta'" @click="asCard[i.id] = !asCard[i.id]"><Icon :n="asCard[i.id] ? 'list' : 'cards'" /></button>
              </template>
              <b v-else :title="text(i.descripcion)">{{ i.card?.name ?? (Number(i.numero) || '–') }}</b>
              <img v-if="i.card" :src="abs(i.card.img)" :alt="i.card.name" loading="lazy" />
            </div>
            <div class="acts">
              <div v-for="a in i.list" :key="a.id" class="who" :class="{ off: a.finalizada, now: a.id === now, dead: a.muerta, hid: !a.visible }">
                <div class="row">
                  <button class="tick" :disabled="!can(a) || busy" :aria-pressed="a.finalizada" :title="a.finalizada ? 'Ya ha actuado' : 'Marcar que ha actuado'" :aria-label="`${fighterName(a)}: ${a.finalizada ? 'ya ha actuado' : 'marcar que ha actuado'}`" @click="done(a)"><Icon v-if="a.finalizada" n="check" /></button>
                  <img class="av s" :src="abs(a.personaje_img || '/static/assets/images/umbria-logo.png')" alt="" loading="lazy" />
                  <button class="grow name" :title="a.visible ? undefined : 'Oculto para los jugadores'" :aria-expanded="more === a.id" @click="more = more === a.id ? 0 : a.id"><span class="cut">{{ fighterName(a) }}</span><small v-if="!a.visible" class="soft">Oculto</small></button>
                  <span v-if="a.vida_maxima" class="hp" :title="`Vida ${a.vida_actual} de ${a.vida_maxima}`">{{ a.vida_actual }}<span class="soft">/{{ a.vida_maxima }}</span></span>
                </div>
                <div v-if="a.vida_maxima" class="meter" role="progressbar" aria-label="Vida" :aria-valuenow="a.vida_actual" aria-valuemin="0" :aria-valuemax="a.vida_maxima"><span :style="{ width: pct(a) }" :class="{ low: a.vida_actual * 3 <= a.vida_maxima }" /></div>
                <div v-if="a.estados?.length || a.ficha_resumida?.length" class="chips tags">
                  <span v-for="s in a.estados" :key="`s${s.id}`" class="chip" :title="s.explicacion ? text(s.explicacion) : undefined">{{ s.descripcion }}<small>{{ stateSpan(s, at) }}</small><b v-if="Number(s.turno_final) === at" title="Acaba este turno">!</b></span>
                  <span v-for="f in a.ficha_resumida" :key="`f${f.id}`" class="soft fld">{{ f.etiqueta }} <b>{{ text(String(f.valor ?? '')) }}</b></span>
                </div>
                <div v-if="more === a.id" class="more">
                  <div v-if="can(a)" class="row life"><span class="soft">Vida</span>
                    <button class="btn" aria-label="Quitar un punto de vida" @click="setLife(a, 'now', (a.vida_actual ?? 0) - 1)">−</button>
                    <input class="field" aria-label="Vida actual; admite +3 o -2" title="Escribe un valor, o +3 y -2 para sumar o restar" :value="draft[key('now', a)] ?? a.vida_actual ?? ''" @input="draft[key('now', a)] = ($event.target as HTMLInputElement).value" @keydown.enter="($event.target as HTMLElement).blur()" @blur="lifeKey(a, 'now', $event)" />
                    <button class="btn" aria-label="Sumar un punto de vida" @click="setLife(a, 'now', (a.vida_actual ?? 0) + 1)">+</button>
                    <span class="soft">de</span><input class="field" aria-label="Vida máxima" :value="draft[key('max', a)] ?? a.vida_maxima ?? ''" @input="draft[key('max', a)] = ($event.target as HTMLInputElement).value" @keydown.enter="($event.target as HTMLElement).blur()" @blur="lifeKey(a, 'max', $event)" />
                  </div>
                  <CombatState v-if="can(a)" :action="a" :states="c.estados ?? []" :turn="at" @done="a.estados = $event" />
                  <label v-if="can(a)" class="f">Nombre en el combate<input class="field" maxlength="250" :value="a.descripcion" :disabled="busy" @keydown.enter="($event.target as HTMLElement).blur()" @change="rename(a, ($event.target as HTMLInputElement).value)" /></label>
                  <div class="row wrap">
                    <button v-if="a.personaje_id && a.puede_ver_ficha" class="btn" @click="emit('sheet', a.personaje_id)"><Icon n="user" />Ficha</button>
                    <template v-if="gm">
                      <button class="btn" :disabled="busy" @click="visible(a)"><Icon n="eye" />{{ a.visible ? 'Ocultar' : 'Mostrar' }}</button>
                      <button v-if="a.personaje_id && !a.es_jugador" class="btn" :disabled="busy" @click="run(() => and(act('play.copyFighter', cur, a.id)))"><Icon n="plus" />Duplicar</button>
                      <PlayAsk label="Quitar" icon="trash" ask="¿Quitar de este turno y los siguientes?" yes="Quitar" :disabled="busy" @yes="run(() => and(act('play.delFighter', cur, a.id)))" />
                    </template>
                  </div>
                </div>
              </div>
            </div>
          </li>
        </ol>
        <p v-if="!rows.length" class="empty">Este turno no tiene combatientes{{ gm ? '. Añade a quien participe.' : ' visibles.' }}</p>
        <div v-if="gm" class="row wrap foot">
          <button class="btn" @click="adding = true"><Icon n="plus" />Combatientes</button><button class="btn" :disabled="!all.length" @click="grouping = true"><Icon n="user" />Grupos</button>
          <span class="grow" />
          <button v-if="item && L && !L.combate_controlado_por_tablero" class="btn quiet" :disabled="busy" @click="activate(item.activo ? 0 : cur)">{{ item.activo ? 'Desactivar' : 'Activar en la escena' }}</button>
          <PlayAsk v-if="nums.length > 1" quiet label="Borrar turno" :ask="`¿Borrar el turno ${at}?`" yes="Borrar" :disabled="busy" @yes="delTurn" />
        </div>
      </template>
      <CombatAdd v-if="adding && c" :combat="cur" :turn="at" @close="adding = false" @done="adding = false; load()" />
      <CombatGroups v-if="grouping && c" :combat="cur" :groups="c.grupos ?? []" :fighters="all" @close="grouping = false" @done="grouping = false; load()" />
    </template>
  </div>
</template>
<style scoped>
.it { gap: 4px } .new { display: grid; gap: 10px; margin-top: 12px } .head { margin-bottom: 6px } .turns { margin-bottom: 8px; flex-wrap: wrap } .wrap { flex-wrap: wrap }
.inits { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: minmax(0, 1fr); gap: 6px } .inits > li { display: grid; grid-template-columns: 58px minmax(0, 1fr); gap: 8px; align-items: start }
.ini { display: grid; justify-items: center; gap: 2px; padding-top: 5px; font-variant-numeric: tabular-nums } .ini .field { width: 58px; padding: 5px 4px; text-align: center } .ini img { width: 34px; border-radius: 4px } .ini .ico { width: 24px; height: 22px } .ini > b { font-size: 15px; padding-top: 6px }
.acts { display: grid; grid-template-columns: minmax(0, 1fr); gap: 4px } .who { border: 1px solid var(--line); border-radius: 9px; padding: 6px 8px; background: var(--raise) } .who.now { border-color: var(--accent); box-shadow: inset 3px 0 0 var(--accent) } .who.off > .row { opacity: .6 } .who.hid { border-style: dashed } .who.dead .name { text-decoration: line-through }
.tick { width: 20px; height: 20px; border-radius: 6px; border: 1.5px solid var(--faint); display: grid; place-items: center; flex: none } .tick[aria-pressed='true'] { background: var(--accent); border-color: var(--accent); color: var(--on-accent) } .tick svg { width: 14px; height: 14px }
.name { display: flex; align-items: baseline; gap: 6px; min-width: 0; font-weight: 500; padding: 3px 0 } .hp { font-variant-numeric: tabular-nums; font-weight: 600; white-space: nowrap }
.meter { height: 4px; border-radius: 4px; background: var(--line); margin-top: 5px; overflow: hidden } .meter span { display: block; height: 100%; background: var(--good) } .meter .low { background: var(--bad) }
.tags { margin-top: 6px } .tags .chip { padding: 1px 8px } .tags small { font-size: 11px } .fld { font-size: 12px } .more { display: grid; grid-template-columns: minmax(0, 1fr); gap: 10px; margin-top: 10px; padding-top: 10px; border-top: 1px solid var(--line) }
.life { flex-wrap: wrap } .life .field { width: 58px; text-align: center; padding: 5px } .life .btn { padding: 4px 11px } .foot { margin-top: 12px }
.compact .name small { display: none } .compact .more .btn { padding: 4px 8px } .compact .life .field { width: 46px } .compact .life .btn { padding: 4px 9px } .compact .inits > li { gap: 6px }
</style>
