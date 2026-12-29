<script setup lang="ts">
import { computed } from 'vue'
import type { BoardStore } from '../lib/board-store'
import DeckTable from './DeckTable.vue'
import PlayAsk from './PlayAsk.vue'

/** Mazos de la partida junto al tablero: la carta elegida en la mano se pone con un clic en el mapa. */
const p = defineProps<{ s: BoardStore; active: boolean; placing: string }>()
const emit = defineEmits<{ place: [pile: number, card: number, name: string] }>()
const { board, cards, held, cardW, gm, at } = p.s
const card = computed(() => cards.value.find((c) => c.id === held.value) ?? null), mine = computed(() => !!card.value && (gm.value || card.value.usuario_id === board.value!.usuario_id))
</script>
<template>
  <section v-if="card" class="card" style="margin-bottom: 12px"><strong>{{ card.nombre || 'Carta' }}</strong><p class="hint">Arrástrala para moverla.</p>
    <PlayAsk v-if="mine" label="Quitar del tablero" ask="¿Quitar esta carta?" yes="Quitar" icon="trash" @yes="s.dropCard(card.id)" /><p v-else class="hint">Solo la quita dirección o quien la puso.</p></section>
  <p v-if="!at" class="note">Este tablero no tiene turnos, y las cartas se guardan con ellos: para ponerlas sobre el mapa, dirección tiene que asociarle un combate.</p>
  <p v-else class="hint">Elige una carta de tu mano y pulsa «Poner en el tablero».</p>
  <label v-if="gm && cards.length" class="f" style="margin-top: 10px">Ancho de las cartas: {{ cardW }}<input type="range" min="40" max="800" step="10" :value="cardW" @input="s.setCardWidth(Number(($event.target as HTMLInputElement).value))" /></label>
  <DeckTable style="margin-top: 12px" :game="board!.partida_id" :active="active" :place="!!at" :placed="s.onBoard.value" :placing="placing" @place="(m, c, t) => emit('place', m, c, t)" />
</template>
