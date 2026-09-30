# Login e Firebase real — 29/09/2026

## Causa identificada

O `.env` usava `EXPO_PUBLIC_USE_EMULATORS=true`, e as quatro variáveis obrigatórias do Firebase real estavam vazias. O aplicativo estava conectado ao projeto de teste `demo-moradia`, não ao Firebase compartilhado pela equipe. Na imagem, a falha ocorria na leitura do perfil em `firestore/users:profile`, após a autenticação; não era evidência de senha inválida nem ausência de internet.

## Correção

O `.env` local agora usa `EXPO_PUBLIC_USE_EMULATORS=false` e a configuração Web fornecida pelo responsável, do projeto `moradia-e8d24`. Foram removidas a formatação Markdown e as barras finais da configuração recebida. O `.env` permanece ignorado pelo Git. O `.env.example` usa Firebase real por padrão, com campos vazios para cada integrante preencher com a mesma configuração. O Metro foi reiniciado com cache limpo. Nenhum usuário ou dado foi criado, removido ou migrado.

Os ícones locais também foram corrigidos: `SvgUri` tentava buscar arquivos `file://` no Android; agora `SvgXml` renderiza os mesmos SVGs diretamente. O botão Voltar tem texto visível, e login/cadastro possuem atalhos para alternar entre si, preservando o e-mail digitado.

## Verificação dos serviços

- Firebase Authentication: endpoint de configuração retornou HTTP 200 para a API key fornecida e os domínios do projeto correto.
- Firestore: leitura não autenticada de um documento de teste retornou HTTP 403, `PERMISSION_DENIED`. Isso confirma resposta do serviço, mas não comprova permissões para um usuário autenticado. Nenhum documento foi escrito.
- Callable `moradia` em `us-central1`: o endereço esperado retornou HTTP 404. A função precisa ser verificada/publicada no projeto real antes de casas, gastos e pagamentos funcionarem.
- Firebase CLI autenticado e acesso ao projeto confirmado. A consulta administrativa identificou `billingEnabled=false` e erro `SERVICE_DISABLED` para Cloud Functions. E-mail/senha está ativado, o banco `(default)` existe em São Paulo e as regras publicadas permitem leitura do perfil pelo usuário autenticado. Nenhuma alteração remota de regras, índices ou funções foi realizada.

## Adaptação gratuita concluída — 29/09/2026

O responsável escolheu adaptar o app ao plano Spark sem Cloud Functions e autorizou explicitamente a publicação das regras testadas. `firestoreCommands.ts` implementa as operações diretamente no Firestore; `api.ts` preserva a interface dos demais serviços. Não há callable no app nem configuração de publicação de Functions em `firebase.json`.

As novas regras foram compiladas e publicadas com sucesso somente no projeto `moradia-e8d24`. Faturamento não foi ativado. Antes da publicação, houve backup privado das regras anteriores e verificação das coleções da primeira entrega: nenhuma casa, vínculo, despesa, parcela ou pagamento existente precisou de migração. Nenhum usuário do Authentication nem documento de perfil foi criado, excluído ou recriado.

Foram aprovados 13 testes de fluxo e segurança do Firestore direto, incluindo pagamento concorrente, idempotência e recuperação de divisão interrompida. Veja [FIREBASE-SPARK.md](FIREBASE-SPARK.md).

O login com a conta existente precisa ser confirmado no celular após reabrir pelo novo QR Code. Contas dos emuladores não são contas do Firebase real. Não foi solicitada nem usada a senha do usuário para teste.

## Testes locais

42 testes unitários do aplicativo e 13 testes do Firestore direto aprovados; 17 testes da implementação anterior também aprovados, verificação de tipos e lint aprovados, Expo Doctor 21/21. Os testes usam mocks e não criam contas no Firebase real.
