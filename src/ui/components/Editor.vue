<script setup lang="ts">
import { nextTick, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import { api } from '../lib/api'
import { abs, clean } from '../lib/sanitize'
import { toast } from '../lib/store'
import { mod } from '../lib/util'
import Icon from './Icon.vue'

/**
 * Editor sobre HTML nativo a propósito: conserva tal cual los documentos, spoilers y
 * estilos que otros editores perderían, y usa el corrector del sistema.
 */
const props = defineProps<{ placeholder?: string; compact?: boolean; label?: string }>()
const html = defineModel<string>({ required: true })
const emit = defineEmits<{ submit: []; image: [] }>()
const el = ref<HTMLElement>(), file = ref<HTMLInputElement>(), docs = ref(false)
let own = ''

// Mismas clases que el editor de la web, para que se vea igual en los dos sitios.
const DOCS: [string, string, string][] = [['Carta', 'carta', 'letter'], ['Diario', 'diario', 'diary'], ['Grimorio', 'grimorio', 'wiki'], ['Informe', 'informe', 'report'], ['Expediente', 'expediente', 'folder'], ['Telegrama', 'telegrama', 'send'], ['Terminal', 'terminal', 'terminal'], ['Radio', 'radio', 'radio'], ['Rescate', 'rescate', 'ransom'], ['Se busca', 'se-busca', 'wanted'], ['Piedra', 'piedra', 'stone'], ['Titular', 'titular', 'headline'], ['Noticia', 'cuerpo_noticiero', 'news']]
const show = (v: string) => { if (el.value && v !== own) { el.value.innerHTML = clean(v); el.value.querySelectorAll('details').forEach((d) => { d.open = true }); own = v } }
// Los botones señalan el formato que hay donde está el cursor.
const STATES = ['bold', 'italic', 'underline', 'strikeThrough', 'insertUnorderedList', 'justifyCenter'] as const
const on = reactive<Record<string, boolean>>({})
const where = () => { const inside = !!el.value?.contains(document.activeElement); for (const c of STATES) on[c] = inside && document.queryCommandState(c) }
onMounted(() => { document.execCommand('defaultParagraphSeparator', false, 'p'); show(html.value); document.addEventListener('selectionchange', where) })
onBeforeUnmount(() => document.removeEventListener('selectionchange', where))
watch(html, show)

function changed(e?: Event) {
  if (!el.value) return // al desmontar con el foco dentro llega un último «blur»
  // Chromium deja la primera línea suelta; la web espera párrafos.
  if (el.value!.firstChild?.nodeType === 3 && e?.type === 'input' && !(e as InputEvent).isComposing) document.execCommand('formatBlock', false, 'p')
  // Los espóileres se editan abiertos, pero se envían cerrados.
  let v = el.value!.innerHTML.replace(/(<details class="umbria-spoiler") open(="")?/g, '$1')
  if (!el.value!.textContent?.trim() && !/<(img|iframe|hr|table)/i.test(v)) v = el.value!.innerHTML = ''
  html.value = own = v
}
function cmd(c: string, v?: string) { el.value!.focus(); document.execCommand(c, false, v); changed(); where() }
function selected() {
  const s = getSelection(), box = document.createElement('div')
  if (s?.rangeCount && el.value!.contains(s.anchorNode)) box.append(s.getRangeAt(0).cloneContents())
  return box.textContent?.trim() || box.querySelector('img') ? box.innerHTML : '<p><br></p>'
}
const spoiler = () => cmd('insertHTML', `<details class="umbria-spoiler" open><summary>Espóiler</summary><div class="umbria-spoiler-contenido">${selected()}</div></details><p><br></p>`)
const doc = (c: string) => cmd('insertHTML', `<blockquote class="rol-documento rol-${c}">${selected()}</blockquote><p><br></p>`)
function link() {
  const s = getSelection()?.toString().trim() ?? ''
  if (/^https?:\/\/\S+$/.test(s)) cmd('createLink', s)
  else toast('Selecciona una dirección web para convertirla en enlace.')
}
function paste(e: ClipboardEvent) {
  const img = [...(e.clipboardData?.files ?? [])].find((f) => f.type.startsWith('image/'))
  if (img) { e.preventDefault(); return void upload(img) }
  // Una dirección de imagen se pega como imagen: no gasta espacio en la web ni exige carné.
  const t = e.clipboardData?.getData('text/plain').trim() ?? ''
  if (/^https:\/\/[^\s"<>]+\.(png|jpe?g|gif|webp|avif)(\?[^\s"<>]*)?$/i.test(t)) { e.preventDefault(); return cmd('insertHTML', `<img src="${t}">`) }
  const h = e.clipboardData?.getData('text/html')
  if (!h) return
  e.preventDefault()
  // Fuera estilos de Word y similares; se conserva la estructura.
  const d = new DOMParser().parseFromString(clean(h), 'text/html')
  d.querySelectorAll('*').forEach((n) => { for (const a of [...n.attributes]) if (!['href', 'src', 'colspan', 'rowspan'].includes(a.name) && !(a.name === 'class' && /rol-|spoiler/.test(a.value))) n.removeAttribute(a.name) })
  cmd('insertHTML', d.body.innerHTML)
}
async function upload(f?: File) {
  if (!f) return
  if (f.size > 8e6) return toast('La imagen pesa más de 8 MB.', true)
  toast('Subiendo imagen…')
  try { cmd('insertHTML', `<img src="${abs(await api.upload(f.name, f.type, new Uint8Array(await f.arrayBuffer())))}">`) } catch (e: any) { toast(`${e.message.replace(/\.$/, '')}. También puedes pegar la dirección de una imagen.`, true) }
}
function key(e: KeyboardEvent) {
  if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); emit('submit') }
  // Raya de diálogo: "--" al empezar párrafo.
  if (e.key === '-' && !e.ctrlKey) nextTick(() => {
    const s = getSelection(), n = s?.anchorNode
    if (n?.nodeType === 3 && n.textContent!.slice(0, s!.anchorOffset) === '--') { (n as Text).replaceData(0, 2, '—'); s!.collapse(n, 1); changed() }
  })
}
defineExpose({ focus: () => el.value?.focus() })
</script>
<template>
  <div class="ed">
    <div class="tools" role="toolbar" :aria-label="`Formato${label ? ` de ${label}` : ''}`" @mousedown.prevent>
      <span class="set">
        <button type="button" class="ico" :class="{ on: on.bold }" :aria-pressed="!!on.bold" :title="`Negrita (${mod}+B)`" aria-label="Negrita" @click="cmd('bold')"><Icon n="bold" /></button>
        <button type="button" class="ico" :class="{ on: on.italic }" :aria-pressed="!!on.italic" :title="`Cursiva (${mod}+I)`" aria-label="Cursiva" @click="cmd('italic')"><Icon n="italic" /></button>
        <button type="button" class="ico" :class="{ on: on.underline }" :aria-pressed="!!on.underline" :title="`Subrayado (${mod}+U)`" aria-label="Subrayado" @click="cmd('underline')"><Icon n="underline" /></button>
        <button type="button" class="ico" :class="{ on: on.strikeThrough }" :aria-pressed="!!on.strikeThrough" title="Tachado" aria-label="Tachado" @click="cmd('strikeThrough')"><Icon n="strike" /></button>
      </span>
      <template v-if="!compact">
        <span class="set">
          <button type="button" class="ico" :class="{ on: on.insertUnorderedList }" :aria-pressed="!!on.insertUnorderedList" title="Lista" aria-label="Lista" @click="cmd('insertUnorderedList')"><Icon n="bullets" /></button>
          <button type="button" class="ico" :class="{ on: on.justifyCenter }" :aria-pressed="!!on.justifyCenter" title="Centrar" aria-label="Centrar" @click="cmd(on.justifyCenter ? 'justifyLeft' : 'justifyCenter')"><Icon n="center" /></button>
          <button type="button" class="ico" title="Línea de separación" aria-label="Línea de separación" @click="cmd('insertHorizontalRule')"><Icon n="rule" /></button>
          <button type="button" class="ico" title="Raya de diálogo (también escribiendo --)" aria-label="Raya de diálogo" @click="cmd('insertText', '—')"><Icon n="dialogue" /></button>
        </span>
        <span class="set">
          <button type="button" class="ico" title="Convertir en enlace la dirección seleccionada" aria-label="Enlace" @click="link"><Icon n="url" /></button>
          <button type="button" class="ico" title="Imagen" aria-label="Imagen" @click="file!.click()"><Icon n="picture" /></button>
          <button type="button" class="ico" title="Espóiler: texto oculto hasta que se pulsa" aria-label="Espóiler" @click="spoiler"><Icon n="spoiler" /></button>
          <button type="button" class="ico docs" :class="{ on: docs }" title="Documento: carta, diario, periódico…" aria-label="Documento" :aria-expanded="docs" @click="docs = !docs"><Icon n="scroll" /><Icon n="fold" class="ch" /></button>
        </span>
        <span class="set"><button type="button" class="ico" title="Quitar formato" aria-label="Quitar formato" @click="cmd('removeFormat')"><Icon n="unformat" /></button></span>
      </template>
      <slot />
    </div>
    <div v-if="docs" class="papers tone-doc" role="group" aria-label="Tipo de documento" @mousedown.prevent @keydown.esc.stop="docs = false"><button v-for="[t, c, i] in DOCS" :key="c" type="button" @click="doc(c); docs = false"><Icon :n="i" />{{ t }}</button></div>
    <div ref="el" class="edit prose" contenteditable="true" spellcheck="true" lang="es" role="textbox" aria-multiline="true" :aria-label="label ?? placeholder ?? 'Texto'" :data-ph="props.placeholder" @input="changed" @blur="changed" @paste="paste" @keydown="key" />
    <input ref="file" type="file" accept="image/*" hidden @change="upload(file!.files?.[0]); file!.value = ''" />
  </div>
</template>
<style scoped>
.papers { display: grid; grid-template-columns: repeat(auto-fill, minmax(118px, 1fr)); gap: 4px; padding: 8px; background: var(--wash); border-bottom: 1px solid var(--edge) }
.papers button { display: flex; align-items: center; gap: 8px; padding: 6px 9px; border-radius: 7px; font-weight: 500; font-size: 13px }
.papers button:hover { background: var(--raise) } .papers svg { color: var(--accent); width: 17px; height: 17px }
.docs { width: auto !important; display: inline-flex; padding: 0 4px 0 6px; gap: 1px } .ch { width: 13px; height: 13px }
</style>
