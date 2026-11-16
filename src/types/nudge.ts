export type NudgeKind = 'expense' | 'task' | 'shopping';

/** Lembrete discreto enviado por um morador a outro sobre uma conta, tarefa ou compra. */
export interface Nudge {
  id: string;
  houseId: string;
  toUserId: string;
  /** null quando quem enviou preferiu não mostrar o nome. */
  fromUserId: string | null;
  kind: NudgeKind;
  /** Despesa, ocorrência de tarefa ou item de compra a que o lembrete se refere. */
  refId: string;
  title: string;
  createdAt: Date;
  seenAt: Date | null;
}
