<script setup lang="ts">
import { computed, ref } from 'vue'
import { text } from '../lib/sanitize'
import Icon from './Icon.vue'
import PlayAsk from './PlayAsk.vue'
import PlayModal from './PlayModal.vue'

/**
 * Encuestas de un mensaje que se está escribiendo. El modelo es la lista `encuestas` tal como la espera la web:
 * id 0 en lo nuevo y `deleted` en lo que ya existía y se quita.
 */
const polls = defineModel<any[]>({ required: true })
const f = ref<any>(null), at = ref(-1), error = ref(''), free = ref(false)
const shown = computed(() => (polls.value ?? []).map((x, i) => ({ x, i })).filter(({ x }) => !x.deleted))
const options = computed(() => f.value.opciones.filter((o: any) => !o.deleted)), votes = (o: any) => (o.resultado?.cantidad ?? 0) > 0
const blank = () => ({ id: 0, texto: '', resultado: { cantidad: 0 } })
function edit(i: number) {
  at.value = i; error.value = ''
  f.value = i < 0 ? { id: 0, titulo: '', texto: '', mostrar_progreso: true, mostrar_votos: false, seleccion_multiple: false, avisar_al_finalizar: false, dias: 7, horas: 0, minutos: 0, publica: false, jugadores: true, vips: false, opciones: [blank(), blank()] } : JSON.parse(JSON.stringify(polls.value[i]))
  // La web usa -1 para «sin límite», pero no deja elegirlo: si ya lo tenía, se respeta.
  free.value = f.value.dias < 0
  if (free.value) Object.assign(f.value, { dias: 0, horas: 0, minutos: 0 })
}
const dropOption = (o: any) => { if (o.id) o.deleted = true; else f.value.opciones.splice(f.value.opciones.indexOf(o), 1) }
function save() {
  const o = f.value.opciones.filter((x: any) => x.deleted || x.texto.trim())
  if (o.filter((x: any) => !x.deleted).length < 2) { error.value = 'Escribe al menos dos opciones.'; return }
  if (!f.value.publica && !f.value.jugadores && !f.value.vips) { error.value = 'Elige quién puede votar.'; return }
  // Con todo a cero la web la da por terminada nada más publicarla.
  const none = !f.value.dias && !f.value.horas && !f.value.minutos
  if (none && !free.value) { error.value = 'Indica cuánto dura la votación.'; return }
  const n = { ...f.value, opciones: o, dias: none ? -1 : f.value.dias || 0, horas: f.value.horas || 0, minutos: f.value.minutos || 0, ...(f.value.publica ? { jugadores: true, vips: true } : {}) }
  polls.value = at.value < 0 ? [...(polls.value ?? []), n] : polls.value.map((x, i) => (i === at.value ? n : x))
  f.value = null
}
const remove = (i: number) => { polls.value = polls.value[i].id ? polls.value.map((x, j) => (j === i ? { ...x, deleted: true } : x)) : polls.value.filter((_, j) => j !== i) }
defineExpose({ add: () => edit(-1) })
</script>
<template>
  <div>
    <div v-for="{ x, i } in shown" :key="i" class="roll tone-poll poll"><Icon n="poll" /><span class="grow cut">{{ x.titulo || 'Encuesta' }} <span class="soft">· {{ x.opciones?.filter((o: any) => !o.deleted).length }} opciones</span></span>
      <button type="button" class="ico" title="Editar encuesta" aria-label="Editar encuesta" @click="edit(i)"><Icon n="edit" /></button><PlayAsk icon-only label="Quitar encuesta" ask="¿Quitar?" yes="Quitar" @yes="remove(i)" /></div>
    <PlayModal v-if="f" :title="at < 0 ? 'Nueva encuesta' : 'Editar encuesta'" @close="f = null">
      <form @submit.prevent="save">
        <label class="f">Pregunta<input v-model="f.titulo" class="field" required placeholder="¿Hacia dónde vamos?" /></label>
        <label class="f">Explicación<textarea v-model="f.texto" class="field" rows="2" spellcheck="true" lang="es" /></label>
        <fieldset><legend>Opciones</legend>
          <div v-for="(o, i) in (options as any[])" :key="i" class="row"><input class="field" :value="votes(o) ? text(o.texto) : o.texto" :disabled="votes(o)" :title="votes(o) ? 'Ya tiene votos: no se puede cambiar' : undefined" :placeholder="`Opción ${i + 1}`" :aria-label="`Opción ${i + 1}`" @input="o.texto = ($event.target as HTMLInputElement).value" @keydown.enter.prevent="f.opciones.push(blank())" /><button type="button" class="ico" title="Quitar opción" :aria-label="`Quitar opción ${i + 1}`" :disabled="votes(o) || options.length < 3" @click="dropOption(o)"><Icon n="x" /></button></div>
          <button type="button" class="btn" @click="f.opciones.push(blank())"><Icon n="plus" />Otra opción</button>
        </fieldset>
        <div class="two">
          <fieldset><legend>Quién vota</legend><label class="c"><input v-model="f.jugadores" type="checkbox" :disabled="f.publica" />Jugadores</label><label class="c"><input v-model="f.vips" type="checkbox" :disabled="f.publica" />Invitados (VIP)</label><label class="c"><input v-model="f.publica" type="checkbox" />Cualquier usuario de Umbría</label></fieldset>
          <fieldset><legend>Resultados</legend><label class="c"><input v-model="f.mostrar_progreso" type="checkbox" />Verlos durante la votación</label><label class="c"><input v-model="f.mostrar_votos" type="checkbox" />Mostrar quién vota qué</label><label class="c"><input v-model="f.seleccion_multiple" type="checkbox" />Se pueden elegir varias</label><label class="c"><input v-model="f.avisar_al_finalizar" type="checkbox" />Avisarme al terminar</label></fieldset>
        </div>
        <fieldset><legend>Duración</legend><div class="row"><label class="c"><input v-model.number="f.dias" class="field num" type="number" min="0" max="365" />días</label><label class="c"><input v-model.number="f.horas" class="field num" type="number" min="0" max="23" />horas</label><label class="c"><input v-model.number="f.minutos" class="field num" type="number" min="0" max="59" />minutos</label></div><small v-if="free" class="hint">Esta encuesta no tiene límite de tiempo. Déjalo a cero para que siga así.</small></fieldset>
        <p v-if="error" class="note" role="alert">{{ error }}</p>
        <div class="row"><button class="btn main">{{ at < 0 ? 'Añadir al mensaje' : 'Guardar encuesta' }}</button><button type="button" class="btn quiet" @click="f = null">Cancelar</button></div>
      </form>
    </PlayModal>
  </div>
</template>
<style scoped>.poll { margin: 0 0 6px; padding-left: 14px; background: var(--wash) } .poll > svg { color: var(--accent) } fieldset { border: 0; padding: 0; margin: 0; display: grid; gap: 7px; justify-items: start; align-content: start } fieldset .row { width: 100% } legend { font-weight: 500; padding: 0; margin-bottom: 6px } .two { display: grid; grid-template-columns: 1fr 1fr; gap: 16px } .num { width: 74px }</style>
