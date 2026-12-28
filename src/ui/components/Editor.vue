<script setup lang="ts">
import { nextTick, onMounted, ref, watch } from 'vue'
import { api } from '../lib/api'
import { abs, clean } from '../lib/sanitize'
import { toast } from '../lib/store'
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
const DOCS: [string, string][] = [['Carta', 'carta'], ['Diario', 'diario'], ['Grimorio', 'grimorio'], ['Informe', 'informe'], ['Expediente', 'expediente'], ['Telegrama', 'telegrama'], ['Terminal', 'terminal'], ['Radio', 'radio'], ['Rescate', 'rescate'], ['Se busca', 'se-busca'], ['Piedra', 'piedra'], ['Titular', 'titular'], ['Noticia', 'cuerpo_noticiero']]
const show = (v: string) => { if (el.value && v !== own) { el.value.innerHTML = clean(v); el.value.querySelectorAll('details').forEach((d) => { d.open = true }); own = v } }
onMounted(() => { document.execCommand('defaultParagraphSeparator', false, 'p'); show(html.value) })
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
function cmd(c: string, v?: string) { el.value!.focus(); document.execCommand(c, false, v); changed() }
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
  <div class="tools" @mousedown.prevent>
    <button type="button" class="ico" title="Negrita (Ctrl+B)" @click="cmd('bold')"><b>N</b></button>
    <button type="button" class="ico" title="Cursiva (Ctrl+I)" @click="cmd('italic')"><i>K</i></button>
    <button type="button" class="ico" title="Subrayado (Ctrl+U)" @click="cmd('underline')"><u>S</u></button>
    <button type="button" class="ico" title="Tachado" @click="cmd('strikeThrough')"><s>T</s></button>
    <template v-if="!compact">
      <button type="button" class="ico" title="Lista" @click="cmd('insertUnorderedList')"><Icon n="list" /></button>
      <button type="button" class="ico" title="Centrar" @click="cmd('justifyCenter')">≡</button>
      <button type="button" class="ico" title="Separador" @click="cmd('insertHorizontalRule')">―</button>
      <button type="button" class="btn quiet" title="Raya de diálogo" @click="cmd('insertText', '—')">—</button>
      <button type="button" class="ico" title="Enlace" @click="link"><Icon n="link" /></button>
      <button type="button" class="ico" title="Imagen" @click="file!.click()"><Icon n="image" /></button>
      <button type="button" class="btn quiet" @click="spoiler">Espóiler</button>
      <button type="button" class="btn quiet" :aria-expanded="docs" @click="docs = !docs">Documento</button>
      <button type="button" class="btn quiet" title="Quitar formato" @click="cmd('removeFormat')">Limpiar</button>
      <div v-if="docs" class="chips" style="width: 100%; padding: 4px"><button v-for="[t, c] in DOCS" :key="c" type="button" class="chip" @click="doc(c); docs = false">{{ t }}</button></div>
    </template>
    <slot />
  </div>
  <div ref="el" class="edit prose" contenteditable="true" spellcheck="true" lang="es" role="textbox" aria-multiline="true" :aria-label="label ?? placeholder ?? 'Texto'" :data-ph="props.placeholder" @input="changed" @blur="changed" @paste="paste" @keydown="key" />
  <input ref="file" type="file" accept="image/*" hidden @change="upload(file!.files?.[0]); file!.value = ''" />
</template>
