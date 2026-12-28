<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { api } from '../lib/api'
import { noImage, parseMe, type Me } from '../lib/account'
import { abs } from '../lib/sanitize'
import { open, state } from '../lib/store'
import { when } from '../lib/util'
import Icon from './Icon.vue'

const emit = defineEmits<{ go: [section: string] }>()
const me = ref<Me | null>(null)
// La lista ya la tiene la aplicación: aquí solo se pregunta por el carné y el límite de partidas.
onMounted(async () => { try { me.value = parseMe(await api.html('/usuarios/perfil', 6 * 3_600_000)) } catch { /* es un dato accesorio */ } })
const groups = computed(() => ([['Como director', 'director'], ['Como jugador', 'jugador'], ['Como VIP', 'vip']] as const).map(([t, r]) => ({ t, l: state.games.filter((g) => g.role === r) })).filter((g) => g.l.length))
</script>
<template>
  <div class="row" style="flex-wrap: wrap"><h1 class="grow">Mis partidas</h1><button class="btn main" @click="state.newGame = true"><Icon n="plus" />Nueva partida</button></div>
  <div v-if="me" class="chips" style="margin-top: 8px"><span v-if="me.limit" class="chip" title="El carné umbriano quita el límite de partidas">{{ me.limit }}</span><button class="chip" :class="{ on: me.active }" @click="emit('go', 'carne-umbriano')">{{ me.card || 'Carné umbriano' }}</button><span v-if="me.rank" class="chip">{{ me.rank }}</span></div>
  <p v-if="!groups.length" class="note">No participas en ninguna partida abierta.</p>
  <section v-for="g in groups" :key="g.t"><h2>{{ g.t }}</h2><div class="list">
    <div v-for="x in g.l" :key="x.id"><img class="av" :src="abs(x.image)" alt="" loading="lazy" @error="noImage" /><button class="grow" @click="open({ kind: 'game', game: x.id, title: x.title })"><strong class="cut" style="display: block">{{ x.title }}</strong><span class="soft">{{ x.paused ? 'En pausa' : x.last ? `Último movimiento: ${when(x.last)}` : 'Sin movimientos' }}</span></button><span v-if="x.unread" class="badge" :title="`${x.unread} mensajes sin leer`">{{ x.unread }}</span><button v-if="x.role === 'director'" class="ico" :title="`Configurar ${x.title}`" :aria-label="`Configurar ${x.title}`" @click="open({ kind: 'config', game: x.id, title: 'Configurar partida' })"><Icon n="gear" /></button></div>
  </div></section>
</template>
<style scoped>h2 { font-size: 15px; margin-top: 24px } .list { margin-top: 8px }</style>
