# Correção de compatibilidade — Expo SDK 57

## Resultado

O projeto permanece no Expo SDK 57, com Expo 57.0.26, React 19.2.3 e React Native 0.86.3. A versão 57.0.27 do pacote principal Expo não estava disponível no npm na consulta realizada; a CLI instalada é @expo/cli 57.0.27. Não houve downgrade para SDK 52.

O manifesto servido pelo Metro anuncia SDK 57.0.0 e runtime exposdk:57.0.0.

## Diagnóstico e correção

O manifesto já declarava vários pacotes do SDK 57, mas a instalação e o lockfile ainda continham React 18, React Native 0.76 e módulos do SDK 52. Isso explica a incompatibilidade entre o JavaScript e o binário nativo do Expo Go; o teste físico ainda é necessário para confirmar a resolução no aparelho.

As versões dos módulos foram alinhadas pela tabela bundledNativeModules oficial do Expo e conferidas com `npx expo install --fix`. O react-test-renderer foi mantido porque é necessário nos testes de interface, atualizado para a mesma versão do React. Testing Library e o preset nativo do Jest também foram atualizados.

Firebase 11 exigia AsyncStorage 1.x como peer e criava outra instalação nativa. Firebase 12 e rules-unit-testing 5 aceitam AsyncStorage 2.2, eliminando essa duplicação sem overrides.

A instalação antiga, o lockfile e os arquivos de configuração/código foram preservados em backup local fora do repositório. A instalação e o lockfile foram recriados sem --force, --legacy-peer-deps ou exclusões de verificações do Expo Doctor.

## Arquivos alterados nesta correção

- `package.json`: versões e peers compatíveis.
- `package-lock.json`: árvore regenerada e sem conflitos.
- `tsconfig.json`: caminhos sem baseUrl obsoleto e tipos de React/Jest/Node explícitos para TypeScript 6.
- `.eslintrc.js`: permite apenas require estático de SVG para o Metro; mantém a proibição para outros imports.
- `src/screens/__tests__/entry.test.tsx`: mock usa jest.requireActual; os casos de teste foram preservados.
- `docs/PRIMEIRA-ENTREGA.md` e `docs/CONTRATOS.md`: referências de versão corrigidas para SDK 57.
- `docs/CORRECAO-EXPO-SDK57.md`: este relatório.

App.json, Babel, Jest e o código de funcionamento do aplicativo foram inspecionados e preservados. Não havia metro.config customizado. Nenhuma funcionalidade foi removida, nem houve push ou deploy.

## Versões instaladas alteradas

Comparação com o lockfile anterior, preservado no backup:

| Dependência | Antes | Depois |
|---|---|---|
| `@expo/metro-runtime` | 4.0.1 | 57.0.16 |
| `@expo/vector-icons` | 14.1.0 | 15.1.1 |
| `@react-native-async-storage/async-storage` | 1.23.1 | 2.2.0 |
| `expo-asset` | 11.0.5 | 57.0.18 |
| `expo-clipboard` | 7.0.1 | 57.0.2 |
| `expo-constants` | 17.0.8 | 57.0.20 |
| `expo-crypto` | 14.0.2 | 57.0.3 |
| `expo-font` | 13.0.4 | 57.0.4 |
| `expo-linking` | 7.0.5 | 57.0.11 |
| `expo-notifications` | 0.29.14 | 57.0.21 |
| `expo-status-bar` | 2.0.1 | 57.0.1 |
| `firebase` | 11.10.0 | 12.19.0 |
| `react` | 18.3.1 | 19.2.3 |
| `react-dom` | 18.3.1 | 19.2.3 |
| `react-native` | 0.76.3 | 0.86.3 |
| `react-native-safe-area-context` | 4.12.0 | 5.7.0 |
| `react-native-screens` | 4.1.0 | 4.26.2 |
| `react-native-svg` | 15.8.0 | 15.15.4 |
| `react-native-web` | 0.19.13 | 0.21.3 |
| `@firebase/rules-unit-testing` | 4.0.1 | 5.0.2 |
| `@testing-library/react-native` | 12.9.0 | 13.3.3 |
| `@types/react` | 18.3.31 | 19.2.18 |
| `@typescript-eslint/eslint-plugin` | 7.18.0 | 8.71.0 |
| `@typescript-eslint/parser` | 7.18.0 | 8.71.0 |
| `jest-expo` | 52.0.6 | 57.0.5 |
| `react-test-renderer` | 18.3.1 | 19.2.3 |
| `typescript` | 5.3.3 | 6.0.3 |
| `@react-native/jest-preset` | ausente | 0.86.3 |

## Verificações realizadas

- `npx expo install --fix`: dependências já alinhadas.
- `npx expo-doctor`: **21/21 checks aprovados**, sem problemas detectados.
- `npm ls --all`: exit 0, sem peers inválidos, pacotes extraneous ou requisitos ausentes.
- Módulos nativos: uma única versão resolvida de expo-asset, expo-constants, expo-font e AsyncStorage; os consumidores usam a versão deduplicada.
- `npm run typecheck`: aprovado.
- `npm run lint`: aprovado.
- `npm test -- --runInBand`: 25 testes aprovados, em duas suítes.
- Integração usando Firebase 12 e os emuladores locais existentes: 21 testes aprovados. As recusas PERMISSION_DENIED nos testes de acesso proibido são esperadas.
- `npx expo start -c --go --port 8081 --max-workers 2`: Metro iniciou com cache limpo.
- Bundle Android solicitado ao Metro: HTTP 200, 1.157 módulos compilados, sem erro de empacotamento.
- Manifesto do Metro: nome Moradia, sdkVersion 57.0.0, runtime exposdk:57.0.0.

## Testar no celular

Use Expo Go compatível com SDK 57. Encerre a abertura antiga no celular e abra o projeto do Metro corrigido. Para iniciar novamente, execute `npx expo start -c --go` na raiz deste projeto e leia o novo QR Code. Não use um servidor antigo de outra cópia do projeto.

Para usar o Firebase emulado no celular, mantenha os emuladores abertos, conecte computador e celular à mesma rede e configure EXPO_PUBLIC_EMULATOR_HOST com o IPv4 do computador. 127.0.0.1 no celular aponta para o próprio aparelho. Reinicie o Expo se alterar o .env.

Não há checks pendentes no Expo Doctor. A execução e a persistência da sessão no aparelho físico ainda precisam ser conferidas pela equipe; a compilação Android não equivale a esse teste. Consulte o roteiro em LEIA-ME-PRIMEIRA-ENTREGA.md.
