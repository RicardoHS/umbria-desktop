<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue'
import { flag } from '../../core/scene-status'
import { api } from '../lib/api'
import { attempt, open, state, toast } from '../lib/store'
import Editor from './Editor.vue'

const p = defineProps<{ game: number; id: number }>()
const f = reactive({ titulo_escena: '', texto_escena: '', tipo_escena: 'J', publica: false, finalizada: false, adultos: false, acepta_vips: true, posicion: 0 }), m = reactive({ chapter: '', date: '', at: '' as string | number, color: '', summary: '' })
const pjs = ref<any[]>([]), scenes = ref<any[]>([]), perm = reactive<Record<string, number[]>>({ pueden_leer: [], pueden_escribir: [], destinatarios_defecto: [], visibles: [] }), ready = ref(false), busy = ref(false), error = ref(''), sure = ref(false)
const bool = (v: unknown) => flag(v) ?? false
onMounted(async () => {
  try {
    scenes.value = await api.scenes(p.game); pjs.value = await api.fresh(`/partidas/api/get-pjs/jugadores/${p.game}`)
    if (p.id) {
      const d = await api.sceneEdit(p.id)
      Object.assign(f, { titulo_escena: d.titulo_escena, texto_escena: d.texto_escena, tipo_escena: d.tipo_escena, posicion: d.posicion, publica: bool(d.publica), finalizada: bool(d.finalizada), adultos: bool(d.adultos), acepta_vips: bool(d.acepta_vips) })
      for (const k in perm) perm[k] = [...(d[k] ?? [])]
      Object.assign(m, d.meta)
    } else { f.posicion = scenes.value.filter((s) => s.kind === 'J').at(-1)?.id ?? 0; for (const k in perm) perm[k] = pjs.value.map((c) => c.id); m.chapter = scenes.value.filter((s) => s.kind === 'J').at(-1)?.meta.chapter ?? '' }
    ready.value = true
  } catch (e: any) { error.value = e.message }
})
const chapters = computed(() => [...new Set(scenes.value.map((s) => s.meta.chapter).filter(Boolean))])
const COLS: [string, string][] = [['pueden_leer', 'Lee'], ['pueden_escribir', 'Escribe'], ['destinatarios_defecto', 'Destinatario'], ['visibles', 'Se le ve']]
const flip = (k: string, id: number) => { perm[k] = perm[k].includes(id) ? perm[k].filter((x) => x !== id) : [...perm[k], id]; if (k === 'pueden_leer' && !perm[k].includes(id)) for (const o in perm) perm[o] = perm[o].filter((x) => x !== id); else if (perm[k].includes(id) && !perm.pueden_leer.includes(id)) perm.pueden_leer = [...perm.pueden_leer, id] }
async function save() {
  busy.value = true
  const id = await attempt(api.saveScene(p.game, p.id, { ...f, ...perm }, { chapter: m.chapter, date: m.date, at: m.at === '' ? undefined : Number(m.at), color: m.color || undefined, summary: m.summary }))
  busy.value = false
  if (!id) return
  toast('Escena guardada.'); state.sceneForm = null
  if (!p.id) open({ kind: 'scene', scene: id, game: p.game, title: f.titulo_escena })
}
async function remove() { if (!sure.value) { sure.value = true; return } if (await attempt(api.deleteScene(p.game, p.id).then(() => true))) { state.tabs = state.tabs.filter((t) => t.scene !== p.id); state.sceneForm = null; toast('Escena borrada.') } }
</script>
<template>
  <div class="veil" @keydown.esc="state.sceneForm = null"><div class="modal" role="dialog" aria-label="Escena">
    <h2>{{ id ? 'Editar escena' : 'Nueva escena' }}</h2><p v-if="error" class="note">{{ error }}</p>
    <form v-if="ready" @submit.prevent="save">
      <label class="f">Título<input v-model="f.titulo_escena" class="field" required maxlength="200" spellcheck="true" lang="es" /></label>
      <div class="f"><strong>Descripción</strong><Editor v-model="f.texto_escena" compact label="Descripción" /></div>
      <div class="row" style="align-items: flex-end"><label class="f grow">Tipo<select v-model="f.tipo_escena" class="field" style="width: 100%"><option value="J">Juego</option><option value="F">Foro, fuera de juego</option><option value="R">Reglamento</option><option value="V">VIP</option></select></label><label class="f grow">Posición<select v-model="f.posicion" class="field" style="width: 100%"><option :value="0">Al principio</option><option v-for="s in scenes.filter((x) => x.id !== id)" :key="s.id" :value="s.id">Después de {{ s.title }}</option></select></label></div>
      <fieldset><legend>Línea temporal</legend><p class="hint">Se guarda en la escena de forma invisible en la web. Lo verá quien pueda ver la escena, así que no pongas secretos.</p>
        <div class="row"><label class="f grow">Capítulo<input v-model="m.chapter" class="field" list="chapters" maxlength="120" /><datalist id="chapters"><option v-for="c in chapters" :key="c">{{ c }}</option></datalist></label><label class="f grow">Fecha en la historia<input v-model="m.date" class="field" placeholder="3 de marzo de 1625, noche" maxlength="120" /></label></div>
        <div class="row" style="align-items: flex-end"><label class="f grow">Orden en la cronología<input v-model="m.at" class="field" type="number" step="any" placeholder="Automático" /></label><label class="f">Color<input v-model="m.color" type="color" class="field" style="width: 64px; padding: 2px; height: 34px" /></label></div>
        <label class="f">Resumen público<textarea v-model="m.summary" class="field" maxlength="4000" spellcheck="true" lang="es" /></label></fieldset>
      <fieldset v-if="pjs.length"><legend>Personajes</legend><table><thead><tr><th /><th v-for="[k, t] in COLS" :key="k">{{ t }}</th></tr></thead><tbody><tr v-for="c in pjs" :key="c.id"><td>{{ c.nombre }}</td><td v-for="[k, t] in COLS" :key="k"><input type="checkbox" :checked="perm[k].includes(c.id)" :aria-label="`${c.nombre}: ${t}`" @change="flip(k, c.id)" /></td></tr></tbody></table></fieldset>
      <div class="chips"><label class="c"><input v-model="f.publica" type="checkbox" />Pública</label><label class="c"><input v-model="f.acepta_vips" type="checkbox" />Visible para VIP</label><label class="c"><input v-model="f.finalizada" type="checkbox" />Finalizada</label><label class="c"><input v-model="f.adultos" type="checkbox" />Solo adultos</label></div>
      <div class="row"><button class="btn main" :disabled="busy">{{ busy ? 'Guardando…' : 'Guardar' }}</button><button type="button" class="btn quiet" @click="state.sceneForm = null">Cancelar</button><span class="grow" /><button v-if="id" type="button" class="btn quiet danger" @click="remove">{{ sure ? 'Sí, borrar la escena y sus mensajes' : 'Borrar escena' }}</button></div>
    </form>
    <button v-else class="btn quiet" @click="state.sceneForm = null">Cerrar</button>
  </div></div>
</template>
<style scoped>fieldset { border: 1px solid var(--line); border-radius: 10px; display: grid; gap: 10px; padding: 12px 14px; margin: 0 } legend { font-weight: 600; padding: 0 6px } table { width: 100% } th { font-weight: 500; font-size: 12px; color: var(--soft) } td:not(:first-child) { text-align: center }</style>
