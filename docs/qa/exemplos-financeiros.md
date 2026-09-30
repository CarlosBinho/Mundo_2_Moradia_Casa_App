# Exemplos financeiros — referência de teste

Todos os valores internos são centavos inteiros. Os exemplos não foram executados contra o aplicativo. Pagamentos parciais e regras de arredondamento precisam do alinhamento descrito em `decisoes-pendentes.md`.

| ID | Entrada | Resultado esperado |
|---|---|---|
| F01 | Total 18000; A recebe; pendências A=0, B=5000, C=7000 | Total da despesa 18000; pendente 12000; a receber de A 12000; diferença coberta 6000, sem afirmar quem a pagou |
| F02 | F01; pagamento de B=2000 | B pendente 3000; C pendente 7000; pendente total 10000; A a receber 10000; pagamento registrado 2000; total da despesa permanece 18000 |
| F03 | F02; segundo pagamento de B=3000 | B pendente 0; C pendente 7000; pagamentos de B acumulados 5000; total pendente 7000 |
| F04 | F03; tentar pagamento adicional de B=1 | Rejeitar; B permanece 0; nenhum pagamento adicional salvo |
| F05 | Total 10000; divisão igual entre A, B e C, nessa ordem; A recebe | Sugestão de parcelas 3334,3333,3333; pendências 0,3333,3333; coberto 3334; pendente 6666. A ordem de distribuição do centavo deve ser documentada |
| F06 | Total 10000; sem destinatário; divisão igual entre A, B e C | Pendências 3334,3333,3333; total 10000; nenhum morador tem crédito a receber |
| F07 | F06; A registra pagamento externo de 3334 | A pendente 0; B e C pendentes 3333 cada; total pendente 6666; nenhum crédito interno |
| F08 | Total 12000; B recebe; pendências A=4000, B=0, C=4000 | Pendente 8000; B a receber 8000; diferença coberta 4000 |
| F09 | F01 e F08 coexistem | Total da casa 30000; pendente 20000; A a pagar 4000 e a receber 12000; B a pagar 5000 e a receber 8000; C a pagar 11000. Não compensar os débitos entre despesas |
| F10 | Total 10000; pendências somam 10001 | Rejeitar; não persistir despesa nem divisão parcial |
| F11 | Total 10000; um valor pendente -1 | Rejeitar |
| F12 | Total zero ou negativo | Rejeitar |
| F13 | Total 10000; todas as pendências zero | Total 10000; pendente 0; não criar pagamentos fictícios nem afirmar quem quitou |
| F14 | Duas despesas: setembro=18000; agosto=12000 | Filtro setembro mostra 18000; agosto mostra 12000; filtro de mês não muda os registros |
| F15 | F01 sem pagamentos; editar B para 4000 e C para 6000 | Total continua 18000; pendente 10000; diferença coberta 8000 |
| F16 | Excluir F01 entre as despesas de F09 | Total ativo da casa 12000; pendente 8000; apenas F08 compõe os resumos |

## Invariantes a verificar

- Pendência atual = pendência inicial menos pagamentos válidos registrados para o participante.
- Pagamentos não mudam o total original da despesa.
- Nenhuma pendência ou crédito interno pode ficar negativo.
- Pagamento direto não cria destinatário interno.
- Não converter valores monetários por operações imprecisas de ponto flutuante.
- Repetir a mesma confirmação não deve criar dois pagamentos.
- A diferença coberta no cadastro não é evidência de um pagamento registrado pelo sistema.

## Concorrência proposta

Com pendência de 6000, duas solicitações simultâneas de pagamento de 4000 não podem ambas ser aceitas integralmente. Com a regra de rejeitar valor superior ao restante, apenas uma deve ser aceita: pagamento acumulado 4000 e pendência 2000. A leitura e a gravação precisam ser protegidas por transação ou mecanismo equivalente.
