# Decisões antes da automação

Não há implementação a testar ainda. Esta lista não autoriza a Pessoa 4 a decidir sozinha as regras do produto.

| Ponto | O que precisa ser definido | Impacto |
|---|---|---|
| Tecnologia | React Native ou Flutter; backend, banco e autenticação | Ferramentas, execução e ambiente de testes |
| Contratos | Operações, entradas, retornos e códigos de erro reais | Evitar testes contra APIs inventadas |
| Participação | Uma casa por usuário ou várias | Casos de entrada, sessão e autorização |
| Alteração de despesas | Apenas autor ou outros moradores também | Testes de permissões |
| Pagamentos | Quem pode registrar, se aceita parcial, se há confirmação do recebedor | Evitar marcar uma dívida paga sem regra acordada |
| Despesas com pagamento | Bloquear mudança de divisão/destinatário ou oferecer estorno | Integridade e histórico |
| Exclusão | Comportamento quando já existem pagamentos; exclusão lógica ou física | Totais e rastreabilidade |
| Arredondamento | Ordem estável que recebe os centavos restantes | Resultado determinístico da divisão igual |
| Competência | Usar mês da data da despesa; definir resumo mensal versus pendências gerais | Testes de limites de mês e dívidas antigas |
| Contas de teste | Ambiente isolado, criação e limpeza dos dados fictícios | Segurança e repetibilidade |

## Ajustes já pedidos para a interface

Título livre em vez de categoria fixa; detalhes em página própria; editar e excluir; sem anexo de comprovante; divisão desigual e zero pendente; opção de ninguém receber; consulta por mês; contato de WhatsApp sem mensagem sugerida.

## Sugestões do plano anterior, ainda não decisões da equipe

Uma casa por usuário, edição apenas pelo autor, registro de pagamento por pagador ou recebedor, exclusão lógica e bloqueio da divisão após pagamento foram sugestões de implementação. Confirmá-las antes de transformar em testes obrigatórios.
