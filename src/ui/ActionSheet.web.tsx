// No navegador não existe o menu nativo do iOS (ActionSheetIOS): usa a folha inferior
// da versão Android, que tem a mesma API.
export { useActionSheet } from './ActionSheet.android';
export type { ActionOption, ShowActions } from './ActionSheet.android';
