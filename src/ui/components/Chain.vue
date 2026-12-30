<script setup lang="ts">
import { ref } from 'vue'
import type { Overlap, Place } from '../../core/types'
import { api } from '../lib/api'
import { attempt, toast } from '../lib/store'
import Icon from './Icon.vue'
import OverlapPick from './Overlap.vue'

/** Cadena de dirección que sigue oculta para los jugadores. */
const p = defineProps<{ scene: number; count: number }>()
defineEmits<{ more: [] }>()
const busy = ref(false), sure = ref(false), overlap = ref<Overlap>()
async function end(how: 'publicar' | 'descartar', place?: Place) {
  busy.value = true
  const n = p.count, r = await attempt(api.endChain(p.scene, how, place).then((x) => x ?? true))
  busy.value = sure.value = false; overlap.value = undefined
  if (r === true) toast(how === 'publicar' ? 'Cadena publicada.' : n === 1 ? 'Mensaje oculto borrado.' : 'Mensajes ocultos borrados.')
  else if (r) overlap.value = r
}
</script>
<template>
  <div class="chain" role="status"><OverlapPick v-if="overlap" :overlap="overlap" :many="count > 1" :busy="busy" cancel="Cancelar" @pick="end('publicar', $event)" @cancel="overlap = undefined" />
    <div v-else class="row"><Icon n="stack" /><span class="grow"><strong>Cadena sin publicar.</strong> {{ sure ? 'Se borrarán para siempre los mensajes ocultos.' : count === 1 ? 'Los jugadores no ven un mensaje.' : `Los jugadores no ven ${count} mensajes.` }}</span>
      <template v-if="sure"><button class="btn danger" :disabled="busy" @click="end('descartar')">{{ count === 1 ? 'Borrar el mensaje' : `Borrar los ${count} mensajes` }}</button><button class="btn quiet" @click="sure = false">Cancelar</button></template>
      <template v-else><button class="btn main" :disabled="busy" @click="end('publicar')">Publicar</button><button class="btn" :disabled="busy" @click="$emit('more')">Continuar</button><button class="btn quiet" :disabled="busy" @click="sure = true">Descartar</button></template></div></div>
</template>
<style scoped>.chain { flex: none; border-top: 1px solid var(--line); background: var(--side); padding: 8px max(18px, calc(50% - var(--w) / 2 + 32px)) } .row { flex-wrap: wrap; gap: 6px 8px } .row > svg { color: var(--accent); width: 18px } .grow { min-width: 180px } .chain :deep(.ov) { margin: 0 }</style>
