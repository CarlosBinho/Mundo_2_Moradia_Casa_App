# Segunda Entrega — Conclusão do MVP do Moradia

Este documento detalha as implementações das **Sprints 5 a 8**, finalizando o escopo completo do MVP planejado para o aplicativo Moradia.

---

## 📌 O que foi implementado

### 1. Módulo de Tarefas Domésticas e Rodízio (Sprint 5 — Atividades E2.1 e E2.2)
* **Regras de Negócio e Serviços (`src/services/taskService.ts`)**:
  * Separação clara entre a definição da tarefa e suas ocorrências agendadas.
  * Rodízio circular dinâmico e previsível para qualquer quantidade de moradores (2, 3, 4+).
  * Frequências **diária** (+1 dia), **semanal** (+7 dias), **quinzenal** (+15 dias), **mensal** (+30 dias) e **personalizada** ($N$ dias).
  * Conclusão idempotente da ocorrência (somente o responsável atribuído pode concluir a sua ocorrência).
  * Geração automática da próxima ocorrência avançando o índice do rodízio, retornando ao primeiro morador após o último.
  * Detecção e marcação de ocorrências atrasadas (`overdue`).
  * Edição e desativação de tarefas preservando o histórico completo de ocorrências anteriores no banco.
  * Consulta de histórico mensal (`getHouseOccurrencesByMonth`) e detalhes de ocorrência (`getOccurrenceById`).
* **Interface do Usuário (`src/screens/Tasks.tsx`)**:
  * Abas: **Pendentes**, **Minhas**, **Histórico** (com seletor mensal `‹ Mês Ano ›`) e **Cadastradas**.
  * Card com estado explícito (**Concluída**, **Pendente** ou **Atrasada**), responsável atual e indicação de quem é o próximo da fila.
  * Visualização expandida de **Detalhes da Ocorrência** (instruções, data de criação, quem concluiu e data/hora da conclusão).
  * Formulário de criação e edição de tarefa com seleção e ordenação da fila dos participantes (`↑` / `↓`).

### 2. Módulo de Compras Compartilhadas em Tempo Real (Sprint 6 — Atividades E2.3 e E2.4)
* **Regras de Negócio e Serviços (`src/services/shoppingService.ts`)**:
  * Estados do item: `pending` (a comprar), `in_cart` (no carrinho) e `bought` (comprado).
  * Transições atômicas de status no Firestore (`runTransaction`) com controle de versão (`version`) e idempotência por `requestId`.
  * Registro de quem adicionou (`addedBy`), data/hora e quem realizou a última alteração (`lastChangedBy`).
  * Atualizações e sincronização em tempo real via `onSnapshot` (`subscribeHouseShoppingItems`).
  * Consulta de histórico por mês pela data da compra (`filterShoppingHistoryByMonth` / `getShoppingHistoryByMonth`).
  * Preservação de compras anteriores (`purchaseHistory`, `lastBoughtAt`, `lastBoughtBy`) quando um item comprado volta para `pending`.
* **Interface do Usuário (`src/screens/Shopping.tsx`)**:
  * Abas de navegação: **A comprar**, **No carrinho** e **Comprados** (com seletor de mês `‹ Mês Ano ›`).
  * Integração direta com o módulo financeiro para transformar itens comprados ou do carrinho em uma nova despesa da casa.

### 3. Notificações e Lembretes de Tarefas (Sprint 6 — Atividades E2.2 e E2.5)
* **Serviço (`src/services/notificationService.ts`)**:
  * Registro e validação de tokens em `device_tokens/{userId}_{platform}`.
  * Controle de preferência de notificações por usuário (`getNotificationPreference` / `setNotificationPreference`).
  * Agendamento e reavaliação sem duplicidade apenas para o responsável da ocorrência pendente (`syncTaskReminders`), cancelando agendamentos ao concluir ou desativar.
  * Abertura direta da ocorrência ao tocar no lembrete (`NotificationNavigationBridge` em `src/navigation/RootNavigator.tsx`).
  * Desvínculo do dispositivo e limpeza de lembretes no `logout` / exclusão de conta (`unlinkDeviceOnLogout`).

### 4. Tela Inicial Unificada, Melhorias de Casa e Integração WhatsApp (Sprints 7 e 8)
* **Dashboard Unificado (`src/screens/Home.tsx`)**:
  * Integra os 3 pilares: **Finanças da Casa**, **Próxima Tarefa do Morador** e **Lista de Compras**, com *pull-to-refresh* em todas as telas.
  * Modo de aparência **Claro**, **Escuro** e **Sistema** (`src/contexts/ThemeContext.tsx`).
  * Edição de nome do morador e nome da casa, saída da casa e exclusão unânime da casa (com bloqueio caso o morador possua pendências financeiras).
* **Ação WhatsApp Segura e Conforme Diretrizes**:
  * Abre o aplicativo do WhatsApp (`https://wa.me/...`) do morador selecionado sem mensagens pré-fabricadas e oculta o botão quando não há telefone válido.

---

## 🧪 Roteiro de Testes para a Equipe

Execute a suíte completa de testes unitários:
```bash
npm test -- --runInBand
```
