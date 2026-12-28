<script setup lang="ts">
import { computed, nextTick, onMounted, reactive, ref, watch } from 'vue'
import UpdateSettings from '../components/UpdateSettings.vue'
import ScenePreferences from '../components/ScenePreferences.vue'
import SyncSettings from '../components/SyncSettings.vue'
import TurnSettings from '../components/TurnSettings.vue'
import { api, shell } from '../lib/api'
import { DEFAULT_AI } from '../lib/ai'
import { attempt, mute, open, state, toast } from '../lib/store'
import { mod } from '../lib/util'

const props = defineProps<{ tab: { q?: string }; active: boolean }>()
const updatesSection = ref<HTMLElement>()
watch(() => props.active && props.tab.q === 'updates', async (show) => {
  if (!show) return
  await nextTick()
  updatesSection.value?.scrollIntoView({ block: 'center' })
  updatesSection.value?.querySelector('select')?.focus({ preventScroll: true })
  props.tab.q = undefined
}, { immediate: true, flush: 'post' })
const langs = ref<string[]>([]), all = ref<string[]>([]), stats = ref<any>(null), ai = reactive({ ...DEFAULT_AI, key: '' }), wipe = ref(false)
const background = ref(true), autostart = ref(false), about = ref<any>({}), vault = ref<any>({}), screen = ref(false), alerts = state.alerts
const pass = reactive({ open: false, old: '', a: '', b: '', busy: false })
onMounted(async () => {
  const [l, a, bg, lw, st] = await Promise.all([api.pref('spell'), api.pref('ai'), api.pref('background'), api.pref('lockWithScreen'), api.stats()])
  langs.value = l ?? ['es-ES']; Object.assign(ai, a); background.value = bg !== false; screen.value = !!lw; stats.value = st
  ;[about.value, vault.value, autostart.value, all.value] = await Promise.all([shell('about'), shell('vault'), shell('autostart'), shell('spellLanguages').then((x) => x ?? [])])
})
const name = (l: string) => { try { return new Intl.DisplayNames('es', { type: 'language' }).of(l) } catch { return l } }
const lang = (l: string) => { langs.value = langs.value.includes(l) ? langs.value.filter((x) => x !== l) : [...langs.value, l]; shell('spell', langs.value) }
const saveAlerts = () => api.setPref('alerts', state.alerts)
const muted = computed(() => [
  ...alerts.games.map((id) => ({ kind: 'games' as const, id, title: state.games.find((g) => g.id === id)?.title ?? `Partida ${id}` })),
  ...alerts.scenes.map((id) => ({ kind: 'scenes' as const, id, title: `Escena ${state.games.flatMap((g) => g.news ?? []).find((n: any) => n.id === id)?.title ?? id}` })),
])
const SAFE = {
  os: 'Los mensajes, los borradores y tu sesión están cifrados. La clave la guarda el llavero de tu sistema.',
  pass: 'Los mensajes, los borradores y tu sesión están cifrados con una clave que solo se abre con tu contraseña.',
  file: 'Este equipo no tiene un llavero disponible. Los datos están cifrados, pero la clave está en un archivo de tu usuario: quien pueda leer tus archivos podría abrirlos. Pon una contraseña para evitarlo.',
}
async function setPass(value: string | null) {
  if (value !== null && value !== pass.b) return toast('Las dos contraseñas no coinciden.')
  pass.busy = true
  const ok = await attempt(shell('setPass', { old: pass.old, pass: value }).then(() => true))
  pass.busy = false; pass.old = ''
  if (ok) { Object.assign(pass, { open: false, a: '', b: '' }); vault.value = await shell('vault'); toast(value === null ? 'Contraseña quitada.' : 'Contraseña guardada.') }
}
const KEYS: [string, string][] = [[`F5 · ${mod} R`, 'Refrescar la aplicación'], [`${mod} P`, 'Ir a una escena o partida, o hacer algo'], [`${mod} ⇧ F`, 'Buscar en todos los textos'], [`${mod} N`, 'Escribir en la escena'], [`${mod} ↵`, 'Enviar'], [`${mod} W`, 'Cerrar pestaña'], [`${mod} ⇧ T`, 'Reabrir pestaña'], ['Ctrl Tab', 'Pestaña siguiente'], [`${mod} 1…9`, 'Ir a esa pestaña'], ['Alt ←  Alt →', 'Pestaña vista antes o después'], [`${mod} B`, 'Mostrar u ocultar escenas'], [`${mod} J`, 'Mostrar u ocultar fichas'], [`${mod} \\`, 'Partir la vista en dos'], [`${mod} +  ${mod} −`, 'Agrandar o reducir todo'], [`${mod} 0`, 'Volver al tamaño automático']]
</script>
<template>
  <div class="scroll"><div class="page" style="max-width: 720px"><h1>Ajustes</h1>
    <ScenePreferences />
    <div ref="updatesSection"><UpdateSettings :version="about.version" /></div>

    <h2>Avisos en el escritorio</h2><div class="list">
      <label class="c"><span class="grow">Mensajes nuevos en mis partidas</span><input v-model="alerts.on" type="checkbox" @change="saveAlerts" /></label>
      <label class="c"><span class="grow">Mensajes privados</span><input v-model="alerts.pm" type="checkbox" @change="saveAlerts" /></label>
      <label class="c"><span class="grow">Con sonido</span><input v-model="alerts.sound" type="checkbox" @change="saveAlerts" /></label>
      <label class="c"><span class="grow">Enseñar el nombre de la partida y de quien escribe</span><input v-model="alerts.preview" type="checkbox" @change="saveAlerts" /></label>
      <label class="c"><span class="grow">Horas de silencio</span><template v-if="alerts.quiet.on"><input v-model="alerts.quiet.from" class="field" type="time" required aria-label="Desde" @change="saveAlerts" /><span>a</span><input v-model="alerts.quiet.to" class="field" type="time" required aria-label="Hasta" @change="saveAlerts" /></template><input v-model="alerts.quiet.on" type="checkbox" aria-label="Horas de silencio" @change="saveAlerts" /></label>
      <TurnSettings />
      <div v-for="m in muted" :key="m.kind + m.id"><span class="grow cut">{{ m.title }}, en silencio</span><button class="btn quiet" @click="mute(m.kind, m.id)">Volver a avisar</button></div></div>
    <div class="row" style="margin-top: 8px"><button class="btn" @click="shell('testAlert')">Probar un aviso</button><button class="btn quiet" @click="open({ kind: 'account', q: 'avisos', title: 'Área privada' })">Avisos por correo de la web</button></div>

    <h2>Al cerrar la ventana y al iniciar</h2><div class="list">
      <label v-if="about.tray" class="c"><span class="grow">Seguir en la bandeja al cerrar la ventana<br /><small class="hint">Hace falta para recibir avisos con la ventana cerrada.</small></span><input v-model="background" type="checkbox" @change="api.setPref('background', background)" /></label>
      <label class="c"><span class="grow">Abrir al iniciar sesión en el equipo</span><input v-model="autostart" type="checkbox" @change="attempt(shell('autostart', autostart))" /></label></div>

    <h2>Imágenes y reproductores</h2><div class="list">
      <label class="c"><span class="grow">Cargar imágenes de otras webs<br /><small class="hint">Si lo apagas, se cargan al pulsarlas. Quien aloja una imagen puede ver tu dirección IP.</small></span><input v-model="state.media.images" type="checkbox" @change="api.setPref('media', state.media)" /></label>
      <label class="c"><span class="grow">Convertir enlaces de YouTube, Vimeo, Spotify y SoundCloud en reproductores</span><input v-model="state.media.embeds" type="checkbox" @change="api.setPref('media', state.media)" /></label></div>

    <h2>Seguridad</h2><p :class="{ note: vault.mode === 'file' }">{{ SAFE[vault.mode as 'os'] }}</p>
    <div v-if="!pass.open" class="row" style="margin-top: 10px"><button class="btn" @click="pass.open = true">{{ vault.mode === 'pass' ? 'Cambiar o quitar la contraseña' : 'Poner una contraseña' }}</button><button v-if="vault.mode === 'pass'" class="btn" @click="shell('lock')">Bloquear ahora</button></div>
    <form v-else style="display: grid; gap: 10px; margin-top: 10px" @submit.prevent="setPass(pass.a)">
      <label v-if="vault.mode === 'pass'" class="f">Contraseña actual<input v-model="pass.old" class="field" type="password" required autocomplete="off" /></label>
      <label class="f">Contraseña nueva<input v-model="pass.a" class="field" type="password" required minlength="8" autocomplete="off" /></label><label class="f">Repítela<input v-model="pass.b" class="field" type="password" required autocomplete="off" /></label>
      <p class="hint">Se pedirá al abrir la aplicación. Si la olvidas, no hay forma de recuperar los borradores; lo demás se vuelve a descargar.</p>
      <div class="row"><button class="btn main" :disabled="pass.busy">Guardar</button><button v-if="vault.mode === 'pass'" type="button" class="btn danger" :disabled="pass.busy || !pass.old" @click="setPass(null)">Quitarla</button><button type="button" class="btn quiet" @click="pass.open = false">Cancelar</button></div></form>
    <div v-if="vault.mode === 'pass'" class="list" style="margin-top: 10px"><label class="c"><span class="grow">Bloquear también al bloquear la pantalla</span><input v-model="screen" type="checkbox" @change="api.setPref('lockWithScreen', screen)" /></label></div>

    <SyncSettings />

    <h2>Corrector ortográfico</h2><p v-if="!all.length" class="hint">Usa los idiomas configurados en el sistema.</p><div v-else class="chips"><button v-for="l in all.filter((x) => /^(es|ca|gl|eu|en|pt|fr)(-|$)/.test(x))" :key="l" class="chip" :class="{ on: langs.includes(l) }" @click="lang(l)">{{ name(l) }}</button></div>

    <h2>Resúmenes con tu propio modelo</h2><p class="hint">Funciona con Ollama, LM Studio o cualquier servicio compatible con la API de OpenAI. Si usas uno externo, los mensajes de tus compañeros saldrán de este equipo.</p>
    <form style="display: grid; gap: 10px; margin-top: 10px" @submit.prevent="api.setPref('ai', { ...ai }); toast('Guardado.')"><label class="f">Dirección<input v-model="ai.url" class="field" type="url" required /></label><label class="f">Modelo<input v-model="ai.model" class="field" placeholder="llama3.1" /></label><label class="f">Clave, si hace falta<input v-model="ai.key" class="field" type="password" autocomplete="off" /></label><div><button class="btn">Guardar</button></div></form>

    <h2>Datos en este equipo</h2><p>{{ stats?.messages ?? 0 }} mensajes, {{ stats?.scenes ?? 0 }} escenas y {{ stats?.drafts ?? 0 }} borradores.</p><p v-if="stats?.net" class="hint">En la última hora se han hecho {{ stats.net.hour }} peticiones a Umbría.<template v-if="stats.net.paused"> La actualización automática está en pausa porque la web va lenta o no responde.</template></p>
    <div class="row" style="margin-top: 8px"><button v-if="!wipe" class="btn" @click="wipe = true">Vaciar la copia local</button><template v-else><span>Los borradores se conservan. ¿Vaciar?</span><button class="btn danger" @click="attempt(api.clearCache()); wipe = false; stats.messages = stats.scenes = 0">Vaciar</button><button class="btn quiet" @click="wipe = false">Cancelar</button></template></div>

    <h2>Teclado</h2><div class="list"><div v-for="[k, t] in KEYS" :key="k"><span class="grow">{{ t }}</span><kbd>{{ k }}</kbd></div></div>
    <h2>Cuenta</h2><div class="row"><span class="grow">{{ state.user?.name }}</span><button class="btn" @click="open({ kind: 'account', title: 'Mi cuenta' })">Área privada</button><button class="btn danger" @click="attempt(api.logout())">Cerrar sesión</button></div>
  </div></div>
</template>
<style scoped>h2 { font-size: 15px; margin: 28px 0 8px } .list { margin-top: 0 } .hint + .list { margin-top: 8px } input[type='time'] { width: auto }</style>
