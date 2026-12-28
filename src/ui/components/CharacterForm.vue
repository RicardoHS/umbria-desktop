<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue'
import type { CharacterData } from '../../core/actions/game'
import { act, api } from '../lib/api'
import { page, readFile } from '../lib/game'
import { abs } from '../lib/sanitize'
import { state, toast } from '../lib/store'
import CharacterAvatar, { type AvatarChoice } from './CharacterAvatar.vue'

/** Crear o editar un personaje. Se puede poner en una ventana, en el panel lateral o en una página. */
const p = defineProps<{ game: number; id?: number }>()
const emit = defineEmits<{ close: []; saved: [character: any] }>()
const gm = computed(() => state.games.find((g) => g.id === p.game)?.role === 'director')
const f = reactive({ name: '', role: '', sheet: 0, visible: false, shared: false, groups: [] as number[], players: [] as number[] })
const image = ref(''), avatar = ref<AvatarChoice | null>(null), cutting = ref(false), was = ref<any>(null)
const sheets = ref<{ id: number; name: string }[]>([]), groups = ref<any[]>([]), players = ref<any[]>([]), ready = ref(false), error = ref(''), busy = ref(false)
const canSheet = computed(() => gm.value || !!was.value?.puedeModificarModelo)
async function load() {
  error.value = ''
  try {
    const [list, gs, who, models] = await Promise.all([
      p.id ? api.fresh(`/partidas/api/get-pjs-cinta/${p.game}`) : [],
      api.cached(`/partidas/api/get-grupos/${p.game}`, 600_000).then((r) => r.data),
      gm.value ? api.fresh(`/partidas/api/personaje-jugadores/${p.game}/${p.id ?? 0}`) : null,
      gm.value ? api.html(`/partidas/api/refresh-sheet-assign/${p.game}`, 600_000) : '',
    ])
    const c = p.id ? list.find((x: any) => x.id === p.id) : null
    if (p.id && !c) throw new Error('No se encuentra el personaje. Puede que lo hayan borrado.')
    groups.value = gs
    players.value = who?.asignables ?? []
    sheets.value = [...page(models).querySelectorAll<HTMLOptionElement>('#ficha-modelo-id option')].filter((o) => Number(o.value)).map((o) => ({ id: Number(o.value), name: o.text.trim() }))
    if (c) {
      was.value = c; image.value = c.imagen ?? ''
      Object.assign(f, { name: c.nombre, role: c.rol ?? '', sheet: c.ficha_id || 0, visible: !!c.visible, shared: !!c.compartido, groups: (c.grupos ?? []).map((g: any) => Number(g?.id ?? g)), players: who?.asignados ?? [] })
      if (f.sheet && !sheets.value.some((s) => s.id === f.sheet)) sheets.value.push({ id: f.sheet, name: c.modeloFichaNombre || 'Ficha actual' })
    } else f.sheet = sheets.value[0]?.id ?? 0
    ready.value = true
  } catch (e: any) { error.value = e.message }
}
onMounted(load)
async function save() {
  if (busy.value || !f.name.trim()) return
  busy.value = true; error.value = ''
  const a = avatar.value
  try {
    const d: CharacterData = { name: f.name.trim(), role: f.role.trim(), sheet: f.sheet || null, visible: f.visible, shared: f.shared, groups: f.groups, image: image.value, ...(gm.value ? { players: f.players } : {}) }
    const [info, data] = a?.file ? await readFile(a.file) : []
    let c = await act('game.saveCharacter', p.game, p.id ?? 0, d, a?.file ? a.look : null, info, data)
    if (!c?.id) throw new Error('La web no ha confirmado que se haya guardado el personaje.')
    if (a && !a.file) c = { ...c, imagen: (await act('game.setAvatar', c.id, a.look))?.imagen ?? c.imagen }
    toast(p.id ? 'Personaje guardado.' : 'Personaje creado.')
    emit('saved', c); emit('close')
  } catch (e: any) { error.value = e.message } finally { busy.value = false }
}
</script>
<template>
  <p v-if="!ready && !error" class="empty" role="status">Cargando…</p>
  <p v-if="!ready && error" class="note" role="alert">{{ error }} <button class="btn quiet" @click="load">Reintentar</button></p>
  <CharacterAvatar v-if="cutting" :image="image" @done="avatar = $event; cutting = false" @cancel="cutting = false" />
  <form v-if="ready" v-show="!cutting" class="cf" @submit.prevent="save">
    <div class="row"><img class="pic" :src="avatar?.preview || abs(image) || abs('/static/assets/images/umbria-logo.png')" alt="Avatar actual" /><button type="button" class="btn" @click="cutting = true">Cambiar avatar</button><button v-if="avatar" type="button" class="btn quiet" @click="avatar = null">Deshacer</button></div>
    <label class="f">Nombre<input v-model="f.name" class="field" required maxlength="250" autocomplete="off" /></label>
    <label class="f">Rol<input v-model="f.role" class="field" maxlength="250" placeholder="Aventurera, tabernero…" autocomplete="off" /></label>
    <label v-if="canSheet" class="f">Ficha<select v-model="f.sheet" class="field" style="width: 100%"><option :value="0">Sin ficha</option><option v-for="s in sheets" :key="s.id" :value="s.id">{{ s.name }}</option></select><small v-if="id && f.sheet !== (was?.ficha_id || 0)">Al cambiar de ficha, los datos que no existan en la nueva pueden dejar de verse.</small></label>
    <template v-if="gm">
      <fieldset><legend>Jugadores que lo llevan</legend><label v-for="u in players" :key="u.id" class="c"><input v-model="f.players" type="checkbox" :value="u.id" />{{ u.nombre }}<small v-if="!u.activo" class="hint">inactivo</small></label><p v-if="!players.length" class="hint">Todavía no hay jugadores en la partida.</p></fieldset>
      <fieldset v-if="groups.length"><legend>Grupos</legend><label v-for="g in groups" :key="g.id" class="c"><input v-model="f.groups" type="checkbox" :value="g.id" />{{ g.descripcion }}</label></fieldset>
      <fieldset><legend>Quién puede verlo</legend><label class="c"><input type="checkbox" :checked="f.visible || f.shared" :disabled="f.shared" @change="f.visible = ($event.target as HTMLInputElement).checked" />Los jugadores ven que existe</label><label class="c"><input v-model="f.shared" type="checkbox" />Compartido: todos pueden usarlo</label></fieldset>
    </template>
    <p v-if="error" class="note" role="alert">{{ error }}</p>
    <div class="row"><button class="btn main" :disabled="busy || !f.name.trim()">{{ busy ? 'Guardando…' : id ? 'Guardar' : 'Crear personaje' }}</button><button type="button" class="btn quiet" @click="emit('close')">Cancelar</button></div>
  </form>
</template>
<style scoped>.cf { display: grid; gap: 14px } .pic { width: 72px; height: 72px; object-fit: contain; border-radius: 10px; background: var(--hover) } fieldset { border: 1px solid var(--line); border-radius: 9px; margin: 0; padding: 8px 12px 10px; display: grid; gap: 6px } legend { font-weight: 500; padding: 0 4px }</style>
