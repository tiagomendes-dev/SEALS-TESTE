export type Tri = '' | 'Sim' | 'Não'

export const STATUSES = ['Agendada', 'Realizada', 'Cancelada', 'Reagendada'] as const
export type Status = (typeof STATUSES)[number]

export type Appointment = {
  id: string
  client: string
  phone: string
  broker: string
  property: string
  date: string // yyyy-MM-dd
  time: string // HH:mm
  type: string
  notes: string
  closing: boolean
  // Perfil do cliente (tudo opcional)
  birthDate: string // yyyy-MM-dd ou ''
  married: Tri
  firstProperty: Tri
  clt3: Tri
  dependents: Tri
  composeIncome: Tri
  totalIncome: number | null
  downPayment: number | null
  // Situação da visita e histórico de reagendamento
  status: Status
  rescheduledFrom: string // id da visita original, se esta nasceu de um reagendamento
  rescheduledTo: string // id da nova visita, se esta foi reagendada
  statusAt: string // ISO de quando a situação mudou pela última vez
}

export type AgendaData = {
  /** Muda sempre que a agenda muda na planilha; o site usa para perguntar "mudou algo?" sem baixar tudo. */
  version?: string
  brokers: string[]
  appointments: Appointment[]
}

export type AppointmentInput = {
  cliente: string
  telefone: string
  corretor: string
  imovel: string
  data: string
  hora: string
  tipo: string
  fechamento: boolean
  observacoes: string
  nascimento: string
  casado: Tri
  primeiroImovel: Tri
  clt3anos: Tri
  dependentes: Tri
  comporRenda: Tri
  rendaTotal: number | null
  valorEntrada: number | null
}

export const VISIT_TYPES = ['Presencial', 'Videochamada'] as const

export type Role = 'admin' | 'gerente' | 'coordenador' | 'corretor'

export type SessionUser = {
  usuario: string
  nome: string
  role: Role
  /** Nome do corretor na planilha (vazio para os demais perfis). */
  corretor: string
}

export type TeamAccount = { usuario: string; nome: string; trocarSenha: boolean }
export type TeamData = {
  brokers: { nome: string; usuario: string; trocarSenha: boolean }[] // usuario vazio = corretor sem acesso
  coordinators: TeamAccount[]
  managers: TeamAccount[] // só vem para o administrador do sistema
  masterUser: string
  defaultPassword: string
}

export type Notice = {
  id: string
  /** 'comunicado' (de um líder) ou 'agendamento' (aviso automático, só para gerentes). */
  tipo: 'comunicado' | 'agendamento'
  /** Só em 'agendamento': dia da visita (yyyy-MM-dd). */
  data?: string
  titulo: string
  mensagem: string
  autor: string
  autorUsuario: string
  autorPapel: Role
  criadoEm: string
  lido: boolean
}

export type Pending = { id: string; cliente: string; data: string; hora: string }
