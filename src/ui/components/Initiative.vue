<script setup lang="ts">
import { ref } from 'vue'
import { abs } from '../lib/sanitize'
import Face from './Face.vue'
import Icon from './Icon.vue'

/** El turno de combate tal como estaba al enviar el mensaje. No cambia aunque el combate siga. */
defineProps<{ turn: any }>()
const open = ref(false)
// La iniciativa puede ser un número, un texto o la imagen de una carta.
const card = (v: unknown) => typeof v === 'string' && v.includes('imgs/')
const life = (a: any) => a.vida_actual != null && a.vida_maxima != null
const now = (a: any) => Math.max(0, Number(a.vida_actual) || 0), part = (a: any) => (Number(a.vida_maxima) ? Math.min(100, (now(a) / Number(a.vida_maxima)) * 100) : 0)
</script>
<template>
  <div class="ini">
    <button class="btn" :aria-expanded="open" @click.stop="open = !open"><Icon n="sword" />Turno {{ turn.numero }} del combate</button>
    <div v-if="open" class="box" role="group" :aria-label="`Iniciativa del turno ${turn.numero}`">
      <div v-for="(g, i) in turn.iniciativas ?? []" :key="i" class="g"><span class="n"><img v-if="card(g.descripcion)" :src="abs(g.descripcion)" alt="Carta de iniciativa" loading="lazy" /><template v-else>{{ g.descripcion }}</template></span>
        <div class="grow"><div v-for="(a, j) in g.acciones ?? []" :key="a.id ?? j" class="a" :class="{ done: a.finalizada }">
          <Face :src="a.personaje_img" :name="a.descripcion" /><strong class="grow">{{ a.descripcion }}</strong>
          <span v-for="(s, k) in a.estados ?? []" :key="s.id ?? k" class="st" :style="{ background: s.color_fondo || undefined, color: s.color_fuente || undefined }" :title="s.turno_final === turn.numero ? 'Termina en este turno' : undefined">{{ s.descripcion }}{{ s.turno_final === turn.numero ? ' · termina' : '' }}</span>
          <span v-if="life(a)" class="lf" :title="`Vida: ${now(a)} de ${a.vida_maxima}`"><i><b :style="{ width: `${part(a)}%` }" /></i>{{ now(a) }}/{{ a.vida_maxima }}</span>
          <span v-if="a.finalizada" class="ok" title="Ya había actuado"><Icon n="check" /></span></div></div></div>
      <p v-if="!turn.iniciativas?.length" class="soft">Nadie tenía iniciativa en este turno.</p>
    </div>
  </div>
</template>
<style scoped>
.ini { margin-top: 10px } .box { margin-top: 8px; border: 1px solid var(--line); border-radius: 12px; background: var(--raise); padding: 4px 14px } .box p { padding: 8px 0 }
.g { display: flex; gap: 14px; padding: 8px 0; border-bottom: 1px solid var(--line) } .g:last-child { border-bottom: 0 } .n { font: 700 18px/30px var(--read); min-width: 34px; text-align: center; font-variant-numeric: tabular-nums } .n img { width: 34px; border-radius: 4px }
.a { display: flex; align-items: center; flex-wrap: wrap; gap: 4px 10px; min-height: 30px; padding: 2px 0 } .a :deep(.face) { width: 26px; height: 26px; border-radius: 50%; font-size: 10px } .a strong { font-weight: 600; min-width: 90px } .done strong { color: var(--soft); font-weight: 500 }
.st { font-size: 12px; padding: 1px 8px; border-radius: 9px; background: var(--hover) } .ok { color: var(--good) } .lf { display: inline-flex; align-items: center; gap: 7px; font-size: 12.5px; color: var(--soft); font-variant-numeric: tabular-nums } .lf i { width: 64px; height: 7px; border-radius: 4px; background: var(--hover); box-shadow: 0 0 0 1px var(--line); overflow: hidden } .lf b { display: block; height: 100%; background: var(--accent) }
</style>
