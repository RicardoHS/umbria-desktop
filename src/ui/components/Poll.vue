<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { act, api } from '../lib/api'
import { text } from '../lib/sanitize'
import { attempt, toast } from '../lib/store'
import Icon from './Icon.vue'
import Prose from './Prose.vue'

/** `poll` es un elemento de `msg.encuestas`: la web manda solo el número; al escribir, el objeto entero. */
const p = defineProps<{ poll: any }>()
const id = computed(() => Number(p.poll?.id ?? p.poll) || 0)
const e = ref<any>(null), error = ref(''), mine = ref<number[]>([]), busy = ref(false), peek = ref(false), el = ref<HTMLElement>()
const take = (d: any) => { e.value = d; error.value = ''; mine.value = d.opciones.filter((o: any) => o.votado).map((o: any) => o.id) }
async function load(fresh = false) {
  if (!id.value) return
  try { take(fresh ? await api.fresh(`/encuestas/${id.value}`) : (await api.cached(`/encuestas/${id.value}`, 300_000)).data) } catch (x: any) { error.value = x.message }
}
// Solo se pide cuando el mensaje llega a verse.
const seen = new IntersectionObserver((x) => { if (x.some((y) => y.isIntersecting)) { seen.disconnect(); load() } }, { rootMargin: '200px' })
onMounted(() => seen.observe(el.value!))
onBeforeUnmount(() => seen.disconnect())
const open = computed(() => e.value?.puede_votar && !e.value.finalizada), results = computed(() => !!e.value && (e.value.mostrar_progreso || e.value.finalizada || peek.value))
const left = computed(() => { const x = e.value; if (!x || x.finalizada || x.dias === -1) return ''; return [[x.dias, 'día', 'días'], [x.horas, 'hora', 'horas'], [x.minutos, 'minuto', 'minutos']].filter(([n]) => n > 0).slice(0, 2).map(([n, a, b]) => `${n} ${n === 1 ? a : b}`).join(' y ') || 'menos de un minuto' })
const pick = (o: any) => { mine.value = o.tipo === 'radio' ? [o.id] : mine.value.includes(o.id) ? mine.value.filter((x) => x !== o.id) : [...mine.value, o.id] }
async function vote() {
  busy.value = true
  const ok = await attempt(act('play.vote', id.value, mine.value))
  if (ok !== undefined) { toast('Voto enviado.'); await load(true) }
  busy.value = false
}
const pct = (o: any) => Math.round(Number(o.resultado?.porcentaje) || 0)
</script>
<template>
  <section ref="el" class="poll" aria-label="Encuesta">
    <p v-if="error" class="soft">No se ha podido cargar la encuesta. {{ error }} <button class="btn" @click="load(true)">Reintentar</button></p>
    <p v-else-if="!e" class="soft">Encuesta…</p>
    <form v-else @submit.prevent="vote">
      <strong>{{ e.titulo || 'Encuesta' }}</strong>
      <Prose v-if="text(e.texto)" class="txt" :html="e.texto" />
      <div v-for="o in e.opciones" :key="o.id" class="op">
        <label class="c"><input v-if="open" :type="o.tipo" :name="`poll${id}`" :checked="mine.includes(o.id)" @change="pick(o)" /><Prose class="grow txt" :html="o.texto" /><Icon v-if="o.votado" n="check" /><span v-if="results" class="soft num">{{ pct(o) }} % · {{ o.resultado?.cantidad ?? 0 }}</span></label>
        <div v-if="results" class="meter" role="progressbar" :aria-valuenow="pct(o)" aria-valuemin="0" aria-valuemax="100" :aria-label="`${pct(o)} %`"><span :style="{ width: `${pct(o)}%` }" /></div>
        <small v-if="results && e.mostrar_votos && o.usuarios?.nombres?.length" class="soft">{{ o.usuarios.nombres.join(', ') }}</small>
      </div>
      <div class="row foot">
        <button v-if="open" class="btn main" :disabled="busy || !mine.length">{{ e.opciones.some((o: any) => o.votado) ? 'Cambiar mi voto' : 'Votar' }}</button>
        <button v-if="e.autor && !e.mostrar_progreso && !e.finalizada" type="button" class="btn quiet" @click="peek = !peek">{{ peek ? 'Ocultar resultados' : 'Ver resultados' }}</button>
        <span class="soft">{{ e.finalizada ? 'Encuesta terminada' : left ? `Queda ${left}` : '' }}<template v-if="results || e.votos_totales"> · {{ e.votos_totales ?? 0 }} {{ e.votos_totales === 1 ? 'voto' : 'votos' }}</template></span>
      </div>
    </form>
  </section>
</template>
<style scoped>.poll { margin-top: 12px; padding: 12px 14px; border: 1px solid var(--line); border-radius: 10px; background: var(--raise) } form { display: grid; gap: 8px } .txt { font: inherit } .txt :deep(p) { margin: 0 } .op { display: grid; gap: 4px } .op label { align-items: baseline } .num { white-space: nowrap; font-variant-numeric: tabular-nums } .meter { height: 6px; border-radius: 6px; background: var(--line); overflow: hidden } .meter span { display: block; height: 100%; background: var(--accent) } .foot { margin-top: 4px; flex-wrap: wrap }</style>
