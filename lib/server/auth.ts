import crypto from 'node:crypto'
import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import type { Role, SessionUser } from '../types'
import { canUseAgenda, homeFor } from '../permissions'

export const COOKIE = 'seals_session'
const MAX_AGE_S = 60 * 60 * 24 * 30 // 30 dias: o login fica salvo no cookie do navegador

export type Session = SessionUser & { master: boolean; mustChange: boolean }

const ROLES: Role[] = ['admin', 'gerente', 'coordenador', 'corretor']

/** Senha inicial de contas novas e redefinidas (o usuário é obrigado a trocar no 1º acesso). */
export const defaultPassword = () => process.env.SENHA_PADRAO || 'Mudar@123'

function secret() {
  const s = process.env.SESSION_SECRET ?? ''
  if (s.length < 16) throw new Error('SESSION_SECRET não definido (mínimo de 16 caracteres).')
  return s
}

const b64 = (buf: Buffer | string) => Buffer.from(buf).toString('base64url')
const hmac = (data: string) => crypto.createHmac('sha256', secret()).update(data).digest('base64url')

export function signSession(s: Session) {
  const body = b64(JSON.stringify({ ...s, exp: Math.floor(Date.now() / 1000) + MAX_AGE_S }))
  return `${body}.${hmac(body)}`
}

export function verifySession(token: string | undefined): Session | null {
  if (!token) return null
  try {
    const [body, sig] = token.split('.')
    if (!body || !sig) return null
    const expected = hmac(body)
    if (sig.length !== expected.length || !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) return null
    const p = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'))
    if (!p?.exp || p.exp < Date.now() / 1000) return null
    if (!ROLES.includes(p.role)) return null
    return { usuario: String(p.usuario), nome: String(p.nome), role: p.role, corretor: String(p.corretor ?? ''), master: p.master === true, mustChange: p.mustChange === true }
  } catch {
    return null
  }
}

export async function getSession(): Promise<Session | null> {
  try {
    return verifySession((await cookies()).get(COOKIE)?.value)
  } catch {
    return null
  }
}

/**
 * Para páginas: sem sessão válida, vai para o login; quem ainda usa a senha padrão vai criar a nova;
 * quem não tem permissão para a página volta para a sua tela inicial.
 */
export async function requireUser(allow?: (role: Role) => boolean): Promise<Session> {
  const s = await getSession()
  if (!s) redirect('/login')
  if (s.mustChange) redirect('/trocar-senha')
  if (allow && !allow(s.role)) redirect(homeFor(s.role))
  return s
}

export { canUseAgenda }

export const publicUser = (s: Session): SessionUser => ({ usuario: s.usuario, nome: s.nome, role: s.role, corretor: s.corretor })

/** Dados que vão ao Apps Script para ele conferir quem está pedindo. */
export const actorOf = (s: Session) => ({ usuario: s.usuario, role: s.role, corretor: s.corretor, master: s.master })

export const sessionCookieOptions = {
  httpOnly: true,
  sameSite: 'lax' as const,
  secure: process.env.NODE_ENV === 'production',
  path: '/',
  maxAge: MAX_AGE_S,
}

// ───────── Senhas (scrypt, sem dependências) ─────────
export function hashPassword(password: string) {
  const salt = crypto.randomBytes(16)
  const hash = crypto.scryptSync(password, salt, 32)
  return `scrypt:${salt.toString('hex')}:${hash.toString('hex')}`
}

export function verifyPassword(password: string, stored: string) {
  const [alg, saltHex, hashHex] = String(stored).split(':')
  if (alg !== 'scrypt' || !saltHex || !hashHex) return false
  const expected = Buffer.from(hashHex, 'hex')
  const got = crypto.scryptSync(password, Buffer.from(saltHex, 'hex'), expected.length)
  return crypto.timingSafeEqual(got, expected)
}

/** Comparação em tempo constante para o admin mestre (variáveis de ambiente). */
export function safeEqual(a: string, b: string) {
  const ha = crypto.createHash('sha256').update(a).digest()
  const hb = crypto.createHash('sha256').update(b).digest()
  return crypto.timingSafeEqual(ha, hb)
}

// ───────── Limite de tentativas (em memória: freia força bruta simples) ─────────
const fails = new Map<string, { n: number; until: number }>()
export function lockedFor(key: string) {
  const f = fails.get(key)
  return f && f.until > Date.now() ? Math.ceil((f.until - Date.now()) / 1000) : 0
}
export function registerFail(key: string) {
  const f = fails.get(key) ?? { n: 0, until: 0 }
  f.n += 1
  if (f.n >= 5) {
    f.until = Date.now() + 60_000
    f.n = 0
  }
  fails.set(key, f)
}
export const clearFails = (key: string) => fails.delete(key)
