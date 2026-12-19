# Equipe SEALS — agenda de visitas + Google Planilhas

Mesmo design do projeto original, agora lendo e gravando numa planilha do Google.
Ninguém precisa de login: o site fala com a planilha por um pequeno script (Apps Script),
e a URL desse script fica só no servidor.

## Como funciona

```
Navegador  →  /api/agenda (Next.js)  →  Apps Script (dentro da planilha)  →  Planilha
```

- **Visitas**: o cliente é digitado direto no agendamento (nome e telefone), sem cadastro prévio.
  Dá para editar/reagendar (lápis) e cancelar (lixeira, remove a linha da planilha).
- **Perfil do cliente (opcional)**: data de nascimento, casado(a), primeiro imóvel, +3 anos de CLT,
  dependentes, se vai compor renda, renda total e valor de entrada. Aparece como etiquetas no cartão da visita
  e em colunas da aba `Agendamentos`.
- **Regra de fechamento**: dois fechamentos nunca podem ficar a menos de 1 hora um do outro no
  mesmo dia, **valendo para todos os corretores**. 10:00 e 11:00 podem; 10:00 e 10:59 não.
  O site avisa na hora, e o Apps Script confere de novo ao salvar, dentro de uma trava
  (duas pessoas salvando ao mesmo tempo não furam a regra). A mensagem de erro já sugere o próximo horário livre.
- **Situação da visita**: cada visita tem uma situação — `Agendada`, `Realizada`, `Cancelada` ou `Reagendada` — escolhida
  direto no cartão da agenda. A data/hora de cada mudança fica registrada na planilha (coluna `statusEm`).
  Visitas que já passaram e continuam “Agendada” ganham um aviso para você atualizar o resultado.
- **Reagendar**: escolha “Reagendada” no cartão e informe a nova data/hora. A visita original fica registrada como
  `Reagendada` (nunca é apagada) e uma nova visita é criada na nova data, com os mesmos dados e ligada à original
  (colunas `reagendadoDe` / `reagendadoPara`). Se for fechamento, a regra de 1 hora vale para o novo horário.
- **Cancelada e Reagendada liberam o horário** de fechamento; `Agendada` e `Realizada` continuam ocupando.
- **Excluir** só aparece ao editar uma visita e apaga a linha da planilha (some do dashboard). Para quem desistiu, use “Cancelada”.
- **Dashboard** (página `/dashboard`): quantidade de agendamentos por situação, realizados, cancelados, reagendados e
  fechamentos, em gráficos de pizza — da equipe toda e de cada corretor — com filtro de período
  (este mês, mês passado, últimos 30 dias, todo o período). O período usa a **data da visita**.
  “Fechamentos” = visitas marcadas como fechamento com situação “Realizada”.
- A agenda se atualiza sozinha a cada 30 s e quando você volta para a aba.

## Configuração (10 minutos)

1. Crie uma planilha no Google Planilhas (pode ser vazia). Em **Arquivo → Configurações**, confira o fuso horário (Brasília).
2. **Extensões → Apps Script**. Apague o conteúdo e cole todo o arquivo `apps-script/Code.gs`.
3. No editor, escolha a função **`setup`** e clique em **Executar**. Autorize o acesso quando o Google pedir.
   Isso cria as abas `Corretores` e `Agendamentos`.
4. Na aba **Corretores**, troque os nomes de exemplo pelos corretores reais (um por linha, abaixo do cabeçalho).
5. **Implantar → Nova implantação → App da Web**
   - Executar como: **Eu**
   - Quem tem acesso: **Qualquer pessoa**
   - Copie a URL que termina em `/exec`.
6. Neste projeto, copie `.env.example` para `.env.local` e cole a URL:
   ```
   APPS_SCRIPT_URL=https://script.google.com/macros/s/XXXX/exec
   ```
7. `pnpm install` e `pnpm dev` (ou `npm install` e `npm run dev`). Abra http://localhost:3000.

Em produção (ex.: Vercel), cadastre a mesma variável `APPS_SCRIPT_URL` nas configurações do projeto.

> Mudou o código do `Code.gs`? Em **Implantar → Gerenciar implantações → Editar → Nova versão** para a URL continuar a mesma.

## Atualizando a partir da versão anterior

Seus dados são mantidos. No Apps Script, substitua todo o conteúdo pelo novo `apps-script/Code.gs`, salve e publique uma
**nova versão** da implantação (Implantar → Gerenciar implantações → Editar → Nova versão) — a URL continua a mesma.
Na primeira abertura, o script acrescenta sozinho as colunas `status`, `reagendadoDe`, `reagendadoPara` e `statusEm`
à aba `Agendamentos` e marca as visitas antigas como `Agendada`. Depois, é só atualizar a situação de cada uma na agenda.

(Se a aba tiver colunas de uma versão muito antiga, o site avisa; nesse caso apague a aba `Agendamentos` e rode `setup` de novo.)

## Segurança (importante)

Sem login, **qualquer pessoa que tiver o endereço do site consegue ver e editar a agenda**.
Compartilhe o link só com a equipe. Para uma camada extra contra quem descobrir a URL do Apps Script,
defina um valor em `TOKEN` no `Code.gs` e o mesmo valor em `APPS_SCRIPT_TOKEN` no `.env.local`.

## Dicas

- Pode editar a planilha à mão (corrigir um telefone, por exemplo); o site reflete na próxima atualização.
  Mantenha data como `aaaa-mm-dd` e hora como `hh:mm`. As colunas já são texto puro para o Google não converter.
- Pode digitar a situação à mão na coluna `status` (`Realizada`, `Cancelada`...); vazio vale como `Agendada`.
- Não reordene nem apague colunas das abas; o script depende da ordem do cabeçalho.
- Para mudar o intervalo de fechamentos, altere `CLOSING_GAP_MIN` em `apps-script/Code.gs` **e** em `lib/agenda.ts`.

## Login, perfis e permissões

O site exige login. Há quatro perfis (a matriz completa está em `lib/permissions.ts`):

| | Administrador do sistema | Gerente | Coordenador | Corretor |
|---|---|---|---|---|
| Agenda (ver e usar) | ✔ | ✔ | ✔ | ✔ |
| Cadastrar/editar/mudar situação de visitas de **qualquer** corretor | ✔ | ✔ | ✔ | ✘ (só as próprias) |
| Excluir visitas | ✔ | ✔ | ✘ | ✘ |
| Dashboard da equipe e de cada corretor | ✔ | ✔ | ✔ | ✘ (vê só o seu) |
| Cadastrar/excluir corretores | ✔ | ✔ | ✘ | ✘ |
| Cadastrar/excluir coordenadores | ✔ | ✔ | ✘ | ✘ |
| Cadastrar/excluir gerentes | ✔ | ✘ | ✘ | ✘ |
| Publicar comunicados | ✔ | ✔ | ✔ | ✘ |
| Receber aviso de novo agendamento | ✘ | ✔ | ✘ | ✘ |

- **Administrador do sistema** é uma conta só, definida nas variáveis `ADMIN_USER` / `ADMIN_PASSWORD` (não fica na planilha).
- **Senha padrão**: toda conta nova (ou redefinida) nasce com a senha de `SENHA_PADRAO`. No primeiro acesso o site obriga a criar uma senha própria (`/trocar-senha`). Depois disso a pessoa fica conectada neste navegador por 30 dias (cookie assinado e `httpOnly`; a senha nunca é guardada no navegador, só o usuário digitado no login).
- **Comunicados**: ícone de sino no cabeçalho. Quem tem permissão publica; todos recebem uma notificação e têm a caixa de entrada com “não lidos” e “já lidos” (o estado de leitura é de cada pessoa e fica na planilha, então vale em qualquer aparelho).
- **Aviso de agendamento (só gerente)**: quando qualquer pessoa cadastra ou reagenda uma visita, todo gerente recebe uma notificação no sino (com link para o dia). Os avisos ficam na aba `Avisos` e são apagados depois de 60 dias.
- **Aviso de situação pendente**: no dia seguinte, toda visita do corretor que continuar “Agendada” aparece no sino (“Atualize a situação”), com link direto para o dia.
- As regras valem no servidor (`/api/*`) **e** de novo dentro do Apps Script, então não dá para burlar pelo navegador. Conta apagada perde o acesso na hora.

### Configuração

1. **Apps Script**: cole o novo `apps-script/Code.gs`, preencha a constante `TOKEN` (obrigatória), rode `setup` (cria as abas `Usuarios`, `Comunicados`, `Avisos`, `Leituras`) e publique uma **nova versão** do App da Web.
   Contas “admin” criadas na versão anterior viram **gerente** automaticamente.
2. **Variáveis do site** (`.env.local` e Vercel) — veja `.env.example`: `APPS_SCRIPT_URL`, `APPS_SCRIPT_TOKEN`, `SESSION_SECRET`, `ADMIN_USER`, `ADMIN_PASSWORD`, `SENHA_PADRAO`.
3. Entre como administrador, abra **Equipe**, cadastre o(s) gerente(s); gerente e administrador cadastram coordenadores e corretores.
4. O dashboard completo está ativo. Para voltar à tela “EM CONSTRUÇÃO”, defina `DASHBOARD_EM_CONSTRUCAO=1`.

Detalhes: senhas ficam na aba `Usuarios` só como hash (scrypt); 5 senhas erradas bloqueiam o login por 1 minuto;
excluir um corretor remove o acesso dele, mas as visitas continuam na planilha.

## Notificações no celular do gerente (push)

Quando um corretor agenda ou reagenda uma visita, o gerente recebe uma notificação na tela do celular, mesmo com o site fechado.

**Configuração (uma vez)**
1. Gere as chaves: `npx web-push generate-vapid-keys`.
2. Coloque `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` e `VAPID_SUBJECT` (um `mailto:` seu) no `.env.local` **e** nas variáveis da Vercel. A chave privada é secreta. Faça um novo deploy.
3. No Apps Script, cole o novo `Code.gs`, rode `setup` uma vez (cria a aba **Push**) e publique uma nova versão.

**No iPhone do gerente (iOS 16.4 ou mais novo)**
1. Abrir o site no Safari → Compartilhar → **Adicionar à Tela de Início**.
2. Abrir pelo **novo ícone** e entrar com o login (o app da Tela de Início tem login separado do Safari).
3. Tocar no sino → **Ativar notificações** → Permitir. Use **Enviar teste** para conferir.

No Android basta abrir no Chrome e ativar pelo sino. Cada aparelho ativa o seu; quem agenda não recebe o próprio aviso.
Se o gerente desinstalar o ícone ou desligar as notificações do iPhone, o aparelho sai da aba Push sozinho no próximo envio.
