# Lembretes entre moradores e notificações

Qualquer morador pode lembrar outro de uma conta, tarefa ou compra, com ou sem mostrar o nome.
O lembrete fica salvo no Firestore (coleção `nudges`) e o celular da pessoa recebe uma
notificação na hora pelo serviço de envio do Expo, mesmo com o app fechado.

- Um lembrete por pessoa, por item, por dia (vale para a casa toda).
- No lembrete sem nome, quem enviou não é gravado em lugar nenhum.
- Se a notificação não chegar (aparelho sem permissão, Expo Go), o lembrete aparece no Início.

## 1. Publicar as regras do Firestore

As regras novas (`nudges` e leitura do `device_tokens` entre moradores) só valem depois de
publicadas. Sem isso, enviar lembrete dá erro. Só quem é dono ou editor do projeto
`moradia-e8d24` no Firebase consegue publicar.

**Pelo site (mais simples):**

1. Abra https://console.firebase.google.com e entre no projeto **moradia-e8d24**.
2. Menu lateral: **Firestore Database** › aba **Regras**.
3. Apague o texto que está lá e cole todo o conteúdo do arquivo `firestore.rules` desta branch.
4. Clique em **Publicar**.

**Pelo terminal (na pasta do projeto):**

```
npx firebase login
npx firebase deploy --project moradia-e8d24 --only firestore:rules
```

O primeiro comando abre o navegador para entrar com a conta Google do projeto. Só precisa
fazer uma vez por computador.

As regras novas só acrescentam permissões; quem estiver com uma versão anterior do app
continua funcionando.

## 2. Ligar o projeto ao EAS (uma vez)

O endereço de notificação de cada celular (token do Expo) precisa do id do projeto no EAS.

```
npx eas-cli login
npx eas-cli init
```

O `init` grava `extra.eas.projectId` no `app.json`. Faça commit dessa mudança.

## 3. Versão de desenvolvimento do app

Desde o SDK 53, o Expo Go não recebe notificações enviadas por servidor. Para testar com o
app fechado é preciso instalar uma versão de desenvolvimento:

```
npx expo install expo-dev-client
npx eas-cli build --profile development --platform android
npx eas-cli build --profile development --platform ios
```

- **Android:** precisa das credenciais do Firebase Cloud Messaging. No console do Firebase,
  adicione um app Android com o pacote `com.moradia.app`, baixe o `google-services.json`
  para a raiz do projeto e configure em `app.json` (`android.googleServicesFile`). Depois,
  envie a chave de conta de serviço (FCM V1) com `npx eas-cli credentials`.
- **iPhone:** precisa de uma conta do Apple Developer Program. O EAS cria a chave de
  notificações (APNs) na hora do build.

Depois de instalar a versão de desenvolvimento no celular, rode `npx expo start --dev-client`.

## Como testar

1. Duas contas na mesma casa, em dois celulares com a versão de desenvolvimento.
2. No celular B, permita as notificações e feche o app.
3. No celular A, abra uma despesa em que B deve algo e toque na linha de B (sino).
4. Escolha "Enviar sem meu nome". B recebe "Alguém da casa te lembrou — Sobre: …".
5. Tente de novo no mesmo dia: o app avisa que B já recebeu um lembrete sobre isso hoje.
