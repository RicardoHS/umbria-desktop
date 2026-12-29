<script setup lang="ts">
import { computed, ref } from 'vue'
import { figures, seen, type Fig } from '../lib/board'
import type { BoardStore } from '../lib/board-store'
import { abs } from '../lib/sanitize'
import { open } from '../lib/store'
import BoardIcon from './BoardIcon.vue'
import Icon from './Icon.vue'

const p = defineProps<{ s: BoardStore }>()
const emit = defineEmits<{ show: [id: number]; add: [] }>()
const ask = ref(''), busy = ref(false), s = p.s
// El orden viene del combate; los datos, de las figuras, que son lo que se va cambiando.
const rows = computed(() => (s.turn.value?.iniciativas ?? []).map((i) => ({ id: i.id, name: /imgs\//.test(i.descripcion) ? '' : i.descripcion, card: /imgs\//.test(i.descripcion) ? i.descripcion : '', figs: i.acciones.map((a) => s.figs.value.find((f) => f.id === a.id)).filter((f): f is Fig => !!f && seen(f, s.gm.value)) })).filter((i) => i.figs.length))
const off = computed(() => figures(s.turn.value).filter((f) => f.en_tablero === false && seen(f, s.gm.value)))
async function go(f: () => Promise<unknown>) { ask.value = ''; busy.value = true; await f(); busy.value = false }
</script>
<template>
  <p v-if="!s.board.value!.combate_id" class="empty">Este tablero no tiene un combate asociado, así que no lleva turnos.</p>
  <p v-else-if="s.barred.value" class="empty">No participas en el combate de este tablero, así que la web no enseña sus turnos.</p>
  <template v-else>
    <div v-if="s.gm.value" class="chips" style="margin-bottom: 10px">
      <button class="btn" @click="emit('add')"><BoardIcon n="addfig" />Añadir</button><button class="btn" :disabled="busy" @click="go(s.addTurn)"><Icon n="plus" />Turno</button><button class="btn" :disabled="busy" @click="ask = 'dice'"><Icon n="dice" />Iniciativas</button><button class="ico" title="Borrar este turno" aria-label="Borrar este turno" :disabled="busy || s.turns.value.length < 2" @click="ask = 'del'"><Icon n="trash" /></button>
    </div>
    <div v-if="ask" class="note" style="margin: 0 0 10px">{{ ask === 'del' ? `¿Borrar el turno ${s.at.value} con sus posiciones, niebla y dibujos?` : '¿Tirar de nuevo las iniciativas de este turno?' }}<div class="row" style="margin-top: 8px"><button class="btn" :class="{ danger: ask === 'del' }" @click="go(ask === 'del' ? s.delTurn : s.initiatives)">{{ ask === 'del' ? 'Borrar' : 'Tirar' }}</button><button class="btn quiet" @click="ask = ''">Cancelar</button></div></div>
    <section v-for="i in rows" :key="i.id"><h3><img v-if="i.card" :src="abs(i.card)" alt="Carta de iniciativa" class="card" /><template v-else>{{ i.name }}</template></h3>
      <div v-for="f in i.figs" :key="f.id" class="sc r" :class="{ on: s.sel.value.includes(f.id) }"><button class="row grow" @click="s.pick([f.id]); emit('show', f.id)"><img class="av s" :src="abs(f.personaje_img)" alt="" loading="lazy" /><span class="grow cut" :class="{ dim: f.finalizada }">{{ f.descripcionCompleta }}<small v-if="f.estados.length" style="display: block" class="cut">{{ f.estados.map((e) => e.descripcion).join(', ') }}</small></span><small v-if="f.permiso && f.vida_maxima">{{ f.vida_actual }} / {{ f.vida_maxima }}</small><BoardIcon v-if="f.visibilidad === 'invisible'" n="hide" /></button><input v-if="f.permiso" type="checkbox" :checked="f.finalizada" title="Ya ha actuado" :aria-label="`${f.descripcionCompleta} ya ha actuado`" @change="s.done(f, ($event.target as HTMLInputElement).checked)" /></div>
    </section>
    <p v-if="off.length" class="hint" style="margin-top: 12px">En el combate, fuera del tablero: {{ off.map((f) => f.descripcionCompleta).join(', ') }}.</p>
    <p v-if="s.turn.value && !rows.length && !off.length" class="empty">Aún no hay nadie en este turno.</p>
    <button class="btn quiet" style="margin-top: 12px" @click="open({ kind: 'combat', ref: s.board.value!.combate_id, game: s.board.value!.partida_id, title: s.board.value!.titulo })"><Icon n="sword" />Abrir el combate completo</button>
  </template>
</template>
<style scoped>h3 { font-size: 12px; color: var(--soft); margin: 10px 8px 2px } .r { padding: 4px 8px } .r input { flex: none } .dim { opacity: .55; text-decoration: line-through } .card { height: 34px; border-radius: 3px } .r svg { width: 15px; height: 15px }</style>
