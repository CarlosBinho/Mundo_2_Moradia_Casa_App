# Moradia — aplicativo de moradia compartilhada

Aplicativo React Native para organizar as despesas de uma casa compartilhada. A primeira entrega inclui autenticação, casa e controle financeiro. Tarefas, compras e notificações ficam para a segunda entrega; o código inicial de tarefas foi preservado, mas ainda não está disponível na navegação.

**Versão atual: Expo SDK 57.** Use Expo Go compatível com SDK 57. Não instale o cliente antigo do SDK 52.

- [O que foi implementado e roteiro de testes](LEIA-ME-PRIMEIRA-ENTREGA.md)
- [Guia detalhado de execução](docs/PRIMEIRA-ENTREGA.md)
- [Relatório da correção para SDK 57](docs/CORRECAO-EXPO-SDK57.md)

## O que já funciona

- Cadastro, login, logout, recuperação de senha e sessão persistente.
- Criar casa, entrar por convite, consultar moradores e copiar o convite.
- Registrar despesas com título livre, data e divisão igual ou personalizada.
- Escolher um recebedor ou registrar pagamento direto fora da casa.
- Consultar detalhes, editar e excluir despesas como autor.
- Registrar pagamentos parciais ou completos e consultar o saldo restante.
- Consultar meses anteriores e pendências de todos os meses.

O aplicativo registra pagamentos feitos fora dele; não transfere dinheiro. Após um pagamento registrado, somente título e data da despesa podem ser alterados. Valores são armazenados como centavos inteiros.

## Tecnologias

| Componente | Versão / uso |
|---|---|
| Expo | SDK 57 — pacote 57.0.26 |
| React / React DOM | 19.2.3 |
| React Native | 0.86.3 |
| TypeScript | 6.0.3, modo estrito |
| Firebase | 12.19.0 — Auth e Firestore no cliente |
| Segurança | Regras do Firestore e transações; plano Spark, sem Functions |
| Navegação | React Navigation 7 |
| Testes | Jest, jest-expo 57 e Testing Library 13 |

O lockfile fixa a instalação verificada. Use `npm ci`; não use `--force` ou `--legacy-peer-deps` para contornar conflitos.

## Firebase compartilhado — configuração da equipe

O app usa **Firebase real** por padrão (`EXPO_PUBLIC_USE_EMULATORS=false`). Todos os integrantes devem preencher seu `.env` com a mesma configuração Web do projeto existente. O `.env` continua ignorado pelo Git.

No Console do Firebase: engrenagem → Configurações do projeto → Seus apps → app Web → Configuração do SDK → Config. Copie `apiKey`, `authDomain`, `projectId` e `appId` para as variáveis correspondentes do `.env.example`. Não use valores de exemplo nem chaves de administrador.

Cada integrante precisa de Node 22 e deve executar `npm ci`, copiar `.env.example` para `.env`, preencher os quatro valores e iniciar `npx expo start -c --go`. Abra o QR Code no Expo Go SDK 57. Para navegador, use `npm run web`. **Não é necessário Java, iniciar emuladores ou informar IP do Firebase.**

As regras testadas foram publicadas em `moradia-e8d24`, sem alterar faturamento ou contas. Antes de usar, confira Authentication com E-mail/senha ativo, banco Firestore `(default)` e as regras atuais do repositório publicadas no projeto da equipe. Casas, gastos, divisão e pagamentos usam o Firestore diretamente, sem Cloud Functions e sem ativar Blaze. Os testes de segurança usam apenas um emulador isolado; ele não é necessário para executar o app.

Este computador está configurado para o projeto real `moradia-e8d24`. Os demais integrantes devem preencher seu `.env` com a configuração Web desse mesmo projeto. Se os valores estiverem vazios, o aplicativo mostra “Configurar o Moradia” em vez de tentar login no ambiente errado. As contas dos emuladores não são contas do Firebase real. Contas já existentes no projeto real são preservadas e devem ser usadas nesse mesmo projeto.

## Testes e estado da verificação

```sh
npx expo-doctor
npm run typecheck
npm run lint
npm test -- --runInBand
npm run test:backend
npm run test:integration
```

`test:integration` usa Firestore isolado na porta 8085 e identidades simuladas no projeto `demo-moradia-spark-check`, sem criar contas no Firebase real. Java 21 é necessário somente para esse teste. A execução normal do app não requer Java.

Após a correção para SDK 57: **Expo Doctor 21/21**, TypeScript e lint aprovados; **42 testes unitários do aplicativo e 13 testes do fluxo Firestore direto aprovados**. Metro iniciou com cache limpo e gerou o bundle Android. Os 17 testes do servidor foram aprovados na implementação da primeira entrega.

**Ainda falta validar no celular físico e executar o roteiro manual com a equipe.** Gerar o bundle Android não confirma a execução no aparelho. A verificação anterior de exportação web/Android/iOS foi feita antes da migração e não substitui os testes atuais.

## Firebase local e publicação

O modo local cria registros nos emuladores; eles podem desaparecer quando os serviços forem encerrados. Não há envio de e-mail real na recuperação de senha local: o link aparece no terminal do emulador.

O aplicativo está adaptado ao projeto real `moradia-e8d24` no plano gratuito Spark. Não usa Cloud Functions. O responsável publica as regras com `npx firebase deploy --project moradia-e8d24 --only firestore:rules`. Os dados são compartilhados entre os integrantes que usam esse mesmo projeto. Consulte [a adaptação para Spark](docs/FIREBASE-SPARK.md).

## Estrutura

```text
App.tsx                  Entrada do aplicativo
src/screens/             Telas e navegação de uso
src/services/            Acesso à autenticação e ao servidor
src/config/              Firebase e persistência da sessão
src/ui/                  Componentes visuais compartilhados
src/types/ e src/utils/  Tipos, valores, datas e divisões
functions/               Implementação anterior, preservada como referência (não utilizada)
integration/             Testes com serviços Firebase locais
docs/                    Guias, contratos e roteiros de revisão
firestore.rules          Regras de acesso
firebase.json            Configuração dos serviços e emuladores
```

## Antes de compartilhar

Revise os arquivos do commit. O `.gitignore` protege `.env`, dependências, logs, credenciais administrativas e novos ZIPs; ele não remove arquivos já registrados no Git. Há um ZIP antigo em `docs` que precisa ser revisado antes de compartilhar. Não incluir chaves, senhas ou dados pessoais reais nos relatos de teste.

## Equipe

| Responsável | Área |
|---|---|
| Emanuel Henrique (Pessoa 1) | Estrutura, Grupo da Casa, Tarefas e Rodízio |
| Pessoa 2 | Interface mobile e integração visual |
| Maria Luiza (Pessoa 3) | Autenticação, financeiro, compras e notificações |
| Pessoa 4 | Testes, revisão e validação |

## Referências

- [Protótipo Figma](https://www.figma.com/design/5Ny1pUWbwpPkQQkO9S4OgT/Mundo-2)
- [Expo](https://docs.expo.dev)
- [Firebase](https://firebase.google.com/docs)
- [React Navigation](https://reactnavigation.org)


## Contas locais e contas do Firebase real

`EXPO_PUBLIC_USE_EMULATORS=true` usa somente o projeto local `demo-moradia`, mesmo que haja variáveis do Firebase real preenchidas. Contas do Firebase real não existem automaticamente no emulador, e os emuladores de PCs diferentes têm dados separados. O modo `auto` resolve o endereço; não sincroniza contas.

Para acessar uma conta do Firebase real, use `EXPO_PUBLIC_USE_EMULATORS=false` e preencha API_KEY, AUTH_DOMAIN, PROJECT_ID e APP_ID com a configuração web do mesmo projeto Firebase em que essa conta já existe. Cada integrante configura seu próprio `.env`, que não deve ir ao GitHub. Não recrie uma conta antiga nem mude regras para resolver um erro de rede. As regras atuais do Firestore precisam estar publicadas no mesmo projeto; Cloud Functions não é utilizada.

Para diagnosticar um login no desenvolvimento, veja `[Moradia Firebase]` e `[Moradia Auth]` no console do React Native DevTools (tecla `j` no terminal do Expo). Esses registros mostram ambiente, endpoint, etapa e código da falha, sem e-mail, senha ou token. O código original e a causa do erro são preservados. Consulte [o diagnóstico do login](docs/DIAGNOSTICO-LOGIN.md).
