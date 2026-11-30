<div align="center">

# 🏠 Moradia

**Organize a rotina e as finanças da sua casa compartilhada**

Despesas divididas, tarefas com rodízio, lista de compras em tempo real e lembretes, tudo em um só app.

<p>
  <img src="https://img.shields.io/badge/Expo-SDK%2058-6842C2?style=for-the-badge&logo=expo&logoColor=white" alt="Expo SDK 58" />
  <img src="https://img.shields.io/badge/React%20Native-0.88-6842C2?style=for-the-badge&logo=react&logoColor=white" alt="React Native" />
  <img src="https://img.shields.io/badge/TypeScript-strict-6842C2?style=for-the-badge&logo=typescript&logoColor=white" alt="TypeScript" />
  <img src="https://img.shields.io/badge/Firebase-Spark-6842C2?style=for-the-badge&logo=firebase&logoColor=white" alt="Firebase" />
</p>

<p>
  <a href="https://moradia-app.vercel.app"><img src="https://img.shields.io/badge/▶%20Testar%20online-moradia--app.vercel.app-FFFFFF?style=for-the-badge&labelColor=6842C2" alt="Testar online" /></a>
</p>

</div>

---

## 📱 Telas

<div align="center">

<table>
  <tr>
    <td align="center" width="33%">
      <img src="docs/assets/tela-contas.png" width="220" alt="Tela de contas" /><br />
      <b>Contas</b><br />
      <sub>Pagamentos mensais e quem deve a quem</sub>
    </td>
    <td align="center" width="33%">
      <img src="docs/assets/tela-tarefas.png" width="220" alt="Tela de tarefas" /><br />
      <b>Tarefas</b><br />
      <sub>Cronograma rotativo da casa</sub>
    </td>
    <td align="center" width="33%">
      <img src="docs/assets/tela-compras.png" width="220" alt="Tela de compras" /><br />
      <b>Compras</b><br />
      <sub>Lista colaborativa em tempo real</sub>
    </td>
  </tr>
</table>

<sub>🧪 Os nomes e perfis nas telas (Sofia, João, Lucas e Ana) são **fictícios**, usados apenas para ilustração.</sub>

</div>

---

## 🌐 Teste online

Versão web, sem instalar nada: **[moradia-app.vercel.app](https://moradia-app.vercel.app)**

Funciona no navegador do computador e do celular. No iPhone, abra no Safari e use *Compartilhar › Adicionar à Tela de Início* para usar como app.

> ⚠️ Lembretes de tarefas e notificações só funcionam no app instalado (Expo Go ou versão de desenvolvimento), não na versão web.

---

## ✨ Funcionalidades

<table>
  <tr>
    <td width="50%" valign="top">

### 💰 Finanças
- Despesas com divisão **igual** ou **personalizada**
- Centavos restantes distribuídos de forma determinística
- Pagamentos parciais ou integrais, com proteção contra duplicidade
- Saldos a pagar e a receber, com histórico de meses anteriores

> O app registra pagamentos feitos fora dele. Ele não transfere dinheiro.

</td>
    <td width="50%" valign="top">

### 🧹 Tarefas e rodízio
- Periodicidades: **diária, semanal, quinzenal, mensal** e personalizada
- Fila de rodízio ordenável
- Próxima ocorrência criada automaticamente ao concluir
- Detecção de atrasos e histórico mensal

</td>
  </tr>
  <tr>
    <td width="50%" valign="top">

### 🛒 Lista de compras
- Itens com nome, quantidade e observação
- Sincronização **em tempo real** entre os moradores
- Estados: *a comprar*, *no carrinho* e *comprado*
- Atalho para lançar uma despesa com os itens comprados

</td>
    <td width="50%" valign="top">

### 🔔 Notificações
- Lembretes para o responsável pela ocorrência pendente
- Qualquer morador pode lembrar outro de uma conta, tarefa ou compra
- Preferência ativável e desativável, sem bloquear o app se a permissão for negada

</td>
  </tr>
  <tr>
    <td colspan="2" valign="top">

### 🏡 Conta e casa
Cadastro, login, recuperação de senha, sessão persistente, criação de casa por **código de convite**, saída da casa e exclusão por **votação unânime**. Tema **claro**, **escuro** ou automático.

</td>
  </tr>
</table>

---

## 🎨 Identidade visual

O app usa uma paleta limpa e neutra, com roxo como cor de destaque.

<div align="center">

<img src="https://img.shields.io/badge/Fundo%2060%25-%23FDFCFB-FDFCFB?style=for-the-badge" alt="Fundo #FDFCFB" />
<img src="https://img.shields.io/badge/Superfícies%2030%25-%23FFFFFF-FFFFFF?style=for-the-badge" alt="Superfícies #FFFFFF" />
<img src="https://img.shields.io/badge/Acento%20Primário%2010%25-%236842C2-6842C2?style=for-the-badge" alt="Acento #6842C2" />

</div>

---

## 🛠️ Tecnologias

<div align="center">

| Camada | Tecnologia |
|:---:|:---|
| 📱 Interface | Expo SDK 58 · React Native 0.88 · React 19 |
| 🧭 Navegação | React Navigation 7 |
| 🔥 Backend | Firebase 12 (Auth + Firestore), sem Cloud Functions |
| 🔔 Notificações | expo-notifications |
| ✅ Qualidade | TypeScript estrito · ESLint · Jest 30 · Testing Library |

</div>

---

## 🚀 Como executar

**Pré-requisitos:** Node.js 22 e Expo Go compatível com SDK 58 (ou um navegador para a versão web).

```sh
# 1. Instale as dependências a partir do lockfile
npm ci

# 2. Crie o arquivo de ambiente
cp .env.example .env        # preencha com a configuração Web do Firebase da equipe

# 3. Inicie o projeto
npx expo start -c --go      # celular, pelo Expo Go
npm run web                 # navegador
```

> 💡 **Não é necessário Java nem emuladores** para executar o app. Evite `--force` ou `--legacy-peer-deps`.

<details>
<summary><b>🔥 Configuração do Firebase</b></summary>

1. No Console do Firebase, vá em **Configurações do projeto › Seus apps › app Web › Configuração do SDK**.
2. Copie `apiKey`, `authDomain`, `projectId` e `appId` para o `.env`.
3. Confirme que o **E-mail/senha** está ativo no Authentication e que o Firestore `(default)` existe.
4. Publique as regras:

```sh
npx firebase deploy --project moradia-e8d24 --only firestore:rules
```

Detalhes em [Adaptação para Spark](docs/FIREBASE-SPARK.md).

</details>

<details>
<summary><b>🧪 Testes</b></summary>

```sh
npx expo-doctor            # diagnóstico do projeto
npm run typecheck          # TypeScript
npm run lint               # ESLint
npm test -- --runInBand    # testes unitários
npm run test:integration   # regras do Firestore em emulador local
```

O teste de integração exige **Java 21**. O JDK que vem com o Android Studio serve: aponte `JAVA_HOME` para a pasta `jbr` dele.

**Estado atual:** ✅ TypeScript e ESLint sem erros · ✅ 14 suítes e 106 testes unitários · ✅ 18 testes de integração das regras

</details>

---

## 📂 Estrutura

```text
App.tsx           Entrada do app, com provedores de tema e autenticação
src/screens/      Telas: Entry, Home, Finance, Tasks, Shopping, Session
src/services/     Autenticação, casa, finanças, tarefas, compras e notificações
src/contexts/     Estado global: autenticação, casa, despesas, tarefas e tema
src/ui/           Componentes compartilhados e paleta (claro/escuro)
integration/      Testes com serviços Firebase locais
docs/             Guias, contratos e roteiros
firestore.rules   Regras de segurança do Firestore
```

---

## 📚 Documentação

| Documento | Conteúdo |
|---|---|
| [Segunda Entrega](docs/SEGUNDA-ENTREGA.md) | Resumo e roteiro da entrega final |
| [Primeira Entrega](LEIA-ME-PRIMEIRA-ENTREGA.md) | O que foi implementado primeiro |
| [Guia de execução](docs/PRIMEIRA-ENTREGA.md) | Passo a passo detalhado |
| [Contratos e modelo de dados](docs/CONTRATOS.md) | Estrutura das coleções |
| [Lembretes e notificações](docs/LEMBRETES-E-NOTIFICACOES.md) | Como os lembretes funcionam |
| [Correção SDK 57](docs/CORRECAO-EXPO-SDK57.md) | Histórico de migração |
| [Repositório do projeto](https://github.com/CarlosBinho/Mundo_2_Moradia_Casa_App) | Código fonte da equipe |
| [Protótipo no Figma](https://www.figma.com/design/5Ny1pUWbwpPkQQkO9S4OgT/Mundo-2) | Design original |

---

## 👥 Equipe

<div align="center">

<table>
  <tr>
    <td align="center" width="25%">
      <a href="https://github.com/EmanuelCoder-builder"><img src="https://github.com/EmanuelCoder-builder.png?size=200" width="100" style="border-radius:50%" alt="Emanuel Henrique" /></a><br />
      <b>Emanuel Henrique</b><br />
      <sub>Estrutura, grupo da casa, tarefas e rodízio</sub>
    </td>
    <td align="center" width="25%">
      <a href="https://github.com/LuizDev-make"><img src="https://github.com/LuizDev-make.png?size=200" width="100" style="border-radius:50%" alt="Luiz Eduardo" /></a><br />
      <b>Luiz Eduardo</b><br />
      <sub>Interface mobile e integração visual</sub>
    </td>
    <td align="center" width="25%">
      <a href="https://github.com/malucor"><img src="https://github.com/malucor.png?size=200" width="100" style="border-radius:50%" alt="Maria Luiza" /></a><br />
      <b>Maria Luiza</b><br />
      <sub>Autenticação, financeiro, compras e notificações</sub>
    </td>
    <td align="center" width="25%">
      <a href="https://github.com/CarlosBinho"><img src="https://github.com/CarlosBinho.png?size=200" width="100" style="border-radius:50%" alt="Carlos Jonathan" /></a><br />
      <b>Carlos Jonathan</b><br />
      <sub>Testes, revisão e validação</sub>
    </td>
  </tr>
</table>

</div>

---

<div align="center">

Feito com 💜 por estudantes de **Sistemas de Informação**

</div>