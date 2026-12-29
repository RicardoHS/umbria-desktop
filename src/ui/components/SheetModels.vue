<script setup lang="ts">
import { reactive, ref, shallowRef } from 'vue'
import { act, api } from '../lib/api'
import { download, readFile } from '../lib/game'
import { attempt, toast } from '../lib/store'
import Icon from './Icon.vue'
import ModelVersions from './ModelVersions.vue'
import PlayModal from './PlayModal.vue'
import SheetFinder from './SheetFinder.vue'
import SheetPreview from './SheetPreview.vue'

const emit = defineEmits<{ edit: [id: number] }>()
const finder = ref<{ reload: () => Promise<void> }>(), seen = shallowRef<any>(null), gone = shallowRef<any>(null), moving = shallowRef<any>(null), busy = ref(false), error = ref('')
async function run(f: () => Promise<any>, done: string) {
  if (busy.value) return
  busy.value = true; error.value = ''
  // Algunos fallos llegan con respuesta correcta y el motivo en otro campo.
  try { const r = await f(); if (r?.resultado_error) throw new Error(r.resultado_error); toast(done); return r ?? true } catch (e: any) { error.value = e.message; if (!gone.value && !load.open) toast(e.message, true) } finally { busy.value = false }
}
async function copy(m: any) { const r = await run(() => act('game.duplicateModel', m.id), 'Modelo duplicado.'); if (r) { await finder.value?.reload(); if (r.id) emit('edit', r.id) } }
async function save(m: any) { const r = await run(() => act('game.exportModel', m.id), 'Guardado en la carpeta de descargas.'); if (r) download(m.descripcion, r) }
async function remove() { if (await run(() => act('game.removeModel', gone.value.id), 'Modelo borrado.')) { gone.value = null; finder.value?.reload() } }

const load = reactive({ open: false, title: '', system: 0, file: null as File | null }), systems = ref<any[]>([])
async function start() { Object.assign(load, { open: true, title: '', system: 0, file: null }); error.value = ''; systems.value = (await attempt(api.cached('/reglamentos/get', 86_400_000)))?.data ?? [] }
async function choose(f?: File) {
  load.file = f ?? null
  if (f && !load.title) try { const d = JSON.parse(await f.text()); load.title = String(d.descripcion ?? d.modelo?.descripcion ?? d.titulo ?? f.name.replace(/\.json$/, '')) } catch { error.value = 'El archivo no parece un modelo de ficha.' }
}
async function bring() { const [i, d] = await readFile(load.file!), r = await run(() => act('game.importModel', load.title.trim(), load.system, i, d), 'Modelo importado.'); if (r) { load.open = false; await finder.value?.reload(); if (r.id) emit('edit', r.id) } }
</script>
<template>
  <SheetFinder ref="finder" mine>
    <template #tools><button class="btn main" @click="emit('edit', 0)"><Icon n="plus" />Nuevo modelo</button><button class="btn" @click="start">Importar</button></template>
    <template #default="{ items }"><div class="grid"><article v-for="m in items" :key="m.id" class="card"><div><h3>{{ m.descripcion }}</h3><p class="hint">{{ [m.oficial ? 'Oficial' : m.username, ...(m.reglamentos ?? [])].filter(Boolean).join(' · ') }}</p></div>
      <p class="soft">{{ m.modelo?.paginas?.flatMap((p: any) => p.grupos.map((g: any) => g.titulo)).filter(Boolean).slice(0, 5).join(', ') || 'Sin grupos todavía' }}</p>
      <div class="row acts"><button class="btn" @click="m.acciones?.editar ? emit('edit', m.id) : (seen = m.modelo)">{{ m.acciones?.editar ? 'Editar' : 'Ver' }}</button><button v-if="m.acciones?.editar" class="btn quiet" @click="seen = m.modelo">Ver</button><button v-if="m.acciones?.duplicar" class="btn quiet" :disabled="busy" @click="copy(m)">Duplicar</button><button v-if="m.acciones?.editar" class="btn quiet" :disabled="busy" @click="save(m)">Exportar</button><button v-if="m.acciones?.migrar" class="btn quiet" @click="moving = m">Pasar personajes</button><button v-if="m.acciones?.borrar" class="btn quiet" @click="gone = m; error = ''">Borrar</button></div></article></div></template>
  </SheetFinder>
  <PlayModal v-if="seen" :title="seen.descripcion" wide @close="seen = null"><SheetPreview :model="seen" /></PlayModal>
  <PlayModal v-if="moving" :title="`Versiones de «${moving.descripcion}»`" wide @close="moving = null"><ModelVersions :id="moving.id" :dirty="false" @changed="finder?.reload()" /></PlayModal>
  <PlayModal v-if="gone" title="Borrar modelo" @close="gone = null"><p>¿Borrar «{{ gone.descripcion }}»? No se puede deshacer.</p><p v-if="error" class="note" role="alert">{{ error }}</p><div class="row" style="margin-top: 14px"><button class="btn danger" :disabled="busy" @click="remove">{{ busy ? 'Borrando…' : 'Borrar' }}</button><button class="btn quiet" @click="gone = null">Cancelar</button></div></PlayModal>
  <PlayModal v-if="load.open" title="Importar modelo" @close="load.open = false"><form @submit.prevent="bring"><label class="f">Archivo<input type="file" accept=".json,application/json" class="field" @change="choose(($event.target as HTMLInputElement).files?.[0])" /></label>
    <label class="f">Título<input v-model="load.title" class="field" required maxlength="250" /></label><label class="f">Reglamento<select v-model="load.system" class="field" style="width: 100%"><option :value="0" disabled>Elige un reglamento</option><option v-for="s in systems" :key="s.id" :value="Number(s.id)">{{ s.titulo }}</option></select></label>
    <p v-if="error" class="note" role="alert">{{ error }}</p><div class="row"><button class="btn main" :disabled="busy || !load.file || !load.system || !load.title.trim()">{{ busy ? 'Importando…' : 'Importar' }}</button><button type="button" class="btn quiet" @click="load.open = false">Cancelar</button></div></form></PlayModal>
</template>
<style scoped>.acts { flex-wrap: wrap; margin-top: auto; gap: 4px } .acts .btn { padding: 4px 9px }</style>
