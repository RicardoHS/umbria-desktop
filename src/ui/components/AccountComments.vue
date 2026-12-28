<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { follow, forget, useData, useDraft } from '../lib/account'
import { act } from '../lib/api'
import { clean, text } from '../lib/sanitize'
import AccountStatus from './AccountStatus.vue'
import Editor from './Editor.vue'
import Icon from './Icon.vue'

const p = defineProps<{ id: number; locked?: boolean }>()
const emit = defineEmits<{ sent: [] }>()
const path = `/conversaciones/api/${p.id}`, list = useData(() => path, 120_000), draft = useDraft(`comment:${p.id}`, () => ({ html: '', edit: 0 })), form = draft.v, busy = ref(false), bad = ref(''), sure = ref(0)
onMounted(() => list.load())
const ok = computed(() => !busy.value && (!!text(form.value.html) || /<img/i.test(form.value.html)))
async function run(q: Promise<any>) {
  busy.value = true; bad.value = ''
  try { await q; forget(path); return true } catch (e: any) { bad.value = e.message; return false } finally { busy.value = false }
}
async function send() { if (ok.value && (await run(act('account.comment', p.id, form.value.html, form.value.edit)))) { await draft.clear(); await list.load(); emit('sent') } }
async function remove(id: number) { if (await run(act('account.commentDelete', p.id, id))) { sure.value = 0; list.load() } }
</script>
<template>
  <section><h2>Comentarios{{ list.data.value ? ` (${list.data.value.comentarios.length})` : '' }}</h2>
    <AccountStatus :loading="list.loading.value" :error="list.error.value" :has="!!list.data.value" @retry="list.load(true)" />
    <template v-if="list.data.value">
      <p v-if="!list.data.value.comentarios.length" class="soft" style="margin-top: 6px">Nadie ha comentado todavía.</p>
      <article v-for="c in list.data.value.comentarios" :key="c.id" class="msg plain"><div class="head"><div class="grow"><div class="who">{{ c.nombre }}</div><div class="meta">{{ c.fecha_es }}</div></div>
        <template v-if="c.editable && !locked"><button class="ico" title="Editar" aria-label="Editar comentario" @click="form = { html: c.texto, edit: c.id }"><Icon n="edit" /></button><button v-if="sure !== c.id" class="ico" title="Borrar" aria-label="Borrar comentario" @click="sure = c.id"><Icon n="trash" /></button><template v-else><button class="btn danger" :disabled="busy" @click="remove(c.id)">Borrar</button><button class="btn quiet" @click="sure = 0">Cancelar</button></template></template></div>
        <div class="prose" style="font-size: 15px" @click="follow" v-html="clean(c.texto_seguro ?? c.texto)" /></article>
      <form v-if="list.data.value.puede_participar && !locked" style="margin-top: 14px" @submit.prevent="send"><Editor v-model="form.html" compact label="Comentario" placeholder="Escribe un comentario…" @submit="send" /><p v-if="bad" class="note" role="alert">{{ bad }}</p><div class="row"><button class="btn main" :disabled="!ok">{{ busy ? 'Enviando…' : form.edit ? 'Guardar comentario' : 'Enviar comentario' }}</button><button v-if="form.edit" type="button" class="btn quiet" @click="draft.clear()">Cancelar</button></div></form>
      <p v-else-if="bad" class="note" role="alert">{{ bad }}</p>
    </template>
  </section>
</template>
<style scoped>section { margin-top: 24px } h2 { font-size: 15px } .msg { padding: 12px 0 }</style>
