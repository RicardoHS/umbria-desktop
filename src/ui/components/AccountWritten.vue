<script setup lang="ts">
import { computed, ref } from 'vue'
import { forget, useData, useDraft } from '../lib/account'
import { act, api } from '../lib/api'
import { text } from '../lib/sanitize'
import { openUrl, state, toast } from '../lib/store'
import { debounce } from '../lib/util'
import AccountOpinion from './AccountOpinion.vue'
import AccountStatus from './AccountStatus.vue'
import Editor from './Editor.vue'

/** La web solo enseña lo que has escrito en el perfil de cada persona: por eso se empieza eligiendo a quién. */
interface Person { id: number; username: string }
const find = ref(''), found = ref<Person[] | null>(null), who = ref<Person | null>(null), sure = ref(0), busy = ref(false), bad = ref('')
const list = useData(() => (who.value ? `/usuarios/${who.value.id}/opiniones?pagina=1` : null))
const blank = () => ({ who: null as Person | null, edit: 0, game: 0, html: '' }), draft = useDraft('opinion', blank), form = draft.v
draft.ready.then(() => { if (form.value.who) pick(form.value.who) })
const mine = computed(() => !!form.value.who && form.value.who.id === who.value?.id), canSend = computed(() => !!text(form.value.html) && !busy.value && (!!form.value.edit || !!form.value.game))
const look = debounce(async () => {
  const q = find.value.trim()
  if (q.length < 3) { found.value = null; return }
  try { const r = await api.cached(`/usuarios/buscar-usuarios/${encodeURIComponent(q)}`, 600_000); if (find.value.trim() === q) found.value = r.data.filter((u: Person) => u.id !== state.user?.id) } catch (e: any) { bad.value = e.message }
}, 450)
function pick(u: Person) { who.value = { id: u.id, username: u.username }; find.value = ''; found.value = null; bad.value = ''; sure.value = 0; list.data.value = null; list.load() }
const begin = (o?: any) => { bad.value = ''; form.value = { who: who.value, edit: o?.id ?? 0, game: o ? 0 : list.data.value.partidas[0]?.id, html: o?.texto ?? '' } }
async function run(p: Promise<any>, done: string) {
  busy.value = true; bad.value = ''
  try { await p; forget(`/usuarios/${who.value!.id}/opiniones`); sure.value = 0; toast(done); return true } catch (e: any) { bad.value = e.message; return false } finally { busy.value = false }
}
async function save() {
  if (!canSend.value) return
  const f = form.value
  if (await run(f.edit ? act('account.opinionEdit', f.edit, f.html) : act('account.opinionWrite', who.value!.id, f.game, f.html), 'Opinión guardada.')) { await draft.clear(); list.load() }
}
const remove = async (o: any) => { if (await run(act('account.opinion', o.id, 'borrar'), 'Opinión borrada.')) { if (form.value.edit === o.id) draft.clear(); list.load() } }
</script>
<template>
  <p class="soft" style="margin-top: 14px">Busca a la persona sobre la que has escrito, o sobre la que quieres escribir. Tenéis que haber compartido una partida.</p>
  <input v-model="find" class="field" style="max-width: 320px; margin-top: 10px" type="search" placeholder="Nombre de usuario (3 letras o más)" aria-label="Buscar a una persona" @input="look" />
  <div v-if="found" class="chips" style="margin-top: 8px"><button v-for="u in found.slice(0, 12)" :key="u.id" class="chip" @click="pick(u)">{{ u.username }}</button><span v-if="!found.length" class="soft">No hay nadie con ese nombre.</span></div>
  <template v-if="who">
    <div class="row" style="margin-top: 20px"><h2 class="grow">Sobre {{ who.username }}</h2><button class="btn quiet" @click="openUrl(`/usuarios/${who.id}/`, who.username)">Ver su perfil</button></div>
    <AccountStatus :loading="list.loading.value" :error="list.error.value" :has="!!list.data.value" @retry="list.load(true)" />
    <template v-if="list.data.value">
      <p v-if="!list.data.value.mias.length && !list.data.value.partidas.length" class="note">No has escrito nada sobre {{ who.username }} y no hay partidas compartidas sobre las que opinar.</p>
      <div class="stack"><AccountOpinion v-for="o in list.data.value.mias" :key="o.id" :o="o">
        <span class="soft grow">{{ o.visible ? 'Se muestra en su perfil.' : 'No se muestra en su perfil.' }}</span><button class="btn quiet" :disabled="busy || !!form.who" @click="begin(o)">Editar</button>
        <button v-if="sure !== o.id" class="btn quiet danger" @click="sure = o.id">Borrar</button><template v-else><span>No se puede recuperar ni escribir otra sobre la misma partida.</span><button class="btn danger" :disabled="busy" @click="remove(o)">Borrar</button><button class="btn quiet" @click="sure = 0">Cancelar</button></template>
      </AccountOpinion></div>
      <p v-if="form.who && !mine" class="note">Tienes una opinión a medias sobre {{ form.who.username }}. <a href="#" @click.prevent="pick(form.who)">Seguir con ella</a></p>
      <button v-if="!form.who && list.data.value.partidas.length" class="btn" style="margin-top: 12px" @click="begin()">Escribir una opinión</button>
      <form v-if="mine" class="stack" @submit.prevent="save"><h2>{{ form.edit ? 'Editar tu opinión' : 'Escribir una opinión' }}</h2>
        <label v-if="!form.edit" class="f">Partida que habéis compartido<select v-model="form.game" class="field"><option v-for="g in list.data.value.partidas" :key="g.id" :value="g.id">{{ g.titulo }}</option></select></label>
        <div><Editor v-model="form.html" compact label="Opinión" @submit="save" /><p class="hint">Quien la recibe decide si la muestra.<template v-if="form.edit"> Al editarla deja de mostrarse hasta que la vuelva a marcar.</template></p></div>
        <div class="row"><button class="btn main" :disabled="!canSend">{{ busy ? 'Guardando…' : 'Guardar opinión' }}</button><button type="button" class="btn quiet" :disabled="busy" @click="draft.clear()">Descartar</button></div></form>
      <p v-if="bad" class="note" role="alert">{{ bad }}</p>
    </template>
  </template>
</template>
<style scoped>h2 { font-size: 15px } .stack { display: grid; gap: 12px; margin-top: 12px }</style>
