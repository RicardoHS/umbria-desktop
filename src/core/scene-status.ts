/** La API usa tanto booleanos como 0 y 1, a veces serializados como texto. */
export function flag(value: unknown): boolean | undefined {
  if (typeof value === 'string') value = value.trim().toLowerCase()
  if (value === true || value === 1 || value === '1' || value === 'true') return true
  if (value === false || value === 0 || value === '0' || value === 'false') return false
}

export function finished(info: any): boolean | undefined {
  return flag(info?.escena_finalizada) ?? flag(info?.escena?.finalizada) ?? flag(info?.finalizada)
    ?? flag(info?.escena_cerrada) ?? flag(info?.escena?.cerrada)
}

/** Un cierre no revoca por sí mismo el permiso explícito para editar un mensaje. */
export function canPost(closed: boolean, write: boolean | undefined, editing: boolean) {
  return editing || (write ?? !closed)
}
