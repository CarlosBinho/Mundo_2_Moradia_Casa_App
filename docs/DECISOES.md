# Decisão atual — 29/09/2026

A equipe escolheu manter o plano Firebase Spark gratuito. O app usa Auth e Firestore direto, com regras e transações no lugar de Cloud Functions. O código anterior foi preservado. Consulte [FIREBASE-SPARK.md](FIREBASE-SPARK.md).

# Registro de Decisões — Moradia

## Decisões Tomadas

| Data | Decisão | Justificativa | Responsável |
|---|---|---|---|
| 2026-09-27 | React Native (Expo) como framework | Proposta permite RN ou Flutter. Expo simplifica o setup | Equipe |
| 2026-09-27 | Firebase como backend | Auth + Firestore + FCM em um único ecossistema | Equipe |
| 2026-09-27 | TypeScript com modo strict | Redução de erros em tempo de compilação | Equipe |
| 2026-09-27 | Uma casa por usuário no MVP | Simplifica navegação e regras de acesso | Equipe |
| 2026-09-27 | Exclusão lógica de despesas | Preserva consistência de pagamentos existentes | Equipe |
| 2026-09-27 | Proibir edição de divisão após pagamento | Evita alterar dívida já paga sem estorno | Equipe |
| 2026-09-27 | Código de convite 6 caracteres alfanuméricos | Equilíbrio entre usabilidade e unicidade | Emanuel Henrique |
| 2026-09-27 | Caracteres sem ambiguidade no código | Remove 0/O, 1/I/L para facilitar digitação | Emanuel Henrique |
| 2026-09-27 | Rodízio cíclico com índice | Simples, previsível e testável | Emanuel Henrique |

## Decisões Pendentes

Complemento implementado para a primeira entrega: operações sensíveis validadas no servidor Firebase Functions, identificador de tentativa para evitar duplicidade, trava transacional de casa por usuário, contador de pagamentos e data civil sem alteração por fuso. Nenhum serviço remoto foi publicado. O uso de Functions no Firebase real exige decisão da equipe sobre faturamento; os emuladores locais funcionam sem essa ativação.

| Assunto | Opções | Status |
|---|---|---|
| Fuso horário da casa | Fixo (America/Sao_Paulo) vs configurável | Aguardando equipe |
| Limite de moradores por casa | Sem limite vs máximo definido | Aguardando equipe |
| Preferência de notificação padrão | Ativada vs desativada por padrão | Aguardando Pessoa 3 |
| Horário do lembrete de tarefa | Fixo vs configurável | Aguardando equipe |
