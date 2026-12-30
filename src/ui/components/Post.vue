<script setup lang="ts">
import { onBeforeUnmount, ref } from 'vue'
import { look } from '../lib/look'
import { abs } from '../lib/sanitize'
import { fullDate, when } from '../lib/util'
import Face from './Face.vue'

/** Un mensaje, sea de una escena, del foro o privado: retrato al margen, quién y cuándo, y el texto. */
const p = defineProps<{ src?: string | null; name: string; role?: string; at: number | string; link?: boolean }>()
defineEmits<{ face: [MouseEvent] }>()
const ms = (v: number | string) => (typeof v === 'number' ? v : Date.parse(v))
// ---------- retrato ampliado ----------
const big = ref<Record<string, string> | null>(null)
let timer: any
const away = () => { clearTimeout(timer); removeEventListener('scroll', away, true); big.value = null }
function near(e: MouseEvent) {
  const img = (e.currentTarget as HTMLElement).querySelector<HTMLImageElement>('img.face')
  if (!look.scene.bigFace || !img || e.buttons) return
  clearTimeout(timer)
  // Con una pausa: al pasar de largo hacia el texto no debe salir nada.
  timer = setTimeout(() => {
    const r = img.getBoundingClientRect(), w = img.naturalWidth, h = img.naturalHeight, k = Math.min(1, 340 / w, Math.min(440, innerHeight - 24) / h)
    // Si la imagen no da para más, ampliarla solo la emborrona.
    if (!r.width || w * k < r.width * 1.25) return
    const left = r.right + 12 + w * k < innerWidth ? r.right + 12 : Math.max(12, r.left - 12 - w * k)
    big.value = { width: `${w * k}px`, height: `${h * k}px`, left: `${left}px`, top: `${Math.max(12, Math.min(innerHeight - 12 - h * k, r.top))}px` }
    addEventListener('scroll', away, { capture: true, passive: true })
  }, 350)
}
onBeforeUnmount(away)
</script>
<template>
  <article class="msg">
    <div class="pic"><component :is="link ? 'button' : 'div'" class="portrait" :title="link && !big ? `Ver la ficha de ${name}` : undefined" @mouseenter="near" @mouseleave="away" @click.stop="away(); link && $emit('face', $event)"><Face :src="src" :name="name" /><span class="under" aria-hidden="true">{{ name }}</span></component></div>
    <div class="body">
      <header class="head"><div class="names"><span class="who">{{ name }}</span><slot name="number" /><span v-if="role" class="role">{{ role }}</span></div><div v-if="$slots.acts" class="acts" @click.stop><slot name="acts" /></div><time class="meta" :title="fullDate(ms(at))">{{ when(ms(at)) }}</time></header>
      <slot name="to" /><slot />
    </div>
    <Teleport v-if="big" to="body"><img class="bigface" :src="abs(p.src)" :style="big" alt="" /></Teleport>
  </article>
</template>
<style scoped>.bigface { position: fixed; z-index: 45; border-radius: 14px; box-shadow: var(--shadow); background: var(--raise); object-fit: cover; pointer-events: none }</style>
