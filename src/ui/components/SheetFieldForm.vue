<script setup lang="ts">
import { computed, ref } from 'vue'
import { FIELD_TYPES, freeVariable, isTemp, isYes, newVariant, variable } from '../lib/game'
import SheetInput from './SheetInput.vue'

/** Propiedades de un campo del modelo. Cambia el objeto recibido: los cambios se guardan con el modelo. */
const p = defineProps<{ field: any; variables: { v: string; label: string }[]; used: string[]; list?: boolean }>()
const c = computed(() => p.field), more = ref(!!(p.field.tirada || p.field.tiradasAlternativas.length))
const numeric = computed(() => ['N', 'F', 'X', 'P'].includes(c.value.tipo)), options = computed({ get: () => c.value.opciones.join('\n'), set: (v: string) => { c.value.opciones = v.split('\n') } })
const others = computed(() => p.variables.filter((x) => x.v !== c.value.campo))
// En un campo nuevo la variable sigue al nombre hasta que alguien la escribe a mano.
const auto = ref(isTemp(p.field.id) && p.field.campo === variable(p.field.etiqueta))
const rename = () => { if (auto.value) c.value.campo = freeVariable(c.value.etiqueta, p.used.filter((x) => x !== c.value.campo)) }
const insert = (key: 'formula' | 'tirada', e: Event) => { const s = e.target as HTMLSelectElement; if (s.value) c.value[key] = `${c.value[key] ?? ''}{{${s.value}}}`; s.value = '' }
</script>
<template>
  <div class="ff">
    <div class="cols"><label class="f">Nombre<input v-model="c.etiqueta" class="field" maxlength="250" @input="rename" /></label>
      <label class="f">Tipo<select v-model="c.tipo" class="field"><option v-for="[k, t] in FIELD_TYPES" :key="k" :value="k">{{ t }}</option></select></label>
      <label class="f">Variable<input v-model="c.campo" class="field" maxlength="60" spellcheck="false" :disabled="!isTemp(c.id)" @input="auto = false" /><small>{{ isTemp(c.id) ? 'Para usarlo en fórmulas y tiradas.' : 'No se cambia: la usan fórmulas y fichas ya hechas.' }}</small></label>
      <label class="f">Anchura<select v-model.number="c.columnas" class="field"><option :value="3">Un cuarto</option><option :value="4">Un tercio</option><option :value="6">Media</option><option :value="8">Dos tercios</option><option :value="12">Completa</option><option v-if="![3, 4, 6, 8, 12].includes(c.columnas)" :value="c.columnas">{{ c.columnas }} de 12</option></select></label></div>
    <label v-if="c.tipo === 'S'" class="f">Opciones, una por línea<textarea v-model="options" class="field" /></label>
    <div v-if="c.tipo === '='" class="cols"><label class="f wide">Fórmula<input v-model="c.formula" class="field" spellcheck="false" placeholder="{{fuerza}} * 2" /></label><label class="f">Añadir campo<select class="field" @change="insert('formula', $event)"><option value="">Elige…</option><option v-for="x in others" :key="x.v" :value="x.v">{{ x.label }}</option></select></label></div>
    <div v-else class="cols"><div v-if="c.tipo !== 'T'" class="f"><strong>Valor inicial</strong><label v-if="c.tipo === 'B'" class="c"><input type="checkbox" :checked="isYes(c.valorDefecto)" @change="c.valorDefecto = ($event.target as HTMLInputElement).checked ? '1' : '0'" />Marcado</label><SheetInput v-else v-model="c.valorDefecto" :field="c" label="Valor inicial" /></div>
      <label v-if="numeric" class="f">Máximo<input v-model="c.valorMaximo" class="field" placeholder="0 = sin máximo" /><small>Un número o otro campo: <span v-pre>{{vida-maxima}}</span></small></label></div>
    <label v-if="numeric" class="c"><input v-model="c.valorMaximoVisible" type="checkbox" />Mostrar el máximo junto al valor</label>
    <label class="c"><input v-model="c.privado" type="checkbox" />Privado: solo lo ven la dirección y quien lleva el personaje</label>
    <label v-if="!list" class="c"><input v-model="c.resumida" type="checkbox" />Mostrar en el resumen del personaje</label>
    <button v-if="!more" type="button" class="btn quiet" style="justify-self: start" @click="more = true">Añadir una tirada</button>
    <template v-else><div class="cols"><label class="f wide">Tirada<input v-model="c.tirada" class="field" spellcheck="false" placeholder="1d20 + {{fuerza}}" /></label><label class="f">Añadir campo<select class="field" @change="insert('tirada', $event)"><option value="">Elige…</option><option v-for="x in variables" :key="x.v" :value="x.v">{{ x.label }}</option></select></label></div>
      <div v-for="(t, i) in c.tiradasAlternativas" :key="i" class="row"><input v-model="t.descripcion" class="field" placeholder="Con ventaja" aria-label="Nombre de la variante" /><input v-model="t.tirada" class="field" spellcheck="false" placeholder="2d20" aria-label="Tirada de la variante" /><button type="button" class="btn quiet" @click="c.tiradasAlternativas.splice(i, 1)">Quitar</button></div>
      <button type="button" class="btn quiet" style="justify-self: start" @click="c.tiradasAlternativas.push(newVariant(c))">Añadir variante</button></template>
  </div>
</template>
<style scoped>.ff { display: grid; gap: 12px } .cols { display: grid; grid-template-columns: repeat(auto-fit, minmax(170px, 1fr)); gap: 12px } .cols select.field { width: 100% } .wide { grid-column: span 2 } .f { align-content: start } div.f { display: grid; gap: 4px }</style>
