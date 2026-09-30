import { Expense, ExpenseSplit, Payment, MemberBalance, MonthSummary } from '@/types/expense';
import { auth } from '@/config/firebase';
import { api, newRequestId, requireUser } from './api';
import { getHouseMembers } from './houseService';
export interface CreateExpenseParams {
  houseId: string;
  authorId: string;
  title: string;
  totalCents: number;
  date: Date;
  competence: string;
  recipientId: string | null;
  splits: { memberId: string; amountCents: number }[];
  requestId?: string;
}
export interface UpdateExpenseParams {
  expenseId: string;
  userId: string;
  title?: string;
  date?: Date;
  expectedVersion: number;
  recipientId?: string | null;
  splits?: { memberId: string; amountCents: number }[];
  totalCents?: number;
  requestId?: string;
}
export interface RegisterPaymentParams {
  expenseId: string;
  payerId: string;
  amountCents: number;
  registeredBy: string;
  requestId?: string;
}
export interface ExpenseDetail {
  expense: Expense;
  splits: ExpenseSplit[];
  payments: Payment[];
}
const expense = (e: Expense): Expense => ({
  ...e,
  date: e.dateKey ? new Date(e.dateKey + 'T12:00:00') : new Date(e.date),
  createdAt: new Date(e.createdAt),
  updatedAt: new Date(e.updatedAt),
});
const payment = (p: Payment): Payment => ({
  ...p,
  paidAt: new Date(p.paidAt),
  createdAt: new Date(p.createdAt),
});
export const dateKey = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export async function createExpense(p: CreateExpenseParams): Promise<Expense> {
  requireUser(p.authorId);
  return expense(
    await api('createExpense', {
      ...p,
      date: undefined,
      dateKey: dateKey(p.date),
      requestId: p.requestId || newRequestId(),
    }),
  );
}
export async function updateExpense(p: UpdateExpenseParams): Promise<Expense> {
  requireUser(p.userId);
  return expense(
    await api('updateExpense', {
      ...p,
      date: undefined,
      ...(p.date ? { dateKey: dateKey(p.date) } : {}),
      requestId: p.requestId || newRequestId(),
    }),
  );
}
export async function deleteExpense(
  expenseId: string,
  uid: string,
  expectedVersion?: number,
  requestId = newRequestId(),
): Promise<void> {
  requireUser(uid);
  const version = expectedVersion ?? (await getExpenseById(expenseId, uid))?.version;
  await api('deleteExpense', { expenseId, expectedVersion: version, requestId });
}
export async function getExpensesByCompetence(
  houseId: string,
  competence: string,
  uid: string,
): Promise<Expense[]> {
  requireUser(uid);
  return (await api<Expense[]>('listExpenses', { houseId, competence: competence || null })).map(
    expense,
  );
}
export async function getExpenseDetail(expenseId: string, uid: string): Promise<ExpenseDetail> {
  requireUser(uid);
  const d = await api<ExpenseDetail>('expenseDetail', { expenseId });
  return { ...d, expense: expense(d.expense), payments: d.payments.map(payment) };
}
export async function getExpenseById(expenseId: string, uid: string): Promise<Expense | null> {
  return (await getExpenseDetail(expenseId, uid)).expense;
}
export async function getExpensePayments(expenseId: string, uid: string): Promise<Payment[]> {
  return (await getExpenseDetail(expenseId, uid)).payments;
}
export async function registerPayment(p: RegisterPaymentParams): Promise<Payment> {
  requireUser(p.registeredBy);
  return payment(await api('payment', { ...p, requestId: p.requestId || newRequestId() }));
}
export function pending(d: ExpenseDetail, memberId?: string) {
  return d.splits
    .filter((s) => !memberId || s.memberId === memberId)
    .reduce(
      (sum, s) =>
        sum +
        s.amountCents -
        d.payments.filter((p) => p.payerId === s.memberId).reduce((a, p) => a + p.amountCents, 0),
      0,
    );
}
export async function getMonthSummary(
  houseId: string,
  competence: string,
  uid: string,
): Promise<MonthSummary> {
  const expenses = await getExpensesByCompetence(houseId, competence, uid);
  const details = await Promise.all(expenses.map((e) => getExpenseDetail(e.id, uid)));
  return {
    competence,
    totalExpenses: expenses.reduce((s, e) => s + e.totalCents, 0),
    totalPending: details.reduce((s, d) => s + pending(d), 0),
    totalPaid: details.reduce((s, d) => s + d.payments.reduce((a, p) => a + p.amountCents, 0), 0),
  };
}
export async function getMemberBalance(
  houseId: string,
  memberId: string,
  competence: string,
): Promise<MemberBalance> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Entre para continuar.');
  const members = await getHouseMembers(houseId, uid);
  const expenses = await getExpensesByCompetence(houseId, competence, uid);
  const details = await Promise.all(expenses.map((e) => getExpenseDetail(e.id, uid)));
  const totalPaid = details.reduce(
    (a, d) =>
      a + d.payments.filter((p) => p.payerId === memberId).reduce((b, p) => b + p.amountCents, 0),
    0,
  );
  const remaining = details.reduce((a, d) => a + pending(d, memberId), 0);
  return {
    memberId,
    displayName: members.find((m) => m.userId === memberId)?.displayName || 'Morador',
    totalPaid,
    totalPending: remaining + totalPaid,
    remaining,
    totalReceivable: details
      .filter((d) => d.expense.recipientId === memberId)
      .reduce((a, d) => a + pending(d), 0),
  };
}
