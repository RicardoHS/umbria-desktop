import { expect, it } from 'vitest'
import { register } from '../src/core/register'
import type { Req } from '../src/core/types'

const input = { user: 'Bruma', email: 'b+rol@example.org', terms: true, rules: true }
function setup(taken = false) {
  const calls: Req[] = []
  const send = async (r: Req) => {
    calls.push(r)
    const data = r.method === 'POST' ? { resultado: 'OK' } : { resultadoEmail: taken, resultadoUser: false }
    return { status: 200, body: JSON.stringify(data), headers: {} }
  }
  return { net: { send, signal: new AbortController().signal }, calls }
}

it('el alta pide los dos consentimientos y no envía datos inválidos', async () => {
  const { net, calls } = setup()
  for (const bad of [{ user: 'A B' }, { email: 'x' }, { terms: false }, { rules: false }])
    await expect(register(net, { ...input, ...bad })).rejects.toThrow()
  expect(calls).toEqual([])
})

it('un registro existente no genera otro correo de alta', async () => {
  const { net, calls } = setup(true)
  await expect(register(net, input)).rejects.toThrow('registrados')
  expect(calls.every(r => !r.method)).toBe(true)
})
it('envía usuario y correo solo tras la comprobación', async () => {
  const { net, calls } = setup()
  expect(await register(net, input)).toBe('Bruma')
  expect(calls[1].path).toContain('b%2Brol%40example.org')
  expect(calls[2]).toEqual({ path: '/usuarios/alta-validar', method: 'POST', form: [['usuario', input.user], ['email', input.email]] })
})
