import type { Net } from './net'
import type { Res } from './types'

export interface Registration { user: string; email: string; terms: boolean; rules: boolean }
function result(res: Res) {
  if (res.status < 400) {
    try {
      const data = JSON.parse(res.body)
      if (data && typeof data === 'object') return data
    } catch { /* La web puede estar en mantenimiento. */ }
  }
  throw new Error('No se ha podido tramitar el alta. Revisa el correo antes de volver a intentarlo.')
}

/** El alta solo se solicita desde el botón de confirmación. No se guarda el correo en la caché. */
export async function register(net: Pick<Net, 'send' | 'signal'>, input: Registration) {
  const user = input.user.trim(), email = input.email.trim(), signal = net.signal
  if (!user || /\s/.test(user)) throw new Error('Elige un usuario sin espacios.')
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error('Revisa la dirección de correo.')
  if (input.terms !== true || input.rules !== true) throw new Error('El alta requiere aceptar las condiciones y las normas de la comunidad.')
  if ((await net.send({ path: '/usuarios/alta' })).status >= 400) throw new Error('El formulario de alta no está disponible.')
  signal.throwIfAborted()
  const check = result(await net.send({ path: '/usuarios/existe?' + new URLSearchParams({ usuario: user, email }) }))
  if (check.resultadoUser || check.resultadoEmail) throw new Error('El usuario o el correo ya están registrados. Puedes recuperar la contraseña desde la pantalla de acceso.')
  if (!('resultadoUser' in check) || !('resultadoEmail' in check)) throw new Error('No se ha podido comprobar la disponibilidad.')
  signal.throwIfAborted()
  const response = result(await net.send({ method: 'POST', path: '/usuarios/alta-validar', form: [['usuario', user], ['email', email]] }))
  if (response.resultado !== 'OK') throw new Error(typeof response.resultado === 'string' && response.resultado || 'La web no ha confirmado el alta.')
  return user
}
