import { NextResponse } from 'next/server'

const STATUS: Record<string, number> = {
  VALIDATION: 400,
  BAD_REQUEST: 400,
  UNAUTHORIZED: 401,
  SESSION_EXPIRED: 401,
  FORBIDDEN: 403,
  PASSWORD_CHANGE: 403,
  NOT_FOUND: 404,
  CONFLICT: 409,
}

export function config() {
  const url = process.env.APPS_SCRIPT_URL
  if (!url) {
    return {
      error: NextResponse.json(
        { ok: false, code: 'NOT_CONFIGURED', message: 'Planilha ainda não conectada. Defina APPS_SCRIPT_URL no arquivo .env.local.' },
        { status: 503 },
      ),
    }
  }
  return { url, token: process.env.APPS_SCRIPT_TOKEN ?? '' }
}

export function respond(result: any) {
  const status = result?.ok ? 200 : (STATUS[result?.code] ?? 500)
  return NextResponse.json(result, { status })
}

export const unreachable = () =>
  NextResponse.json({ ok: false, code: 'NETWORK', message: 'Não foi possível falar com a planilha. Tente novamente.' }, { status: 502 })

export const sessionExpired = () =>
  NextResponse.json({ ok: false, code: 'SESSION_EXPIRED', message: 'Sua sessão expirou. Entre novamente.' }, { status: 401 })

export const forbidden = (message = 'Você não tem permissão para fazer isso.') =>
  NextResponse.json({ ok: false, code: 'FORBIDDEN', message }, { status: 403 })

/** Chama o Apps Script (POST). Devolve o JSON bruto ou lança em caso de rede. */
export async function callScript(action: string, payload: Record<string, unknown>) {
  const cfg = config()
  if ('error' in cfg) return { ok: false, code: 'NOT_CONFIGURED', message: 'Planilha ainda não conectada.' } as any
  const res = await fetch(cfg.url, {
    method: 'POST',
    // text/plain evita o preflight de CORS que o Apps Script não responde.
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify({ ...payload, action, token: cfg.token }),
    cache: 'no-store',
    redirect: 'follow',
  })
  return res.json()
}

/** Sessão ainda marcada para trocar a senha: só a tela de troca funciona. */
export const mustChangePassword = () =>
  NextResponse.json({ ok: false, code: 'PASSWORD_CHANGE', message: 'Crie uma nova senha para continuar.' }, { status: 403 })
