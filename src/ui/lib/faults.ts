import { reactive } from 'vue'

/** Últimos fallos internos, para poder adjuntarlos a un informe. Se quitan direcciones y textos largos: pueden llevar nombres o mensajes. */
export const faults = reactive<string[]>([])
export const scrub = (s: string) => s.replace(/https?:\/\/\S+/g, '(dirección)').replace(/file:\/\/\S+|\/(home|Users)\/[^\s:)]+/g, '(ruta)').replace(/[A-Z]:\\[^\s:)]+/g, '(ruta)').replace(/["«“'][^"»”']{25,}["»”']/g, '«…»').replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, '(correo)').slice(0, 220)
const at = () => new Date().toTimeString().slice(0, 8)
function add(e: unknown) {
  const x = e as any, line = scrub(String(x?.message ?? x)), where = /\bat (\w[\w.]*)/.exec(String(x?.stack ?? ''))?.[1]
  // Los rechazos normales de la red o de la web no son fallos de la aplicación.
  if (/^(Sin conexión|La web|El servidor|No permitido|ResizeObserver)/.test(line)) return
  faults.push(`${at()} ${line}${where ? ` (${where})` : ''}`)
  if (faults.length > 12) faults.shift()
}
export function watchFaults(app: { config: { errorHandler?: any } }) {
  addEventListener('error', (e) => add(e.error ?? e.message))
  addEventListener('unhandledrejection', (e) => add(e.reason))
  app.config.errorHandler = (e: unknown) => { add(e); console.error(e) }
}
