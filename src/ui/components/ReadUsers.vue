<script setup lang="ts">
import { onMounted, ref, watch } from 'vue'
import { openUrl, useCached } from '../lib/store'
import { debounce } from '../lib/util'
import ReadCover from './ReadCover.vue'
import ReadPager from './ReadPager.vue'

const q = ref(''), page = ref(1)
const r = useCached(() => `/usuarios/api/listado?${new URLSearchParams([...(q.value.trim() ? [['q', q.value.trim()]] : []), ...(page.value > 1 ? [['pagina', String(page.value)]] : [])] as [string, string][])}`.replace(/\?$/, ''), 600_000)
onMounted(r.load)
const find = debounce(() => { page.value = 1; r.load() }, 400)
watch(q, () => find())
const go = (n: number) => { page.value = n; r.load() }
</script>
<template>
  <h1 style="font-size: 22px">Usuarios</h1><p class="soft">Encuentra a otras personas de la comunidad.</p>
  <input v-model="q" class="field" type="search" maxlength="60" placeholder="Nombre de usuario" aria-label="Nombre de usuario" style="margin: 14px 0 8px" autofocus />
  <p v-if="r.error.value" class="empty">{{ r.error.value }}<br /><button class="btn" @click="r.load()">Reintentar</button></p>
  <template v-else-if="r.data.value">
    <p class="hint" role="status">{{ r.data.value.total ? `${r.data.value.total.toLocaleString('es')} ${r.data.value.total === 1 ? 'usuario' : 'usuarios'}` : 'Nadie se llama así.' }}</p>
    <div class="us" :style="{ opacity: r.loading.value ? .6 : 1 }"><button v-for="u in r.data.value.usuarios" :key="u.id" @click="openUrl(u.url, u.nombre)"><ReadCover class="av" :src="u.avatar" icon="user" /><span class="grow"><strong class="cut">{{ u.nombre }}</strong><span class="soft cut">{{ u.nivel.nombre }}{{ u.carne ? ' · Carné umbriano' : '' }}</span></span></button></div>
    <ReadPager :page="page" :pages="r.data.value.paginas" :prev="page > 1" :next="page < r.data.value.paginas" :busy="r.loading.value" @prev="go(page - 1)" @next="go(page + 1)" />
  </template>
  <p v-else class="empty">Cargando…</p>
</template>
<style scoped>.us { display: grid; grid-template-columns: repeat(auto-fill, minmax(230px, 1fr)); gap: 6px; margin-top: 10px } .us button { display: flex; gap: 12px; align-items: center; padding: 8px 10px; border-radius: 9px; min-width: 0 } .us button:hover { background: var(--hover) } .us .cut { display: block }</style>
