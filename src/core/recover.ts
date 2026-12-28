import type { Net } from './net'
import { plain } from './html'

const PATH = '/cuenta/recuperar-clave'
/**
 * Pide el correo para elegir una contraseña nueva. Sirve sin haber entrado.
 * La web contesta lo mismo exista o no la cuenta, así que solo se puede saber si ha admitido la petición.
 */
export async function requestReset(net: Pick<Net, 'send'>, who: string): Promise<string> {
  const value = who.trim().slice(0, 250)
  if (!value) throw new Error('Escribe tu usuario o tu correo.')
  // El formulario deja la cookie de seguridad sin la que se rechaza el envío.
  if ((await net.send({ path: PATH })).status >= 400) throw new Error('La web no permite recuperar la contraseña en este momento.')
  const res = await net.send({ method: 'POST', path: PATH, form: [['email', value]] })
  const said = res.status < 400 ? /<p\b[^>]*\brole=["']status["'][^>]*>([\s\S]*?)<\/p>/i.exec(res.body)?.[1] : ''
  const text = plain(said ?? '').trim()
  if (!text) throw new Error('La web no ha admitido la petición. Revisa lo que has escrito o inténtalo más tarde.')
  return text
}
