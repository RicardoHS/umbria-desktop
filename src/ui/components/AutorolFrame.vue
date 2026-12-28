<script setup lang="ts">
import { computed } from 'vue'
import { clean } from '../lib/sanitize'
import Prose from './Prose.vue'

/** Un marco de la historia: sus textos, sus decisiones y los marcos que contiene. */
const p = defineProps<{ frame: any; solo?: boolean; debug?: boolean; busy?: number; keys?: Map<string, number> }>()
const emit = defineEmits<{ follow: [frame: number, link: any] }>()
const texts = computed(() => (p.frame.textos ?? []).filter((t: any) => (t.contenido && t.online !== false) || t.enlaces?.length))
const span = computed(() => Number(p.frame.ancho) || 0), shift = computed(() => Number(p.frame.desplazamiento) || 0)
// El autor fija la altura en porcentaje de la pantalla; solo tiene sentido si hay varios marcos a la vista.
const height = computed(() => { const h = String(p.frame.alto ?? ''), pct = /^(\d+)%$/.exec(h); return p.solo || p.frame.contenedor === true ? '' : /^\d+px$/.test(h) ? h : pct && +pct[1] >= 5 && +pct[1] < 100 ? `${+pct[1]}vh` : '' })
</script>
<template>
  <section v-if="(solo || span) && (texts.length || frame.frames?.length)" class="fr" :class="{ box: !solo }" :style="solo ? {} : { gridColumn: `${shift ? shift + 1 : 'auto'} / span ${span}`, height, overflowY: height ? 'auto' : undefined }">
    <p v-if="debug" class="dbg">Escena {{ frame.escena?.codigo }} · {{ frame.escena?.titulo }}</p>
    <div v-for="t in texts" :key="t.id" class="tx">
      <Prose v-if="t.contenido && t.online !== false" :html="t.contenido" />
      <p v-if="debug && t.consecuencias?.length" class="dbg">Este texto cambia: {{ t.consecuencias.join(', ') }}</p>
      <div v-if="t.enlaces?.length && !frame.escena?.control" class="opts">
        <div v-for="l in t.enlaces" :key="l.id" :style="{ gridColumn: `span ${Math.min(12, Math.max(3, l.ancho || 12))}` }">
          <button class="opt" :class="{ wait: busy === l.id }" :disabled="!l.activo || !!busy" :title="l.activo ? '' : 'Todavía no cumples lo necesario para esta opción'" @click="emit('follow', frame.id, l)"><kbd v-if="keys?.get(`${frame.id}:${l.id}`)">{{ keys.get(`${frame.id}:${l.id}`) }}</kbd><span class="grow" v-html="clean(l.texto) || 'Continuar'" /></button>
          <p v-if="debug && l.consecuencias?.length" class="dbg">Cambia: {{ l.consecuencias.join(', ') }}</p>
        </div>
      </div>
    </div>
    <div v-if="frame.frames?.length" class="frames"><AutorolFrame v-for="f in frame.frames" :key="f.id" :frame="f" :debug="debug" :busy="busy" :keys="keys" @follow="(a, b) => emit('follow', a, b)" /></div>
  </section>
</template>
<style scoped>
.fr { min-width: 0 } .fr.box { border: 1px solid var(--line); border-radius: 12px; padding: 18px 20px; background: var(--main) } .tx + .tx { margin-top: 1.2em }
.frames { display: grid; grid-template-columns: repeat(12, minmax(0, 1fr)); gap: 14px; align-items: start }
.opts { display: grid; grid-template-columns: repeat(12, minmax(0, 1fr)); gap: 8px; margin-top: 1.4em }
.opt { display: flex; gap: 10px; align-items: flex-start; width: 100%; height: 100%; padding: 11px 15px; border: 1px solid var(--line); border-radius: 10px; background: var(--raise); font: calc(var(--size) - 1px)/1.45 var(--face, var(--read)); overflow-wrap: anywhere }
.opt:hover:not(:disabled) { border-color: var(--accent); background: linear-gradient(var(--tint), var(--tint)), var(--raise) } .opt kbd { margin-top: 3px } .opt.wait { opacity: 1; border-color: var(--accent) }
.opt :deep(p) { margin: 0 } .opt :deep(img) { max-width: 100%; height: auto; border-radius: 6px } .opt :deep(a) { color: inherit; text-decoration: none; pointer-events: none }
.dbg { font: 12px/1.4 var(--ui); color: var(--alert); margin: 6px 0 }
</style>
