<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { api } from '../lib/api'
import { send, useDraft } from '../lib/readload'
import { text } from '../lib/sanitize'
import { attempt, open, toast, useCached } from '../lib/store'
import { when } from '../lib/util'
import Editor from './Editor.vue'
import Prose from './Prose.vue'
import Reactions from './Reactions.vue'
import ReadCover from './ReadCover.vue'
import ReadPager from './ReadPager.vue'

/** Debate del foro ligado a una partida o a un artículo. Solo se pide si alguien lo abre. */
const p = defineProps<{ kind: 'partidas' | 'articulos'; id: number }>()
const page = ref(1), seen = ref(false), busy = ref(false)
const path = () => `/foro/api/${p.kind}/${p.id}/debate?pagina=${page.value}`, r = useCached(path, 300_000), x = computed(() => r.data.value)
// La clave se conserva entre reintentos: así la web no publica dos veces lo mismo.
const d = useDraft(() => `read:debate:${p.kind}:${p.id}`, () => ({ html: '', key: crypto.randomUUID() as string }))
onMounted(d.load)
const show = () => { seen.value = true; r.load() }
const go = (n: number) => { page.value = n; r.load() }
const reread = async () => { r.data.value = await attempt(api.fresh(path())) ?? r.data.value }
async function save() {
  const v = d.value.value
  if (busy.value || !text(v.html)) return
  busy.value = true
  const ok = await (x.value.tema?.id ? attempt(api.forumReply(x.value.tema.id, v.html)) : send('debate', p.kind, p.id, v.html, v.key))
  if (ok) { await d.clear(); toast('Comentario publicado.'); page.value = Math.max(1, Math.ceil(((x.value.paginacion?.total ?? 0) + 1) / (x.value.paginacion?.por_pagina || 25))); r.data.value = await attempt(api.fresh(path())) ?? r.data.value }
  busy.value = false
}
</script>
<template>
  <section class="talk">
    <div class="row"><h2 class="grow">Comentarios<span v-if="x?.paginacion?.total" class="soft"> · {{ x.paginacion.total }}</span></h2><button v-if="!seen" class="btn" @click="show">Ver comentarios</button><button v-else-if="x?.tema?.id" class="btn quiet" @click="open({ kind: 'topic', topic: x.tema.id, title: x.tema.titulo ?? 'Tema' })">Abrir en el foro</button></div>
    <template v-if="seen">
      <p v-if="r.error.value" class="soft">{{ r.error.value }}</p><p v-else-if="!x" class="soft">Cargando…</p>
      <p v-else-if="!x.habilitado" class="soft">Los comentarios están desactivados.</p><p v-else-if="!x.mensajes.length" class="soft">Nadie ha comentado todavía.</p>
      <article v-for="m in x?.mensajes ?? []" :key="m.id" class="th"><div class="msg-head"><ReadCover class="av s" :src="m.autor?.avatar" icon="user" /><strong>{{ m.autor?.username }}</strong><span class="soft">{{ when(m.creado_en) }}</span></div><p v-if="m.retirado" class="soft">Mensaje retirado.</p><template v-else><Prose :html="m.contenido_html" class="body" /><Reactions v-if="x.tema?.id" :m="m" :topic="x.tema.id" :can="!!x.puede_publicar" @change="reread" /></template></article>
      <ReadPager :page="page" :pages="x?.paginacion?.paginas" :prev="page > 1" :next="page < (x?.paginacion?.paginas ?? 1)" :busy="r.loading.value" @prev="go(page - 1)" @next="go(page + 1)" />
      <div v-if="x?.puede_publicar" style="margin-top: 14px"><Editor v-model="d.value.value.html" compact placeholder="Escribe un comentario…" @submit="save" @update:model-value="d.touch()" /><button class="btn main" :disabled="busy || !text(d.value.value.html)" @click="save">Comentar</button></div>
    </template>
  </section>
</template>
<style scoped>.talk { margin-top: 32px; border-top: 1px solid var(--line); padding-top: 18px } h2 { font-size: 16px } .th { padding: 14px 0; border-bottom: 1px solid var(--line) } .msg-head { display: flex; gap: 10px; align-items: center; margin-bottom: 6px } .body { font-size: 15.5px }</style>
