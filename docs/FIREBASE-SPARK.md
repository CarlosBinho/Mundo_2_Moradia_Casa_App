# Firebase gratuito compartilhado — plano Spark

O aplicativo usa Firebase Authentication e Firestore diretamente no projeto `moradia-e8d24`. Não depende de Cloud Functions, Blaze, servidor local nem IP do computador para acessar os dados.

## Cada integrante

1. Instalar Node 22 LTS e executar `npm ci` na pasta do app.
2. Copiar `.env.example` para `.env` e preencher API_KEY, AUTH_DOMAIN, PROJECT_ID e APP_ID com a configuração Web do mesmo projeto Firebase. Manter `EXPO_PUBLIC_USE_EMULATORS=false`.
3. Executar `npx expo start -c --go` e abrir o novo QR Code no Expo Go SDK 57. Para navegador, `npm run web`.

O `.env` é ignorado pelo Git. Não precisa instalar dependências de `functions`, Java, nem iniciar emuladores para usar o app. Authentication deve ter E-mail/senha ativado. Use contas do Firebase real; contas de antigos emuladores não são migradas automaticamente.

## Segurança e dados

Os serviços mantêm a interface existente. `src/services/api.ts` encaminha as operações para `firestoreCommands.ts`, não para uma callable. Regras do servidor protegem perfil próprio, casa, vínculo único, divisão, contador pago e histórico imutável de pagamentos. Edição e exclusão continuam restritas ao autor; depois de pagamentos, apenas título e data podem mudar. Pagador ou recebedor pode registrar pagamentos, e saldo insuficiente é rejeitado inclusive em concorrência.

Não há limite artificial de participantes. Para permitir às regras verificar somas sem confiar no cliente, a divisão é preparada em um rascunho e validada por transações de cada participante. Somente a divisão concluída aparece na lista. Um salvamento interrompido é retomado automaticamente quando seu autor recarrega os gastos. O rascunho guarda a operação pendente no Firestore. Pagamentos e outras edições são bloqueados durante a preparação. As parcelas removidas ficam inativas, preservando os registros.

Novas despesas possuem `allocationTotalCents`, `splitCount`, `editing`, `editRequestId`, `editHash`, `editOperation`, `editPayload` e `lastSplitId`; pagamentos atualizam `lastPaymentId` e `paidCents`. IDs determinísticos e recibos de operação evitam duplicidade. Datas públicas continuam convertidas para o formato esperado pelas telas. Despesas antigas sem contador precisam de revisão administrativa, nunca de exclusão para contornar erro.

Foi verificado antes da publicação: o projeto real não possuía casas, vínculos, despesas, parcelas ou pagamentos. As regras anteriores foram preservadas em backup privado fora do repositório. Contas do Authentication e documentos de perfil não foram apagados ou recriados. O código anterior em `functions/` fica como referência e não é publicado pela configuração atual.

## Testes

`npm run typecheck`, `npm run lint`, `npm test -- --runInBand` e `npx expo-doctor`.

Para regras e transações: `npm run test:integration`. Esse teste exige Java 21 e usa só Firestore isolado na porta 8085, com identidades simuladas e dados fictícios. Não acessa contas do projeto real. Cobre convite, vínculo único, perfis, divisão desigual, histórico mensal, pagamento parcial, concorrência, duplicidade, edição, exclusão, acesso indevido e retomada de operação interrompida.

## Publicação das regras

As regras testadas foram publicadas com autorização explícita em 29/09/2026. Para futuras alterações, somente o responsável autenticado no Firebase CLI precisa executar `npx firebase deploy --project moradia-e8d24 --only firestore:rules`. Não publicar regras antigas do guia inicial; usar `firestore.rules` do repositório atualizado. Não há publicação de Functions nem alteração de faturamento.
