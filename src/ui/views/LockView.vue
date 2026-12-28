<script setup lang="ts">
import { ref } from 'vue'
import { shell } from '../lib/api'
defineProps<{ fault: string }>()
const pass = ref(''), error = ref(''), busy = ref(false)
async function go() { busy.value = true; error.value = ''; const ok = await shell('unlock', pass.value).catch((e) => { error.value = e.message; return null }); busy.value = false; pass.value = ''; if (ok) location.reload(); else error.value ||= 'La contraseña no es correcta.' }
</script>
<template>
  <main style="height: 100%; display: grid; place-items: center">
    <div v-if="fault" class="card" style="width: 380px; padding: 28px"><h1 style="font: 600 22px var(--read)">No se pueden abrir los datos</h1><p>{{ fault }}</p><p class="hint">Si la clave se ha perdido, puedes empezar de cero: tendrás que volver a entrar y se descargará todo otra vez. Los borradores que no hayas enviado no se podrán recuperar.</p><button class="btn" style="margin-top: 12px" @click="shell('reset')">Empezar de cero</button></div>
    <form v-else class="card" style="width: 360px; padding: 28px; gap: 16px" @submit.prevent="go">
      <div><h1 style="font: 600 25px var(--read)">Umbría Desktop</h1><p class="soft">Bloqueada. Escribe tu contraseña de este equipo.</p></div>
      <label class="f">Contraseña<input v-model="pass" class="field" type="password" required autofocus autocomplete="off" @vue:mounted="$event.el.focus()" /></label>
      <p v-if="error" role="alert" style="color: var(--bad)">{{ error }}</p><button class="btn main" style="justify-content: center; padding: 9px" :disabled="busy">{{ busy ? 'Abriendo…' : 'Desbloquear' }}</button>
      <p class="hint">No es la contraseña de tu cuenta de Umbría.</p>
    </form>
  </main>
</template>
