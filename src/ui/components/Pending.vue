<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { veil } from '../../core/rolls'
import { act, api } from '../lib/api'
import { when } from '../lib/util'
import Icon from './Icon.vue'

/** Tiradas hechas en un tablero que aún no están en ningún mensaje. `save` guarda el mensaje y da su número: la tirada se une a él. */
const p = defineProps<{ scene: number; busy?: boolean; more?: boolean; save: () => Promise<number> }>()
const emit = defineEmits<{ taken: [rolls: any[]] }>()
const list = ref<any[]>([]), marked = ref<number[]>([]), left = ref(0), open = ref(false), all = ref(false), working = ref(false), error = ref('')
async function load(old = false) {
  const d = await api.fresh(`/tableros3/tiradas-pendientes?escena_id=${p.scene}${old ? '&rechazadas=1' : ''}`)
  list.value = (d.tiradas ?? []).map((t: any) => ({ ...veil(t), tablero: t.tablero, rechazada: t.rechazada })); left.value = d.rechazadas ?? 0; all.value = old
  marked.value = list.value.filter((t) => !t.rechazada).map((t) => t.id)
}
// Es un extra: si no se puede preguntar, el mensaje se escribe igual.
onMounted(() => load().catch(() => {}))
const fresh = computed(() => list.value.filter((t) => !t.rechazada))
async function old() { error.value = ''; try { await load(true); open.value = true } catch (e: any) { error.value = e.message } }
async function decide(take: any[], leave: any[]) {
  if (working.value) return
  working.value = true; error.value = ''
  try {
    const id = take.length ? await p.save() : 0
    await act('board.takeRolls', p.scene, id, take.map((t) => t.id), leave.map((t) => t.id))
    if (take.length) emit('taken', take)
    open.value = false
    // Lo ya pasado no puede volver a ofrecerse aunque esta lectura falle.
    list.value = []; await load().catch(() => {})
  } catch (e: any) { error.value = e.message } finally { working.value = false }
}
const add = () => decide(list.value.filter((t) => marked.value.includes(t.id)), fresh.value.filter((t) => !marked.value.includes(t.id)))
const dice = (t: any) => (t.resumen?.grupos ?? []).flatMap((g: any) => [...(g.dados ?? []).map((d: any) => `${d.signo === '-' ? '−' : ''}${d.valor}`), ...(g.cartas ?? []).map((c: any) => c.nombre), ...(g.modificador ? [g.modificador > 0 ? `+${g.modificador}` : String(g.modificador)] : [])])
</script>
<template>
  <div v-if="list.length || error" class="pd" role="group" aria-label="Tiradas del tablero">
    <div class="row"><Icon n="dice" /><span class="grow"><strong>{{ list.length === 1 ? 'Una tirada del tablero' : `${list.length} tiradas del tablero` }}</strong> sin añadir a ningún mensaje.</span><button type="button" class="btn quiet" :aria-expanded="open" @click="open = !open">{{ open ? 'Decidir más tarde' : 'Elegir' }}</button></div>
    <template v-if="open">
      <div class="ls"><label v-for="t in list" :key="t.id"><input v-model="marked" type="checkbox" :value="t.id" /><b>{{ t.oculta ? '·' : (t.resumen?.total ?? '?') }}</b><span class="grow cut">{{ t.oculta ? 'Tirada oculta' : t.motivo || 'Tirada' }}<small class="soft">{{ t.nombre }} · {{ t.tablero }} · {{ when(t.fecha) }}{{ t.rechazada ? ' · descartada antes' : '' }}</small></span><span v-for="(d, i) in dice(t)" :key="i" class="d">{{ d }}</span></label></div>
      <p class="hint">Se copian a este mensaje con su mismo resultado. Las que dejes sin marcar no se volverán a ofrecer.</p>
      <div class="row"><button type="button" class="btn main" :disabled="busy || working || !marked.length" @click="add">{{ working ? 'Añadiendo…' : `Añadir ${marked.length || ''}` }}</button><button v-if="fresh.length" type="button" class="btn quiet" :disabled="busy || working" @click="decide([], fresh)">No añadir ninguna</button><span class="grow" /><button v-if="left && !all" type="button" class="btn quiet" @click="old">Ver también las descartadas</button></div>
    </template>
    <p v-if="error" role="alert" class="bad">{{ error }}</p>
  </div>
  <button v-else-if="more && left" type="button" class="btn quiet rec" @click="old"><Icon n="history" />Recuperar tiradas del tablero que descartaste</button>
</template>
<style scoped>
.pd { flex: none; margin: 0 0 6px; padding: 5px 6px 5px 10px; border-radius: 8px; background: var(--tint); font-size: 13px } .pd > .row > svg { width: 16px; color: var(--accent); flex: none }
.ls { display: grid; max-height: 26vh; overflow: auto; margin: 4px 0; background: var(--raise); border-radius: 8px } .ls label { display: flex; align-items: center; gap: 10px; padding: 6px 10px; border-bottom: 1px solid var(--line); cursor: pointer } .ls label:last-child { border-bottom: 0 } .ls b { font: 700 16px var(--read); min-width: 28px; text-align: center } .ls small { display: block } .hint { margin: 6px 0 } .bad { color: var(--bad); margin: 4px 0 } .rec { align-self: flex-start; flex: none; margin-bottom: 6px }
</style>
