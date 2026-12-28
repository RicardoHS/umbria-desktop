<script setup lang="ts">
import { abs } from '../lib/sanitize'

/** Dibuja una carta por capas, con las mismas medidas relativas que la web. Sin `card`, el reverso. */
defineProps<{ card?: any; back?: string; label?: boolean }>()
const FONT: Record<string, string> = { serif: 'var(--read)', mono: 'ui-monospace, monospace' }, ALIGN: Record<string, 'left' | 'center' | 'right'> = { I: 'left', C: 'center', D: 'right' }
// El color lo escribe otra persona: solo se acepta un color, no cualquier estilo.
const color = (c: unknown) => (/^#[0-9a-f]{3,8}$/i.test(String(c)) ? String(c) : '#111')
</script>
<template>
  <span class="dc" :class="{ blank: card ? !card.frontal && !card.fondo && !card.textos?.length && !card.imagenes?.length : !back }" role="img" :aria-label="card ? card.nombre || 'Carta' : 'Carta boca abajo'">
    <template v-if="card">
      <img v-if="card.fondo" :src="abs(card.fondo)" alt="" loading="lazy" draggable="false" /><img v-if="card.frontal" :src="abs(card.frontal)" alt="" loading="lazy" draggable="false" />
      <img v-for="i in card.imagenes ?? []" :key="i.id" class="im" :src="abs(i.imagen)" alt="" draggable="false" :style="{ left: `${+i.x}%`, top: `${+i.y}%`, width: `${+i.ancho}%`, height: `${+i.alto}%` }" />
      <span v-for="(t, k) in card.textos ?? []" :key="t.id ?? k" class="tx" :style="{ left: `${t.x - t.ancho / 2}%`, top: `${+t.y}%`, width: `${+t.ancho}%`, fontSize: `${+t.tamano}cqw`, color: color(t.color), textAlign: ALIGN[t.alineacion] ?? 'center', fontFamily: FONT[t.fuente] }">{{ t.texto }}</span>
      <span v-if="label || (!card.fondo && !card.frontal && !card.textos?.length && !card.imagenes?.length)" class="nm">{{ card.nombre }}</span>
    </template>
    <img v-else-if="back" :src="abs(back)" alt="" loading="lazy" draggable="false" />
  </span>
</template>
<style scoped>
.dc { position: relative; display: block; width: 100%; aspect-ratio: 5 / 7; border-radius: 6%/4.3%; overflow: hidden; container-type: inline-size; background: #fff; box-shadow: 0 1px 3px #0005; color: #111 } .dc.blank { background: linear-gradient(135deg, #6a4a99, #3d2b5c) } .dc.blank .nm { background: none; color: #fff; inset: 0; display: grid; place-items: center }
img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover } .im { inset: auto; object-fit: contain } .tx { position: absolute; line-height: 1.15; white-space: pre-wrap; overflow-wrap: anywhere } .nm { position: absolute; inset: auto 0 0; padding: 4%; text-align: center; font-size: 10cqw; background: #fffc; line-height: 1.1 }
</style>
