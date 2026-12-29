<script setup lang="ts">
import { ref } from 'vue'
import { forget } from '../lib/account'
import { act, api } from '../lib/api'
import PlayModal from './PlayModal.vue'

/** Une una incidencia a otra que queda como principal. Solo la administración de la web puede hacerlo. */
const p = defineProps<{ ticket: { id: number; titulo: string } }>()
const emit = defineEmits<{ close: []; done: [main: any, isNew: boolean] }>()
const q = ref(''), found = ref<any[] | null>(null), busy = ref(''), bad = ref(''), to = ref<{ id: number; titulo: string } | 'nueva' | null>(null)
async function look() {
  if (!q.value.trim() || busy.value) return
  busy.value = 'look'; bad.value = ''; found.value = null; to.value = null
  try { found.value = ((await api.fresh(`/incidencias/api/0?${new URLSearchParams({ mostrar: 'T', buscar_unificacion: q.value.trim(), pagina: '1' })}`)).incidencias_items ?? []).filter((x: any) => Number(x.id) !== Number(p.ticket.id)) } catch (e: any) { bad.value = e.message } finally { busy.value = '' }
}
async function merge() {
  const dest = to.value
  if (!dest || busy.value) return
  busy.value = 'merge'; bad.value = ''
  try {
    const id = Number((await act('account.ticketMerge', p.ticket.id, dest === 'nueva' ? 0 : dest.id))?.principal_id)
    forget('/incidencias/api/')
    if (!id) throw new Error('La web no ha confirmado la unión. Vuelve a abrir la incidencia para comprobarlo.')
    emit('done', await api.fresh(`/incidencias/api/${id}`), dest === 'nueva')
  } catch (e: any) { bad.value = e.message } finally { busy.value = '' }
}
</script>
<template>
  <PlayModal title="Unir con otra incidencia" @close="emit('close')">
    <p class="soft">«{{ ticket.titulo || 'Sin título' }}» quedará finalizada y solo se podrá leer. La conversación sigue en la principal.</p>
    <form class="row" style="margin-top: 14px" @submit.prevent="look"><input v-model="q" class="field grow" type="search" placeholder="Número o título de la principal" aria-label="Número o título de la incidencia principal" /><button class="btn" :disabled="!q.trim() || !!busy">{{ busy === 'look' ? 'Buscando…' : 'Buscar' }}</button></form>
    <p v-if="bad" class="note" role="alert">{{ bad }}</p>
    <div v-if="found?.length" class="list" style="margin-top: 10px; max-height: 260px; overflow: auto"><button v-for="t in found" :key="t.id" :aria-pressed="to !== 'nueva' && to?.id === t.id" :class="{ on: to !== 'nueva' && to?.id === t.id }" :disabled="busy === 'merge'" @click="to = t"><span class="grow cut">{{ t.titulo || 'Sin título' }}</span><span class="soft">#{{ t.id }}</span></button></div>
    <p v-else-if="found" class="soft" style="margin-top: 10px">Ninguna incidencia principal coincide.</p>
    <p style="margin-top: 14px"><button class="btn quiet" :class="{ on: to === 'nueva' }" :aria-pressed="to === 'nueva'" :disabled="busy === 'merge'" @click="to = 'nueva'">Crear una principal nueva y en blanco</button></p>
    <div v-if="to" class="row" style="margin-top: 14px; flex-wrap: wrap"><span class="grow">{{ to === 'nueva' ? 'Se creará una principal nueva para que la rellenes.' : `La principal será la #${to.id}.` }}</span><button class="btn quiet" :disabled="busy === 'merge'" @click="to = null">Cancelar</button><button class="btn main" :disabled="!!busy" @click="merge">{{ busy === 'merge' ? 'Uniendo…' : 'Unir' }}</button></div>
  </PlayModal>
</template>
<style scoped>.list > .on, .btn.on { background: var(--tint) }</style>
