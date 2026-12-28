<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { figCell, lifeInput, type Fig } from '../lib/board'
import type { BoardStore } from '../lib/board-store'
import { abs } from '../lib/sanitize'
import { look } from '../lib/look'
import { fold, rankBy } from '../lib/util'
import BoardIcon from './BoardIcon.vue'
import Icon from './Icon.vue'
import Sheet from './Sheet.vue'

const p = defineProps<{ s: BoardStore; f: Fig }>()
const emit = defineEmits<{ remove: []; show: [id: number] }>()
const sheet = defineModel<boolean>('sheet', { default: false })
const hp = ref(''), max = ref(''), text = ref(''), length = ref(0), adding = ref(false), can = computed(() => p.f.permiso), pcts = [30, 40, 50, 60, 70, 80, 90]
watch(() => p.f.id, () => { hp.value = max.value = text.value = ''; adding.value = false; sheet.value = false })
const cell = computed(() => { const c = figCell(p.s.board.value!, p.f); return `${c.x}, ${c.y}` })
const known = computed(() => rankBy(p.s.board.value!.estados.filter(e => !p.f.estados.some(x => fold(x.descripcion) === fold(e.descripcion))), text.value, e => e.descripcion, undefined, undefined, look.scene.approximate).slice(0, 12))
const isNew = computed(() => !!text.value.trim() && !p.s.board.value!.estados.some((e) => fold(e.descripcion) === fold(text.value.trim())))
function setLife() { const v = lifeInput(hp.value, p.f.vida_actual ?? 0); if (v !== null) p.s.life(p.f, v, p.f.vida_maxima || Math.max(v, 1)); hp.value = '' }
function setMax() { const v = lifeInput(max.value, p.f.vida_maxima ?? 0); if (v !== null && v >= 0) p.s.life(p.f, p.f.vida_actual ?? v, v); max.value = '' }
async function add(id: number, name: string, turns = length.value) { if (!name.trim()) return; adding.value = true; if (await p.s.addState(p.f, id, name.trim(), Math.max(0, Math.round(Number(turns)) || 0))) { text.value = ''; length.value = 0 } adding.value = false }
const enter = () => { if (!isNew.value && known.value.length) add(known.value[0].id, known.value[0].descripcion, length.value || known.value[0].duracion_estandar || 0); else if (isNew.value) add(0, text.value) }
</script>
<template>
  <Sheet v-if="sheet" :id="f.personaje_id" :game="s.board.value!.partida_id" @close="sheet = false" />
  <template v-else>
    <div class="row"><img class="av" :src="abs(f.personaje_img)" alt="" /><div class="grow"><strong class="cut" style="display: block">{{ f.descripcionCompleta }}</strong><span class="soft">{{ s.veiled(f) ? 'No sabes dónde está' : `Casilla ${cell}` }}</span></div><button v-if="!s.veiled(f)" class="ico" title="Ver en el tablero" aria-label="Ver en el tablero" @click="emit('show', f.id)"><BoardIcon n="pin" /></button></div>
    <button v-if="f.puede_ver_ficha" class="btn" style="margin-top: 10px" @click="sheet = true"><Icon n="book" />Ver ficha</button>
    <p v-if="!can" class="hint" style="margin-top: 12px">No puedes mover ni cambiar esta figura.</p>
    <template v-if="can && s.board.value!.combate_id">
      <h3>Vida</h3>
      <form class="row" @submit.prevent="setLife">
        <button type="button" class="ico b" aria-label="Quitar uno de vida" :disabled="f.vida_actual === null" @click="s.life(f, (f.vida_actual ?? 0) - 1)"><BoardIcon n="minus" /></button>
        <input v-model="hp" class="field num" inputmode="numeric" :placeholder="f.vida_actual === null ? '—' : String(f.vida_actual)" aria-label="Vida actual. Escribe un valor, o +3 y -3 para sumar o restar" title="Un valor, o +3 y -3 para sumar o restar" @blur="setLife" /><span class="soft">de</span>
        <input v-model="max" class="field num" inputmode="numeric" :placeholder="f.vida_maxima === null ? '—' : String(f.vida_maxima)" aria-label="Vida máxima" @blur="setMax" @keydown.enter.prevent="setMax" />
        <button type="button" class="ico b" aria-label="Sumar uno de vida" :disabled="f.vida_actual === null" @click="s.life(f, (f.vida_actual ?? 0) + 1)"><Icon n="plus" /></button><button hidden />
      </form>
    </template>
    <h3 v-if="can || f.estados.length">Estados</h3>
    <div class="chips"><span v-for="e in f.estados" :key="e.id" class="chip on">{{ e.descripcion }}<span v-if="e.turno_final" class="soft">hasta el {{ e.turno_final }}</span><button v-if="can" :aria-label="`Quitar ${e.descripcion}`" title="Quitar" @click="s.dropState(f, e.id)"><Icon n="x" /></button></span></div>
    <form v-if="can" style="margin-top: 8px" @submit.prevent="enter">
      <div class="row"><input v-model="text" class="field" placeholder="Añadir estado…" aria-label="Añadir estado" :disabled="adding" /><label class="row soft" title="Turnos que dura; 0 si no caduca">Turnos<input v-model.number="length" type="number" min="0" class="field" style="width: 58px" /></label><button hidden /></div>
      <div class="chips" style="margin-top: 6px"><button v-if="isNew" type="button" class="chip" @click="add(0, text)">Crear «{{ text.trim() }}»</button><button v-for="e in known" :key="e.id" type="button" class="chip" :disabled="adding" @click="add(e.id, e.descripcion, length || e.duracion_estandar || 0)">{{ e.descripcion }}</button></div>
    </form>
    <template v-if="can">
      <h3>Tamaño y giro</h3>
      <div class="row"><button class="ico b" title="Reducir" aria-label="Reducir" :disabled="f.tam <= 1" @click="s.resize(f, -1)"><BoardIcon n="minus" /></button><span class="v">{{ f.tam }} × {{ f.tam }}</span><button class="ico b" title="Ampliar" aria-label="Ampliar" @click="s.resize(f, 1)"><Icon n="plus" /></button><span class="grow" /><button class="ico b" title="Girar a la izquierda" aria-label="Girar a la izquierda" @click="s.rotate(f, -1)"><BoardIcon n="left" /></button><span class="v">{{ ((f.rotacion % 360) + 360) % 360 }}°</span><button class="ico b" title="Girar a la derecha" aria-label="Girar a la derecha" @click="s.rotate(f, 1)"><BoardIcon n="right" /></button></div>
      <template v-if="s.board.value!.combate_id">
        <h3>Quién la ve</h3>
        <div class="seg"><button v-for="[k, t] in ([['visible', 'Todos'], ['transparente', 'Tenue'], ['invisible', 'Oculta']] as const)" :key="k" :class="{ on: f.visibilidad === k }" :aria-pressed="f.visibilidad === k" @click="f.visibilidad !== k && s.show(f, k)">{{ t }}</button></div>
        <label v-if="f.visibilidad === 'transparente'" class="row soft" style="margin-top: 8px">Transparencia<select class="field" :value="f.transparencia" @change="s.show(f, 'transparente', Number(($event.target as HTMLSelectElement).value))"><option v-for="x in pcts" :key="x" :value="x">{{ x }} %</option></select></label>
        <label class="c" style="margin-top: 14px"><input type="checkbox" :checked="f.finalizada" @change="s.done(f, ($event.target as HTMLInputElement).checked)" />Ya ha actuado este turno</label>
      </template>
      <button class="btn danger" style="margin-top: 16px" @click="emit('remove')"><Icon n="trash" />Quitar del tablero</button>
    </template>
  </template>
</template>
<style scoped>
h3 { font-size: 13px; margin: 18px 0 6px } .num { width: 64px; text-align: center } .num::placeholder { color: var(--text) } .b { border: 1px solid var(--line) } .v { min-width: 46px; text-align: center; font-variant-numeric: tabular-nums } .chip svg { width: 13px; height: 13px } .chip button { display: grid }
</style>
