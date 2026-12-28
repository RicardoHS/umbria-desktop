<script setup lang="ts">
import { ref } from 'vue'
import { chord, commandIds, commands, problem, type Command } from '../../core/shortcuts'
import { hint, look, setLook } from '../lib/look'
import { mod } from '../lib/util'

const listening = ref<Command>(), error = ref('')
function cancel() { listening.value = undefined; error.value = '' }
function change(e: KeyboardEvent, id: Command) {
  if (listening.value !== id || e.key === 'Tab') return
  e.preventDefault()
  e.stopPropagation()
  if (e.key === 'Escape') return cancel()
  if (e.repeat || ['Control', 'Meta', 'Alt', 'Shift'].includes(e.key)) return
  const value = chord(e)
  error.value = problem(id, value, look.bindings)
  if (error.value) return
  setLook({ bindings: { ...look.bindings, [id]: value } })
  cancel()
}
</script>
<template>
  <div>
    <p class="hint">Pulsa un atajo y teclea la nueva combinación. Esc cancela el cambio. Usa {{ mod }} con una letra o una tecla de función.</p>
    <div v-for="id in commandIds" :key="id" class="binding">
      <span class="grow">{{ commands[id][0] }}<small v-if="id === 'refresh'" class="soft"> · También F5</small>
        <small v-if="id === 'jump' && !look.scene.shortcuts" class="soft"> · Desactivado en Minimapa y saltos</small>
        <small v-if="listening === id && error" role="alert">{{ error }}</small>
      </span>
      <button class="btn" :class="{ main: listening === id }" :aria-label="'Cambiar atajo · ' + commands[id][0]" @blur="cancel"
        @click="listening = id" @keydown="change($event, id)">{{ listening === id ? 'Pulsa las teclas…' : hint(id) }}</button>
    </div>
    <button class="btn quiet" @click="setLook({ bindings: {} })">Restaurar atajos</button>
    <p class="hint">Usa {{ mod }} + Intro para enviar, Ctrl + Tab para pasar de pestaña y {{ mod }} + 1…9 para elegirla. Alt + ← y → recorre las pestañas visitadas. {{ mod }} + y − ajustan el tamaño y {{ mod }} + 0 lo restablece.</p>
  </div>
</template>
<style scoped>
.binding { display: flex; align-items: center; padding: 8px 0; gap: 12px; border-bottom: 1px solid var(--line) }
.binding button { min-width: 100px; justify-content: center }
[role=alert] { display: block; color: var(--bad) }
</style>
