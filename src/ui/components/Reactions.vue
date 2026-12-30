<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { api } from '../lib/api'
import { popup } from '../lib/menu'
import { REACTIONS, recount } from '../lib/reactions'
import { attempt, openUrl } from '../lib/store'
import Face from './Face.vue'
import Icon from './Icon.vue'
import PlayModal from './PlayModal.vue'

/** Reacciones a un mensaje del foro: cuántas hay, la mía y quién ha reaccionado. */
const p = defineProps<{ m: any; topic: number; can?: boolean }>()
const emit = defineEmits<{ change: [] }>()
const counts = ref<Record<string, number>>({}), mine = ref(''), busy = ref(false)
watch(() => p.m, (m) => { counts.value = { ...m.reacciones }; mine.value = m.mi_reaccion || '' }, { immediate: true })
const shown = computed(() => REACTIONS.map((r) => ({ ...r, n: Number(counts.value[r.k]) || 0 })).filter((r) => r.n))
async function react(k: string) {
  if (busy.value || !p.can) return
  const was = mine.value, before = counts.value, to = was === k ? '' : k
  busy.value = true; counts.value = recount(before, was, to); mine.value = to
  // Se enseña ya; si la web no lo acepta, se deja como estaba.
  if (await attempt(api.forumReact(p.topic, p.m.id, to))) emit('change'); else { counts.value = before; mine.value = was }
  busy.value = false
}
const choose = (e: MouseEvent) => popup(e, REACTIONS.map((r) => ({ t: mine.value === r.k ? `Quitar «${r.t}»` : r.t, i: r.i, run: () => react(r.k) })), true)
const who = ref<any[] | null>(null), seen = ref(false), error = ref('')
async function people() {
  seen.value = true; who.value = null; error.value = ''
  try { const r = await api.fresh(`/foro/api/mensajes/${p.m.id}/reacciones`); who.value = REACTIONS.map((x) => ({ ...x, l: (r.reacciones ?? []).find((y: any) => y.tipo === x.k)?.usuarios ?? [] })).filter((x) => x.l.length) } catch (e: any) { error.value = e.message }
}
</script>
<template>
  <div v-if="shown.length || can" class="rx" role="group" aria-label="Reacciones">
    <component :is="can ? 'button' : 'span'" v-for="r in shown" :key="r.k" class="r" :class="{ on: mine === r.k }" :title="r.t" :aria-label="`${r.t}: ${r.n}`" :aria-pressed="can ? mine === r.k : undefined" @click="react(r.k)"><Icon :n="r.i" />{{ r.n }}</component>
    <button v-if="can" class="r add" title="Reaccionar" aria-label="Reaccionar" aria-haspopup="menu" @click="choose"><Icon n="smile" />+</button>
    <button v-if="shown.length" class="btn quiet" @click="people">Ver quién</button>
    <PlayModal v-if="seen" title="Reacciones" @close="seen = false">
      <p v-if="error" class="note" role="alert">{{ error }} <button class="btn quiet" @click="people">Reintentar</button></p><p v-else-if="!who" class="soft" role="status">Cargando…</p><p v-else-if="!who.length" class="soft">Este mensaje ya no tiene reacciones.</p>
      <section v-for="g in who ?? []" :key="g.k"><h3><Icon :n="g.i" />{{ g.t }} <span class="soft">{{ g.l.length }}</span></h3><div class="pp"><component :is="u.url ? 'button' : 'span'" v-for="u in g.l" :key="u.id" class="sc" @click="u.url && (seen = false, openUrl(u.url, u.username))"><Face :src="u.avatar" :name="u.username" /><span class="cut">{{ u.username }}</span></component></div></section>
    </PlayModal>
  </div>
</template>
<style scoped>
.rx { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; margin-top: 12px } .r { display: inline-flex; align-items: center; gap: 6px; padding: 3px 10px; border: 1px solid var(--line); border-radius: 20px; font-size: 13px; color: var(--soft); font-variant-numeric: tabular-nums } .r :deep(svg) { width: 15px; height: 15px }
button.r:hover { border-color: var(--accent); color: var(--text) } .r.on { background: var(--tint); border-color: var(--accent); color: var(--text) } .r.on :deep(svg) { color: var(--accent) } .btn.quiet { font-size: 13px }
h3 { display: flex; align-items: center; gap: 8px; font-size: 14px; margin: 14px 0 4px } h3 :deep(svg) { width: 16px; height: 16px; color: var(--accent) } .pp { display: grid; grid-template-columns: repeat(auto-fill, minmax(170px, 1fr)); gap: 2px } .pp .sc { color: var(--text) } .pp :deep(.face) { width: 26px; height: 26px; border-radius: 50%; font-size: 10px; flex: none }
</style>
