import { app } from 'electron'
import { existsSync } from 'node:fs'
import { join } from 'node:path'

/** Escritorios cuyo llavero ya reconoce Chromium. En los demás (Hyprland, Sway, i3…) cae a guardar sin cifrar aunque haya uno. */
const KNOWN = /gnome|kde|unity|xfce|cinnamon|pantheon|deepin|ukui|lxqt/i

export interface Env { [k: string]: string | undefined }
/** Argumentos que faltan para verse nítido: sin `XDG_SESSION_TYPE`, Electron elige X11 aunque haya Wayland, y ahí no se respeta la escala de la pantalla. */
export function waylandArgs(env: Env, argv: string[]): string[] | null {
  if (!env['WAYLAND_DISPLAY'] || env['XDG_SESSION_TYPE'] === 'wayland' || env['UMBRIA_X11'] || argv.some((a) => a.startsWith('--ozone-platform'))) return null
  const socket = env['WAYLAND_DISPLAY'].startsWith('/') ? env['WAYLAND_DISPLAY'] : join(env['XDG_RUNTIME_DIR'] ?? '', env['WAYLAND_DISPLAY'])
  return existsSync(socket) ? [...argv, '--ozone-platform=wayland'] : null
}
/** Hay un servicio de llavero en marcha o que se puede arrancar. */
export function hasSecrets(env: Env, services = '/usr/share/dbus-1/services/org.freedesktop.secrets.service') {
  return existsSync(join(env['XDG_RUNTIME_DIR'] ?? '/nada', 'keyring/control')) || existsSync(services)
}

/** Hay que llamarla lo primero: la plataforma gráfica se elige antes de que corra este código, así que el proceso se sustituye a sí mismo. */
export function prepareLinux() {
  if (process.platform !== 'linux') return
  const args = waylandArgs(process.env, process.argv.slice(1))
  if (args) {
    try { process.execve!(process.execPath, [process.execPath, ...args], process.env as Record<string, string>) } catch { /* se sigue por X11 */ }
  }
  if (!KNOWN.test(process.env['XDG_CURRENT_DESKTOP'] ?? '') && !app.commandLine.hasSwitch('password-store') && hasSecrets(process.env)) app.commandLine.appendSwitch('password-store', 'gnome-libsecret')
}
