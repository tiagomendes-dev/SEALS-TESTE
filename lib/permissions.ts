import type { Role } from './types'

/**
 * Matriz de permissões (única fonte da verdade no site; o Apps Script repete as regras sensíveis).
 *
 *                          admin  gerente  coordenador  corretor
 * Agenda (ver/usar)          ✔       ✔         ✔          ✔
 * Cadastrar/editar visita de  ✔       ✔         ✔          ✘ (só as próprias)
 *   qualquer corretor
 * Excluir visita             ✔       ✔         ✘          ✘
 * Dashboard da equipe        ✔       ✔         ✔          ✘ (vê só o seu)
 * Cadastrar corretores       ✔       ✔         ✘          ✘
 * Cadastrar coordenadores    ✔       ✔         ✘          ✘
 * Cadastrar gerentes         ✔       ✘         ✘          ✘
 * Publicar comunicados       ✔       ✔         ✔          ✘
 * Aviso de novo agendamento  ✘       ✔         ✘          ✘   (só o gerente)
 */
export const ROLE_LABEL: Record<Role, string> = {
  admin: 'Administrador',
  gerente: 'Gerente',
  coordenador: 'Coordenador',
  corretor: 'Corretor',
}

export const canUseAgenda = (_r: Role) => true
/** Pode cadastrar/editar/mudar situação de visitas de qualquer corretor (não só as próprias). */
export const canManageAllVisits = (r: Role) => r !== 'corretor'
export const canDeleteVisits = (r: Role) => r === 'admin' || r === 'gerente'
/** Recebe aviso quando um agendamento é feito. */
export const getsBookingAlerts = (r: Role) => r === 'gerente'
export const canSeeTeamDashboard = (r: Role) => r !== 'corretor'
export const canManageTeam = (r: Role) => r === 'admin' || r === 'gerente'
export const canPostNotices = (r: Role) => r !== 'corretor'
export const homeFor = (r: Role) => (canUseAgenda(r) ? '/' : '/dashboard')
