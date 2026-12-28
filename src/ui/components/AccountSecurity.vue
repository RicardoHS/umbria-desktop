<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue'
import { formResult, parseEmail } from '../lib/account'
import { act, api } from '../lib/api'
import RecoverPassword from './RecoverPassword.vue'
import { openWeb, state, toast } from '../lib/store'

const mail = ref(''), pass = reactive({ now: '', next: '', again: '', busy: false, bad: '' }), change = reactive({ to: '', now: '', busy: false, bad: '', done: '' }), leave = ref(false), forgot = ref(false)
onMounted(async () => { try { mail.value = parseEmail(await api.html('/usuarios/correo', 3_600_000)) } catch { /* solo es informativo */ } })
const mismatch = computed(() => !!pass.again && pass.next !== pass.again)
// El servidor contesta con un 400 cuando la clave actual no vale o la nueva es débil.
const why = (e: any, hint: string) => (e.status === 400 && /\(400\)/.test(e.message) ? hint : e.message)
async function password() {
  pass.busy = true; pass.bad = ''
  try {
    const r = formResult(await act('account.password', pass.now, pass.next, pass.again), 'new_password1')
    if (!r.ok) pass.bad = r.message
    else { Object.assign(pass, { now: '', next: '', again: '' }); toast('Contraseña cambiada.') }
  } catch (e: any) { pass.bad = why(e, 'La web no ha aceptado el cambio. Comprueba la contraseña actual y que la nueva sea larga y poco común.') } finally { pass.busy = false }
}
async function email() {
  change.busy = true; change.bad = ''; change.done = ''
  try {
    const to = change.to.trim(), r = formResult(await act('account.email', to, change.now), 'email')
    if (!r.ok) change.bad = r.message
    else { change.done = `Te hemos enviado un enlace a ${to}. El correo no cambia hasta que lo confirmes.`; change.to = change.now = '' }
  } catch (e: any) { change.bad = why(e, 'La web no ha aceptado el cambio. Comprueba la contraseña y la dirección.') } finally { change.busy = false }
}
</script>
<template>
  <h1>Correo y contraseña</h1>
  <h2>Cambiar la contraseña</h2>
  <form @submit.prevent="password">
    <label class="f">Contraseña actual<input v-model="pass.now" class="field" type="password" autocomplete="current-password" required /></label>
    <label class="f">Contraseña nueva<input v-model="pass.next" class="field" type="password" autocomplete="new-password" required /></label>
    <label class="f">Repite la contraseña nueva<input v-model="pass.again" class="field" type="password" autocomplete="new-password" required :aria-invalid="mismatch" /><small v-if="mismatch">Las dos contraseñas nuevas no coinciden.</small></label>
    <p v-if="pass.bad" class="note" role="alert">{{ pass.bad }}</p>
    <div class="row"><button class="btn main" :disabled="pass.busy || !pass.now || !pass.next || pass.next !== pass.again">{{ pass.busy ? 'Cambiando…' : 'Cambiar la contraseña' }}</button><button type="button" class="btn quiet" @click="forgot = true">La he olvidado</button></div>
  </form>
  <RecoverPassword v-if="forgot" :who="state.user?.name" @close="forgot = false" />
  <h2>Cambiar el correo</h2><p v-if="mail" class="soft">El correo de tu cuenta es <strong>{{ mail }}</strong>.</p>
  <form @submit.prevent="email">
    <label class="f">Correo nuevo<input v-model="change.to" class="field" type="email" maxlength="250" autocomplete="email" required /><small>Recibirás un enlace en esa dirección. El cambio se hace cuando lo confirmes.</small></label>
    <label class="f">Tu contraseña<input v-model="change.now" class="field" type="password" autocomplete="current-password" required /></label>
    <p v-if="change.bad" class="note" role="alert">{{ change.bad }}</p><p v-if="change.done" class="note" role="status">{{ change.done }}</p>
    <div><button class="btn main" :disabled="change.busy || !change.to.trim() || !change.now">{{ change.busy ? 'Enviando…' : 'Enviar el enlace' }}</button></div>
  </form>
  <h2>Borrar la cuenta</h2><p class="soft">La baja se hace en la página de la web, que explica qué ocurre con tus partidas y mensajes.</p>
  <div class="row" style="margin-top: 10px"><button v-if="!leave" class="btn danger" @click="leave = true">Borrar mi cuenta…</button><template v-else><span>Se abrirá la página de baja.</span><button class="btn danger" @click="leave = false; openWeb('/usuarios/baja', 'Borrar mi cuenta')">Continuar</button><button class="btn quiet" @click="leave = false">Cancelar</button></template></div>
</template>
<style scoped>h2 { font-size: 15px; margin-top: 28px } form { display: grid; gap: 12px; margin-top: 10px; max-width: 420px } .note { margin-top: 0 }</style>
