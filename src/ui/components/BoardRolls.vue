<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { act, api } from '../lib/api'
import { veil } from '../../core/rolls'
import { said } from '../lib/board'
import { parse, problem } from '../lib/play-dice'
import type { SavedRoll } from '../lib/saved-dice'
import type { BoardStore } from '../lib/board-store'
import { abs } from '../lib/sanitize'
import { useCached } from '../lib/store'
import { when } from '../lib/util'
import Icon from './Icon.vue'
import SavedRolls from './SavedRolls.vue'

const p = defineProps<{ s: BoardStore; bump: number; active: boolean }>(), s = p.s
interface Group { clave: string; tipo: string; numero?: number; n: number; mas?: boolean; list?: any[]; busy?: boolean }
const groups = ref<Group[]>([]), openKey = ref(''), last = ref(0), error = ref(''), ready = ref(false), rolling = ref(false), own = ref(false)
const who = useCached<any[]>(() => `/tableros3/personajes/${s.id}`, 600_000), pj = ref(0), formula = ref('1d20'), reason = ref('')
const merge = (a: any[], b: any[]) => [...new Map([...a, ...b].map(veil).map((x) => [x.id, x])).values()].sort((x, y) => x.id - y.id)
const url = (x = '') => `/tableros3/tiradas/${s.id}${x}`
/** La primera vez trae el turno actual; después, solo lo que haya tras la última. */
async function load() {
  error.value = ''
  try {
    const d = await api.fresh(url(last.value ? `?desde=${last.value}` : ''))
    groups.value = d.grupos.map((g: Group) => ({ ...g, ...(({ list, mas }) => ({ list, mas }))(groups.value.find((x) => x.clave === g.clave) ?? { list: undefined, mas: false }) }))
    for (const g of groups.value) {
      const l = d.tiradas.filter((t: any) => t.grupo === g.clave).map(veil), current = g.tipo === 'tablero' || g.numero === d.turno_actual
      if (current && !g.list) { g.list = l; g.mas = d.mas } else if (g.list) g.list = merge(g.list, l)
      if (current && !ready.value) openKey.value = g.clave
    }
    last.value = Math.max(last.value, d.ultimo_id || 0); ready.value = true
  } catch (e: any) { error.value = e.message }
}
async function more(g: Group) {
  g.busy = true
  try { const d = await api.fresh(url(`/grupo?clave=${g.clave}${g.list?.length ? `&antes=${g.list[0].id}` : ''}`)); g.list = merge(d.tiradas, g.list ?? []); g.mas = !!d.mas } catch (e: any) { error.value = e.message } finally { g.busy = false }
}
const toggle = (g: Group) => { openKey.value = openKey.value === g.clave ? '' : g.clave; if (openKey.value && !g.list) more(g) }
const valid = computed(() => formula.value.length <= 250 && /\d|carta/i.test(formula.value) && !problem(parse(formula.value)))
const pick = (x: SavedRoll) => { formula.value = x.formula; reason.value = x.motivo || x.name }
async function roll() {
  if (!valid.value || !pj.value || rolling.value) return
  rolling.value = true; error.value = ''
  try {
    const r = said(await act('board.roll', s.id, pj.value, reason.value, formula.value.trim()), 'tiradas_tablero')
    reason.value = ''; s.live.send({ evento: 'tiradas-actualizadas', ids: r.tiradas_tablero }); await load()
  } catch (e: any) { error.value = e.message } finally { rolling.value = false }
}
onMounted(() => { load(); who.load() })
watch(who.data, (l) => { pj.value ||= (l?.find((x) => x.por_defecto) ?? l?.[0])?.id ?? 0 })
watch(() => p.bump, () => { if (p.active) load() })
const dice = (t: any) => (t.resumen?.grupos ?? []).flatMap((g: any) => [...(g.dados ?? []).map((d: any) => ({ t: `${d.signo === '-' ? '−' : ''}${d.valor}`, off: d.incluido === false || g.guardada === false, title: d.caras ? `d${d.caras}` : '' })), ...(g.cartas ?? []).map((c: any) => ({ t: c.nombre, off: false, title: 'Carta' })), ...(g.modificador ? [{ t: g.modificador > 0 ? `+${g.modificador}` : String(g.modificador), off: false, title: 'Modificador' }] : [])])
const name = (g: Group) => (g.tipo === 'turno' ? `Turno ${g.numero}` : g.tipo === 'anteriores' ? 'Anteriores' : 'Tiradas del tablero')
const mine = (l: any[] = []) => (own.value ? l.filter((t) => t.usuario_id === s.board.value!.usuario_id) : l)
</script>
<template>
  <form v-if="who.data.value?.length" class="box" @submit.prevent="roll">
    <SavedRolls :game="s.board.value?.partida_id ?? 0" :formula="formula.trim()" :motivo="reason" open :busy="rolling || !pj" :bad="!valid" @pick="pick" @roll="(x) => { pick(x); roll() }" />
    <div class="row"><select v-model="pj" class="field grow" aria-label="Personaje que tira"><option v-for="c in who.data.value" :key="c.id" :value="c.id">{{ c.nombre }}</option></select><input v-model="formula" class="field" style="width: 96px" aria-label="Dados" placeholder="2d6+3" /></div>
    <div class="row"><input v-model="reason" class="field grow" maxlength="120" aria-label="Motivo" placeholder="Motivo (opcional)" /><button class="btn main" :disabled="!valid || rolling"><Icon n="dice" />Tirar</button></div>
  </form>
  <p v-if="error" class="note">{{ error }} <button class="btn quiet" @click="load">Reintentar</button></p>
  <label v-if="ready" class="c soft" style="margin: 10px 0 4px"><input v-model="own" type="checkbox" />Solo las mías</label>
  <p v-if="!ready && !error" class="soft">Cargando tiradas…</p>
  <section v-for="g in [...groups].reverse()" :key="g.clave">
    <button class="row head" :aria-expanded="openKey === g.clave" @click="toggle(g)"><Icon :n="openKey === g.clave ? 'down' : 'next'" /><strong class="grow">{{ name(g) }}</strong><span class="soft">{{ g.n }}</span></button>
    <template v-if="openKey === g.clave">
      <div v-for="t in [...mine(g.list)].reverse()" :key="t.id" class="roll"><img class="av s" :src="abs(t.avatar)" alt="" loading="lazy" /><span class="grow"><template v-if="t.oculta">Tirada oculta</template><template v-else><strong>{{ t.nombre }}</strong> <span class="soft">{{ t.motivo }}</span><span class="chips"><span v-for="(d, i) in dice(t)" :key="i" class="d" :title="d.title" :class="{ off: d.off }">{{ d.t }}</span></span><small class="soft">{{ when(t.fecha) }}<template v-if="t.resumen?.texto"> · {{ t.resumen.texto }}</template></small></template></span><b v-if="!t.oculta && t.resumen?.total != null" :class="t.resumen.estado">{{ t.resumen.total }}</b></div>
      <p v-if="g.busy" class="soft">Cargando…</p><button v-else-if="g.mas" class="btn quiet" @click="more(g)">Ver anteriores</button>
      <p v-if="g.list && !mine(g.list).length" class="hint" style="padding: 6px 8px">Sin tiradas.</p>
    </template>
  </section>
</template>
<style scoped>.box { display: grid; gap: 6px } .head { width: 100%; padding: 8px 4px } .head svg { width: 14px } .off { opacity: .4; text-decoration: line-through } .roll { align-items: flex-start } .roll b { min-width: 0 } b.ok { color: var(--good) } b.ko { color: var(--bad) } small { display: block }</style>
