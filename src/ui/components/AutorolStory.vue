<script setup lang="ts">
import { computed, onBeforeUnmount, reactive, ref } from 'vue'
import { autosave, change, STATES, type Open } from '../lib/autorol'
import { abs } from '../lib/sanitize'
import { toast } from '../lib/store'
import Editor from './Editor.vue'

const p = defineProps<{ st: Open }>(), emit = defineEmits<{ title: [string] }>()
const now = p.st.story.value!, f = reactive({ titulo: now.titulo, estado: now.estado, sinopsis: now.sinopsis ?? '', observaciones: now.observaciones ?? '', css: now.css ?? '', exportacion: now.exportacion, multijugador: now.multijugador, librojuego: now.librojuego, permiteEnlaces: now.permiteEnlaces, rpw: now.rpw })
const busy = ref(''), typed = new Set<string>()
async function send(info: any = null, data: Uint8Array | null = null) {
  if (!f.titulo.trim()) throw new Error('La historia necesita un título.')
  const r = await change('saveStory', p.st.id, { ...f }, info, data)
  if (!r?.historia) throw new Error('La web no ha confirmado los cambios.')
  // Solo se recoge lo que decide la web; lo escrito puede haber cambiado mientras se guardaba.
  Object.assign(p.st.story.value!, { ...f }, { portada: r.historia.portada, fondo: r.historia.fondo, aprobada: r.historia.aprobada, reglamento: r.historia.reglamento })
  emit('title', f.titulo)
}
const saver = autosave(() => send()), touch = saver.touch
onBeforeUnmount(() => { if (saver.s.state !== 'saved') saver.flush() })
defineExpose({ settle: async () => { if (saver.s.state === 'saved') return true; const ok = await saver.flush(); if (!ok) toast(saver.s.error, true); return ok } })
const write = (k: 'sinopsis' | 'observaciones', v: string) => { if (typed.has(k) && f[k] !== v) { f[k] = v; touch() } }
async function image(field: 'portada' | 'fondo', e: Event) {
  const el = e.target as HTMLInputElement, file = el.files?.[0]
  el.value = ''
  if (!file) return
  if (file.size > 8e6) return toast('La imagen pesa más de 8 MB.', true)
  busy.value = field
  try { await send({ field, name: file.name, type: file.type }, new Uint8Array(await file.arrayBuffer())); toast('Imagen guardada.') } catch (x: any) { toast(x.message, true) } finally { busy.value = '' }
}
// «D» es una historia ya publicada: la web no deja elegirlo a mano, pero hay que enseñarlo.
const states = computed(() => (STATES.some(([k]) => k === f.estado) ? STATES : [...STATES, [f.estado, f.estado === 'D' ? 'Disponible' : f.estado] as [string, string]]))
const FLAGS: ['librojuego' | 'permiteEnlaces' | 'multijugador' | 'exportacion' | 'rpw', string, string][] = [['librojuego', 'Librojuego', 'Numera las secciones y permite exportarla para imprimir.'], ['permiteEnlaces', 'Enlaces directos', 'Se puede enlazar a una escena concreta desde fuera.'], ['multijugador', 'Multijugador', 'Todas las personas comparten la misma partida.'], ['exportacion', 'Uso como plantilla', 'Otras personas pueden exportarla y partir de ella.'], ['rpw', 'Módulo para partidas', 'Se puede conectar con las tiradas de una partida por foro.']]
const images = [['portada', 'Portada'], ['fondo', 'Imagen de fondo']] as const
</script>
<template>
  <div class="scroll"><div class="page"><div class="row"><h1 class="grow">Datos de la historia</h1><span class="soft" aria-live="polite">{{ { saved: saver.s.at ? 'Guardado' : '', dirty: 'Sin guardar', saving: 'Guardando…', error: '' }[saver.s.state] }}</span></div>
    <div v-if="saver.s.state === 'error'" class="note row" role="alert" style="border: 1px solid var(--bad)"><span class="grow">No se ha podido guardar: {{ saver.s.error }}</span><button class="btn" @click="saver.flush()">Reintentar</button></div>
    <p v-if="f.estado === 'D' && !st.story.value?.aprobada" class="note">Está pendiente de que la administración la revise antes de publicarla.</p>
    <div class="two"><div class="g">
      <label class="f">Título<input v-model="f.titulo" class="field" maxlength="150" spellcheck="true" @input="touch" /></label>
      <div class="f" @input.capture="typed.add('sinopsis')"><span>Sinopsis</span><Editor :model-value="f.sinopsis" compact label="Sinopsis" placeholder="De qué trata, sin desvelar nada" @update:model-value="write('sinopsis', $event)" /></div>
      <div class="f" @input.capture="typed.add('observaciones')"><span>Comentarios del autor</span><Editor :model-value="f.observaciones" compact label="Comentarios del autor" placeholder="Agradecimientos, avisos, cómo se juega…" @update:model-value="write('observaciones', $event)" /></div>
      <details><summary>Estilos de la historia en la web (CSS)</summary><textarea v-model="f.css" class="field" rows="6" spellcheck="false" style="font-family: monospace" aria-label="Estilos CSS" @input="touch" /><small class="hint">Solo se aplican en la web; esta aplicación usa tus ajustes de lectura.</small></details></div>
      <div class="g"><label class="f">Estado<select v-model="f.estado" class="field" @change="touch"><option v-for="[k, t] in states" :key="k" :value="k">{{ t }}</option></select></label>
        <div v-for="[k, t] in images" :key="k" class="f"><span>{{ t }}</span><img v-if="st.story.value?.[k] && !st.story.value[k].includes('sin_portada')" :src="abs(st.story.value[k])" alt="" /><label class="btn" style="justify-self: start">{{ busy === k ? 'Subiendo…' : 'Elegir imagen…' }}<input type="file" accept="image/*" hidden :disabled="!!busy" @change="image(k, $event)" /></label></div>
        <label v-for="[k, t, d] in FLAGS" :key="k" class="c" style="align-items: flex-start"><input v-model="f[k]" type="checkbox" style="margin-top: 4px" @change="touch" /><span>{{ t }}<small class="hint" style="display: block">{{ d }}</small></span></label></div></div>
  </div></div>
</template>
<style scoped>.two { display: grid; grid-template-columns: minmax(0, 1fr) 250px; gap: 32px; margin-top: 16px } .g { display: grid; gap: 16px; align-content: start } .f { display: grid; gap: 4px; font-weight: 500 } .f :deep(.edit) { font-weight: 400; min-height: 80px } img { width: 130px; border-radius: 9px } summary { cursor: pointer; color: var(--soft); margin-bottom: 8px } .note { margin: 10px 0 0 }</style>
