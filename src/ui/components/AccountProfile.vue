<script setup lang="ts">
import { onMounted, ref, watch } from 'vue'
import { bytes, forget, noImage, parseMe, useData, useDraft, type Me } from '../lib/account'
import { act, api } from '../lib/api'
import { abs } from '../lib/sanitize'
import { openUrl, state, toast } from '../lib/store'
import AccountPick from './AccountPick.vue'
import AccountStatus from './AccountStatus.vue'
import Editor from './Editor.vue'

const me = ref<Me | null>(null), file = ref<HTMLInputElement>(), sending = ref(false), photo = ref('')
const notes = useData(() => '/usuarios/api/notas'), draft = useDraft('notes', () => null as string | null)
const html = ref(''), saving = ref(false), failed = ref(''), ready = ref(false)
onMounted(async () => {
  api.html('/usuarios/perfil', 3_600_000).then((h) => { me.value = parseMe(h) }).catch(() => {})
  await Promise.all([notes.load(), draft.ready])
  if (notes.data.value) { html.value = draft.v.value ?? notes.data.value.notas; ready.value = true }
})
// Una copia más nueva del servidor solo entra si aquí no se ha escrito nada.
watch(notes.data, (d) => { if (d && draft.v.value === null) { html.value = d.notas; ready.value = true } })
const typed = (v: string) => { html.value = v; draft.v.value = v === notes.data.value?.notas ? null : v }
const undo = () => { draft.clear(); html.value = notes.data.value.notas }
async function save() {
  saving.value = true; failed.value = ''
  const v = html.value
  try { await act('account.notes', v); notes.data.value = { ...notes.data.value, notas: v }; if (html.value === v) await draft.clear(); forget('/usuarios/api/notas'); toast('Texto del perfil guardado.') } catch (e: any) { failed.value = e.message } finally { saving.value = false }
}
async function avatar(f?: File) {
  if (!f) return
  if (f.size > 8e6) { photo.value = 'La imagen pesa más de 8 MB.'; return }
  sending.value = true; photo.value = ''
  try {
    const r = await act('account.avatar', f.name, f.type, await bytes(f))
    if (me.value && r?.url) me.value = { ...me.value, avatar: r.url }
    api.html('/usuarios/perfil', 0).then((h) => { me.value = parseMe(h) }).catch(() => {}) // renueva la copia guardada
    toast('Imagen cambiada.')
  } catch (e: any) { photo.value = e.message } finally { sending.value = false }
}
</script>
<template>
  <div class="row head"><img v-if="me?.avatar" class="pic" :src="abs(me.avatar)" alt="Tu imagen de perfil" @error="noImage" /><span v-else class="pic" />
    <div class="grow"><h1>{{ state.user?.name }}</h1><p class="soft">{{ [me?.rank, me?.card].filter(Boolean).join(' · ') }}</p>
      <div class="row" style="margin-top: 8px"><button class="btn" :disabled="sending" @click="file!.click()">{{ sending ? 'Subiendo…' : 'Cambiar imagen' }}</button><button class="btn quiet" @click="openUrl(notes.data.value?.url || `/usuarios/${state.user?.id}/`, 'Mi perfil')">Ver mi perfil público</button></div>
      <p v-if="photo" class="note" role="alert">{{ photo }}</p></div>
    <input ref="file" type="file" accept="image/*" hidden @change="avatar(file!.files?.[0]); file!.value = ''" /></div>
  <section><h2>Sobre ti</h2><p class="soft">Lo ven los usuarios que han iniciado sesión, junto a tu imagen, tu nivel y tu carné.</p>
    <AccountStatus :loading="notes.loading.value" :error="notes.error.value" :has="ready" @retry="notes.load(true)" />
    <template v-if="ready"><Editor :model-value="html" label="Texto del perfil" placeholder="Cuenta algo sobre ti: enlaces, a qué juegas, qué te gusta…" @update:model-value="typed" @submit="save" />
      <p v-if="failed" class="note" role="alert">{{ failed }}</p>
      <div class="row"><button class="btn main" :disabled="saving || html === notes.data.value?.notas" @click="save">{{ saving ? 'Guardando…' : 'Guardar' }}</button><button v-if="draft.v.value !== null" class="btn quiet" :disabled="saving" @click="undo">Descartar cambios</button><span v-if="draft.v.value !== null" class="soft">Sin guardar</span></div></template></section>
  <p class="hint" style="margin-top: 28px">Elige qué partidas y personajes aparecen en tu perfil. No salen las partidas privadas, las que ocultan a sus jugadores ni las que están en preparación.</p>
  <AccountPick kind="partidas" title="Partidas" /><AccountPick kind="personajes" title="Personajes" />
</template>
<style scoped>.head { align-items: flex-start; gap: 18px } .head h1 { font-size: 22px } .pic { width: 96px; height: 96px; border-radius: 14px; object-fit: cover; background: var(--line); flex: none } section { margin-top: 24px } h2, :deep(h2) { font-size: 15px } :deep(section) { margin-top: 20px }</style>
