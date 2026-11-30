import { Alert } from 'react-native';

/** Alerta do sistema (iOS e Android). A versão do navegador fica em alert.web.ts. */
export const showAlert: typeof Alert.alert = (...args) => Alert.alert(...args);
