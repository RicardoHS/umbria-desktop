<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { api } from '../lib/api'
import { doc, threads, type Comments, type Reply, type Thread } from '../lib/read'
import { send, useDraft } from '../lib/readload'
import { text } from '../lib/sanitize'
import { attempt, toast } from '../lib/store'
import Editor from './Editor.vue'
import Prose from './Prose.vue'
import ReadCover from './ReadCover.vue'
import ReadPager from './ReadPager.vue'

/** Comentarios de noticias, artículos y reseñas. */
const p = defineProps<{ data: Comments; path: string }>()
const list = ref<Thread[]>(p.data.threads), total = ref(p.data.total), page = ref(p.data.page), busy = ref(false), ask = ref(0)
const pages = computed(() => Math.max(1, Math.ceil(total.value / p.data.size)))
/** thread 0: comentario nuevo. id: lo que se edita, 0 si es nuevo. */
const d = useDraft(() => `read:comment:${p.data.forum}`, () => ({ open: false, thread: 0, id: 0, title: '', html: '' }))
onMounted(d.load)
async function go(n: number) {
  busy.value = true
  const h = await attempt(api.html(`/red-social/pagina/${p.data.forum}/${n}`, 600_000))
  busy.value = false
  if (h) { list.value = threads(doc(h)); page.value = n }
}
const write = (thread = 0, id = 0, title = '', html = '') => { d.value.value = { open: true, thread, id, title, html }; d.touch() }
async function edit(t: Thread, r?: Reply) {
  busy.value = true
  // Se edita lo que tiene guardado la web, no lo que se ve, que ya está retocado.
  if (r) { const h = await attempt(api.html(`/red-social/formulario-respuesta/${t.id}/${r.id}`, 0)); if (h) write(t.id, r.id, '', doc(h).querySelector('textarea')?.textContent ?? r.html) }
  else { const x = await attempt(api.fresh(`/red-social/api/publicacion/${t.id}`)); if (x?.publicacion) write(0, t.id, x.publicacion.asunto, x.publicacion.texto) }
  busy.value = false
}
// La copia local de la página se renueva para que el cambio siga ahí al volver a abrirla.
const renew = () => { api.html(p.path, 0).catch(() => {}) }
async function save() {
  const v = d.value.value
  if (busy.value || !text(v.html) || (!v.thread && !v.title.trim())) return
  busy.value = true
  const r = await (v.thread ? send('reply', p.data.forum, v.thread, v.html, v.id) : send('comment', p.data.forum, v.title.trim(), v.html, v.id))
  busy.value = false
  if (!r) return
  if (typeof r.html === 'string') {
    if (v.thread) list.value = list.value.map((t) => (t.id === v.thread ? threads(doc(`<div class="foro__hilo" data-publicacion="${t.id}">${r.html}</div>`))[0] : t))
    else { list.value = threads(doc(r.html)); page.value = 1; if (!v.id) total.value++ }
  }
  await d.clear(); toast(v.id ? 'Cambios guardados.' : 'Comentario publicado.'); renew()
}
async function drop(id: number, own: boolean) {
  busy.value = true
  const r = await send(own ? 'dropComment' : 'dropReply', id)
  busy.value = false; ask.value = 0
  if (!r) return
  if (typeof r.html === 'string') list.value = threads(doc(r.html))
  if (own) total.value = Math.max(0, total.value - 1)
  renew()
}
</script>
<template>
  <section class="talk">
    <div class="row"><h2 class="grow">Comentarios<span v-if="total" class="soft"> · {{ total }}</span></h2><button v-if="data.canPost && !(d.value.value.open && !d.value.value.thread)" class="btn" @click="write()">Comentar</button></div>
    <p v-if="!list.length" class="soft">Nadie ha comentado todavía.</p>
    <form v-if="d.value.value.open && !d.value.value.thread" class="card" style="margin-top: 12px" @submit.prevent="save">
      <label class="f">Asunto<input v-model="d.value.value.title" class="field" maxlength="250" required spellcheck="true" @input="d.touch" /></label>
      <Editor v-model="d.value.value.html" compact label="Comentario" @submit="save" @update:model-value="d.touch()" />
      <div class="row"><button class="btn main" :disabled="busy || !text(d.value.value.html) || !d.value.value.title.trim()">{{ d.value.value.id ? 'Guardar' : 'Publicar' }}</button><button type="button" class="btn quiet" @click="d.clear()">Descartar</button></div>
    </form>
    <article v-for="t in list" :key="t.id" class="th">
      <div class="msg-head"><ReadCover class="av" :src="t.avatar" icon="user" /><div class="grow"><strong>{{ t.author }}</strong><span class="soft"> · {{ t.date }}</span><div v-if="t.title" class="ti">{{ t.title }}</div></div>
        <template v-if="t.mine"><button class="btn quiet" :disabled="busy" @click="edit(t)">Editar</button><button class="btn quiet danger" @click="ask = t.id">Borrar</button></template></div>
      <p v-if="ask === t.id" class="note row"><span class="grow">Se borrará con sus respuestas y no se puede deshacer.</span><button class="btn danger" :disabled="busy" @click="drop(t.id, true)">Borrar</button><button class="btn quiet" @click="ask = 0">Cancelar</button></p>
      <Prose :html="t.html" class="body" />
      <div class="re">
        <div v-for="(r, i) in t.replies" :key="i" class="rp"><div class="msg-head"><ReadCover class="av s" :src="r.avatar" icon="user" /><div class="grow"><strong>{{ r.author }}</strong><span class="soft"> · {{ r.date }}</span></div>
          <template v-if="r.mine"><button class="btn quiet" :disabled="busy" @click="edit(t, r)">Editar</button><button class="btn quiet danger" @click="ask = -r.id">Borrar</button></template></div>
          <p v-if="r.id && ask === -r.id" class="note row"><span class="grow">No se puede deshacer.</span><button class="btn danger" :disabled="busy" @click="drop(r.id, false)">Borrar</button><button class="btn quiet" @click="ask = 0">Cancelar</button></p>
          <Prose :html="r.html" class="body" /></div>
        <template v-if="d.value.value.open && d.value.value.thread === t.id"><Editor v-model="d.value.value.html" compact label="Respuesta" @submit="save" @update:model-value="d.touch()" /><div class="row"><button class="btn main" :disabled="busy || !text(d.value.value.html)" @click="save">{{ d.value.value.id ? 'Guardar' : 'Responder' }}</button><button class="btn quiet" @click="d.clear()">Descartar</button></div></template>
        <button v-else-if="t.open" class="btn quiet" style="margin-left: -12px" @click="write(t.id)">Responder</button>
      </div>
    </article>
    <ReadPager :page="page" :pages="pages" :prev="page > 1" :next="page < pages" :busy="busy" @prev="go(page - 1)" @next="go(page + 1)" />
  </section>
</template>
<style scoped>
.talk { margin-top: 36px; border-top: 1px solid var(--line); padding-top: 20px } h2 { font-size: 16px } .th { padding: 18px 0; border-bottom: 1px solid var(--line) } .th:last-of-type { border-bottom: 0 }
.msg-head { display: flex; gap: 10px; align-items: center; margin-bottom: 6px } .ti { font-weight: 600 } .body { font-size: 15.5px } .re { margin: 10px 0 0 20px; padding-left: 16px; border-left: 2px solid var(--line) } .rp { padding: 8px 0 }
</style>
