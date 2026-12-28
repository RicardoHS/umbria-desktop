<script setup lang="ts">
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { api } from '../lib/api'
import { debounce } from '../lib/util'

/** Buscador de modelos de ficha. Cada resultado trae ya su estructura, así que ver uno no cuesta otra petición. */
const p = defineProps<{ mine?: boolean; official?: boolean }>()
const f = reactive({ text: '', system: '', official: !!p.official, mine: !!p.mine, page: 1 })
const data = ref<any>(null), error = ref(''), busy = ref(false), systems = ref<any[]>([])
let turn = 0
const path = () => `/api/fichas/modelo/listado?${new URLSearchParams({ descripcion: f.text.trim(), reglamentos: f.system, ...(f.official ? { oficial: '1' } : {}), ...(f.mine ? { solo_mias: '1' } : {}), page: String(f.page), page_size: '9' })}`
async function load(fresh = false) {
  const t = ++turn
  busy.value = true; error.value = ''
  try { const r = fresh ? await api.fresh(path()) : (await api.cached(path(), 600_000)).data; if (t === turn) data.value = r } catch (e: any) { if (t === turn) error.value = e.message } finally { if (t === turn) busy.value = false }
}
const soon = debounce(() => load(), 450)
watch(() => f.text, () => { f.page = 1; soon() })
watch(() => [f.system, f.official, f.mine], () => { f.page = 1; load() })
const turnTo = (d: number) => { f.page += d; load() }
async function needSystems() { if (!systems.value.length) systems.value = (await api.cached('/reglamentos/get', 86_400_000).catch(() => ({ data: [] }))).data }
onMounted(() => load(!!p.mine))
defineExpose({ reload: () => load(true) })
const total = computed(() => data.value?.pagination?.totalPages ?? 1)
</script>
<template>
  <div class="row find"><input v-model="f.text" class="field grow" type="search" placeholder="Buscar por nombre" aria-label="Buscar modelos de ficha" />
    <select v-model="f.system" class="field sys" aria-label="Reglamento" @focus="needSystems" @mousedown="needSystems"><option value="">Todos los reglamentos</option><option v-for="s in systems" :key="s.id" :value="s.id">{{ s.titulo }}</option></select>
    <label v-if="mine" class="c"><input v-model="f.mine" type="checkbox" />Solo los míos</label><label class="c"><input v-model="f.official" type="checkbox" />Oficiales</label><slot name="tools" /></div>
  <p v-if="error" class="note" role="alert">{{ error }} <button type="button" class="btn quiet" @click="load(true)">Reintentar</button></p>
  <p v-if="busy && !data" class="empty" role="status">Buscando modelos…</p>
  <template v-else-if="data"><slot v-if="data.items?.length" :items="data.items" /><p v-else class="empty">No hay modelos con estos filtros.</p></template>
  <nav v-if="total > 1" class="row pages" aria-label="Páginas"><button type="button" class="btn" :disabled="f.page <= 1 || busy" @click="turnTo(-1)">Anterior</button><span class="soft">Página {{ f.page }} de {{ total }}</span><button type="button" class="btn" :disabled="f.page >= total || busy" @click="turnTo(1)">Siguiente</button></nav>
</template>
<style scoped>.find { flex-wrap: wrap } .find .grow { min-width: 180px } .find .c { flex: none; white-space: nowrap } .sys { max-width: 230px } .pages { justify-content: center; margin-top: 14px }</style>
