# Primeira entrega — execução atual

Siga [FIREBASE-SPARK.md](FIREBASE-SPARK.md) e o README para executar a versão atual no Firebase real gratuito. O trecho abaixo é histórico da implementação anterior com funções locais e não deve ser usado como instrução de execução ou publicação.

# Primeira entrega — executar, testar e revisar

## Implementado

Expo/React Native com TypeScript, autenticação por e-mail/senha, recuperação de senha, sessão persistente nativa, criação/entrada na casa, convite, moradores, despesas com título livre, divisão desigual, sugestão igual, pagamento direto, revisão, edição, exclusão lógica, pagamentos parciais, histórico mensal e resumo geral de pendências de todos os meses.

O modo local usa Firebase Auth, Firestore e Functions emulados. Não é um modo com respostas fictícias na interface: as contas e registros são criados nos emuladores. Esses dados são descartáveis.

Tarefas, compras e push são da segunda entrega. O código pré-existente de tarefas foi preservado, mas não está conectado à navegação e suas coleções estão fechadas por segurança até a implementação completa dessa etapa.

## Ambiente

Usar Node 22 LTS, npm e Java 21. O projeto foi migrado para Expo SDK 57; um Expo Go incompatível com esse SDK não executará o app. Use um cliente compatível ou uma development build. O pacote web permite testar a interface no navegador, mas não substitui a verificação em celular.

Na raiz:

```sh
npm ci
npm --prefix functions ci
```

Copiar `.env.example` para `.env`. Para teste local, definir `EXPO_PUBLIC_USE_EMULATORS=true`. O projeto emulado é obrigatoriamente `demo-moradia`.

Em um terminal:

```sh
npm run emulators
```

Em outro:

```sh
npm start
```

Ou `npm run web`. O padrão agora é `EXPO_PUBLIC_EMULATOR_HOST=auto`: no Expo Go identifica o endereço do PC do Metro; no navegador do PC usa loopback. Metro e emuladores devem estar no mesmo PC e na mesma rede do celular. Com túnel ou emuladores em outro PC, informar explicitamente o IPv4 desse PC. Em emulador Android, normalmente `10.0.2.2` permite acessar o PC. Reiniciar o Expo ao mudar variáveis.

Os emuladores escutam na rede local para permitir teste em celular. Execute somente em rede confiável e encerre-os ao terminar. Não publique suas portas na internet. As portas utilizadas são 9099, 8080 e 5001.

Se o computador tiver Java 8 como padrão, configure JAVA_HOME para o Java 21 e coloque sua pasta bin no início do PATH desse terminal. No Windows, Android Studio pode fornecer um Java compatível em sua pasta jbr.

Se a descoberta das funções exceder o prazo no Windows, definir `FUNCTIONS_DISCOVERY_TIMEOUT=60` no terminal antes de iniciar os emuladores.

## Testes

```sh
npm run typecheck
npm run lint
npm test -- --runInBand
npm run test:backend
npm run test:integration
```

`test:integration` inicia e encerra os emuladores, cria contas fictícias e testa os serviços com autenticação e regras de acesso. Não execute em paralelo com emuladores que já ocupem as mesmas portas. Ele não usa o projeto Firebase real.

`docs/qa` mantém os roteiros manuais. O relatório desta implementação registra exatamente quais verificações foram executadas. Casos não observados continuam sem aprovação manual.

## Firebase real: configuração separada

Esta alteração não cria projeto, não ativa faturamento, não publica regras/funções e não faz push no GitHub.

O guia antigo recebido não deve ser usado para copiar regras: nele, divisões e pagamentos aceitavam acesso de qualquer usuário autenticado. Use os arquivos atuais deste repositório.

As gravações financeiras e vínculos agora passam pela callable `moradia`, região `us-central1`. Isso impede forjar membership, pagamentos e somas por chamadas diretas ao Firestore. O Admin SDK do servidor valida o UID autenticado, permissões, integrantes e valores em cada operação.

Para uso remoto: configurar Auth E-mail/senha, Firestore, variáveis públicas do app e publicar Functions, regras e índices no projeto correto. Cloud Functions em produção exige plano compatível com faturamento (Blaze); isso precisa ser decidido pela equipe. Os emuladores locais permitem desenvolvimento sem essa ativação.

Depois da escolha do projeto e da revisão:

```sh
npx firebase deploy --project SEU_PROJECT_ID --only functions,firestore:rules,firestore:indexes
```

Não executar esse comando contra um projeto desconhecido. Para acessar o remoto, mudar `EXPO_PUBLIC_USE_EMULATORS=false` e reiniciar o Expo. Não colocar credenciais administrativas em EXPO_PUBLIC_*: essas variáveis são incorporadas ao aplicativo.

## Compatibilidade dos registros antigos

Novos registros incluem `user_houses/{uid}`, `dateKey`, `hasPayments`, `paidCents` nas divisões e recibos de idempotência em `operation_receipts`. O esquema público anterior foi mantido onde possível.

Se já existirem casas ou despesas reais criadas pela versão antiga, fazer backup e executar uma migração administrativa revisada antes de liberar pagamentos. A implementação recusa operações financeiras antigas sem contador seguro e vínculos antigos sem registro único, em vez de assumir saldo zero. Não apagar dados reais para contornar esse aviso.

## Regras consolidadas

Uma casa por usuário; moradores consultam a própria casa; apenas autor edita/exclui; pagador ou recebedor registra pagamento; pagamento direto somente pelo pagador. Edição após pagamento permite apenas título/data. Cada envio mantém um identificador até terminar, evitando duplicidade em nova tentativa. Alterar formulário cria nova operação. Versão antiga é recusada.

Datas de despesa são preservadas em `dateKey` (YYYY-MM-DD); competência deriva dessa data. Timestamps continuam presentes para compatibilidade. O centavo restante da divisão igual vai aos primeiros participantes selecionados; a parcela do recebedor fica coberta, sem redistribuição aos demais.

O total da despesa não é alterado por pagamentos. Valor inicialmente coberto não é atribuído a um pagador sem evidência. Consulta mensal não modifica registros. O início mostra pendências de todos os meses.

## Compartilhamento

Revisar `git diff` e `git status` antes de qualquer commit. Adicionar arquivos por nome; não usar `git add .` sem revisão. Não enviar `.env`, chaves, contas administrativas, logs, node_modules, emuladores, arquivos gerados ou exportações pessoais. `.env.example` contém somente configuração demonstrativa.

Há um arquivo ZIP de exportação pré-existente em docs no repositório original. Ele não foi aberto, incluído ou removido por esta implementação; revisar sua pertinência e conteúdo antes de republicar o repositório. Uma regra no .gitignore não remove um arquivo já versionado.


## Contas locais e contas do Firebase real

`EXPO_PUBLIC_USE_EMULATORS=true` usa somente o projeto local `demo-moradia`, mesmo que haja variáveis do Firebase real preenchidas. Contas do Firebase real não existem automaticamente no emulador, e os emuladores de PCs diferentes têm dados separados. O modo `auto` resolve o endereço; não sincroniza contas.

Para acessar uma conta do Firebase real, use `EXPO_PUBLIC_USE_EMULATORS=false` e preencha API_KEY, AUTH_DOMAIN, PROJECT_ID e APP_ID com a configuração web do mesmo projeto Firebase em que essa conta já existe. Cada integrante configura seu próprio `.env`, que não deve ir ao GitHub. Não recrie uma conta antiga nem mude regras para resolver um erro de rede. As funções da casa precisam estar disponíveis no mesmo projeto para usar o restante do aplicativo.

Para diagnosticar um login no desenvolvimento, veja `[Moradia Firebase]` e `[Moradia Auth]` no console do React Native DevTools (tecla `j` no terminal do Expo). Esses registros mostram ambiente, endpoint, etapa e código da falha, sem e-mail, senha ou token. O código original e a causa do erro são preservados. Consulte [o diagnóstico do login](DIAGNOSTICO-LOGIN.md).
