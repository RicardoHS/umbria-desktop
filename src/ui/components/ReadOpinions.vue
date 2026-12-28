<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { api } from '../lib/api'
import { day } from '../lib/read'
import { send, useDraft } from '../lib/readload'
import { text } from '../lib/sanitize'
import { attempt, openUrl, toast, useCached } from '../lib/store'
import Editor from './Editor.vue'
import Prose from './Prose.vue'
import ReadCover from './ReadCover.vue'
import ReadPager from './ReadPager.vue'

/** Opiniones que otras personas han dejado sobre alguien con quien jugaron. */
const p = defineProps<{ user: number }>()
const page = ref(1), busy = ref(false), ask = ref(0), path = () => `/usuarios/${p.user}/opiniones?pagina=${page.value}`
const r = useCached(path, 600_000), x = computed(() => r.data.value)
const d = useDraft(() => `read:opinion:${p.user}`, () => ({ open: false, id: 0, game: 0, html: '' }))
onMounted(async () => { await Promise.all([r.load(), d.load()]) })
watch(() => x.value?.partidas, (l) => { if (l?.length && !l.some((g: any) => g.id === d.value.value.game)) d.value.value.game = l[0].id })
const go = (n: number) => { page.value = n; r.load() }
const write = (id = 0, html = '') => { d.value.value = { open: true, id, game: x.value?.partidas?.[0]?.id ?? 0, html }; d.touch() }
const renew = async () => { r.data.value = (await attempt(api.fresh(path()))) ?? r.data.value }
async function save() {
  const v = d.value.value
  if (busy.value || !text(v.html)) return
  busy.value = true
  if (await (v.id ? send('editOpinion', v.id, v.html) : send('opine', p.user, v.game, v.html))) { await d.clear(); toast('Opinión guardada.'); page.value = 1; await renew() }
  busy.value = false
}
async function drop(id: number) { busy.value = true; if (await send('dropOpinion', id)) { ask.value = 0; if (d.value.value.id === id) await d.clear(); await renew() } busy.value = false }
</script>
<template>
  <p v-if="r.error.value" class="empty">{{ r.error.value }}</p><p v-else-if="!x" class="empty">Cargando…</p>
  <template v-else>
    <p v-if="!x.opiniones.length && !x.mias.length" class="empty">Nadie ha dejado una opinión que se pueda ver.</p>
    <template v-for="[own, l] in ([[false, x.opiniones], [true, x.mias]] as [boolean, any[]][])" :key="String(own)">
      <h2 v-if="own && l.length">Lo que has escrito tú</h2>
      <article v-for="o in l" :key="o.id" class="op">
        <div class="row"><ReadCover class="av s" :src="o.autor.avatar" icon="user" /><div class="grow"><a v-if="o.autor.url" href="#" @click.prevent="openUrl(o.autor.url, o.autor.nombre)">{{ o.autor.nombre }}</a><strong v-else>{{ o.autor.nombre }}</strong><span class="soft">{{ o.fecha && ` · ${day(o.fecha)}` }}{{ o.partida && ` · ${o.partida}` }}</span></div>
          <button v-if="own" class="btn quiet" :disabled="busy" @click="write(o.id, o.texto)">Editar</button><button v-if="own || x.administra" class="btn quiet danger" :disabled="busy" @click="ask = o.id">Borrar</button></div>
        <p v-if="ask === o.id" class="note row"><span class="grow">No se puede recuperar, ni escribir otra sobre la misma partida.</span><button class="btn danger" :disabled="busy" @click="drop(o.id)">Borrar</button><button class="btn quiet" @click="ask = 0">Cancelar</button></p>
        <Prose :html="o.texto" class="body" /><div v-if="o.replica" class="note"><strong>Réplica</strong><Prose :html="o.replica" class="body" /></div>
        <p v-if="own" class="hint">{{ o.visible ? 'Se muestra en su perfil.' : 'No se muestra en su perfil.' }}</p>
      </article>
    </template>
    <ReadPager :page="page" :pages="x.paginas" :prev="page > 1" :next="page < x.paginas" :busy="r.loading.value" @prev="go(page - 1)" @next="go(page + 1)" />
    <button v-if="x.partidas.length && !d.value.value.open" class="btn" style="margin-top: 14px" @click="write()">Escribir una opinión</button>
    <form v-if="d.value.value.open" class="card" style="margin-top: 14px" @submit.prevent="save">
      <label v-if="!d.value.value.id" class="f">Partida que habéis compartido<select v-model="d.value.value.game" class="field" @change="d.touch"><option v-for="g in x.partidas" :key="g.id" :value="g.id">{{ g.titulo }}</option></select></label>
      <Editor v-model="d.value.value.html" compact label="Opinión" @submit="save" @update:model-value="d.touch()" />
      <p class="hint">Quien la recibe decide si la muestra.{{ d.value.value.id ? ' Al editarla deja de mostrarse hasta que la vuelva a marcar.' : '' }}</p>
      <div class="row"><button class="btn main" :disabled="busy || !text(d.value.value.html)">Guardar</button><button type="button" class="btn quiet" @click="d.clear()">Descartar</button></div>
    </form>
  </template>
</template>
<style scoped>.op { padding: 16px 0; border-bottom: 1px solid var(--line) } h2 { font-size: 15px; margin-top: 26px } .body { font-size: 15.5px; margin-top: 8px }</style>
