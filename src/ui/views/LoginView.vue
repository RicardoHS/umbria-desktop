<script setup lang="ts">
import { ref } from 'vue'
import { api, shell } from '../lib/api'
import RegisterAccount from '../components/RegisterAccount.vue'
import RecoverPassword from '../components/RecoverPassword.vue'
const recover = ref(false), creating = ref(false)
const user = ref(''), pass = ref(''), error = ref(''), busy = ref(false)
async function go() { busy.value = true; error.value = ''; try { if (!(await api.login(user.value.trim(), pass.value))) error.value = 'No se ha podido iniciar sesión.' } catch (e: any) { error.value = e.message } finally { busy.value = false; pass.value = '' } }
</script>
<template>
  <main style="height: 100%; display: grid; place-items: center"><form class="card" style="width: 360px; padding: 28px; gap: 16px" @submit.prevent="go">
    <div><h1 style="font: 600 25px var(--read)">Umbría Desktop</h1><p class="soft">Entra con tu cuenta de Comunidad Umbría.</p></div>
    <label class="f">Usuario<input v-model="user" class="field" required autofocus autocomplete="username" /></label><label class="f">Contraseña<input v-model="pass" class="field" type="password" required autocomplete="current-password" /></label>
    <p v-if="error" role="alert" style="color: var(--bad)">{{ error }}</p><button class="btn main" style="justify-content: center; padding: 9px" :disabled="busy">{{ busy ? 'Entrando…' : 'Entrar' }}</button>
    <button class="btn quiet" type="button" @click="recover = true">He olvidado la contraseña</button>
    <p class="hint">Tu contraseña se envía solo a Comunidad Umbría y no se guarda. <a href="#" @click.prevent="creating = true">Crear una cuenta</a> · <a href="#" @click.prevent="shell('external', 'https://www.comunidadumbria.com/usuarios/alta')">Alta en la web</a></p>
  </form>
    <RegisterAccount v-if="creating" @close="(name) => { creating = false; if (name) { user = name; pass = '' } }" />
    <RecoverPassword v-if="recover" :who="user" @close="recover = false" />
  </main>
</template>
