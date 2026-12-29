<script setup lang="ts">
import { fullDate, when } from '../lib/util'
import Face from './Face.vue'

/** Un mensaje, sea de una escena, del foro o privado: retrato al margen, quién y cuándo, y el texto. */
defineProps<{ src?: string | null; name: string; role?: string; at: number | string; link?: boolean }>()
defineEmits<{ face: [MouseEvent] }>()
const ms = (v: number | string) => (typeof v === 'number' ? v : Date.parse(v))
</script>
<template>
  <article class="msg">
    <div class="pic"><component :is="link ? 'button' : 'div'" class="portrait" :title="link ? `Ver la ficha de ${name}` : undefined" @click.stop="link && $emit('face', $event)"><Face :src="src" :name="name" /><span class="under" aria-hidden="true">{{ name }}</span></component></div>
    <div class="body">
      <header class="head"><div class="names"><span class="who">{{ name }}</span><slot name="number" /><span v-if="role" class="role">{{ role }}</span></div><div v-if="$slots.acts" class="acts" @click.stop><slot name="acts" /></div><time class="meta" :title="fullDate(ms(at))">{{ when(ms(at)) }}</time></header>
      <slot name="to" /><slot />
    </div>
  </article>
</template>
