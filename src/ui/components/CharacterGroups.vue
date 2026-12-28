<script setup lang="ts">
import { reactive, ref } from 'vue'
import { act, api } from '../lib/api'
import { readFile } from '../lib/game'
import { abs } from '../lib/sanitize'
import { toast } from '../lib/store'

/** Grupos de personajes de la partida, solo para la dirección. */
const p = defineProps<{ game: number; groups: any[] }>()
const emit = defineEmits<{ change: [list: any[]] }>()
const ICONS = ['pjs', 'pnjs', 'monstruos', 'favoritos', 'herramientas', 'todo', 'todo-alt'].map((k) => `/static/assets/images/iconos_cinta/${k}.svg`)
const at = ref<number | null>(null), ask = ref(0), busy = ref(false), error = ref(''), file = ref<File | null>(null), f = reactive({ name: '', players: true, vips: true, icon: ICONS[0] })
function edit(g?: any) {
  at.value = g?.id ?? 0; error.value = ''; file.value = null
  Object.assign(f, g ? { name: g.descripcion, players: g.visible_jugadores, vips: g.visible_vips, icon: ICONS.find((i) => g.url_imagen?.endsWith(i)) ?? '' } : { name: '', players: true, vips: true, icon: ICONS[0] })
}
async function run(fn: () => Promise<any>, done: string) {
  if (busy.value) return
  busy.value = true; error.value = ''
  try { await fn(); emit('change', await api.fresh(`/partidas/api/get-grupos/${p.game}`)); toast(done); at.value = null; ask.value = 0 } catch (e: any) { error.value = e.message } finally { busy.value = false }
}
const save = () => run(async () => { const [i, d] = file.value ? await readFile(file.value) : []; await act('game.saveGroup', p.game, at.value ?? 0, { name: f.name.trim(), players: f.players, vips: f.vips, icon: file.value ? '' : f.icon }, i, d) }, 'Grupo guardado.')
</script>
<template>
  <div class="list"><template v-for="g in groups" :key="g.id"><div><img class="gi" :src="abs(g.url_imagen)" alt="" /><span class="grow cut"><strong>{{ g.descripcion }}</strong><small class="hint"> · {{ g.visible_jugadores ? 'lo ven los jugadores' : 'solo la dirección' }}{{ g.visible_vips ? ' y los VIP' : '' }}</small></span>
    <template v-if="ask === g.id"><span class="soft">¿Borrar el grupo?</span><button class="btn danger" :disabled="busy" @click="run(() => act('game.removeGroup', g.id), 'Grupo borrado.')">Borrar</button><button class="btn quiet" @click="ask = 0">Cancelar</button></template>
    <template v-else><button class="btn quiet" @click="edit(g)">Editar</button><button class="btn quiet" @click="ask = g.id">Borrar</button></template></div></template>
    <p v-if="!groups.length" class="soft">Esta partida no tiene grupos.</p></div>
  <p v-if="error && at === null" class="note" role="alert">{{ error }}</p>
  <button v-if="at === null" class="btn" style="margin-top: 12px" @click="edit()">Nuevo grupo</button>
  <form v-else class="gf" @submit.prevent="save"><label class="f">Nombre del grupo<input v-model="f.name" class="field" required maxlength="90" /></label>
    <div class="f"><strong>Icono</strong><div class="chips"><button v-for="i in ICONS" :key="i" type="button" class="ic" :class="{ on: f.icon === i && !file }" :aria-pressed="f.icon === i && !file" :aria-label="`Icono ${i.split('/').pop()!.replace('.svg', '')}`" @click="f.icon = i; file = null"><img :src="abs(i)" alt="" /></button><label class="btn">{{ file ? file.name : 'Otra imagen…' }}<input type="file" accept="image/*" class="hide" @change="file = ($event.target as HTMLInputElement).files?.[0] ?? null" /></label></div></div>
    <label class="c"><input v-model="f.players" type="checkbox" />Lo ven los jugadores</label><label class="c"><input v-model="f.vips" type="checkbox" />Lo ven los VIP</label>
    <p v-if="error" class="note" role="alert">{{ error }}</p><div class="row"><button class="btn main" :disabled="busy || !f.name.trim()">{{ busy ? 'Guardando…' : 'Guardar grupo' }}</button><button type="button" class="btn quiet" @click="at = null">Cancelar</button></div></form>
</template>
<style scoped>.gi, .ic img { width: 24px; height: 24px; object-fit: contain; } .gi { background: #cfc8da; border-radius: 6px; padding: 2px } .ic { padding: 5px; border-radius: 8px; border: 2px solid transparent; background: #cfc8da } .ic.on { border-color: var(--accent) } .ic img { display: block } .gf { margin-top: 16px } .hide { position: absolute; width: 1px; height: 1px; opacity: 0 }</style>
