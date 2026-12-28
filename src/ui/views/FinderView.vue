<script setup lang="ts">
import { onMounted, reactive, ref, watch } from 'vue'
import { abs, text } from '../lib/sanitize'
import { placeMenu } from '../lib/menus'
import { openUrl, useCached } from '../lib/store'
import { debounce } from '../lib/util'

const f = reactive({ titulo: '', estado: 'A', ritmo: '', nivel: '' }), page = ref(1)
const r = useCached(() => `/partidas/api/get-buscador?${new URLSearchParams([...Object.entries(f).filter(([, v]) => v), ['facetas', '0'], ['pagina', String(page.value)]] as [string, string][])}`, 60_000)
onMounted(r.load)
watch(f, debounce(() => { page.value === 1 ? r.load() : (page.value = 1) }, 300)); watch(page, () => r.load())
const SEL: [keyof typeof f, string, [string, string][]][] = [['estado', 'Estado', [['', 'Cualquier estado'], ['A', 'Abierta'], ['J', 'En juego'], ['F', 'Finalizada']]], ['ritmo', 'Ritmo', [['', 'Cualquier ritmo'], ['R', 'Rápido'], ['M', 'Medio'], ['L', 'Lento']]], ['nivel', 'Nivel', [['', 'Cualquier nivel'], ['N', 'Novatos'], ['M', 'Medio'], ['A', 'Avanzado']]]]
</script>
<template>
  <div class="scroll"><div class="page"><h1>Buscar partida</h1>
    <div class="row" style="margin: 12px 0; flex-wrap: wrap"><input v-model="f.titulo" class="field grow" placeholder="Título" aria-label="Título" /><select v-for="[k, l, o] in SEL" :key="k" v-model="f[k]" class="field" :aria-label="l"><option v-for="[v, t] in o" :key="v" :value="v">{{ t }}</option></select></div>
    <p v-if="r.data.value" class="hint">{{ r.data.value.total_resultados }} partidas</p><p v-if="r.error.value" class="empty">{{ r.error.value }}</p>
    <div v-if="r.data.value?.partidas?.length" class="list"><button v-for="g in r.data.value.partidas" :key="g.id" v-menu="() => placeMenu({ kind: 'gameinfo', ref: g.id, title: g.titulo })" style="align-items: flex-start" @click="openUrl(`/partidas/${g.id}`, g.titulo)"><img :src="abs(g.url_imagen)" alt="" loading="lazy" style="width: 58px; height: 80px; object-fit: cover; border-radius: 7px; background: var(--line)" /><span class="grow" style="min-width: 0"><strong>{{ g.titulo }}</strong><span class="soft" style="display: block">{{ g.reglamento }} · Dirige {{ g.director }} · Ritmo {{ (g.ritmo || '').toLowerCase() }}</span><span style="display: block; margin-top: 4px">{{ text(g.intro_resumida || g.intro).slice(0, 240) }}</span></span><span class="chip">{{ g.estado }}</span></button></div>
    <p v-else-if="r.data.value" class="empty">Ninguna partida encaja con estos filtros.</p>
    <div v-if="r.data.value?.total_paginas > 1" class="row" style="margin-top: 14px; justify-content: center"><button class="btn" :disabled="page < 2" @click="page--">Anterior</button><span class="soft">{{ page }} de {{ r.data.value.total_paginas }}</span><button class="btn" :disabled="page >= r.data.value.total_paginas" @click="page++">Siguiente</button></div>
  </div></div>
</template>
