<script setup lang="ts">
import { onScopeDispose, reactive, ref } from 'vue'
import type { SyncState } from '../../main/sync'
import { on, shell } from '../lib/api'
import { attempt, toast } from '../lib/store'
import { when } from '../lib/util'

const s = ref<SyncState | null>(null), f = reactive({ open: false, folder: '', pass: '', again: '', name: '', busy: false })
shell('sync', { do: 'state' }).then((x) => { s.value = x; f.name = x.host }).catch(() => {})
onScopeDispose(on('sync', (x) => { s.value = x }))
const pick = async () => { f.folder = (await attempt(shell('sync', { do: 'folder' }))) || f.folder }
async function start() {
  if (f.pass !== f.again) return toast('Las dos contraseñas no coinciden.', true)
  f.busy = true
  const r = await attempt(shell('sync', { do: 'on', pass: f.pass, name: f.name }))
  f.busy = false
  if (r) { s.value = r; Object.assign(f, { open: false, pass: '', again: '' }); toast('Sincronización activada.') }
}
const stop = async () => { const r = await attempt(shell('sync', { do: 'off' })); if (r) s.value = r }
</script>
<template>
  <h2>Notas y borradores en tus otros equipos</h2>
  <template v-if="s?.on">
    <div class="list"><div><span class="grow">{{ s.folder }}<br /><small class="hint" role="status">{{ s.error || (s.at ? `Al día. Última comprobación: ${when(s.at)}.` : 'Comprobando…') }}</small></span><button class="btn" @click="shell('sync', { do: 'now' })">Sincronizar ahora</button></div>
      <div v-for="o in s.others" :key="o.name + o.at"><span class="grow cut">{{ o.name }}</span><small class="soft">Cambios de {{ when(o.at) }}</small></div>
      <div v-if="!s.others.length"><span class="soft">Todavía no hay otro equipo. Activa lo mismo en él, con la misma carpeta y la misma contraseña.</span></div></div>
    <button class="btn quiet" style="margin-top: 8px" @click="stop">Dejar de sincronizar este equipo</button>
  </template>
  <template v-else>
    <p class="hint">Lleva las notas, los borradores y la enciclopedia de un equipo a otro a través de una carpeta que ya compartas entre ellos, por ejemplo con Syncthing, Dropbox o una memoria USB. Se guardan cifrados: sin la contraseña no se pueden leer.</p>
    <button v-if="!f.open" class="btn" style="margin-top: 10px" @click="f.open = true">Configurar</button>
    <form v-else @submit.prevent="start">
      <div class="row"><button type="button" class="btn" @click="pick">Elegir carpeta</button><span class="grow cut soft">{{ f.folder || 'Ninguna' }}</span></div>
      <label class="f">Nombre de este equipo<input v-model="f.name" class="field" required maxlength="60" /></label>
      <label class="f">Contraseña<input v-model="f.pass" class="field" type="password" required minlength="10" autocomplete="off" /></label>
      <label class="f">Repítela<input v-model="f.again" class="field" type="password" required autocomplete="off" /></label>
      <p class="hint">Usa la misma en todos tus equipos. No se puede recuperar, pero siempre puedes empezar de nuevo con otra.</p>
      <div class="row"><button class="btn main" :disabled="!f.folder || f.busy">{{ f.busy ? 'Comprobando…' : 'Activar' }}</button><button type="button" class="btn quiet" @click="f.open = false">Cancelar</button></div>
    </form>
  </template>
</template>
<style scoped>h2 { font-size: 15px; margin: 28px 0 8px } .list { margin-top: 0 } form { display: grid; gap: 10px; margin-top: 10px }</style>
