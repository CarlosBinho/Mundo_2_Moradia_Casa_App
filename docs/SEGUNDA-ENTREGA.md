# Segunda Entrega — Conclusão do MVP do Moradia

Este documento detalha as implementações das **Sprints 5 a 8**, finalizando o escopo completo do MVP planejado para o aplicativo Moradia.

---

## 📌 O que foi implementado

### 1. Módulo de Tarefas Domésticas e Rodízio (Sprint 5)
* **Regras de Negócio e Serviços (`src/services/taskService.ts`)**:
  * Separação clara entre a definição da tarefa e suas ocorrências agendadas.
  * Rodízio circular dinâmico e previsível para qualquer quantidade de moradores (2, 3, 4+).
  * Frequência diária (+1 dia) e semanal (+7 dias).
  * Conclusão idempotente da ocorrência (somente o responsável atribuído pode concluir a sua ocorrência).
  * Geração automática da próxima ocorrência avançando o índice do rodízio, retornando ao primeiro morador após o último.
  * Detecção e marcação de ocorrências atrasadas (`overdue`).
  * Desativação de tarefas preservando histórico completo no banco.
* **Interface do Usuário (`src/screens/Tasks.tsx`)**:
  * Abas: **Pendentes**, **Minhas tarefas** e **Todas as cadastradas**.
  * Card com status (No prazo vs Atrasada), responsável atual e indicação de quem é o próximo da fila.
  * Botão de marcação com 1 toque para o responsável.
  * Formulário de criação de nova tarefa com seleção e ordem dos participantes.

### 2. Módulo de Compras Compartilhadas (Sprint 6)
* **Regras de Negócio e Serviços (`src/services/shoppingService.ts`)**:
  * Estados do item: `pending` (a comprar), `in_cart` (no carrinho) e `bought` (comprado).
  * Transições atômicas de status no Firestore.
  * Registro de quem adicionou (`addedBy`), data e quem realizou a última alteração (`lastChangedBy`).
  * Atualizações e sincronização em tempo real via `onSnapshot` (`subscribeHouseShoppingItems`).
  * Exclusão e recoloque de item na lista (comprar novamente).
* **Interface do Usuário (`src/screens/Shopping.tsx`)**:
  * Abas de navegação: **A comprar**, **No carrinho** e **Comprados**.
  * Formulário rápido para adicionar itens com nome, quantidade e observações.
  * Botões diretos para mover itens entre a lista, o carrinho e a conclusão da compra.

### 3. Tela Inicial Unificada e Integração WhatsApp (Sprints 7 e 8)
* **Dashboard Unificado (`src/screens/Home.tsx`)**:
  * Remove o aviso temporário da 1ª entrega.
  * Integra os 3 pilares: **Finanças da Casa**, **Próxima Tarefa do Morador** e **Lista de Compras**.
  * Navegação direta com atalhos para cada módulo.
* **Ação WhatsApp Segura e Conforme Diretrizes**:
  * Acessível na tela de Moradores (`HouseScreen`).
  * Abre o aplicativo do WhatsApp (`https://wa.me/...`) do morador selecionado.
  * Respeita rigorosamente as regras do projeto:
    * Oculta o atalho se o morador não tiver telefone válido informado.
    * Sem mensagens pré-fabricadas ou artificiais.
    * Sem números fictícios.

### 4. Regras de Segurança do Firestore (`firestore.rules`)
* Coleções `tasks`, `task_occurrences` e `shopping_items` abertas com proteção rigorosa baseada em vínculo com a casa (`member(houseId)`).
* Operações 100% compatíveis com o plano **Firebase Spark** (cliente direto, sem Cloud Functions e sem custos).

---

## 🧪 Roteiro de Testes para a Equipe

Execute os testes unitários adicionados:
```bash
npm test -- --runInBand src/utils/__tests__/tasks.test.ts
npm test -- --runInBand src/utils/__tests__/shopping.test.ts
```

### Validação Visual com Duas Contas:
1. **Tarefas**:
   * Crie uma tarefa semanal com duas contas como participantes.
   * Verifique que a primeira conta é a responsável da vez.
   * Conclua a tarefa e observe que a segunda conta se torna a nova responsável da próxima ocorrência.
2. **Compras**:
   * Na Conta A, adicione um item à lista de compras.
   * Na Conta B, abra a lista e veja o item em tempo real.
   * Mova para o carrinho e confirme a compra.
3. **WhatsApp**:
   * Na tela da Casa, cadastre um telefone com DDD.
   * Na outra conta, abra os moradores e teste o botão do WhatsApp abrindo o contato.
