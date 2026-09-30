# Testes da primeira entrega — Pessoa 4

Preparado em 28/09/2026. Na inspeção local, o projeto continha somente README.md e metadados Git. Não havia implementação, tecnologia configurada ou testes executáveis. Nenhuma funcionalidade foi validada.

## Arquivos

- `casos-primeira-entrega.csv`: roteiro com dados, passos e resultados esperados. Abrir como UTF-8, separador ponto e vírgula.
- `exemplos-financeiros.md`: resultados de referência calculados independentemente do aplicativo.
- `decisoes-pendentes.md`: pontos que precisam ser definidos para automatizar sem inventar regras.
- `modelo-de-problema.md`: modelo para documentar defeitos reais.

## Como usar agora

Revisar os cenários com a equipe, resolver as decisões pendentes e combinar o contrato das funções/serviços. Não construir testes contra funções inventadas nem criar outro aplicativo só para testar.

Os casos classificados como Base vêm da proposta e dos ajustes de interface solicitados. Os casos Proposto detalham regras de implementação sugeridas no planejamento e precisam de alinhamento. Não tratar sugestões como requisitos já aprovados.

## Quando o código chegar

1. Atualizar o código e seguir o README de instalação do projeto.
2. Preparar ambiente de teste separado e contas fictícias. Nunca usar dados de produção.
3. Registrar versão/commit, plataforma e data de cada execução.
4. Executar os casos cujas dependências estiverem disponíveis. Registrar resultado observado e evidência; usar PASSOU, FALHOU ou BLOQUEADO. Não marcar sucesso só por existir uma tela.
5. Automatizar primeiro cálculos puros; depois persistência, autorização e concorrência; por último os fluxos completos da interface.
6. Abrir um registro por defeito, verificar a correção e repetir os casos afetados.

## Roteiro principal

Conta A cria Casa Aurora; conta B entra pelo código. A registra Supermercado de R$ 180,00: A recebe, B tem R$ 50,00 pendentes e C R$ 70,00. A tem zero pendente. O total pendente é R$ 120,00; a diferença de R$ 60,00 está coberta, sem atribuição de pagador. Registrar R$ 20,00 de B deve deixar B com R$ 30,00 e a pendência total com R$ 100,00, se pagamento parcial for aprovado. Fechar e reabrir o app deve preservar o resultado. Uma conta D de outra casa não pode consultar a despesa.

Para esse roteiro financeiro, C precisa ter sido cadastrada e vinculada à casa; duas contas bastam para testar sincronização, mas três participantes são necessários para esses valores.

## Prompt para a IA quando existir implementação

Leia o README, as instruções do repositório e os arquivos de testes desta pasta. Inspecione a tecnologia e a implementação real. Implemente os testes da primeira entrega usando a infraestrutura existente e os contratos reais. Não crie funções de produção fictícias, não duplique o cálculo do aplicativo para obter o resultado esperado e não trate mocks como prova de persistência ou autorização. Priorize os exemplos financeiros aprovados e o isolamento entre casas. Mantenha regras pendentes como bloqueadas. Execute os testes possíveis e relate comando, resultado, cobertura dos cenários e limitações. Não altere a regra de negócio apenas para fazer um teste passar. Preserve alterações dos colegas.

## Limite desta preparação

Este pacote prepara a execução; não demonstra que o aplicativo funciona. Tarefas, compras e notificações pertencem à segunda entrega e não são necessárias para concluir este roteiro.
