## Firebase compartilhado — configuração da equipe

O app usa **Firebase real** por padrão (`EXPO_PUBLIC_USE_EMULATORS=false`). Todos os integrantes devem preencher seu `.env` com a mesma configuração Web do projeto existente. O `.env` continua ignorado pelo Git.

No Console do Firebase: engrenagem → Configurações do projeto → Seus apps → app Web → Configuração do SDK → Config. Copie `apiKey`, `authDomain`, `projectId` e `appId` para as variáveis correspondentes do `.env.example`. Não use valores de exemplo nem chaves de administrador.

Cada integrante precisa de Node 22 e deve executar `npm ci`, copiar `.env.example` para `.env`, preencher os quatro valores e iniciar `npx expo start -c --go`. Abra o QR Code no Expo Go SDK 57. Para navegador, use `npm run web`. **Não é necessário Java, iniciar emuladores ou informar IP do Firebase.**

As regras testadas foram publicadas em `moradia-e8d24`, sem alterar faturamento ou contas. Antes de usar, confira Authentication com E-mail/senha ativo, banco Firestore `(default)` e as regras atuais do repositório publicadas no projeto da equipe. Casas, gastos, divisão e pagamentos usam o Firestore diretamente, sem Cloud Functions e sem ativar Blaze. Os testes de segurança usam apenas um emulador isolado; ele não é necessário para executar o app.

Este computador está configurado para o projeto real `moradia-e8d24`. Os demais integrantes devem preencher seu `.env` com a configuração Web desse mesmo projeto. Se os valores estiverem vazios, o aplicativo mostra “Configurar o Moradia” em vez de tentar login no ambiente errado. As contas dos emuladores não são contas do Firebase real. Contas já existentes no projeto real são preservadas e devem ser usadas nesse mesmo projeto.

# Primeira entrega — o que foi feito e como testar

Esta versão implementa cadastro, acesso à casa e controle de despesas. Tarefas, compras e notificações ficam para a segunda entrega.

**O projeto agora usa Expo SDK 57. No Android, use Expo Go compatível com SDK 57, não SDK 52.** [Relatório da correção](docs/CORRECAO-EXPO-SDK57.md).

## O que foi implementado

- Criar conta, entrar, sair e solicitar recuperação de senha.
- Manter a sessão ao fechar e abrir o aplicativo.
- Criar uma casa ou entrar pelo código de convite.
- Ver os moradores e copiar o convite. Cada usuário pertence a uma casa.
- Registrar despesas com título livre, total, data e valores diferentes para cada participante.
- Sugerir divisão igual ou informar valores manualmente. Zero significa que não há valor pendente para aquela pessoa.
- Escolher um morador para receber ou selecionar “Ninguém — pagamento direto”.
- Abrir os detalhes da despesa, editar e excluir. Somente o autor pode editar ou excluir.
- Registrar pagamentos completos ou parciais e atualizar o saldo restante. O aplicativo apenas registra pagamentos realizados fora dele; não transfere dinheiro.
- Consultar despesas de outros meses e pendências de todos os meses.
- Impedir acesso a casas alheias, pagamentos acima do saldo e duplicação do mesmo envio.

Após um pagamento registrado, somente título e data da despesa podem ser editados. A exclusão retira a despesa dos totais, preservando os registros no banco.

## Como abrir

Siga a configuração do Firebase compartilhado descrita no início deste arquivo. Com o `.env` preenchido, execute `npm ci` e `npx expo start -c --go`. Nenhum emulador precisa ficar aberto. Todos devem apontar para o mesmo projeto Firebase.

## Roteiro de testes da equipe

Use contas fictícias diferentes. Para manter duas contas abertas ao mesmo tempo, use navegadores ou perfis separados; duas abas do mesmo navegador podem compartilhar a sessão.

| Conferir | O que fazer | Resultado esperado |
|---|---|---|
| Cadastro e acesso | Criar uma conta, sair e entrar novamente | Acesso à mesma conta, sem perder sua casa |
| Senha incorreta | Tentar entrar com senha errada | Mensagem de erro; não entrar |
| Sessão | Recarregar a página após entrar | Continuar conectado |
| Recuperação de senha | Solicitar a recuperação | No emulador, o link aparece no terminal; não é enviado e-mail real |
| Criar casa | Criar uma casa com a primeira conta | Nome, moradores e convite disponíveis |
| Entrar na casa | Usar o convite na segunda conta | As duas contas veem a mesma casa |
| Convite incorreto | Tentar usar um código inválido | Mostrar erro sem criar vínculo |
| Divisão desigual | Criar uma despesa de R$ 100, sem recebedor, com R$ 30 para uma pessoa e R$ 70 para outra | Mostrar exatamente esses valores pendentes |
| Valor já coberto | Criar uma despesa de R$ 100 com apenas R$ 60 pendentes | Total continua R$ 100; pendência é R$ 60, sem inventar quem pagou os R$ 40 |
| Recebedor | Selecionar um morador para receber | Mostrar para quem pagar; o recebedor fica com valor pendente zero |
| Pagamento direto | Selecionar “Ninguém — pagamento direto” | Mostrar pagamento fora da casa, sem indicar um morador como recebedor |
| Pagamento parcial | Na divisão de R$ 70, registrar R$ 20 pagos | Saldo passa a R$ 50 e o pagamento aparece no histórico |
| Limite de pagamento | Tentar registrar mais que o saldo pendente | Rejeitar, sem alterar o saldo |
| Permissão de pagamento | Tentar confirmar pagamento de outra pessoa sem ser o recebedor | Não permitir; no pagamento direto, somente o próprio pagador confirma |
| Edição | Como autor, editar uma despesa sem pagamentos | Salvar os novos dados e atualizar os totais |
| Edição após pagamento | Abrir edição de uma despesa que já recebeu pagamento | Permitir apenas título e data; manter divisão e pagamentos |
| Exclusão | Como autor, excluir uma despesa e confirmar | Retirar da lista e dos totais |
| Outros moradores | Abrir despesa criada por outra conta | Conseguir consultar, sem poder editar ou excluir |
| Histórico mensal | Criar despesa com data de mês anterior e consultar aquele mês | Aparecer no mês correto e entrar no total daquele mês |
| Pendências antigas | Consultar “Quem falta pagar” e o início | Incluir valores pendentes de meses anteriores |
| Isolamento | Criar outra casa com uma terceira conta | Não conseguir consultar os dados da primeira casa |
| Dados inválidos | Tentar salvar sem título, com data inválida ou divisão maior que o total | Mostrar erro sem salvar |

Se encontrar um problema, anote: tela, conta usada, passos, resultado esperado e resultado observado. Inclua uma imagem se ajudar. Não use senhas ou informações pessoais reais nos relatos.

## O que já foi verificado

Após a migração para SDK 57: **Expo Doctor 21/21 aprovado**, TypeScript e lint aprovados, **42 testes unitários do aplicativo e 13 testes do Firestore direto aprovados nesta adaptação**. O Metro iniciou com cache limpo e gerou o bundle Android sem erro.

Os 17 testes do servidor foram aprovados na implementação anterior. Naquela etapa também foram conferidos os fluxos no navegador e geradas exportações web/Android/iOS; isso não substitui a validação após a migração. **Ainda precisamos confirmar o funcionamento no celular físico com Expo Go SDK 57.**

**Ainda precisa ser feito:** executar o roteiro acima com a equipe, testar em celular o Firebase real compartilhado pela equipe. O app usa Firestore direto e não exige Blaze. Nenhuma conta ou dado existente foi apagado.

## Antes de subir no GitHub

O `.gitignore` já protege arquivos locais como `.env`, dependências, logs e novos ZIPs. Revise o que será incluído no commit e não envie credenciais.

Existe um ZIP antigo já registrado no Git, dentro de `docs`. Ele não foi criado nem examinado nesta implementação. O `.gitignore` não remove arquivos já versionados; revisar esse ZIP antes de compartilhar.


## Contas locais e contas do Firebase real

`EXPO_PUBLIC_USE_EMULATORS=true` usa somente o projeto local `demo-moradia`, mesmo que haja variáveis do Firebase real preenchidas. Contas do Firebase real não existem automaticamente no emulador, e os emuladores de PCs diferentes têm dados separados. O modo `auto` resolve o endereço; não sincroniza contas.

Para acessar uma conta do Firebase real, use `EXPO_PUBLIC_USE_EMULATORS=false` e preencha API_KEY, AUTH_DOMAIN, PROJECT_ID e APP_ID com a configuração web do mesmo projeto Firebase em que essa conta já existe. Cada integrante configura seu próprio `.env`, que não deve ir ao GitHub. Não recrie uma conta antiga nem mude regras para resolver um erro de rede. As regras atuais do Firestore precisam estar publicadas no mesmo projeto; Cloud Functions não é utilizada.

Para diagnosticar um login no desenvolvimento, veja `[Moradia Firebase]` e `[Moradia Auth]` no console do React Native DevTools (tecla `j` no terminal do Expo). Esses registros mostram ambiente, endpoint, etapa e código da falha, sem e-mail, senha ou token. O código original e a causa do erro são preservados. Consulte [o diagnóstico do login](docs/DIAGNOSTICO-LOGIN.md).
