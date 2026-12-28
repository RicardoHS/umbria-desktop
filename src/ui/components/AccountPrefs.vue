<script setup lang="ts">
import { onActivated, ref, watch } from 'vue'
import { bytes, days, forget, isOn, PREFS, STOP_DAYS, useConfig, useData } from '../lib/account'
import { act } from '../lib/api'
import { abs } from '../lib/sanitize'
import { open } from '../lib/store'
import { debounce } from '../lib/util'
import AccountStatus from './AccountStatus.vue'

const conf = useConfig(), { data, failed, saving } = conf
const back = useData(() => '/cuenta/fondo-web'), wall = back.data, busy = ref(false), wrong = ref(''), file = ref<HTMLInputElement>()
onActivated(() => { conf.load(); back.load() })
const stop = ref(''), stopBad = ref(false)
watch(data, (d) => { if (d && !stopBad.value && document.activeElement?.id !== 'stop-days') stop.value = String(days(d[STOP_DAYS.key]) ?? STOP_DAYS.def) })
const setStop = debounce(() => { const v = days(stop.value); stopBad.value = v === null; if (v !== null && v !== (days(data.value?.[STOP_DAYS.key]) ?? STOP_DAYS.def)) conf.set(STOP_DAYS.key, String(v)) }, 500)
async function wallpaper(p: Promise<any>) {
  busy.value = true; wrong.value = ''
  try { const r = await p; if (r?.imagen !== undefined) wall.value = r; forget('/cuenta/fondo-web') } catch (e: any) { wrong.value = e.message; wall.value = { ...wall.value } } finally { busy.value = false }
}
async function pick(f?: File) {
  if (!f) return
  if (f.size > 5e6) { wrong.value = 'La imagen pesa más de 5 MB.'; return }
  await wallpaper(act('account.backgroundImage', f.name, f.type, await bytes(f)))
}
</script>
<template>
  <h1>Preferencias de la web</h1><p class="soft">Se guardan en tu cuenta y cambian las páginas de la web, también las que se abren dentro de esta aplicación. <a href="#" @click.prevent="open({ kind: 'settings', title: 'Ajustes' })">Ajustes de la aplicación</a></p>
  <AccountStatus :loading="conf.loading.value" :error="conf.error.value" :has="!!data" @retry="conf.load(true)" />
  <template v-if="data">
    <div class="list">
      <label v-for="x in PREFS" :key="x.k"><span class="grow"><strong>{{ x.t }}</strong><small>{{ x.h }}</small></span><input type="checkbox" role="switch" :checked="isOn(data, x.k) !== !!x.inverse" @change="conf.set(x.k, ($event.target as HTMLInputElement).checked !== !!x.inverse)" /></label>
      <label><span class="grow"><strong>Días para considerar parada una partida</strong><small>En el panel de la web, las partidas sin movimiento durante más días se marcan como paradas. Entre {{ STOP_DAYS.min }} y {{ STOP_DAYS.max }}; si no lo cambias, {{ STOP_DAYS.def }}.</small><small v-if="stopBad" class="bad" role="alert">No guardado: escribe un número entero entre {{ STOP_DAYS.min }} y {{ STOP_DAYS.max }}.</small></span><input id="stop-days" v-model="stop" class="field" style="width: 80px" inputmode="numeric" :aria-invalid="stopBad" @input="setStop" /></label>
    </div>
    <p v-if="failed" class="note" role="alert">{{ failed }}</p><p v-else class="hint" style="margin-top: 8px" role="status">{{ saving ? 'Guardando…' : 'Los cambios se guardan solos.' }}</p>
  </template>
  <h2>Fondo de la web</h2>
  <AccountStatus :loading="back.loading.value" :error="back.error.value" :has="!!wall" @retry="back.load(true)" />
  <template v-if="wall">
    <div class="list"><label><span class="grow"><strong>Mostrar un fondo en las páginas generales</strong><small>También en el buscador de partidas de la web.</small></span><input type="checkbox" role="switch" :checked="wall.activo" :disabled="busy" @change="wallpaper(act('account.background', ($event.target as HTMLInputElement).checked))" /></label>
      <div v-if="wall.activo"><img v-if="wall.imagen" class="wall" :src="abs(wall.imagen)" alt="Fondo actual" /><span class="grow"><strong>{{ wall.personalizado ? 'Tu imagen' : 'Imagen de la web' }}</strong><small>{{ wall.puede_subir ? 'JPEG, PNG o WebP, hasta 5 MB. Se guarda en tus ficheros.' : 'Con el carné umbriano puedes poner la imagen que quieras.' }}</small></span><button v-if="wall.puede_subir" class="btn" :disabled="busy" @click="file!.click()">{{ busy ? 'Guardando…' : 'Subir imagen' }}</button></div></div>
    <p v-if="wrong" class="note" role="alert">{{ wrong }}</p><input ref="file" type="file" accept="image/jpeg,image/png,image/webp" hidden @change="pick(file!.files?.[0]); file!.value = ''" />
  </template>
</template>
<style scoped>h2 { font-size: 15px; margin-top: 26px } small { display: block; color: var(--soft); font-size: 12.5px } .bad { color: var(--bad) } .wall { width: 120px; height: 68px; object-fit: cover; border-radius: 7px } input[type=checkbox] { flex: none }</style>
