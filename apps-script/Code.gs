// O token vem das "Propriedades do script" (Configurações do projeto → Propriedades do script → TOKEN).
// O valor entre aspas é só plano B até você cadastrar a propriedade; depois APAGUE-o daqui.
var TOKEN = PropertiesService.getScriptProperties().getProperty('TOKEN') || 'HDaDssJZfTJHOfFsclBkfU1TAWVx4Fmi';
var CACHE_TTL_ = 300; // segundos. Rede de segurança: edições feitas à mão aparecem no máximo em 5 min (onEdit costuma limpar na hora)
var CLOSING_GAP_MIN = 60;
var VISIT_TYPES = ['Presencial', 'Videochamada'];
var DEFAULT_BROKERS = ['Ana Clara', 'Daniele', 'João Filipe', 'Liniker', 'Lorena', 'Pablo', 'Palloma', 'Raisa', 'Tiago', 'Vitória', 'Walber']
var TRI_FIELDS = ['casado', 'primeiroImovel', 'clt3anos', 'dependentes', 'comporRenda'];
var STATUSES = ['Agendada', 'Realizada', 'Cancelada', 'Reagendada'];
var SETTABLE_STATUSES = ['Agendada', 'Realizada', 'Cancelada'];

var SCHEMA = {
  corretores: {
    name: 'Corretores',
    headers: ['nome'],
  },
  usuarios: {
    name: 'Usuarios',
    headers: ['usuario', 'nome', 'papel', 'corretor', 'senhaHash', 'criadoEm', 'trocarSenha'],
  },
  comunicados: {
    name: 'Comunicados',
    headers: ['id', 'titulo', 'mensagem', 'autor', 'autorUsuario', 'autorPapel', 'criadoEm'],
  },
  avisos: {
    name: 'Avisos',
    headers: ['id', 'tipo', 'titulo', 'mensagem', 'data', 'autor', 'autorUsuario', 'autorPapel', 'criadoEm'],
  },
  leituras: {
    name: 'Leituras',
    headers: ['usuario', 'comunicadoId', 'lidoEm'],
  },
  push: {
    name: 'Push',
    headers: ['usuario', 'endpoint', 'assinatura', 'criadoEm'],
  },
  agendamentos: {
    name: 'Agendamentos',
    headers: ['id', 'cliente', 'telefone', 'corretor', 'imovel', 'data', 'hora', 'tipo', 'fechamento', 'observacoes',
              'nascimento', 'casado', 'primeiroImovel', 'clt3anos', 'dependentes', 'comporRenda', 'rendaTotal', 'valorEntrada', 'criadoEm',
              'status', 'reagendadoDe', 'reagendadoPara', 'statusEm'],
  },
};
var CREATED_AT_COL = 19;
var STATUS_COL = 20;

function doGet(e) {
  try {
    checkToken_(e && e.parameter && e.parameter.token);
    return json_({ ok: true, data: snapshot_() });
  } catch (err) {
    return fail_(err);
  }
}

var READ_ACTIONS = ['snapshot', 'noticeList', 'teamOverview', 'pushTargets'];

function doPost(e) {
  var lock = LockService.getScriptLock();
  var locked = false;
  try {
    var body = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    checkToken_(body.token);

    if (body.action === 'authGetUser') return json_(authGetUser_(body));

    var actor = assertActor_(body.actor);
    body.actor = actor;
    if (actor.mustChange && body.action !== 'selfSetPassword') throw new AppError_('PASSWORD_CHANGE', 'Crie uma nova senha para continuar.');

    if (READ_ACTIONS.indexOf(body.action) !== -1) {
      switch (body.action) {
        case 'snapshot': {
          var ver = dataVersion_();
          if (body.since && String(body.since) === ver) return json_({ ok: true, unchanged: true, version: ver });
          return json_({ ok: true, data: snapshot_() });
        }
        case 'noticeList':   return json_(noticeList_(actor));
        case 'pushTargets':  return json_(pushTargets_(body, actor));
        case 'teamOverview': requireRole_(actor, ['admin', 'gerente']); return json_(teamOverview_(actor));
      }
    }

    lock.waitLock(20000);
    locked = true;
    maintenance_();
    ensureBrokersListed_();

    switch (body.action) {
      case 'createAppointment': requireRole_(actor, ['admin', 'gerente', 'coordenador', 'corretor']); return json_(saveAppointment_(body, null));
      case 'updateAppointment': requireRole_(actor, ['admin', 'gerente', 'coordenador', 'corretor']); return json_(saveAppointment_(body, String(body.id || '')));
      case 'setStatus':         requireRole_(actor, ['admin', 'gerente', 'coordenador', 'corretor']); return json_(setStatus_(body));
      case 'reschedule':        requireRole_(actor, ['admin', 'gerente', 'coordenador', 'corretor']); return json_(reschedule_(body));
      case 'deleteAppointment': requireRole_(actor, ['admin', 'gerente']); return json_(deleteAppointment_(body));

      case 'selfSetPassword':   return json_(selfSetPassword_(body));

      case 'teamCreateBroker':
      case 'teamCreateAccess':      requireRole_(actor, ['admin', 'gerente']); return json_(teamCreateBroker_(body, actor));
      case 'teamCreateCoordinator': requireRole_(actor, ['admin', 'gerente']); return json_(teamCreateUser_(body, actor, 'coordenador'));
      case 'teamCreateManager':     requireRole_(actor, ['admin']);            return json_(teamCreateUser_(body, actor, 'gerente'));
      case 'teamResetPassword':     requireRole_(actor, ['admin', 'gerente']); return json_(teamResetPassword_(body, actor));
      case 'teamDeleteBroker':      requireRole_(actor, ['admin', 'gerente']); return json_(teamDeleteBroker_(body, actor));
      case 'teamDeleteUser':        requireRole_(actor, ['admin', 'gerente']); return json_(teamDeleteUser_(body, actor));

      case 'noticeCreate':      requireRole_(actor, ['admin', 'gerente', 'coordenador']); return json_(noticeCreate_(body, actor));
      case 'noticeDelete':      requireRole_(actor, ['admin', 'gerente', 'coordenador']); return json_(noticeDelete_(body, actor));
      case 'noticeMarkRead':    return json_(noticeMarkRead_(body, actor));
      case 'pushSubscribe':     requireRole_(actor, ['gerente']); return json_(pushSubscribe_(body, actor));
      case 'pushUnsubscribe':   return json_(pushUnsubscribe_(body, actor));
      case 'pushRemove':        return json_(pushRemove_(body));
      default:                  throw new AppError_('BAD_REQUEST', 'Ação inválida.');
    }
  } catch (err) {
    return fail_(err);
  } finally {
    if (locked) { try { lock.releaseLock(); } catch (e2) { } }
  }
}

function setup() {
  Object.keys(SCHEMA).forEach(function (k) { sheet_(k); });
  var brokers = sheet_('corretores');
  if (brokers.getLastRow() < 2) {
    DEFAULT_BROKERS.forEach(function (n) { appendRow_('corretores', [n]); });
  }
  Logger.log('Abas prontas. Gerentes, coordenadores e corretores são criados pelo site (tela Equipe).');
}

function saveAppointment_(p, editingId) {
  var cliente = str_(p.cliente);
  if (!cliente) throw new AppError_('VALIDATION', 'Informe o nome do cliente.');
  var telefone = str_(p.telefone);
  if (digits_(telefone).length < 10) throw new AppError_('VALIDATION', 'Informe um telefone válido com DDD.');

  var corretor = p.actor.role === 'corretor' ? p.actor.corretor : str_(p.corretor);
  if (!corretor || brokerNames_().indexOf(corretor) === -1) throw new AppError_('VALIDATION', 'Selecione um corretor válido.');

  var imovel = str_(p.imovel);
  if (!imovel) throw new AppError_('VALIDATION', 'Informe o imóvel de interesse.');

  var data = str_(p.data);
  var hora = str_(p.hora);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(data)) throw new AppError_('VALIDATION', 'Data inválida.');
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(hora)) throw new AppError_('VALIDATION', 'Horário inválido.');

  var tipo = VISIT_TYPES.indexOf(str_(p.tipo)) === -1 ? VISIT_TYPES[0] : str_(p.tipo);
  var fechamento = p.fechamento === true || p.fechamento === 'true';

  var nascimento = str_(p.nascimento);
  if (nascimento && !/^\d{4}-\d{2}-\d{2}$/.test(nascimento)) throw new AppError_('VALIDATION', 'Data de nascimento inválida.');
  var tri = {};
  TRI_FIELDS.forEach(function (f) {
    var v = str_(p[f]);
    if (v !== '' && v !== 'Sim' && v !== 'Não') throw new AppError_('VALIDATION', 'Valor inválido em "' + f + '".');
    tri[f] = v;
  });
  var rendaTotal = money_(p.rendaTotal);
  var valorEntrada = money_(p.valorEntrada);
  if (rendaTotal < 0 || valorEntrada < 0) throw new AppError_('VALIDATION', 'Valores em dinheiro não podem ser negativos.');

  var all = readAll_('agendamentos');
  var existing = editingId ? all.filter(function (a) { return a.id === editingId; })[0] : null;
  if (editingId && !existing) throw new AppError_('NOT_FOUND', 'Esta visita não existe mais. Atualize a agenda.');
  if (existing) assertCanTouch_(p.actor, existing);

  if (fechamento && (!existing || isActive_(existing.status))) {
    var conflict = findClosingConflict_(all, data, hora, editingId);
    if (conflict) throw conflictError_(all, conflict, data, hora, editingId);
  }

  var values = [
    editingId || Utilities.getUuid(), cliente, telefone, corretor, imovel, data, hora, tipo, fechamento ? 'Sim' : 'Não', str_(p.observacoes),
    nascimento, tri.casado, tri.primeiroImovel, tri.clt3anos, tri.dependentes, tri.comporRenda,
    rendaTotal === null ? '' : String(rendaTotal), valorEntrada === null ? '' : String(valorEntrada), nowIso_(),
    existing ? existing.status : 'Agendada', existing ? existing.reagendadoDe : '', existing ? existing.reagendadoPara : '', existing ? existing.statusEm : '',
  ];

  if (editingId) {
    var row = rowOf_('agendamentos', editingId);
    var created = sheet_('agendamentos').getRange(row, CREATED_AT_COL).getValue();
    values[CREATED_AT_COL - 1] = created || values[CREATED_AT_COL - 1];
    writeRow_('agendamentos', row, values);
    return { ok: true, id: editingId, data: snapshot_() };
  }
  appendRow_('agendamentos', values);
  var alert = bookingAlert_(p.actor, 'Novo agendamento', { cliente: cliente, imovel: imovel, corretor: corretor, data: data, hora: hora, fechamento: fechamento });
  return { ok: true, id: values[0], data: snapshot_(), alert: alert };
}

function setStatus_(p) {
  var id = str_(p.id);
  var status = str_(p.status);
  if (SETTABLE_STATUSES.indexOf(status) === -1) throw new AppError_('VALIDATION', 'Situação inválida.');
  var all = readAll_('agendamentos');
  var cur = all.filter(function (a) { return a.id === id; })[0];
  if (!cur) throw new AppError_('NOT_FOUND', 'Esta visita não existe mais. Atualize a agenda.');
  assertCanTouch_(p.actor, cur);
  if (cur.status === 'Reagendada') throw new AppError_('VALIDATION', 'Esta visita foi reagendada. Altere a situação da nova data.');

  if (cur.fechamento && isActive_(status) && !isActive_(cur.status)) {
    var conflict = findClosingConflict_(all, cur.data, cur.hora, id);
    if (conflict) throw conflictError_(all, conflict, cur.data, cur.hora, id);
  }
  writeStatusCols_(rowOf_('agendamentos', id), [status, cur.reagendadoDe, cur.reagendadoPara, nowIso_()]);
  return { ok: true, id: id, data: snapshot_() };
}

function reschedule_(p) {
  var id = str_(p.id);
  var data = str_(p.data);
  var hora = str_(p.hora);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(data)) throw new AppError_('VALIDATION', 'Data inválida.');
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(hora)) throw new AppError_('VALIDATION', 'Horário inválido.');

  var all = readAll_('agendamentos');
  var cur = all.filter(function (a) { return a.id === id; })[0];
  if (!cur) throw new AppError_('NOT_FOUND', 'Esta visita não existe mais. Atualize a agenda.');
  assertCanTouch_(p.actor, cur);
  if (cur.status !== 'Agendada') throw new AppError_('VALIDATION', 'Só visitas com situação "Agendada" podem ser reagendadas.');
  if (cur.data === data && cur.hora === hora) throw new AppError_('VALIDATION', 'Escolha uma data ou um horário diferente do atual.');

  if (cur.fechamento) {
    var conflict = findClosingConflict_(all, data, hora, id);
    if (conflict) throw conflictError_(all, conflict, data, hora, id);
  }

  var newId = Utilities.getUuid();
  appendRow_('agendamentos', [
    newId, cur.cliente, cur.telefone, cur.corretor, cur.imovel, data, hora, cur.tipo, cur.fechamento ? 'Sim' : 'Não', cur.observacoes,
    cur.nascimento, cur.casado, cur.primeiroImovel, cur.clt3anos, cur.dependentes, cur.comporRenda,
    cur.rendaTotal === null ? '' : String(cur.rendaTotal), cur.valorEntrada === null ? '' : String(cur.valorEntrada), nowIso_(),
    'Agendada', id, '', '',
  ]);
  writeStatusCols_(rowOf_('agendamentos', id), ['Reagendada', cur.reagendadoDe, newId, nowIso_()]);
  var alert = bookingAlert_(p.actor, 'Visita reagendada', { cliente: cur.cliente, imovel: cur.imovel, corretor: cur.corretor, data: data, hora: hora, fechamento: cur.fechamento });
  return { ok: true, id: newId, data: snapshot_(), alert: alert };
}

function deleteAppointment_(p) {
  var row = rowOf_('agendamentos', str_(p.id));
  if (!row) throw new AppError_('NOT_FOUND', 'Esta visita já não existe.');
  sheet_('agendamentos').deleteRow(row);
  invalidate_('agendamentos');
  return { ok: true, data: snapshot_() };
}

var DEFAULT_ROLES = ['gerente', 'coordenador', 'corretor'];

function findUser_(usuario) {
  var u = String(usuario || '').trim().toLowerCase();
  if (!u) return null;
  return readAll_('usuarios').filter(function (x) { return String(x.usuario).toLowerCase() === u; })[0] || null;
}

function authGetUser_(p) {
  var u = findUser_(p.usuario);
  if (!u) throw new AppError_('NOT_FOUND', 'Usuário não encontrado.');
  var efetivo = brokerNameForUser_(u);
  if (['corretor', 'coordenador', 'gerente'].indexOf(u.papel) !== -1 && (!efetivo || brokerNames_().indexOf(efetivo) === -1)) throw new AppError_('NOT_FOUND', 'Usuário não encontrado.');
  return { ok: true, user: { usuario: u.usuario, nome: u.nome, papel: u.papel, corretor: efetivo, senhaHash: u.senhaHash, trocarSenha: u.trocarSenha } };
}

function assertActor_(a) {
  var bad = new AppError_('SESSION_EXPIRED', 'Sessão inválida. Entre novamente.');
  var roles = ['admin', 'gerente', 'coordenador', 'corretor'];
  if (!a || roles.indexOf(a.role) === -1) throw bad;
  if (a.master) {
    if (a.role !== 'admin') throw bad;
    return { usuario: str_(a.usuario), nome: 'Administrador', role: 'admin', corretor: '', master: true, mustChange: false };
  }
  if (a.role === 'admin') throw bad;
  var u = findUser_(a.usuario);
  if (!u || u.papel !== a.role) throw bad;
  var efetivo = brokerNameForUser_(u);
  if (['corretor', 'coordenador', 'gerente'].indexOf(a.role) !== -1 &&
      (efetivo !== a.corretor || brokerNames_().indexOf(efetivo) === -1)) throw bad;
  return { usuario: u.usuario, nome: u.nome, role: u.papel, corretor: efetivo, master: false, mustChange: u.trocarSenha === 'Sim' };
}

function requireRole_(actor, allowed) {
  if (allowed.indexOf(actor.role) === -1) throw new AppError_('FORBIDDEN', 'Seu perfil não tem permissão para isso.');
}

function assertCanTouch_(actor, appt) {
  if (actor.role !== 'corretor') return;
  if (appt.corretor !== actor.corretor) throw new AppError_('FORBIDDEN', 'Esta visita é de outro corretor. Você só pode alterar as suas.');
}

function canManageRole_(actor, targetRole) {
  if (actor.role === 'admin') return true;
  return actor.role === 'gerente' && (targetRole === 'corretor' || targetRole === 'coordenador');
}

function teamOverview_(actor) {
  var users = readAll_('usuarios');
  var byBroker = {};
  users.forEach(function (u) { if (u.papel === 'corretor') byBroker[u.corretor] = u; });
  var acct = function (u) { return { usuario: u.usuario, nome: u.nome, trocarSenha: u.trocarSenha === 'Sim' }; };
  return {
    ok: true,
    team: {
      brokers: brokerNames_().map(function (n) {
        var u = byBroker[n];
        return { nome: n, usuario: u ? u.usuario : '', trocarSenha: !!u && u.trocarSenha === 'Sim' };
      }),
      coordinators: users.filter(function (u) { return u.papel === 'coordenador'; }).map(acct),
      managers: actor.role === 'admin' ? users.filter(function (u) { return u.papel === 'gerente'; }).map(acct) : [],
    },
  };
}

function checkNewUser_(p) {
  var usuario = str_(p.usuario).toLowerCase();
  if (!/^[a-z0-9._-]{3,30}$/.test(usuario)) throw new AppError_('VALIDATION', 'Usuário inválido.');
  if (!str_(p.senhaHash)) throw new AppError_('VALIDATION', 'Senha inválida.');
  if (findUser_(usuario)) throw new AppError_('CONFLICT', 'Já existe uma conta com esse usuário.');
  return usuario;
}

function teamCreateBroker_(p, actor) {
  var nome = str_(p.nome);
  if (!nome) throw new AppError_('VALIDATION', 'Informe o nome do corretor.');
  var usuario = checkNewUser_(p);
  var hasAccess = readAll_('usuarios').some(function (u) { return u.papel === 'corretor' && u.corretor === nome; });
  if (hasAccess) throw new AppError_('CONFLICT', 'Este corretor já tem acesso.');
  if (brokerNames_().indexOf(nome) === -1) appendRow_('corretores', [nome]);
  appendRow_('usuarios', [usuario, nome, 'corretor', nome, str_(p.senhaHash), nowIso_(), 'Sim']);
  return teamOverview_(actor);
}

function teamCreateUser_(p, actor, role) {
  if (!canManageRole_(actor, role)) throw new AppError_('FORBIDDEN', 'Seu perfil não pode criar este tipo de conta.');
  var nome = str_(p.nome);
  if (!nome) throw new AppError_('VALIDATION', 'Informe o nome.');
  var usuario = checkNewUser_(p);
  appendRow_('usuarios', [usuario, nome, role, nome, str_(p.senhaHash), nowIso_(), 'Sim']);
  if (brokerNames_().indexOf(nome) === -1) appendRow_('corretores', [nome]);
  return teamOverview_(actor);
}

function teamResetPassword_(p, actor) {
  var usuario = str_(p.usuario).toLowerCase();
  if (!str_(p.senhaHash)) throw new AppError_('VALIDATION', 'Senha inválida.');
  var row = rowOfUser_(usuario);
  if (!row) throw new AppError_('NOT_FOUND', 'Conta não encontrada.');
  var role = String(sheet_('usuarios').getRange(row, 3).getValue());
  if (!canManageRole_(actor, role)) throw new AppError_('FORBIDDEN', 'Seu perfil não pode redefinir a senha desta conta.');
  setPasswordCols_(row, str_(p.senhaHash), 'Sim');
  return teamOverview_(actor);
}

function selfSetPassword_(p) {
  if (p.actor.master) throw new AppError_('FORBIDDEN', 'A senha do administrador do sistema é definida nas variáveis do site.');
  if (!str_(p.senhaHash)) throw new AppError_('VALIDATION', 'Senha inválida.');
  var row = rowOfUser_(String(p.actor.usuario).toLowerCase());
  if (!row) throw new AppError_('NOT_FOUND', 'Conta não encontrada.');
  setPasswordCols_(row, str_(p.senhaHash), '');
  return { ok: true };
}

function setPasswordCols_(row, hash, mustChange) {
  var range = sheet_('usuarios').getRange(row, 5, 1, 3);
  var cur = range.getValues()[0];
  range.setNumberFormat('@');
  range.setValues([[hash, cur[1], mustChange]]);
  invalidate_('usuarios');
}

function teamDeleteBroker_(p, actor) {
  var nome = str_(p.nome);
  var removed = deleteRowsWhere_('corretores', function (o) { return str_(o.nome) === nome; });
  deleteRowsWhere_('usuarios', function (o) { return String(o.papel) === 'corretor' && String(o.corretor) === nome; });
  if (!removed) throw new AppError_('NOT_FOUND', 'Corretor não encontrado.');
  return teamOverview_(actor);
}

function teamDeleteUser_(p, actor) {
  var row = rowOfUser_(str_(p.usuario).toLowerCase());
  if (!row) throw new AppError_('NOT_FOUND', 'Conta não encontrada.');
  var sh = sheet_('usuarios');
  var role = String(sh.getRange(row, 3).getValue());
  if (role === 'corretor') throw new AppError_('VALIDATION', 'Para corretores use a exclusão de corretor.');
  if (!canManageRole_(actor, role)) throw new AppError_('FORBIDDEN', 'Seu perfil não pode excluir esta conta.');
  if (String(sh.getRange(row, 1).getValue()).toLowerCase() === String(actor.usuario).toLowerCase()) throw new AppError_('VALIDATION', 'Você não pode excluir a própria conta.');
  var nome = str_(sh.getRange(row, 2).getValue());
  var login = String(sh.getRange(row, 1).getValue()).toLowerCase();
  sh.deleteRow(row);
  invalidate_('usuarios');
  deleteRowsWhere_('push', function (o) { return String(o.usuario).toLowerCase() === login; });
  removeBrokerNameIfUnused_(nome);
  return teamOverview_(actor);
}

function rowOfUser_(usuario) {
  var sh = sheet_('usuarios');
  var last = sh.getLastRow();
  if (last < 2) return 0;
  var vals = sh.getRange(2, 1, last - 1, 1).getValues();
  for (var i = 0; i < vals.length; i++) if (String(vals[i][0]).trim().toLowerCase() === usuario) return i + 2;
  return 0;
}

function bookingAlert_(actor, titulo, v) {
  var d = String(v.data).split('-');
  var msg = v.cliente + ' · ' + v.imovel + '\n' + d[2] + '/' + d[1] + ' às ' + v.hora + ' · corretor: ' + v.corretor + (v.fechamento ? ' · FECHAMENTO' : '');
  var id = Utilities.getUuid();
  appendRow_('avisos', [id, 'agendamento', titulo, msg, v.data, actor.nome, actor.usuario, actor.role, nowIso_()]);
  if (actor.role === 'gerente') appendRow_('leituras', [actor.usuario, id, nowIso_()]);
  return { titulo: titulo, mensagem: msg, data: v.data };
}

function noticeList_(actor) {
  var cut15 = new Date(new Date().getTime() - 15 * 86400000).toISOString();
  var cut60 = new Date(new Date().getTime() - 60 * 86400000).toISOString();
  var read = {};
  readAll_('leituras').forEach(function (l) {
    if (String(l.usuario).toLowerCase() === String(actor.usuario).toLowerCase()) read[l.comunicadoId] = true;
  });
  var notices = readAll_('comunicados').filter(function (c) { return !c.criadoEm || String(c.criadoEm).trim() >= cut15; }).map(function (c) {
    return { id: c.id, tipo: 'comunicado', titulo: c.titulo, mensagem: c.mensagem, autor: c.autor, autorUsuario: c.autorUsuario, autorPapel: c.autorPapel, criadoEm: c.criadoEm, lido: !!read[c.id] };
  });
  if (actor.role === 'gerente') {
    readAll_('avisos').forEach(function (v) {
      if (v.criadoEm && String(v.criadoEm) < cut60) return;
      notices.push({ id: v.id, tipo: 'agendamento', titulo: v.titulo, mensagem: v.mensagem, data: v.data, autor: v.autor, autorUsuario: v.autorUsuario, autorPapel: v.autorPapel, criadoEm: v.criadoEm, lido: !!read[v.id] });
    });
  }
  notices = notices.sort(function (a, b) { return a.criadoEm < b.criadoEm ? 1 : -1; });

  var pending = [];
  if (actor.role === 'corretor') {
    var today = Utilities.formatDate(new Date(), tz_(), 'yyyy-MM-dd');
    pending = readAll_('agendamentos')
      .filter(function (a) { return a.corretor === actor.corretor && a.status === 'Agendada' && a.data < today; })
      .sort(function (a, b) { return (a.data + a.hora) < (b.data + b.hora) ? -1 : 1; })
      .map(function (a) { return { id: a.id, cliente: a.cliente, data: a.data, hora: a.hora }; });
  }
  return { ok: true, notices: notices, pending: pending };
}

function noticeCreate_(p, actor) {
  var titulo = str_(p.titulo);
  var mensagem = str_(p.mensagem);
  if (!titulo) throw new AppError_('VALIDATION', 'Informe o título do comunicado.');
  if (titulo.length > 80) throw new AppError_('VALIDATION', 'O título pode ter no máximo 80 caracteres.');
  if (!mensagem) throw new AppError_('VALIDATION', 'Escreva a mensagem do comunicado.');
  if (mensagem.length > 1000) throw new AppError_('VALIDATION', 'A mensagem pode ter no máximo 1000 caracteres.');
  var id = Utilities.getUuid();
  appendRow_('comunicados', [id, titulo, mensagem, actor.nome, actor.usuario, actor.role, nowIso_()]);
  appendRow_('leituras', [actor.usuario, id, nowIso_()]);
  return noticeList_(actor);
}

function noticeDelete_(p, actor) {
  var id = str_(p.id);
  var sh = sheet_('comunicados');
  var row = rowOf_('comunicados', id);
  if (!row) throw new AppError_('NOT_FOUND', 'Este comunicado já não existe.');
  var author = String(sh.getRange(row, 5).getValue()).toLowerCase();
  var isOwner = author === String(actor.usuario).toLowerCase();
  if (!isOwner && actor.role !== 'admin' && actor.role !== 'gerente') throw new AppError_('FORBIDDEN', 'Você só pode apagar os seus comunicados.');
  sh.deleteRow(row);
  invalidate_('comunicados');
  deleteRowsWhere_('leituras', function (o) { return String(o.comunicadoId) === id; });
  return noticeList_(actor);
}

function noticeMarkRead_(p, actor) {
  var ids = (p.ids || []).map(String);
  var valid = {};
  readAll_('comunicados').forEach(function (c) { valid[c.id] = true; });
  if (actor.role === 'gerente') readAll_('avisos').forEach(function (v) { valid[v.id] = true; });
  var done = {};
  readAll_('leituras').forEach(function (l) {
    if (String(l.usuario).toLowerCase() === String(actor.usuario).toLowerCase()) done[l.comunicadoId] = true;
  });
  ids.forEach(function (id) {
    if (valid[id] && !done[id]) { appendRow_('leituras', [actor.usuario, id, nowIso_()]); done[id] = true; }
  });
  return noticeList_(actor);
}

function findClosingConflict_(appointments, date, time, ignoreId) {
  var t = toMin_(time);
  return appointments.filter(function (a) {
    return a.fechamento && isActive_(a.status) && a.data === date && a.id !== ignoreId &&
      Math.abs(toMin_(a.hora) - t) < CLOSING_GAP_MIN;
  })[0] || null;
}

function conflictError_(appointments, conflict, date, time, ignoreId) {
  var suggestion = nextFreeClosingSlot_(appointments, date, time, ignoreId);
  var msg = 'Conflito de fechamento: já existe um fechamento às ' + conflict.hora +
    ' (' + conflict.corretor + ' · ' + conflict.cliente + ') neste dia. ' +
    'Fechamentos precisam ter pelo menos 1 hora de intervalo entre si, mesmo entre corretores diferentes.' +
    (suggestion ? ' Próximo horário livre: ' + suggestion + '.' : '');
  return new AppError_('CONFLICT', msg, { conflict: conflict, suggestion: suggestion });
}

function nextFreeClosingSlot_(appointments, date, time, ignoreId) {
  for (var m = toMin_(time) + 15; m < 24 * 60; m += 15) {
    var hhmm = pad_(Math.floor(m / 60)) + ':' + pad_(m % 60);
    if (!findClosingConflict_(appointments, date, hhmm, ignoreId)) return hhmm;
  }
  return '';
}

function snapshot_() {
  return {
    version: dataVersion_(),
    brokers: brokerNames_(),
    appointments: readAll_('agendamentos').map(function (a) {
      return {
        id: a.id, client: a.cliente, phone: a.telefone, broker: a.corretor, property: a.imovel,
        date: a.data, time: a.hora, type: a.tipo, closing: a.fechamento, notes: a.observacoes,
        birthDate: a.nascimento, married: a.casado, firstProperty: a.primeiroImovel, clt3: a.clt3anos,
        dependents: a.dependentes, composeIncome: a.comporRenda,
        totalIncome: a.rendaTotal, downPayment: a.valorEntrada,
        status: a.status, rescheduledFrom: a.reagendadoDe, rescheduledTo: a.reagendadoPara, statusAt: a.statusEm,
      };
    }),
  };
}

function brokerNames_() {
  if (MEM_.brokers) return MEM_.brokers;
  var names = [];
  var appendUnique = function (nome) {
    nome = str_(nome);
    if (nome && names.indexOf(nome) === -1) names.push(nome);
  };
  readAll_('corretores').forEach(function (r) { appendUnique(r.nome); });
  readAll_('usuarios').forEach(function (u) {
    if (u.papel === 'corretor' || u.papel === 'coordenador' || u.papel === 'gerente') appendUnique(brokerNameForUser_(u));
  });
  MEM_.brokers = names;
  return names;
}

/** Antes isso acontecia dentro de brokerNames_ (uma leitura gravando na planilha). Agora só roda em ações de escrita, já com a trava. */
function ensureBrokersListed_() {
  var listed = {};
  readAll_('corretores').forEach(function (r) { listed[r.nome] = true; });
  brokerNames_().forEach(function (n) { if (!listed[n]) appendRow_('corretores', [n]); });
}

function brokerNameForUser_(u) {
  if (u.papel === 'corretor') return str_(u.corretor || u.nome);
  if (u.papel === 'coordenador' || u.papel === 'gerente') return str_(u.corretor || u.nome);
  return '';
}

function removeBrokerNameIfUnused_(nome) {
  nome = str_(nome);
  if (!nome) return;
  var stillUsed = readAll_('usuarios').some(function (u) {
    return (u.papel === 'corretor' || u.papel === 'coordenador' || u.papel === 'gerente') &&
      brokerNameForUser_(u) === nome;
  });
  if (stillUsed) return;
  deleteRowsWhere_('corretores', function (o) { return str_(o.nome) === nome; });
}

function purgeOldCommunicados_() {
  var cut15 = new Date(new Date().getTime() - 15 * 86400000).toISOString();
  var cut60 = new Date(new Date().getTime() - 60 * 86400000).toISOString();
  deleteRowsWhere_('comunicados', function (o) { var t = String(o.criadoEm).trim(); return t && t < cut15; });
  deleteRowsWhere_('avisos', function (o) { var t = String(o.criadoEm).trim(); return t && t < cut60; });
  // Leitura de comunicado OU de aviso de agendamento que não existe mais.
  var valid = {};
  readAll_('comunicados').forEach(function (c) { valid[c.id] = true; });
  readAll_('avisos').forEach(function (v) { valid[v.id] = true; });
  deleteRowsWhere_('leituras', function (o) { return !valid[String(o.comunicadoId).trim()]; });
}

var MEM_ = {};
var SHEET_MEM_ = {};

/** Lê uma aba já normalizada. Ordem: memória da execução → CacheService → planilha. Trate o retorno como somente leitura. */
function readAll_(key) {
  if (MEM_[key]) return MEM_[key];
  var hit = cacheGet_('t:' + key);
  if (hit) { MEM_[key] = hit; return hit; }
  var guard = guardToken_(key);
  var rows = readSheet_(key);
  MEM_[key] = rows;
  // Só grava no cache se ninguém escreveu nessa aba enquanto líamos (evita cache velho).
  if (guardToken_(key) === guard) cachePut_('t:' + key, rows);
  return rows;
}

function readSheet_(key) {
  var sh = sheet_(key);
  var last = sh.getLastRow();
  if (last < 2) return [];
  var headers = SCHEMA[key].headers;
  var values = sh.getRange(2, 1, last - 1, headers.length).getValues();
  var out = [];
  values.forEach(function (row) {
    if (row.every(function (v) { return v === '' || v === null; })) return;
    var o = {};
    headers.forEach(function (h, i) { o[h] = row[i]; });
    if (key === 'agendamentos') {
      o.id = String(o.id);
      o.cliente = String(o.cliente);
      o.telefone = String(o.telefone);
      o.data = dateStr_(o.data);
      o.hora = timeStr_(o.hora);
      o.nascimento = o.nascimento === '' ? '' : dateStr_(o.nascimento);
      o.fechamento = /^(sim|true|1|x)$/i.test(String(o.fechamento).trim());
      TRI_FIELDS.forEach(function (f) { o[f] = triStr_(o[f]); });
      o.rendaTotal = money_(o.rendaTotal);
      o.valorEntrada = money_(o.valorEntrada);
      o.status = statusStr_(o.status);
      o.reagendadoDe = str_(o.reagendadoDe);
      o.reagendadoPara = str_(o.reagendadoPara);
      o.statusEm = str_(o.statusEm);
    }
    if (key === 'corretores') o.nome = String(o.nome).trim();
    if (key === 'usuarios') {
      o.usuario = String(o.usuario).trim();
      o.papel = String(o.papel).trim().toLowerCase() === 'admin' ? 'gerente' : String(o.papel).trim().toLowerCase();
      o.corretor = String(o.corretor).trim();
      o.senhaHash = String(o.senhaHash);
      o.trocarSenha = /^(sim|true|1)$/i.test(String(o.trocarSenha).trim()) ? 'Sim' : '';
    }
    if (key === 'comunicados' || key === 'avisos') { o.id = String(o.id); o.criadoEm = String(o.criadoEm); o.data = o.data === undefined ? '' : dateStr_(o.data); }
    if (key === 'leituras') { o.comunicadoId = String(o.comunicadoId); }
    out.push(o);
  });
  return out;
}

function sheet_(key) {
  return SHEET_MEM_[key] || (SHEET_MEM_[key] = openSheet_(key));
}

function openSheet_(key) {
  var def = SCHEMA[key];
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sh = ss.getSheetByName(def.name);
  if (!sh) {
    sh = ss.insertSheet(def.name);
    sh.getRange(1, 1, 1, def.headers.length).setValues([def.headers])
      .setFontWeight('bold').setBackground('#173b55').setFontColor('#ffffff');
    sh.setFrozenRows(1);
    sh.getRange(1, 1, sh.getMaxRows(), def.headers.length).setNumberFormat('@');
    return sh;
  }
  var found = sh.getRange(1, 1, 1, def.headers.length).getValues()[0];
  if (found.join('|') !== def.headers.join('|')) {
    var k = 0;
    while (k < found.length && String(found[k]) !== '') k++;
    var isPrefix = k > 0 && k < def.headers.length &&
      found.slice(0, k).join('|') === def.headers.slice(0, k).join('|') &&
      found.slice(k).every(function (v) { return String(v) === ''; });
    if (!isPrefix) {
      throw new AppError_('SCHEMA', 'A aba "' + def.name + '" tem colunas de uma versão antiga e incompatível. Apague essa aba e rode a função setup novamente.');
    }
    migrate_(key, sh, k);
  }
  return sh;
}

function migrate_(key, sh, filled) {
  var def = SCHEMA[key];
  var added = def.headers.length - filled;
  sh.getRange(1, filled + 1, 1, added).setValues([def.headers.slice(filled)])
    .setFontWeight('bold').setBackground('#173b55').setFontColor('#ffffff');
  sh.getRange(1, filled + 1, sh.getMaxRows(), added).setNumberFormat('@');
  invalidate_(key);
  if (key === 'agendamentos' && filled < STATUS_COL) {
    var last = sh.getLastRow();
    if (last >= 2) {
      var fill = [];
      for (var i = 2; i <= last; i++) fill.push(['Agendada']);
      sh.getRange(2, STATUS_COL, last - 1, 1).setValues(fill);
    }
  }
}

function writeStatusCols_(row, values) {
  var range = sheet_('agendamentos').getRange(row, STATUS_COL, 1, values.length);
  range.setNumberFormat('@');
  range.setValues([values]);
  invalidate_('agendamentos');
}

function appendRow_(key, values) {
  writeRow_(key, sheet_(key).getLastRow() + 1, values);
}

function writeRow_(key, row, values) {
  var range = sheet_(key).getRange(row, 1, 1, values.length);
  range.setNumberFormat('@');
  range.setValues([values]);
  invalidate_(key);
}

function rowOf_(key, id) {
  var sh = sheet_(key);
  var last = sh.getLastRow();
  if (last < 2) return 0;
  var ids = sh.getRange(2, 1, last - 1, 1).getValues();
  for (var i = 0; i < ids.length; i++) if (String(ids[i][0]) === id) return i + 2;
  return 0;
}

function AppError_(code, message, extra) {
  this.code = code; this.message = message; this.extra = extra || {};
}

function checkToken_(sent) {
  if (!TOKEN) throw new AppError_('NOT_CONFIGURED', 'Defina a constante TOKEN no Apps Script (e APPS_SCRIPT_TOKEN no site). Sem ela o login não é seguro.');
  if (String(sent || '') !== TOKEN) throw new AppError_('UNAUTHORIZED', 'Acesso negado.');
}

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

function fail_(err) {
  if (err instanceof AppError_) {
    var res = { ok: false, code: err.code, message: err.message };
    Object.keys(err.extra).forEach(function (k) { res[k] = err.extra[k]; });
    return json_(res);
  }
  return json_({ ok: false, code: 'INTERNAL', message: 'Erro interno: ' + (err && err.message ? err.message : err) });
}

function str_(v) { return v === undefined || v === null ? '' : String(v).trim(); }
function digits_(v) { return String(v || '').replace(/\D/g, ''); }
function pad_(n) { return (n < 10 ? '0' : '') + n; }
function nowIso_() { return new Date().toISOString(); }
function toMin_(hhmm) { var p = String(hhmm).split(':'); return parseInt(p[0], 10) * 60 + parseInt(p[1], 10); }
function tz_() { return SpreadsheetApp.getActiveSpreadsheet().getSpreadsheetTimeZone(); }

function isActive_(status) { return status === 'Agendada' || status === 'Realizada'; }

function statusStr_(v) {
  var s = String(v === undefined || v === null ? '' : v).trim().toLowerCase();
  if (/^realizad/.test(s)) return 'Realizada';
  if (/^cancelad/.test(s)) return 'Cancelada';
  if (/^reagendad/.test(s)) return 'Reagendada';
  return 'Agendada';
}

function triStr_(v) {
  var s = String(v === undefined || v === null ? '' : v).trim().toLowerCase();
  if (/^(sim|true|1|x|s)$/.test(s)) return 'Sim';
  if (/^(n[aã]o|false|0|n)$/.test(s)) return 'Não';
  return '';
}

function money_(v) {
  if (v === '' || v === null || v === undefined) return null;
  if (typeof v === 'number') return isFinite(v) ? v : null;
  var s = String(v).replace(/[R$\s]/g, '');
  if (!s) return null;
  if (s.indexOf(',') !== -1) s = s.replace(/\./g, '').replace(',', '.');
  var n = Number(s);
  return isFinite(n) ? n : null;
}

function dateStr_(v) {
  if (v instanceof Date) return Utilities.formatDate(v, tz_(), 'yyyy-MM-dd');
  var s = String(v || '').trim();
  var br = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (br) return br[3] + '-' + pad_(+br[2]) + '-' + pad_(+br[1]);
  return s;
}

function timeStr_(v) {
  if (v instanceof Date) return Utilities.formatDate(v, tz_(), 'HH:mm');
  var m = String(v || '').trim().match(/^(\d{1,2}):(\d{2})/);
  return m ? pad_(+m[1]) + ':' + m[2] : String(v || '').trim();
}

// ───────── Cache e versão ─────────
// Tudo que o site lê passa por aqui: a planilha só é lida de novo quando alguém escreve nela.
function cacheGet_(k) {
  try {
    var c = CacheService.getScriptCache();
    var n = parseInt(c.get(k + '#n') || '0', 10);
    if (!n) return null;
    var keys = [];
    for (var i = 0; i < n; i++) keys.push(k + '#' + i);
    var parts = c.getAll(keys), txt = '';
    for (var j = 0; j < n; j++) {
      var p = parts[k + '#' + j];
      if (p === undefined || p === null) return null;
      txt += p;
    }
    return JSON.parse(txt);
  } catch (e) { return null; }
}

function cachePut_(k, val) {
  try {
    var txt = JSON.stringify(val), size = 30000; // ≤ 100 KB por pedaço mesmo com acentos
    var n = Math.max(1, Math.ceil(txt.length / size));
    if (n > 30) return;
    var o = {};
    for (var i = 0; i < n; i++) o[k + '#' + i] = txt.substr(i * size, size);
    o[k + '#n'] = String(n);
    CacheService.getScriptCache().putAll(o, CACHE_TTL_);
  } catch (e) { }
}

function guardToken_(key) {
  try {
    var c = CacheService.getScriptCache();
    var g = c.get('g:' + key);
    if (!g) { g = Utilities.getUuid(); c.put('g:' + key, g, 21600); }
    return g;
  } catch (e) { return ''; }
}

var VERSION_KEYS_ = { agendamentos: 1, corretores: 1, usuarios: 1 };

/** Chamar depois de qualquer escrita (ou edição manual) numa aba. */
function invalidate_(key) {
  delete MEM_[key];
  if (VERSION_KEYS_[key]) delete MEM_.brokers;
  try {
    var c = CacheService.getScriptCache();
    c.remove('t:' + key + '#n');
    c.put('g:' + key, Utilities.getUuid(), 21600);
    if (VERSION_KEYS_[key]) c.remove('ver');
  } catch (e) { }
}

/** Muda sempre que agenda, corretores ou usuários mudam. O site manda de volta (since) e, se for igual, recebe só {unchanged:true}. */
function dataVersion_() {
  try {
    var c = CacheService.getScriptCache();
    var v = c.get('ver');
    if (!v) { v = String(new Date().getTime()); c.put('ver', v, CACHE_TTL_); }
    return v;
  } catch (e) { return String(new Date().getTime()); }
}

/** Apaga, de baixo para cima, as linhas que passam no teste. Lê a aba inteira de uma vez (antes era uma chamada por linha). */
function deleteRowsWhere_(key, test) {
  var sh = sheet_(key), last = sh.getLastRow();
  if (last < 2) return 0;
  var headers = SCHEMA[key].headers;
  var vals = sh.getRange(2, 1, last - 1, headers.length).getValues();
  var rows = [];
  for (var i = vals.length - 1; i >= 0; i--) {
    var o = {};
    for (var j = 0; j < headers.length; j++) o[headers[j]] = vals[i][j];
    if (test(o)) rows.push(i + 2);
  }
  rows.forEach(function (r) { sh.deleteRow(r); });
  if (rows.length) invalidate_(key);
  return rows.length;
}

/** Limpeza de comunicados/avisos antigos: no máximo 1 vez por hora, só em ação de escrita (já com a trava). */
function maintenance_() {
  try {
    var c = CacheService.getScriptCache();
    if (c.get('maint')) return;
    c.put('maint', '1', 3600);
  } catch (e) { return; }
  purgeOldCommunicados_();
}

/** Gatilho simples: edição feita à mão na planilha limpa o cache dessa aba na hora. */
function onEdit(e) {
  try {
    var name = e && e.range && e.range.getSheet().getName();
    Object.keys(SCHEMA).forEach(function (k) { if (SCHEMA[k].name === name) invalidate_(k); });
  } catch (err) { }
}

// ───────── Push: notificação no celular do gerente ─────────
// O Apps Script só GUARDA as inscrições (aba "Push"). Quem envia o push é o site (Next), logo depois de salvar o agendamento.
function pushSubscribe_(p, actor) {
  var sub = p.subscription || {};
  var endpoint = String(sub.endpoint || '').trim();
  if (!/^https:\/\//.test(endpoint) || !sub.keys || !sub.keys.p256dh || !sub.keys.auth) throw new AppError_('VALIDATION', 'Inscrição de notificação inválida.');
  deleteRowsWhere_('push', function (o) { return String(o.endpoint) === endpoint; });
  appendRow_('push', [actor.usuario, endpoint, JSON.stringify({ endpoint: endpoint, keys: { p256dh: String(sub.keys.p256dh), auth: String(sub.keys.auth) } }), nowIso_()]);
  return { ok: true };
}

function pushUnsubscribe_(p, actor) {
  var endpoint = String(p.endpoint || '').trim();
  deleteRowsWhere_('push', function (o) { return String(o.endpoint) === endpoint && String(o.usuario).toLowerCase() === String(actor.usuario).toLowerCase(); });
  return { ok: true };
}

/** Chamado pelo site quando o serviço de push diz que o aparelho não existe mais (404/410). */
function pushRemove_(p) {
  var dead = {};
  (p.endpoints || []).forEach(function (e) { dead[String(e)] = true; });
  deleteRowsWhere_('push', function (o) { return !!dead[String(o.endpoint)]; });
  return { ok: true };
}

/** Aparelhos que devem receber o aviso: todos os gerentes, menos quem acabou de agendar. Com `only`, só os do próprio usuário (botão "enviar teste"). */
function pushTargets_(p, actor) {
  var me = String(actor.usuario).toLowerCase();
  var only = String(p.only || '').toLowerCase();
  if (only && only !== me) throw new AppError_('FORBIDDEN', 'Sem permissão.');
  var managers = {};
  readAll_('usuarios').forEach(function (u) { if (u.papel === 'gerente') managers[String(u.usuario).toLowerCase()] = true; });
  var out = [];
  readAll_('push').forEach(function (r) {
    var who = String(r.usuario).toLowerCase();
    if (only ? who !== only : (!managers[who] || who === me)) return;
    try { out.push({ usuario: r.usuario, endpoint: r.endpoint, subscription: JSON.parse(r.assinatura) }); } catch (e) { }
  });
  return { ok: true, targets: out };
}
