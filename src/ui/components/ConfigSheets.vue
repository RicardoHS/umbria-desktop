<script setup lang="ts">
import { computed, onMounted, ref, shallowRef } from 'vue'
import { act, api } from '../lib/api'
import { page, prop } from '../lib/game'
import { attempt, toast } from '../lib/store'
import Icon from './Icon.vue'
import PlayModal from './PlayModal.vue'
import SheetFinder from './SheetFinder.vue'
import SheetPreview from './SheetPreview.vue'

const p = defineProps<{ game: number }>()
const ids = ref<number[]>([]), used = ref<number[]>([]), names = ref(new Map<number, string>())
const ready = ref(false), error = ref(''), busy = ref(0), adding = ref(false), seen = shallowRef<any>(null)
async function load() {
  error.value = ''
  try {
    const doc = page(await api.html(`/partidas/configurar-partida/${p.game}?paso=fichas`, 0)), tag = 'partida-fichas-configuracion'
    if (!doc.querySelector(tag)) throw new Error('No tienes permiso para configurar las fichas de esta partida, o la web ha cambiado.')
    ids.value = prop<number[]>(doc, tag, 'fichas-seleccionadas', []); used.value = prop<number[]>(doc, tag, 'fichas-con-personajes', [])
    // La página solo da los números; los nombres salen de la lista que se usa al asignar fichas.
    const list = page(await api.html(`/partidas/api/refresh-sheet-assign/${p.game}`, 0))
    for (const o of list.querySelectorAll<HTMLOptionElement>('#ficha-modelo-id option')) if (Number(o.value)) names.value.set(Number(o.value), o.text.trim())
    ready.value = true
  } catch (e: any) { error.value = e.message }
}
onMounted(load)
const rows = computed(() => ids.value.map((id) => ({ id, name: names.value.get(id) ?? `Modelo ${id}`, n: used.value.filter((x) => x === id).length })))
async function change(id: number, add: boolean, name = '') {
  if (busy.value) return
  busy.value = id
  try {
    await act(add ? 'game.addModel' : 'game.dropModel', p.game, id)
    ids.value = add ? [...new Set([...ids.value, id])] : ids.value.filter((x) => x !== id)
    if (name) names.value.set(id, name)
    toast(add ? 'Modelo añadido a la partida.' : 'Modelo quitado de la partida.')
  } catch (e: any) { toast(e.message, true) } finally { busy.value = 0 }
}
async function look(id: number) { const r = await attempt(api.cached(`/partidas/configurar-partida/${p.game}/fichas/${id}/ver`, 86_400_000)); if (r) seen.value = r.data.modelo }
</script>
<template>
  <p v-if="error" class="note" role="alert">{{ error }} <button class="btn quiet" @click="load">Reintentar</button></p>
  <p v-else-if="!ready" class="empty" role="status">Cargando los modelos de ficha…</p>
  <template v-if="ready">
    <p class="hint">Los personajes de esta partida solo pueden usar uno de estos modelos. Para quitar uno que está en uso, cambia antes la ficha de sus personajes.</p>
    <div class="list"><div v-for="r in rows" :key="r.id"><Icon n="book" /><span class="grow cut"><strong>{{ r.name }}</strong><small v-if="r.n" class="hint"> · {{ r.n === 1 ? '1 personaje' : `${r.n} personajes` }}</small></span>
      <button class="btn quiet" @click="look(r.id)">Ver</button><button class="btn quiet" :disabled="!!r.n || rows.length < 2 || !!busy" :title="r.n ? 'Lo usa algún personaje' : rows.length < 2 ? 'La partida necesita al menos un modelo' : ''" @click="change(r.id, false)">Quitar</button></div>
      <p v-if="!rows.length" class="soft">La partida no tiene ningún modelo de ficha.</p></div>
    <button v-if="!adding" class="btn main" style="margin-top: 14px" @click="adding = true"><Icon n="plus" />Añadir modelos</button>
    <section v-else class="add"><h2>Añadir modelos</h2>
      <SheetFinder official v-slot="{ items }"><div class="list"><div v-for="m in items" :key="m.id"><span class="grow cut"><strong>{{ m.descripcion }}</strong><small class="hint"> · {{ [m.oficial ? 'Oficial' : m.username, ...(m.reglamentos ?? [])].filter(Boolean).join(' · ') }}</small></span>
        <button class="btn quiet" @click="seen = m.modelo">Ver</button><button class="btn" :disabled="ids.includes(m.id) || !!busy" @click="change(m.id, true, m.descripcion)">{{ ids.includes(m.id) ? 'Añadido' : 'Añadir' }}</button></div></div></SheetFinder></section>
  </template>
  <PlayModal v-if="seen" :title="seen.descripcion || 'Modelo de ficha'" wide @close="seen = null"><SheetPreview :model="seen" /></PlayModal>
</template>
<style scoped>.add { margin-top: 24px } .add h2 { font-size: 15px; margin-bottom: 10px }</style>
