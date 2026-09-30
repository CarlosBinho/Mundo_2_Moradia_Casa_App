# Verificação da primeira entrega

Implementação: autenticação, casa e moradores, despesas, divisão personalizada, pagamento direto ou para morador, pagamentos parciais, edição, exclusão lógica e histórico mensal. Tarefas, compras e notificações permanecem para a segunda entrega.

## Evidências executadas

- TypeScript sem erros. Exportação de bundles web, Android e iOS concluída. A exportação não equivale à instalação de um aplicativo nativo em aparelho.
- ESLint aprovado sem erros.
- No navegador, com conta fictícia: cadastro, criação de casa, despesa de agosto consultada em setembro, recebedor vazio, pagamento parcial de R$ 20 sobre R$ 60 pendentes (saldo R$ 40), edição de título mantendo pagamentos e bloqueio da edição da divisão após pagamento.

- 17 testes das regras de valores, datas, participantes e pagamentos no servidor: aprovados.
- 25 testes de utilitários e interface de entrada: aprovados.
- 21 testes de integração com Firebase Auth, Firestore e Functions emulados: aprovados. Incluem restrições entre casas, permissões, duplicidade, concorrência, pagamentos parciais, edição, exclusão, histórico e tentativa de gravação direta proibida.

As mensagens de PERMISSION_DENIED nos testes de acesso proibido são esperadas. Nenhum teste usou o Firebase de produção.

## Limites

Testes em celular físico e publicação no Firebase real ainda não foram realizados. Os roteiros manuais anteriores continuam úteis, mas não representam aprovação de casos que não foram observados. Node local 24; runtime do servidor e integração contínua configurados para Node 22. Para executar, consultar `../PRIMEIRA-ENTREGA.md`.

Nenhum push, deploy ou ativação de faturamento foi realizado. Dados e credenciais reais não fazem parte desta implementação.
