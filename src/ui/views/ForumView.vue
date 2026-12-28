<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import Editor from '../components/Editor.vue'
import { api } from '../lib/api'
import { placeMenu } from '../lib/menus'
import { text } from '../lib/sanitize'
import { attempt, open, useCached } from '../lib/store'
import { debounce, when } from '../lib/util'

const cat = ref(0), page = ref(1), q = ref(''), only = ref(''), making = ref(false), title = ref(''), html = ref(''), busy = ref(false)
const cats = useCached(() => '/foro/api/categorias', 600_000)
const acts = useCached(() => `/foro/api/actividad?pagina=${page.value}${cat.value ? `&categoria_id=${cat.value}` : ''}${only.value ? `&${only.value}=1` : ''}${q.value.trim() ? `&q=${encodeURIComponent(q.value.trim())}` : ''}`, 20_000)
onMounted(() => { cats.load(); acts.load() })
watch([cat, only], () => { page.value = 1; acts.load() }); watch(page, () => acts.load()); watch(q, debounce(() => { page.value = 1; acts.load() }, 350))
const areas = computed(() => { const m = new Map<string, any[]>(); for (const c of cats.data.value?.categorias ?? []) m.set(c.area, [...(m.get(c.area) ?? []), c]); return [...m] })
const current = computed(() => cats.data.value?.categorias.find((c: any) => c.id === cat.value))
async function create() {
  busy.value = true
  const r: any = await attempt(api.forumTopic(cat.value, title.value.trim(), html.value))
  busy.value = false
  if (r) { making.value = false; html.value = title.value = ''; acts.load(); if (r.tema_id) open({ kind: 'topic', topic: r.tema_id, title: 'Tema' }) }
}
</script>
<template>
  <div class="scroll"><div class="page">
    <div class="row"><h1 class="grow" style="font-size: 22px">{{ current?.titulo ?? 'Foro' }}</h1><button v-if="current?.puede_crear" class="btn main" @click="making = !making">Nuevo tema</button></div>
    <p v-if="current" class="soft">{{ current.descripcion }}</p>
    <div class="row" style="margin: 12px 0; flex-wrap: wrap">
      <select v-model="cat" class="field" aria-label="Categoría"><option :value="0">Todas las categorías</option><optgroup v-for="[a, l] in areas" :key="a" :label="a"><option v-for="c in l" :key="c.id" :value="c.id">{{ c.titulo }}</option></optgroup></select>
      <div class="seg"><button v-for="[k, t] in [['', 'Todo'], ['sin_leer', 'Sin leer'], ['siguiendo', 'Siguiendo']]" :key="k" :class="{ on: only === k }" style="padding-inline: 12px" @click="only = k">{{ t }}</button></div>
      <input v-model="q" class="field grow" placeholder="Buscar en el foro" aria-label="Buscar en el foro" />
    </div>
    <form v-if="making" class="card" @submit.prevent="create"><label class="f">Título<input v-model="title" class="field" required maxlength="150" spellcheck="true" /></label><Editor v-model="html" compact label="Mensaje" @submit="create" /><div><button class="btn main" :disabled="busy || !text(html)">Publicar</button></div></form>
    <p v-if="acts.error.value" class="empty">{{ acts.error.value }}</p>
    <div v-if="acts.data.value?.actividad?.length" class="list"><button v-for="t in acts.data.value.actividad" :key="t.id" v-menu="() => placeMenu({ kind: 'topic', topic: t.id, title: t.titulo })" @click="open({ kind: 'topic', topic: t.id, title: t.titulo }, $event.ctrlKey)"><span class="grow" style="min-width: 0"><span class="cut" style="display: block" :style="{ fontWeight: t.sin_leer ? 650 : 400 }">{{ t.fijado ? 'Fijado · ' : '' }}{{ t.titulo }}</span><span class="soft cut" style="display: block">{{ t.categoria.titulo }} · {{ t.ultimo_autor?.username }}</span></span><span class="soft">{{ t.mensajes_count }}</span><span class="soft" style="width: 78px; text-align: right">{{ when(t.ultima_actividad_en) }}</span></button></div>
    <p v-else-if="acts.data.value" class="empty">No hay temas con estos filtros.</p>
    <div v-if="acts.data.value?.paginacion?.paginas > 1" class="row" style="margin-top: 14px; justify-content: center"><button class="btn" :disabled="page < 2" @click="page--">Anterior</button><span class="soft">{{ page }} de {{ acts.data.value.paginacion.paginas }}</span><button class="btn" :disabled="page >= acts.data.value.paginacion.paginas" @click="page++">Siguiente</button></div>
  </div></div>
</template>
