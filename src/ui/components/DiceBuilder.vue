<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { act } from '../lib/api'
import { formula as write, MODS, parse, PRESETS, problem, sample, served, type Mod, type Sample, type Term } from '../lib/play-dice'
import { abs } from '../lib/sanitize'
import type { SavedRoll } from '../lib/saved-dice'
import Icon from './Icon.vue'
import SavedRolls from './SavedRolls.vue'

/** Constructor de tiradas. `v-model` no hace falta: emite `use` con la fórmula y el motivo cuando se acepta. */
const p = withDefaults(defineProps<{ game: number; formula?: string; motivo?: string; action?: string; busy?: boolean; cards?: boolean }>(), { formula: '1d20', motivo: '', action: 'Tirar', cards: true })
const hidden = defineModel<boolean>('hidden')
const emit = defineEmits<{ use: [{ formula: string; motivo: string; hidden: boolean }]; change: [{ formula: string; motivo: string }] }>()
const r = ref(parse(p.formula)), motivo = ref(p.motivo), ops = ref(false), show = ref<Sample | null>(null), real = ref<any[] | null>(null), error = ref(''), trying = ref(false)
const out = computed(() => write(r.value)), bad = computed(() => problem(r.value))
watch(() => p.formula, (v) => { if (v !== undefined && v !== out.value) r.value = parse(v) })
watch(() => p.motivo, (v) => { motivo.value = v })
watch([out, motivo], () => { show.value = null; real.value = null; error.value = ''; emit('change', { formula: out.value, motivo: motivo.value }) })
function die(f: number) {
  const same = r.value.terms.find((t) => t.kind === 'die' && t.faces === String(f) && t.op !== '-') as any
  if (same) same.count++
  else r.value.terms.push({ kind: 'die', count: 1, faces: String(f), op: '+' })
}
/** Silueta de cada dado, para distinguirlos de un vistazo. */
const SHAPES: [number, string][] = [[4, 'M20 4L38 35H2z'], [6, 'M6 6h28v28H6z'], [8, 'M20 2l16 18-16 18L4 20z'], [10, 'M20 2l17 16v5L20 38 3 23v-5z'], [12, 'M20 2l17.500 12.700-6.700 20.600H9.200L2.500 14.700z'], [20, 'M20 2l16 9v18l-16 9-16-9V11z'], [100, 'M20 2a18 18 0 100 36 18 18 0 000-36z']]
const custom = () => r.value.terms.push({ kind: 'custom', count: 1, values: ['', ''], op: '+' })
const card = () => { const c = r.value.terms.find((t) => t.kind === 'card') as any; if (c) c.count++; else r.value.terms.push({ kind: 'card', count: 1, op: ',' }) }
const drop = (i: number) => r.value.terms.splice(i, 1)
const spec = (m: Mod) => MODS.find((x) => x.code === m.code)
const addMod = (code: string) => { const m = MODS.find((x) => x.code === code)!; r.value.mods.push({ code, args: [...m.def] }) }
const move = (i: number, d: number) => { const [m] = r.value.mods.splice(i, 1); r.value.mods.splice(i + d, 0, m) }
const name = (t: Term) => (t.kind === 'die' ? `d${t.faces}` : t.kind === 'card' ? 'carta' : t.kind === 'custom' ? 'especial' : t.text)
const signs = (t: Term, i: number) => (t.kind === 'card' || r.value.terms[i - 1]?.kind === 'card' ? [','] : t.kind === 'text' ? ['+', '-', '*', '/', ','] : ['+', '-', ','])
/** Prueba real, solo al pulsar: la web calcula lo que aquí solo se puede estimar. */
async function check() {
  trying.value = true; error.value = ''
  try { real.value = (await act('play.tryRoll', out.value))?.resultados ?? []; show.value = null } catch (e: any) { error.value = e.message } finally { trying.value = false }
}
const rolled = computed(() => (real.value ?? []).flatMap((x: any) => x.resultados ?? [x]).flatMap((x: any) => x.tiradas ?? []).map(served))
const use = () => { if (!bad.value) emit('use', { formula: out.value, motivo: motivo.value.trim(), hidden: !!hidden.value }) }
const load = (x: SavedRoll) => { r.value = parse(x.formula); motivo.value = x.motivo || x.name }
/** Prepararla puede marcar «Oculta», nunca quitarla: nadie debe enseñar sin querer lo que iba a tirar en secreto. */
const pick = (x: SavedRoll) => { load(x); if (x.hidden) hidden.value = true }
const quick = (x: SavedRoll) => { load(x); emit('use', { formula: x.formula, motivo: motivo.value, hidden: x.hidden || !!hidden.value }) }
</script>
<template>
  <form class="dice" aria-label="Preparar una tirada" @submit.prevent="use">
    <SavedRolls :game="game" :formula="out" :motivo="motivo" :hidden="hidden" :busy="busy" :bad="!!bad" @pick="pick" @roll="quick" />
    <div class="chips" role="group" aria-label="Añadir dados">
      <button v-for="[f, d] in SHAPES" :key="f" type="button" class="dado" :title="`Añadir un dado de ${f}`" :aria-label="`Añadir un dado de ${f}`" @click="die(f)"><svg viewBox="0 0 40 40" aria-hidden="true"><path :d="d" /></svg><span :class="`f${f}`">{{ f }}</span></button>
      <button type="button" class="btn d" title="Un dado con las caras que quieras" @click="custom"><Icon n="edit" />Especial</button><button v-if="cards" type="button" class="btn d" title="Sacar cartas de la baraja" @click="card"><Icon n="cards" />Carta</button>
    </div>
    <div class="terms">
      <template v-for="(t, i) in r.terms" :key="i">
        <select v-if="i" v-model="t.op" class="field op" aria-label="Operación"><option v-for="s in signs(t, i)" :key="s" :value="s">{{ s === ',' ? 'y aparte' : s === '-' ? '−' : s === '*' ? '×' : s === '/' ? '÷' : s }}</option></select>
        <span class="term" :class="t.kind">
          <input v-if="t.kind === 'text'" v-model="t.text" class="field" style="width: 110px" aria-label="Expresión" />
          <template v-else><input v-model.number="t.count" class="field n" type="number" min="1" max="500" :aria-label="`Cantidad de ${name(t)}`" />
            <template v-if="t.kind === 'die'"><b>d</b><input v-model="t.faces" class="field n" inputmode="numeric" aria-label="Caras" /></template>
            <template v-else-if="t.kind === 'custom'"><b>d</b><input class="field" style="width: 170px" :value="t.values.join(' | ')" placeholder="cara | cara | cara" title="Separa las caras con |. Pueden ser números o palabras." aria-label="Caras separadas por una barra" @change="t.values = ($event.target as HTMLInputElement).value.split('|').map((x) => x.trim())" /></template>
            <b v-else>{{ t.count === 1 ? 'carta' : 'cartas' }}</b></template>
          <button type="button" class="ico" :title="`Quitar ${name(t)}`" :aria-label="`Quitar ${name(t)}`" @click="drop(i)"><Icon n="x" /></button>
        </span>
      </template>
      <span v-if="!r.terms.length" class="soft">Pulsa un dado para empezar.</span>
      <span class="with">
      <label class="c">Modificador<input v-model="r.mod" class="field n" placeholder="+0" /></label>
      <label class="c">Dificultad<select v-model="r.cmp" class="field"><option value="">Sin dificultad</option><option v-for="[k, v] in [['>=', 'igualar o superar'], ['>', 'superar'], ['<=', 'igualar o sacar menos'], ['<', 'sacar menos de'], ['=', 'sacar exactamente']]" :key="k" :value="k">{{ v }}</option></select></label>
      <input v-if="r.cmp" v-model="r.goal" class="field n" aria-label="Valor de la dificultad" placeholder="15" />
      </span>
    </div>
    <ol v-if="r.mods.length" class="mods">
      <li v-for="(m, i) in r.mods" :key="i"><span class="grow"><b :title="spec(m)?.help">{{ m.raw ?? spec(m)?.title }}</b>
        <template v-if="!m.raw"><template v-for="(a, j) in spec(m)?.args ?? []" :key="j"><select v-if="'options' in a" v-model="m.args[j]" class="field" :aria-label="`${spec(m)?.title}: opción`"><option v-for="[v, t] in a.options" :key="v" :value="v">{{ t }}</option></select><label v-else class="c"><input v-model="m.args[j]" class="field n" :aria-label="`${spec(m)?.title}: ${a.label ?? 'valor'}`" />{{ m.code === 'des' ? a.label : '' }}</label></template></template></span>
        <button type="button" class="ico" title="Antes" aria-label="Hacer antes" :disabled="!i" @click="move(i, -1)">↑</button><button type="button" class="ico" title="Después" aria-label="Hacer después" :disabled="i === r.mods.length - 1" @click="move(i, 1)">↓</button><button type="button" class="ico" title="Quitar" :aria-label="`Quitar ${spec(m)?.title ?? 'operación'}`" @click="r.mods.splice(i, 1)"><Icon n="x" /></button></li>
    </ol>
    <div v-if="ops" class="help"><button v-for="m in MODS" :key="m.code" type="button" @click="addMod(m.code)"><b>{{ m.title }}</b><small class="soft">{{ m.help }}</small></button><p class="hint">Se aplican de arriba abajo: el orden cambia el resultado.</p></div>
    <div class="row wrap">
      <select class="field hab" aria-label="Tiradas habituales" @change="r = parse(($event.target as HTMLSelectElement).value); ($event.target as HTMLSelectElement).value = ''"><option value="">Habituales…</option><option v-for="[t, f] in PRESETS" :key="t" :value="f">{{ t }}</option></select>
      <input class="field f" :value="out" aria-label="Fórmula" title="También puedes escribirla a mano" spellcheck="false" @change="r = parse(($event.target as HTMLInputElement).value)" />
      <input v-model="motivo" class="field grow m" placeholder="Motivo de la tirada" aria-label="Motivo de la tirada" maxlength="250" />
    </div>
    <div class="row wrap go"><button class="btn main" :disabled="busy || !!bad"><Icon n="dice" />{{ action }}</button><slot /><button type="button" class="btn" :disabled="!!bad" title="Un resultado al azar en tu equipo; no cuenta" @click="show = sample(r)"><Icon n="eye" />Ver un ejemplo</button><button type="button" class="btn quiet" :aria-expanded="ops || !!r.mods.length" @click="ops = !ops"><Icon n="sliders" />Más operaciones</button>
      <button v-if="show && !show.exact" type="button" class="btn quiet" :disabled="trying" @click="check">Probar en la web</button><span v-if="bad && out" class="hint">{{ bad }}</span></div>
    <p v-if="error" class="note" role="alert">{{ error }}</p>
    <div v-if="show" class="roll" aria-live="polite"><span class="soft">Ejemplo</span><b v-if="show.exact">{{ show.total }}</b><span class="chips"><span v-for="(d, i) in show.dice" :key="i" class="d" :class="{ offd: d.off }">{{ d.value }}</span></span><span v-if="!show.exact" class="soft">El total solo lo puede calcular la web.</span></div>
    <div v-for="(x, i) in rolled" :key="`r${i}`" class="roll"><span class="soft">Prueba</span><img v-if="x.card" :src="abs(x.card)" :alt="x.note" class="cd" /><b v-else>{{ x.total }}</b><span class="chips"><span v-for="(d, j) in x.dice" :key="j" class="d" :class="{ offd: d.off }">{{ d.value }}</span></span><span class="soft">{{ x.note }}</span></div>
  </form>
</template>
<style scoped>
.dice { display: grid; gap: 10px } .wrap { flex-wrap: wrap; row-gap: 8px } .go { position: sticky; bottom: -12px; padding: 4px 0 12px; margin-bottom: -12px; background: var(--wash); z-index: 1 } .with { display: inline-flex; flex-wrap: wrap; align-items: center; gap: 6px 10px; margin-left: 6px } .hab { width: 128px }
.dado { position: relative; width: 42px; height: 42px; display: grid; place-items: center; border-radius: 9px } .dado svg { position: absolute; inset: 2px; width: 38px; height: 38px; fill: var(--raise); stroke: var(--accent); stroke-width: 1.8; stroke-linejoin: round } .dado span { position: relative; font: 700 13px/1 var(--ui); font-variant-numeric: tabular-nums } .dado .f4 { top: 5px } .dado .f100 { font-size: 12px } .dado:hover svg { fill: var(--tint); stroke-width: 2.4 }
 .btn.d { padding: 5px 10px; font-variant-numeric: tabular-nums } .n { width: 58px; text-align: center; padding: 5px 4px } .terms { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; min-height: 40px }
.term { display: inline-flex; align-items: center; gap: 4px; border: 1px solid var(--line); border-radius: 9px; padding: 3px 3px 3px 5px; background: var(--raise) } .term .ico { width: 24px; height: 24px } .op { padding: 4px 6px }
.mods { margin: 0; padding: 0; list-style: none; display: grid; gap: 4px } .mods li { display: flex; align-items: center; gap: 2px; padding: 4px 4px 4px 10px; border-radius: 8px; background: var(--hover) } .mods .grow { display: flex; flex-wrap: wrap; align-items: center; gap: 7px } .mods .field { padding-block: 4px }
.help { display: grid; grid-template-columns: repeat(auto-fill, minmax(210px, 1fr)); gap: 6px } .help button { display: grid; gap: 1px; padding: 7px 10px; border: 1px solid var(--line); border-radius: 8px; align-content: start } .help button:hover { border-color: var(--accent) } .help p { grid-column: 1 / -1 }
.f { width: 160px; font-variant-numeric: tabular-nums } .m { min-width: 160px } .roll { margin: 0; flex-wrap: wrap } .cd { height: 70px; border-radius: 4px } .offd { opacity: .4; text-decoration: line-through }
</style>
