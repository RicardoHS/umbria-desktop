/** Identificadores que van en una ruta: nunca texto libre, para que no se pueda cambiar el destino. */
export const n = (v: unknown): number => { const x = Number(v); if (!Number.isInteger(x) || x < 0) throw new Error('Identificador no válido'); return x }
