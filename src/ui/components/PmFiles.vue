<script setup lang="ts">
import { ref } from 'vue'
import Icon from './Icon.vue'
import { bytes, size } from '../lib/account'
import { act } from '../lib/api'

/** Archivos que acompañan a un mensaje privado. Se suben al elegirlos y ocupan sitio en tus ficheros de la web. */
export interface PmFile { id: number; nombre: string; tamano: number }
const list = defineModel<PmFile[]>({ required: true }), busy = defineModel<boolean>('busy', { default: false })
const input = ref<HTMLInputElement>(), error = ref('')
async function add(e: Event) {
  const box = e.target as HTMLInputElement, files = [...(box.files ?? [])]
  box.value = ''
  if (!files.length || busy.value) return
  busy.value = true; error.value = ''
  // Quien cambia de conversación mientras sube no debe ver el archivo en la otra.
  const mine = list.value
  try {
    for (const f of files) {
      const r = await act('account.upload', f.name, f.type || 'application/octet-stream', await bytes(f)), id = Number(r?.id)
      if (!id) throw new Error('La web no ha devuelto el archivo subido.')
      mine.push({ id, nombre: f.name, tamano: f.size })
    }
  } catch (x: any) { error.value = x.message } finally { busy.value = false }
}
</script>
<template>
  <div class="files">
    <input ref="input" type="file" multiple hidden @change="add" />
    <button type="button" class="btn quiet" :disabled="busy" @click="input!.click()"><Icon n="clip" />{{ busy ? 'Subiendo…' : 'Adjuntar archivos' }}</button>
    <span v-for="f in list" :key="f.id" class="chip"><span class="cut">{{ f.nombre }}</span><small class="soft">{{ size(f.tamano) }}</small><button type="button" class="ico" :title="`Quitar ${f.nombre}`" :aria-label="`Quitar ${f.nombre}`" @click="list.splice(list.indexOf(f), 1)"><Icon n="x" /></button></span>
    <p v-if="error" class="note" role="alert">{{ error }}</p>
  </div>
</template>
<style scoped>.files { display: flex; flex-wrap: wrap; gap: 6px; align-items: center } .chip { display: inline-flex; align-items: center; gap: 6px; max-width: 280px; padding-right: 2px } .chip .ico { width: 22px; height: 22px } .note { flex-basis: 100%; margin: 0 }</style>
