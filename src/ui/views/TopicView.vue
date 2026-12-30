<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import Editor from '../components/Editor.vue'
import Post from '../components/Post.vue'
import Prose from '../components/Prose.vue'
import Reactions from '../components/Reactions.vue'
import WidthGrip from '../components/WidthGrip.vue'
import { api } from '../lib/api'
import { text } from '../lib/sanitize'
import { attempt, beforeRefresh, toast, useCached, type Tab } from '../lib/store'
import { debounce } from '../lib/util'

const p = defineProps<{ tab: Tab }>()
const page = ref(0), html = ref(''), quote = ref<any>(null), busy = ref(false), box = ref<HTMLElement>()
const t = useCached(() => `/foro/api/tema/${p.tab.topic}${page.value ? `?pagina=${page.value}` : '?entrada=1'}`, 5000)
const key = `forum:${p.tab.topic}`, keep = debounce(() => api.setPref(key, html.value), 400), info = computed(() => t.data.value?.paginacion)
beforeRefresh(keep.flush)
onMounted(async () => { html.value = (await api.pref(key)) ?? ''; await t.load() })
watch(page, async () => { await t.load(); box.value?.scrollTo(0, 0) })
watch(t.data, (d) => { if (!d?.tema) return; p.tab.title = d.tema.titulo; if (d.tema.marcar_hasta_id) api.forumRead(d.tema.id, d.tema.marcar_hasta_id).catch(() => {}) })
async function send() {
  if (busy.value || !text(html.value)) return
  busy.value = true
  const ok = await attempt(api.forumReply(p.tab.topic!, html.value, quote.value?.id))
  busy.value = false
  if (!ok) return
  keep.cancel(); html.value = ''; quote.value = null; api.setPref(key, ''); toast('Respuesta publicada.')
  const last = Math.ceil((info.value.total + 1) / info.value.por_pagina)
  if (page.value === last) t.data.value = await api.fresh(`/foro/api/tema/${p.tab.topic}?pagina=${last}`); else page.value = last
}
const follow = async () => { const on = !t.data.value.tema.siguiendo; if (await attempt(api.forumFollow(p.tab.topic!, on))) { t.data.value = { ...t.data.value, tema: { ...t.data.value.tema, siguiendo: on } } } }
</script>
<template>
  <div class="thread" style="flex: 1">
    <div class="bar"><h1 class="cut grow">{{ tab.title }}</h1><template v-if="info?.paginas > 1"><button class="btn quiet" :disabled="info.pagina < 2" @click="page = info.pagina - 1">Anterior</button><span class="soft">{{ info.pagina }} de {{ info.paginas }}</span><button class="btn quiet" :disabled="info.pagina >= info.paginas" @click="page = info.pagina + 1">Siguiente</button></template><button v-if="t.data.value" class="btn" @click="follow">{{ t.data.value.tema.siguiendo ? 'Dejar de seguir' : 'Seguir' }}</button></div>
    <div ref="box" class="scroll"><p v-if="t.error.value" class="empty">{{ t.error.value }}</p><div class="msgs"><WidthGrip /><Post v-for="m in t.data.value?.mensajes ?? []" :key="m.id" :src="m.autor?.avatar" :name="m.autor?.username ?? 'Alguien'" :at="m.creado_en"><template v-if="t.data.value.tema.puede_responder" #acts><button class="btn quiet" @click="quote = m">Citar</button></template><p v-if="m.retirado" class="soft">Mensaje retirado.</p><template v-else><Prose :html="m.contenido_html" /><Reactions :m="m" :topic="tab.topic!" :can="!!t.data.value.tema.puede_responder" /></template></Post></div></div>
    <div v-if="t.data.value?.tema.puede_responder" class="composer"><div class="in"><p v-if="quote" class="note" style="margin: 0 0 6px">Citas a {{ quote.autor?.username }}. <button class="btn quiet" @click="quote = null">Quitar</button></p><Editor v-model="html" compact placeholder="Responder al tema…" @submit="send" @update:model-value="keep()" /><div><button class="btn main" :disabled="busy || !text(html)" @click="send">Responder</button></div></div></div>
  </div>
</template>
