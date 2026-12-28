<script setup lang="ts">
import { computed } from 'vue'
import { AREAS, type TicketDraft } from '../lib/account'
import { text } from '../lib/sanitize'
import Editor from './Editor.vue'

const p = defineProps<{ admin: boolean; staff: { id: number; username: string }[]; busy: boolean; error: string; label: string }>()
const d = defineModel<TicketDraft>({ required: true })
const emit = defineEmits<{ save: []; cancel: [] }>()
const ok = computed(() => !p.busy && !!d.value.titulo.trim() && (!!text(d.value.texto) || /<img/i.test(d.value.texto)))
</script>
<template>
  <form @submit.prevent="ok && emit('save')">
    <label class="f">Descripción corta<input v-model="d.titulo" class="field" maxlength="250" required spellcheck="true" /></label>
    <div class="row" style="flex-wrap: wrap; gap: 14px; align-items: flex-end">
      <label class="f">Zona de la web<select v-model="d.seccion" class="field"><option v-for="(t, k) in AREAS" :key="k" :value="k">{{ t }}</option></select></label>
      <label class="f">Tipo<select v-model="d.tipo" class="field"><option value="T">Técnica</option><option value="A">Administrativa</option></select></label>
      <template v-if="admin"><label class="f">Prioridad<select v-model="d.prioridad" class="field"><option value="1">Normal</option><option value="0">Sugerencia</option><option value="99">Urgente</option></select></label><label class="f">Responsable<select v-model="d.capataz" class="field"><option value="0">Sin asignar</option><option v-for="u in staff" :key="u.id" :value="String(u.id)">{{ u.username }}</option></select></label></template>
      <label v-else class="c" style="padding-bottom: 8px"><input v-model="d.sugerencia" type="checkbox" />Es una sugerencia</label>
      <label class="c" style="padding-bottom: 8px"><input v-model="d.privada" type="checkbox" />Privada</label>
    </div>
    <p class="hint">{{ d.privada ? 'Solo la veréis tú y la administración.' : 'La verán todos los usuarios de la web.' }}</p>
    <div><strong>Explicación en detalle</strong><Editor v-model="d.texto" label="Explicación en detalle" placeholder="Qué ha pasado, dónde y qué esperabas que pasara" @submit="ok && emit('save')" /></div>
    <p v-if="error" class="note" role="alert">{{ error }}</p>
    <div class="row"><button class="btn main" :disabled="!ok">{{ busy ? 'Enviando…' : label }}</button><button type="button" class="btn quiet" :disabled="busy" @click="emit('cancel')">Cancelar</button></div>
  </form>
</template>
<style scoped>form { display: grid; gap: 14px; margin-top: 14px } .note { margin-top: 0 }</style>
