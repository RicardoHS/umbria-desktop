<script setup lang="ts">
import { computed, ref } from 'vue'
import { act, api } from '../lib/api'
import { controls, page, toPairs } from '../lib/game'
import { close, state, toast } from '../lib/store'

const p = defineProps<{ game: number; title: string }>()
const step = ref(0), typed = ref(''), busy = ref(false), error = ref('')
const same = computed(() => typed.value.trim() === p.title.trim() && !!p.title.trim())
async function remove() {
  if (!same.value || busy.value) return
  busy.value = true; error.value = ''
  try {
    const html = String((await act('game.removeGame', p.game)) ?? ''), form = page(html).querySelector<HTMLFormElement>(`form[action*="borrar-partida"]`)
    if (form) await act('game.confirmRemoveGame', p.game, toPairs(controls(form)))
    // Solo se da por borrada si ya no figura entre las partidas de la cuenta.
    if ((await api.refreshNews()).some((g) => g.id === p.game)) throw new Error('La web no ha borrado la partida. Puedes intentarlo desde la página original.')
    toast('Partida borrada.')
    for (const t of state.tabs.filter((x) => x.game === p.game)) close(t.id)
  } catch (e: any) { error.value = e.message } finally { busy.value = false }
}
</script>
<template>
  <section class="del"><h2>Borrar la partida</h2>
    <template v-if="!step"><p class="hint">Se borran las escenas, los mensajes, los personajes y los anexos de todos.</p><button class="btn danger" @click="step = 1">Borrar partida…</button></template>
    <form v-else @submit.prevent="remove"><p>Esto no se puede deshacer y afecta a todos los participantes. Si solo ha terminado, cambia el estado a «Finalizada».</p>
      <label class="f">Para confirmar, escribe el título: <em>{{ title }}</em><input v-model="typed" class="field" autocomplete="off" @vue:mounted="$event.el.focus()" /></label>
      <p v-if="error" class="note" role="alert">{{ error }}</p>
      <div class="row"><button class="btn danger" :disabled="!same || busy">{{ busy ? 'Borrando…' : 'Borrar para siempre' }}</button><button type="button" class="btn quiet" @click="step = 0; typed = ''">Cancelar</button></div></form>
  </section>
</template>
<style scoped>.del { margin-top: 40px; border: 1px solid var(--line); border-radius: 10px; padding: 14px 16px; display: grid; gap: 10px; justify-items: start } h2 { font-size: 15px } form { display: grid; gap: 12px; width: 100% }</style>
