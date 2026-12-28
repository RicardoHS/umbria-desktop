<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { noImage, useData } from '../lib/account'
import { abs } from '../lib/sanitize'
import { openUrl } from '../lib/store'
import AccountPager from './AccountPager.vue'
import AccountStatus from './AccountStatus.vue'

const TYPES = [['D', 'Dirigidas'], ['J', 'Jugadas'], ['V', 'Como VIP']] as const
const type = ref<string>('D'), page = ref(1)
const list = useData(() => `/partidas/api/get-historial?pagina=${page.value}&tipo=${type.value}&limite=20`, 6 * 3_600_000)
const go = (t: string, n = 1) => { if (t !== type.value) list.data.value = null; type.value = t; page.value = n; list.load() }
onMounted(() => list.load())
</script>
<template>
  <h1>Historial de partidas</h1><p class="soft">Las partidas terminadas en las que has participado.</p>
  <div class="seg" style="margin-top: 14px; max-width: 360px"><button v-for="[k, t] in TYPES" :key="k" :class="{ on: type === k }" :aria-pressed="type === k" @click="go(k)">{{ t }}</button></div>
  <AccountStatus :loading="list.loading.value" :error="list.error.value" :has="!!list.data.value?.partidas?.length" empty="No hay partidas en este apartado." @retry="list.load(true)" />
  <template v-if="list.data.value?.partidas?.length">
    <p class="soft" style="margin-top: 12px">{{ list.data.value.cantidad }} {{ list.data.value.cantidad === 1 ? 'partida' : 'partidas' }}</p>
    <div class="list"><button v-for="x in list.data.value.partidas" :key="x.id ?? x.url" @click="openUrl(x.url_jugar || x.url, x.titulo)"><img v-if="x.imagen" class="av" :src="abs(x.imagen)" alt="" loading="lazy" @error="noImage" /><strong class="grow cut">{{ x.titulo }}</strong></button></div>
    <AccountPager :page="page" :pages="list.data.value.total_paginas" :busy="list.loading.value" @go="go(type, $event)" />
  </template>
</template>
