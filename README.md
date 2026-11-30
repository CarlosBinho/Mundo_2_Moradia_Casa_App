# Moradia — aplicativo de moradia compartilhada

Aplicativo React Native (Expo SDK 58) para organizar a rotina e as finanças de uma casa compartilhada. Contempla a **Primeira Entrega** (autenticação, grupo da casa e controle financeiro) e a **Segunda Entrega** (tarefas domésticas com rodízio, lista de compras em tempo real, notificações/lembretes e estabilização).

**Versão atual: Expo SDK 58.** Use Expo Go compatível com SDK 58. Não instale o cliente antigo do SDK 52.

## Teste online

Versão web, sem instalar nada: **https://moradia-app.vercel.app**

Funciona no navegador do computador e do celular. No iPhone, abra no Safari e use Compartilhar › Adicionar à Tela de Início para usar como um app. Lembretes de tarefas e notificações só funcionam no app instalado (Expo Go ou versão de desenvolvimento).

- [Resumo e roteiro da Segunda Entrega](docs/SEGUNDA-ENTREGA.md)
- [O que foi implementado na Primeira Entrega](LEIA-ME-PRIMEIRA-ENTREGA.md)
- [Guia detalhado de execução](docs/PRIMEIRA-ENTREGA.md)
- [Contratos compartilhados e modelo de dados](docs/CONTRATOS.md)
- [Relatório da correção para SDK 57](docs/CORRECAO-EXPO-SDK57.md)

## O que funciona no aplicativo

### 1. Autenticação, Perfil e Casa
- Cadastro, login, logout, recuperação de senha e sessão persistente.
- Edição de nome de exibição, telefone de contato e exclusão da própria conta (com reautenticação quando exigido e bloqueio caso haja pendências financeiras).
- Criar casa, entrar por código de convite normalizado, editar nome da casa, consultar moradores, copiar código de convite e abrir conversa direta no WhatsApp dos moradores com telefone válido.
- Sair da casa (bloqueado se houver pendências financeiras) e exclusão unânime da casa (exige concordância de todos os moradores com contas ativas).
- Modo de aparência **Claro**, **Escuro** ou **Sistema** persistido no dispositivo.
- Atualização manual arrastando para baixo (*pull-to-refresh*) em todas as telas principais.

### 2. Módulo Financeiro (Despesas, Divisões e Pagamentos)
- Registrar despesas com título livre, data e divisão igual (com distribuição determinística de centavos restantes) ou personalizada.
- Escolher um morador recebedor ou registrar pagamento direto fora da casa.
- Consultar detalhes, editar e excluir logicamente despesas como autor.
- Registrar pagamentos parciais ou integrais com proteção contra duplicidade e consultar o saldo restante a pagar e a receber.
- Consultar histórico de despesas de meses anteriores e pendências acumuladas de todos os meses.
- O aplicativo registra pagamentos feitos fora dele; não transfere dinheiro. Após um pagamento registrado, somente título e data da despesa podem ser alterados. Valores monetários são armazenados como centavos inteiros.

### 3. Tarefas Domésticas e Rodízio
- Criar, editar e desativar tarefas domésticas preservando o histórico de ocorrências passadas.
- Periodicidades **Diária**, **Semanal**, **Quinzenal**, **Mensal** e **Personalizada** (a cada $N$ dias).
- Seleção de participantes e ordenação da fila do rodízio (`↑` / `↓`), removendo automaticamente da escala (e reatribuindo ocorrências pendentes) moradores que saírem da casa.
- Marcação de conclusão pelo responsável da vez, gerando automaticamente a próxima ocorrência para o próximo morador da fila.
- Detecção de ocorrências atrasadas, visualização de **Detalhes da Ocorrência** e **Histórico Mensal** (`‹ Mês Ano ›`) diferenciando concluídas, pendentes e atrasadas.

### 4. Lista de Compras Compartilhada em Tempo Real
- Adição e edição de itens (nome, quantidade e observação opcional) com prevenção de duplicidade por `requestId` e controle de versão (`expectedVersion`).
- Sincronização em tempo real via Firestore (`onSnapshot`) entre os moradores da casa.
- Transição atômica e com controle de versão entre **A comprar** (`pending`), **No carrinho** (`in_cart`) e **Comprados** (`bought`).
- **Histórico de compras por mês** baseado na data da compra (`boughtAt`), preservando o registro de compras anteriores mesmo quando o item volta para a lista ativa.
- **Integração com Despesas:** atalho direto para finalizar o carrinho ou selecionar itens comprados e abrir o formulário de nova despesa já pré-preenchido.

### 5. Notificações e Lembretes de Tarefas
- Registro e atualização do token do dispositivo (`device_tokens`) com validação de formato e desvínculo automático no `logout` / exclusão de conta.
- Preferência de lembretes ativável/desativável pelo usuário na tela de Tarefas, tratando permissão negada pelo sistema sem bloquear o uso do aplicativo.
- Agendamento e reavaliação de lembretes sem duplicidade apenas para o responsável da ocorrência pendente, abrindo os detalhes da ocorrência ao tocar na notificação.
- **Lembretes entre moradores:** qualquer morador pode lembrar outro de uma conta, tarefa ou compra, com ou sem o próprio nome (um por pessoa, item e dia). Veja [Lembretes e notificações](docs/LEMBRETES-E-NOTIFICACOES.md).

### 6. Regras de segurança (sem Cloud Functions)
- Excluir a casa exige o voto de todos os moradores, conferido pelas regras com o contador `memberCount` da casa (entrar soma 1, sair tira 1). Cada pessoa só coloca ou tira o próprio voto.
- Casas criadas antes do contador continuam com a regra anterior até alguém preencher `memberCount` (o número de vínculos em `memberships`) pelo Console do Firestore.
- Tarefas, ocorrências e itens de compra não mudam de casa nem de autor. Só o responsável conclui a tarefa, e a conclusão gera a próxima ocorrência numa transação só.
- Ao excluir a conta, a pessoa sai da casa e do rodízio antes. Contas excluídas antigas não entram em despesas novas.

## Tecnologias

| Componente | Versão / uso |
|---|---|
| Expo | SDK 58 — pacote ~58.0.0 |
| React / React DOM | 19.3.0 |
| React Native | 0.88.1 |
| TypeScript | 6.0.3, modo estrito |
| Firebase | 12.19.0 — Auth e Firestore no cliente |
| Notificações | `expo-notifications` + controle em `device_tokens` |
| Segurança | Regras do Firestore (`firestore.rules`) e transações; plano Spark, sem Functions |
| Navegação | React Navigation 7 |
| Testes | Jest 30, jest-expo 58 e Testing Library 13 |

O lockfile fixa a instalação verificada. Use `npm ci`; não use `--force` ou `--legacy-peer-deps` para contornar conflitos.

## Firebase compartilhado — configuração da equipe

O app usa **Firebase real** por padrão (`EXPO_PUBLIC_USE_EMULATORS=false`). Todos os integrantes devem preencher seu `.env` com a mesma configuração Web do projeto existente. O `.env` continua ignorado pelo Git.

No Console do Firebase: engrenagem → Configurações do projeto → Seus apps → app Web → Configuração do SDK → Config. Copie `apiKey`, `authDomain`, `projectId` e `appId` para as variáveis correspondentes do `.env.example`. Não use valores de exemplo nem chaves de administrador.

Cada integrante precisa de Node 22 e deve executar `npm ci`, copiar `.env.example` para `.env`, preencher os quatro valores e iniciar `npx expo start -c --go`. Abra o QR Code no Expo Go SDK 58. Para navegador, use `npm run web`. **Não é necessário Java, iniciar emuladores ou informar IP do Firebase.**

As regras testadas estão em `firestore.rules`. Antes de usar, confira Authentication com E-mail/senha ativo, banco Firestore `(default)` e as regras atuais do repositório publicadas no projeto da equipe. Casas, gastos, divisão, pagamentos, tarefas, compras e tokens de dispositivos usam o Firestore diretamente, sem Cloud Functions e sem ativar Blaze.

## Testes e estado da verificação

```sh
npx expo-doctor
npm run typecheck
npm run lint
npm test -- --runInBand
npm run test:backend
npm run test:integration
```

`test:integration` usa Firestore isolado na porta 8085 e identidades simuladas no projeto `demo-moradia-spark-check`, sem criar contas no Firebase real. Java 21 é necessário somente para esse teste (o que vem com o Android Studio serve: aponte `JAVA_HOME` para a pasta `jbr` dele). A execução normal do app não requer Java.

Estado atual da validação automatizada:
- **TypeScript (`tsc --noEmit`) e ESLint (`npm run lint`) aprovados sem erros.**
- **14 suítes e 106 testes unitários do aplicativo aprovados** (cobrindo entrada/navegação, autenticação/exclusão de conta, cálculos financeiros, tarefas/rodízio/histórico mensal, compras/edição/histórico/idempotência, lembretes entre moradores, notificações e configuração de host).
- **18 testes de integração das regras aprovados** (`npm run test:integration`), incluindo saída da casa com despesas, votação unânime para excluir a casa e as regras de tarefas e compras.

## Firebase local e publicação

O modo local cria registros nos emuladores; eles podem desaparecer quando os serviços forem encerrados. Não há envio de e-mail real na recuperação de senha local: o link aparece no terminal do emulador.

O aplicativo está adaptado ao projeto real `moradia-e8d24` no plano gratuito Spark. Não usa Cloud Functions. O responsável publica as regras com `npx firebase deploy --project moradia-e8d24 --only firestore:rules` (ou colando o conteúdo de `firestore.rules` diretamente na aba Regras do Console do Firestore). Consulte [a adaptação para Spark](docs/FIREBASE-SPARK.md).

## Estrutura

```text
App.tsx                  Entrada do aplicativo e provedor de tema/autenticação
src/screens/             Telas (Entry, Home, Finance, Tasks, Shopping, Session)
src/services/            Serviços de autenticação, casa, finanças, tarefas, compras e notificações
src/contexts/            Contextos de autenticação, casa, despesas, tarefas e tema
src/config/              Firebase e persistência da sessão
src/ui/                  Componentes visuais compartilhados e paleta de temas (claro/escuro)
src/types/ e src/utils/  Tipos, valores, datas, divisões e testes unitários
functions/               Implementação anterior, preservada como referência (não utilizada)
integration/             Testes com serviços Firebase locais
docs/                    Guias, contratos e roteiros de revisão
firestore.rules          Regras de segurança do Firestore
firebase.json            Configuração dos serviços e emuladores
```

## Equipe

| Responsável | Área |
|---|---|
| Emanuel Henrique (Pessoa 1) | Estrutura, Grupo da Casa, Tarefas e Rodízio |
| Luiz Eduardo (Pessoa 2) | Interface mobile e integração visual |
| Maria Luiza (Pessoa 3) | Autenticação, financeiro, compras e notificações |
| Carlos Jonathan (Pessoa 4) | Testes, revisão e validação |

## Referências

- [Protótipo Figma](https://www.figma.com/design/5Ny1pUWbwpPkQQkO9S4OgT/Mundo-2)
- [Expo](https://docs.expo.dev)
- [Firebase](https://firebase.google.com/docs)
- [React Navigation](https://reactnavigation.org)
