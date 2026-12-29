export const commands = {
  palette: ['Buscar y ejecutar acciones', 'Mod+P'],
  search: ['Buscar mensajes', 'Mod+Shift+F'],
  compose: ['Escribir en una escena', 'Mod+N'],
  jump: ['Ir a un mensaje o página', 'Mod+G'],
  close: ['Cerrar pestaña', 'Mod+W'],
  reopen: ['Reabrir la última pestaña', 'Mod+Shift+T'],
  side: ['Mostrar u ocultar escenas', 'Mod+B'],
  panel: ['Mostrar u ocultar el panel derecho', 'Mod+J'],
  split: ['Partir o juntar la vista', 'Mod+\\'],
  refresh: ['Refrescar la aplicación', 'Mod+R'],
  // La última: si alguien ya usaba Ctrl+F para otra cosa, manda lo suyo.
  find: ['Buscar en la escena abierta', 'Mod+F'],
} as const
export type Command = keyof typeof commands
export type Bindings = Partial<Record<Command, string>>
export const commandIds = Object.keys(commands) as Command[]
export type Press = { key: string; ctrlKey?: boolean; metaKey?: boolean; shiftKey?: boolean; altKey?: boolean }
export function chord(e: Press) {
  if (e.altKey || (e.ctrlKey && e.metaKey)) return ''
  return (e.ctrlKey || e.metaKey ? 'Mod+' : '') + (e.shiftKey ? 'Shift+' : '') + e.key.toUpperCase()
}
export function binding(id: Command, bindings?: Bindings) {
  return bindings?.[id] ?? commands[id][1]
}
export function action(e: Press, bindings?: Bindings) {
  const key = chord(e)
  if (key === 'F5') return 'refresh'
  if (key === 'Mod+K' || key === 'Mod+Shift+P') return 'palette'
  if (key) return commandIds.find(id => binding(id, bindings) === key)
}
export function problem(id: Command, key: string, bindings: Bindings) {
  const conflict = commandIds.find(c => id !== c && binding(c, bindings) === key)
  if (conflict) return 'Ya lo usa «' + commands[conflict][0] + '».'
  if (!/^(?:Mod\+(?:Shift\+)?[A-Z\\]|F(?:[2-9]|10|11|12))$/.test(key))
    return 'Usa una letra con Ctrl o ⌘, con o sin Mayús, o una tecla F2 a F12.'
  if (/^(F5|Mod\+(?:[ACVXYZIUKQ]|Shift\+[PZV]))$/.test(key)) return 'Esta combinación está reservada para la aplicación, la edición o el sistema.'
  return ''
}
export function webShortcut(e: Press, bindings?: Bindings) {
  const id = action(e, bindings)
  if (id) return id !== 'jump' && id !== 'find' && chord(e) !== 'Mod+K'
  return !!((e.ctrlKey || e.metaKey) && !e.altKey && /^(?:[0-9+=-]|Tab)$/.test(e.key)) ||
    !!(e.altKey && !e.ctrlKey && !e.metaKey && /^Arrow(Left|Right)$/.test(e.key))
}
