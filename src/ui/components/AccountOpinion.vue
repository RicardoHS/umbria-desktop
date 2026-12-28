<script setup lang="ts">
import { follow, longDate, noImage } from '../lib/account'
import { abs, clean } from '../lib/sanitize'
import { openUrl } from '../lib/store'
defineProps<{ o: any }>()
</script>
<template>
  <article class="card">
    <div class="row"><img class="av" :src="abs(o.autor?.avatar)" alt="" loading="lazy" @error="noImage" /><div class="grow"><button v-if="o.autor?.url" class="who" @click="openUrl(o.autor.url, o.autor.nombre)">{{ o.autor.nombre }}</button><strong v-else>{{ o.autor?.nombre }}</strong><div class="soft">{{ [o.partida, o.fecha && longDate(o.fecha)].filter(Boolean).join(' · ') }}</div></div></div>
    <div class="prose" style="font-size: 15px" @click="follow" v-html="clean(o.texto)" />
    <div v-if="o.replica" class="note" style="margin: 0"><strong>Réplica</strong><div class="prose" style="font-size: 15px" @click="follow" v-html="clean(o.replica)" /></div>
    <div class="row" style="flex-wrap: wrap"><slot /></div>
  </article>
</template>
<style scoped>.who { font-weight: 600 } .who:hover { text-decoration: underline }</style>
