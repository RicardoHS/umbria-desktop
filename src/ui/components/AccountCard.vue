<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { follow, parseCard } from '../lib/account'
import { api, shell } from '../lib/api'
import { clean, ORIGIN } from '../lib/sanitize'
import AccountStatus from './AccountStatus.vue'
import Icon from './Icon.vue'

const URL = '/usuarios/carne-umbriano', cards = ref<{ title: string; html: string }[]>([]), loading = ref(false), error = ref('')
async function load(maxAge = 3_600_000) {
  loading.value = true; error.value = ''
  try { cards.value = parseCard(await api.html(URL, maxAge)); if (!cards.value.length) error.value = 'No se ha podido leer el estado de tu carné.' } catch (e: any) { error.value = e.message } finally { loading.value = false }
}
onMounted(() => load())
</script>
<template>
  <div class="row"><h1 class="grow">Carné umbriano</h1><button class="btn quiet" :disabled="loading" @click="load(0)">Actualizar</button></div>
  <AccountStatus :loading="loading" :error="error" :has="!!cards.length" @retry="load(0)" />
  <!-- El estado va el segundo en la web; aquí interesa verlo primero. -->
  <section v-for="c in [...cards].reverse()" :key="c.title" class="card"><h2>{{ c.title }}</h2><div class="prose" style="font-size: 15px" @click="follow" v-html="clean(c.html)" /></section>
  <div v-if="cards.length" class="card"><h2>Comprar o regalar</h2><p>El pago se hace en la web, con tu navegador. Allí tendrás que iniciar sesión con tu cuenta. Al terminar, vuelve y pulsa «Actualizar».</p><div><button class="btn main" @click="shell('external', ORIGIN + URL)"><Icon n="out" />Abrir en el navegador</button></div></div>
</template>
<style scoped>.card { margin-top: 14px } h2 { font-size: 15px }</style>
