import { DomExpenseDTO } from '../../domain/expenses/DomExpense';
import { DomExpenseReceipt } from '../../domain/expenses/DomExpenseReceipt';
import { CardCashPlan, PendingBill, validPlanDate } from '../../domain/cashflow/MonthlyCashPlan';
import { billDueNotices } from '../../domain/cashflow/BillDueNotices';
import { Money } from '../../domain/shared/Money';
import { Debt, projectInstallments } from '../../../deudas/domain/debt';

export interface HomeDueTask { id:string; title:string; detail:string; dueDate:string; completed:boolean }
export type AgendaItemKind = 'deuda' | 'tarjeta' | 'egreso' | 'ipc' | 'recordatorio';
export interface AgendaReminder {
  id: string;
  title: string;
  detail: string;
  dueDate: string;
  createdAt?: string;
}
export interface AgendaItem extends HomeDueTask {
  kind: AgendaItemKind;
  isProjected?: boolean;
  isManual?: boolean;
  actionTab?: string;
}
export interface AgendaBuildInput {
  today: string;
  horizonDays?: number;
  expenses: DomExpenseDTO[];
  receipts: DomExpenseReceipt[];
  bills: PendingBill[];
  debts: Debt[];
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

export function buildAgendaItems(input: AgendaBuildInput): AgendaItem[] {
  const horizonDays = input.horizonDays ?? 90;
  const minDate = addDaysIso(input.today, -30);
  const maxDate = addDaysIso(input.today, horizonDays);
  const completed = input.completedIds ?? new Set<string>();
  const items: AgendaItem[] = [];

  for (const t of buildHomeDueTasks(input.expenses, input.receipts, input.bills)) {
    items.push({
      ...t,
      kind: 'egreso',
      actionTab: t.id.startsWith('bill:') ? 'planificador' : 'presupuesto-egresos',
      completed: completed.has(t.id),
    });
  }

  for (const d of input.debts) {
    if (d.balance <= 0 || d.status === 'paid' || !d.terms) continue;
    for (const inst of projectInstallments(d.terms)) {
      if (inst.dueOn < minDate || inst.dueOn > maxDate) continue;
      const id = `debt:${d.id}:${inst.number}:${inst.dueOn}`;
      const isProjected = d.status === 'projected';
      items.push({
        id,
        kind: 'deuda',
        isProjected,
        actionTab: 'deudas',
        title: `${d.creditor} · Cuota ${inst.number}/${d.terms.months}`,
        detail: `${isProjected ? 'En negociación · ' : ''}${d.type} · ${Money.fromAmount(inst.paymentCents / 100).toFormattedString()}`,
        dueDate: inst.dueOn,
        completed: completed.has(id),
      });
    }
  }

  const coveredCardMonths = new Set<string>();
  for (const plan of input.cardPlans ?? []) {
    coveredCardMonths.add(`${plan.cardId}:${plan.month}`);
    if (validDate(plan.closingDate) && plan.closingDate >= minDate && plan.closingDate <= maxDate) {
      const id = `card-plan-close:${plan.cardId}:${plan.month}`;
      items.push({
        id,
        kind: 'tarjeta',
        actionTab: 'planificador',
        title: `Cierre tarjeta (${plan.month})`,
        detail: `Cierre de resumen programado`,
        dueDate: plan.closingDate,
        completed: completed.has(id),
      });
    }
    if (validDate(plan.dueDate) && plan.dueDate >= minDate && plan.dueDate <= maxDate) {
      const id = `card-plan-due:${plan.cardId}:${plan.month}`;
      items.push({
        id,
        kind: 'tarjeta',
        actionTab: 'planificador',
        title: `Vencimiento tarjeta (${plan.month})`,
        detail: `Resumen planificado · ${Money.fromAmount(plan.planned ?? plan.total).toFormattedString()}`,
        dueDate: plan.dueDate,
        completed: completed.has(id),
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
  for (const card of input.cards ?? []) {
    if (card.status !== 'active') continue;
    for (const ym of agendaMonths) {
      if (coveredCardMonths.has(`${card.id}:${ym}`)) continue;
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
          completed: completed.has(id),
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
          detail: `Vencimiento resumen mensual (día ${card.dueDay})`,
          dueDate,
          completed: completed.has(id),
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
