<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { api } from '../lib/api'
import { openUrl } from '../lib/store'
import ReadCover from './ReadCover.vue'

/** Partidas o personajes que alguien enseña en su perfil. Se piden de 12 en 12. */
const p = defineProps<{ user: number; kind: string }>()
const items = ref<any[]>([]), page = ref(0), pages = ref(1), total = ref(0), busy = ref(false), error = ref('')
async function more() {
  busy.value = true; error.value = ''
  try { const { data: d } = await api.cached(`/usuarios/${p.user}/elementos?tipo=${p.kind}&pagina=${page.value + 1}`, 3_600_000); items.value.push(...d.elementos); page.value = d.pagina; pages.value = d.paginas; total.value = d.total } catch (e: any) { error.value = e.message } finally { busy.value = false }
}
onMounted(more)
</script>
<template>
  <p v-if="total" class="hint" style="margin-top: 14px">{{ total }} {{ kind === 'partidas' ? (total === 1 ? 'partida' : 'partidas') : (total === 1 ? 'personaje' : 'personajes') }}</p>
  <div class="shelf"><button v-for="e in items" :key="e.id" @click="openUrl(e.url, kind === 'partidas' ? e.nombre : e.detalle)"><ReadCover :src="e.imagen" :icon="kind === 'partidas' ? 'book' : 'user'" :class="{ sq: kind !== 'partidas' }" /><strong>{{ e.nombre }}</strong><small class="soft">{{ e.detalle }}</small></button></div>
  <p v-if="error" class="empty">{{ error }}</p><p v-else-if="busy && !items.length" class="empty">Cargando…</p>
  <div v-if="error || (page && page < pages)" style="text-align: center; margin-top: 18px"><button class="btn" :disabled="busy" @click="more">{{ error ? 'Reintentar' : busy ? 'Cargando…' : 'Mostrar más' }}</button></div>
</template>
<style scoped>.shelf { display: grid; grid-template-columns: repeat(auto-fill, minmax(118px, 1fr)); gap: 18px 14px; margin-top: 10px } .shelf button { display: flex; flex-direction: column; gap: 3px; min-width: 0 } .cover { width: 100%; aspect-ratio: 3/4; margin-bottom: 5px } .cover.sq { aspect-ratio: 1 } .shelf button:hover strong { color: var(--accent) } strong { line-height: 1.25 }</style>
