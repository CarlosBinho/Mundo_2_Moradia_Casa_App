import type { AlertButton } from 'react-native';

/**
 * No navegador o Alert do React Native não mostra nada. Aqui viram as caixas do próprio
 * navegador: aviso simples com um botão, confirmação (OK/Cancelar) com uma ação, e uma
 * pergunta por ação quando há mais de uma (ex.: enviar com ou sem o nome).
 */
export function showAlert(title: string, message?: string, buttons?: AlertButton[]): void {
  const text = message ? `${title}\n\n${message}` : title;
  const actions = (buttons ?? []).filter((b) => b.style !== 'cancel');
  const cancel = (buttons ?? []).find((b) => b.style === 'cancel');

  if (actions.length <= 1 && (!buttons || buttons.length <= 1)) {
    window.alert(text);
    actions[0]?.onPress?.();
    return;
  }
  for (const action of actions) {
    const question = actions.length === 1 ? text : `${text}\n\nOK = ${action.text}`;
    if (window.confirm(question)) {
      action.onPress?.();
      return;
    }
  }
  cancel?.onPress?.();
}
