import { DomExpenseDTO } from '../../domain/expenses/DomExpense';
import { DomExpenseReceipt } from '../../domain/expenses/DomExpenseReceipt';
import { CardCashPlan, PendingBill, validPlanDate } from '../../domain/cashflow/MonthlyCashPlan';
import { billDueNotices } from '../../domain/cashflow/BillDueNotices';
import { Money } from '../../domain/shared/Money';
import { Debt, projectInstallments } from '../../../deudas/domain/debt';
import type { TransactionItem } from '../../presentation/components/TransactionsPanel';

export interface HomeDueTask { id:string; title:string; detail:string; dueDate:string; completed:boolean }
export type AgendaItemKind = 'deuda' | 'tarjeta' | 'egreso' | 'ipc' | 'recordatorio';
export interface AgendaReminder {
  id: string;
  title: string;
  detail: string;
  dueDate: string;
  createdAt?: string;
}
export interface AgendaPaymentPreset {
  direction: 'expense';
  operationType: 'pago' | 'pago_tarjeta' | 'compra';
  paymentCondition: 'contado';
  description: string;
  counterparty: string;
  amount: number;
  linkedExpenseId?: string;
  opNumber?: string;
}
export interface AgendaItem extends HomeDueTask {
  kind: AgendaItemKind;
  isProjected?: boolean;
  isManual?: boolean;
  actionTab?: string;
  paymentPreset?: AgendaPaymentPreset;
}
export interface AgendaBuildInput {
  today: string;
  horizonDays?: number;
  expenses: DomExpenseDTO[];
  receipts: DomExpenseReceipt[];
  bills: PendingBill[];
  debts: Debt[];
  transactions?: TransactionItem[];
  cards?: { id: string; name: string; closingDay: number; dueDay: number; status: string }[];
  cardPlans?: CardCashPlan[];
  ipcMonthlyRate?: number;
  customReminders?: AgendaReminder[];
  completedIds?: Set<string>;
}
const validDate = (date?:string | null):date is string => typeof date==='string' && validPlanDate(date);
const titleOf = (expense:DomExpenseDTO) => [expense.supplierName.trim(),expense.concept.trim()].filter(Boolean).join(' · ') || 'Egreso sin descripción';

function addDaysIso(isoDate: string, days: number): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(Date.UTC(y, (m || 1) - 1, (d || 1) + days));
  return dt.toISOString().slice(0, 10);
}

function clampDayInMonth(ym: string, day: number): string {
  const [y, m] = ym.split('-').map(Number);
  const maxDay = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const safeDay = Math.max(1, Math.min(maxDay, Math.round(day || 1)));
  return `${ym}-${String(safeDay).padStart(2, '0')}`;
}

function nextMonthYm(ym: string): string {
  const [y, m] = ym.split('-').map(Number);
  return m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, '0')}`;
}

function norm(value: string): string {
  return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
}

function findCardPaymentInMonth(
  txs: TransactionItem[],
  ym: string,
  cardName?: string,
  singleActiveCard?: boolean
): TransactionItem | undefined {
  const cardTokens = norm(cardName || '')
    .split(/\s+/)
    .filter((t) => t.length >= 4 && t !== 'tarjeta');
  return txs.find((tx) => {
    if (tx.operationType !== 'pago_tarjeta' || tx.occurredOn?.slice(0, 7) !== ym) return false;
    if (singleActiveCard || cardTokens.length === 0) return true;
    const hay = norm(`${tx.description} ${tx.counterparty || ''}`);
    return cardTokens.some((t) => hay.includes(t));
  });
}

function findDebtPaymentInMonth(
  txs: TransactionItem[],
  ym: string,
  creditor: string
): TransactionItem | undefined {
  const tokens = norm(creditor)
    .split(/\s+/)
    .filter((t) => t.length >= 5 && t !== 'banco' && t !== 'tarjeta');
  if (tokens.length === 0) return undefined;
  return txs.find((tx) => {
    if (tx.direction !== 'expense' || tx.occurredOn?.slice(0, 7) !== ym) return false;
    if (tx.operationType === 'compra' && (tx.paymentMethod || '').toLowerCase().includes('tarjeta')) return false;
    const hay = norm(`${tx.description} ${tx.counterparty || ''}`);
    return tokens.some((t) => hay.includes(t));
  });
}

export function buildAgendaItems(input: AgendaBuildInput): AgendaItem[] {
  const horizonDays = input.horizonDays ?? 90;
  const minDate = addDaysIso(input.today, -30);
  const maxDate = addDaysIso(input.today, horizonDays);
  const completed = input.completedIds ?? new Set<string>();
  const txs = input.transactions ?? [];
  const activeCards = (input.cards ?? []).filter((c) => c.status === 'active');
  const singleActiveCard = activeCards.length <= 1;
  const expensesById = new Map(input.expenses.map((e) => [e.id, e]));
  const items: AgendaItem[] = [];

  for (const t of buildHomeDueTasks(input.expenses, input.receipts, input.bills)) {
    const isExpense = t.id.startsWith('expense:');
    const expenseId = isExpense ? t.id.split(':')[1] : undefined;
    const linkedExpense = expenseId ? expensesById.get(expenseId) : undefined;
    items.push({
      ...t,
      kind: 'egreso',
      actionTab: t.id.startsWith('bill:') ? 'planificador' : 'presupuesto-egresos',
      completed: completed.has(t.id),
      paymentPreset: {
        direction: 'expense',
        operationType: 'compra',
        paymentCondition: 'contado',
        counterparty: linkedExpense?.supplierName || t.title,
        description: t.title,
        amount: linkedExpense?.baseMonthlyAmount ?? 0,
        linkedExpenseId: linkedExpense?.id,
      },
    });
  }

  for (const d of input.debts) {
    if (d.balance <= 0 || d.status === 'paid' || !d.terms) continue;
    for (const inst of projectInstallments(d.terms)) {
      if (inst.dueOn < minDate || inst.dueOn > maxDate) continue;
      const id = `debt:${d.id}:${inst.number}:${inst.dueOn}`;
      const isProjected = d.status === 'projected';
      const paidTx = !isProjected ? findDebtPaymentInMonth(txs, inst.dueOn.slice(0, 7), d.creditor) : undefined;
      const instAmount = Math.round(inst.paymentCents) / 100;
      const baseDetail = `${isProjected ? 'En negociación · ' : ''}${d.type} · ${Money.fromAmount(instAmount).toFormattedString()}`;
      items.push({
        id,
        kind: 'deuda',
        isProjected,
        actionTab: 'deudas',
        title: `${d.creditor} · Cuota ${inst.number}/${d.terms.months}`,
        detail: paidTx ? `${baseDetail} · Pagado el ${paidTx.occurredOn}` : baseDetail,
        dueDate: inst.dueOn,
        completed: completed.has(id) || Boolean(paidTx),
        paymentPreset: {
          direction: 'expense',
          operationType: 'pago',
          paymentCondition: 'contado',
          counterparty: d.creditor,
          description: `Pago ${d.creditor} · Cuota ${inst.number}/${d.terms.months}`,
          amount: instAmount,
          opNumber: `${d.operationNumber || 'DEUDA'}-C${inst.number}`,
        },
      });
    }
  }

  const coveredCardMonths = new Set<string>();
  const cardsById = new Map((input.cards ?? []).map((c) => [c.id, c]));
  for (const plan of input.cardPlans ?? []) {
    coveredCardMonths.add(`${plan.cardId}:${plan.month}`);
    const cardName = cardsById.get(plan.cardId)?.name || 'Tarjeta';
    const paidCardTx = findCardPaymentInMonth(txs, plan.month, cardName, singleActiveCard);
    if (validDate(plan.closingDate) && plan.closingDate >= minDate && plan.closingDate <= maxDate) {
      const id = `card-plan-close:${plan.cardId}:${plan.month}`;
      items.push({
        id,
        kind: 'tarjeta',
        actionTab: 'planificador',
        title: `Cierre tarjeta (${plan.month})`,
        detail: `Cierre de resumen programado`,
        dueDate: plan.closingDate,
        completed: completed.has(id) || Boolean(paidCardTx),
      });
    }
    if (validDate(plan.dueDate) && plan.dueDate >= minDate && plan.dueDate <= maxDate) {
      const id = `card-plan-due:${plan.cardId}:${plan.month}`;
      const planAmt = plan.planned ?? plan.total;
      items.push({
        id,
        kind: 'tarjeta',
        actionTab: 'planificador',
        title: `Vencimiento tarjeta (${plan.month})`,
        detail: paidCardTx
          ? `Pagado el ${paidCardTx.occurredOn} · ${Money.fromAmount(paidCardTx.amount).toFormattedString()}`
          : `Resumen planificado · ${Money.fromAmount(planAmt).toFormattedString()}`,
        dueDate: plan.dueDate,
        completed: completed.has(id) || Boolean(paidCardTx),
        paymentPreset: {
          direction: 'expense',
          operationType: 'pago_tarjeta',
          paymentCondition: 'contado',
          counterparty: cardName,
          description: `Pago resumen ${cardName} (${plan.month})`,
          amount: planAmt,
          opNumber: `TC-${plan.month}`,
        },
      });
    }
  }

  const agendaMonths: string[] = [];
  let cursorYm = input.today.slice(0, 7);
  const maxYm = maxDate.slice(0, 7);
  for (let guard = 0; guard < 14 && cursorYm <= maxYm; guard += 1) {
    agendaMonths.push(cursorYm);
    cursorYm = nextMonthYm(cursorYm);
  }
  for (const card of activeCards) {
    for (const ym of agendaMonths) {
      if (coveredCardMonths.has(`${card.id}:${ym}`)) continue;
      const paidCardTx = findCardPaymentInMonth(txs, ym, card.name, singleActiveCard);
      const closeDate = clampDayInMonth(ym, card.closingDay);
      if (closeDate >= minDate && closeDate <= maxDate) {
        const id = `card-close:${card.id}:${ym}`;
        items.push({
          id,
          kind: 'tarjeta',
          actionTab: 'planificador',
          title: `Cierre ${card.name}`,
          detail: `Cierre ciclo mensual (día ${card.closingDay})`,
          dueDate: closeDate,
          completed: completed.has(id) || Boolean(paidCardTx && closeDate < input.today),
        });
      }
      const dueDate = clampDayInMonth(ym, card.dueDay);
      if (dueDate >= minDate && dueDate <= maxDate) {
        const id = `card-due:${card.id}:${ym}`;
        items.push({
          id,
          kind: 'tarjeta',
          actionTab: 'planificador',
          title: `Vencimiento ${card.name}`,
          detail: paidCardTx
            ? `Pagado el ${paidCardTx.occurredOn} · ${Money.fromAmount(paidCardTx.amount).toFormattedString()}`
            : `Vencimiento resumen mensual (día ${card.dueDay})`,
          dueDate,
          completed: completed.has(id) || Boolean(paidCardTx),
          paymentPreset: {
            direction: 'expense',
            operationType: 'pago_tarjeta',
            paymentCondition: 'contado',
            counterparty: card.name,
            description: `Pago resumen ${card.name} (${ym})`,
            amount: 0,
            opNumber: `TC-${ym}`,
          },
        });
      }
    }
  }

  const ipcRateLabel = (input.ipcMonthlyRate ?? 0).toLocaleString('es-AR', { maximumFractionDigits: 2 });
  for (const ym of agendaMonths) {
    const dueDate = `${ym}-15`;
    if (dueDate < minDate || dueDate > maxDate) continue;
    const id = `ipc:${ym}`;
    items.push({
      id,
      kind: 'ipc',
      actionTab: 'configuracion',
      title: `Actualizar IPC mensual (${ym})`,
      detail: `IPC vigente: ${ipcRateLabel}%/mes · Ajustar en Configuración`,
      dueDate,
      completed: completed.has(id),
    });
  }

  for (const rem of input.customReminders ?? []) {
    if (!validDate(rem.dueDate)) continue;
    items.push({
      id: rem.id,
      kind: 'recordatorio',
      isManual: true,
      title: rem.title,
      detail: rem.detail || 'Recordatorio personal',
      dueDate: rem.dueDate,
      completed: completed.has(rem.id),
    });
  }

  return items.sort((a, b) => a.dueDate.localeCompare(b.dueDate) || a.title.localeCompare(b.title, 'es'));
}

export function buildHomeDueTasks(expenses:DomExpenseDTO[],receipts:DomExpenseReceipt[],bills:PendingBill[]):HomeDueTask[] {
  const expensesById=new Map(expenses.map(expense=>[expense.id,expense]));
  const datedReceipts=receipts.filter(receipt=>receipt.paymentCondition==='cuenta_corriente' && validDate(receipt.dueDate));
  const expensesWithReceipts=new Set(datedReceipts.map(receipt=>receipt.expenseId));
  const receiptTasks:HomeDueTask[]=datedReceipts.flatMap(receipt=>{
    const expense=expensesById.get(receipt.expenseId);
    return expense && receipt.dueDate ? [{id:`receipt:${receipt.id}:${receipt.dueDate}`,title:titleOf(expense),
      detail:`Comprobante · ${Money.fromAmount(receipt.amount).toFormattedString()}`,dueDate:receipt.dueDate,completed:false}] : [];
  });
  const expenseTasks:HomeDueTask[]=expenses.flatMap(expense=>{
    if(expense.paymentCondition!=='cuenta_corriente' || !validDate(expense.dueDate) ||
      expensesWithReceipts.has(expense.id) || expense.status==='finalizado')return [];
    // Only the explicit budget link replaces an estimate; never infer by name or amount.
    if(bills.some(bill=>bill.expenseId===expense.id && !!bill.dueDate && bill.budgetMonth===expense.dueDate!.slice(0,7)))return [];
    return [{id:`expense:${expense.id}:${expense.dueDate}`,title:titleOf(expense),
      detail:`Egreso · ${Money.fromAmount(expense.baseMonthlyAmount).toFormattedString()}`,dueDate:expense.dueDate,completed:false}];
  });
  const billTasks:HomeDueTask[]=billDueNotices(bills).map(notice=>({id:notice.id,title:notice.title,
    detail:`Factura pendiente · ${notice.outstanding.toFormattedString()}`,dueDate:notice.dueDate,completed:false}));
  return [...receiptTasks,...expenseTasks,...billTasks].sort((a,b)=>a.dueDate.localeCompare(b.dueDate)||a.title.localeCompare(b.title,'es'));
}

export interface HomeDueTaskSources {
  expenses(owner:number):Promise<DomExpenseDTO[]>;
  receipts(owner:number):Promise<DomExpenseReceipt[]>;
  bills(owner:number):Promise<PendingBill[]>;
}
export async function loadHomeDueTasks(owner:number,sources:HomeDueTaskSources):Promise<{items:HomeDueTask[];error?:string}> {
  if(!Number.isInteger(owner)||owner<=0)throw new Error('Titular de los vencimientos inválido.');
  const [expenses,receipts,bills]=await Promise.allSettled([sources.expenses(owner),sources.receipts(owner),sources.bills(owner)]);
  return {items:buildHomeDueTasks(expenses.status==='fulfilled'?expenses.value:[],receipts.status==='fulfilled'?receipts.value:[],bills.status==='fulfilled'?bills.value:[]),
    error:[expenses,receipts,bills].some(result=>result.status==='rejected')
      ? 'No se pudieron cargar todos los vencimientos. La lista puede estar incompleta.' : undefined};
}
