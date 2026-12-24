import { DomAccountDTO, DomJournalEntryDTO } from '../../domain/repositories/IAccountingRepository';
import { TransactionItem } from '../../presentation/components/TransactionsPanel';
import { DomVentureDTO } from '../../domain/ventures/DomVenture';
import { DomExpenseDTO } from '../../domain/expenses/DomExpense';
import { Debt, projectInstallments } from '../../../deudas/domain/debt';
import { Creditor } from '../../../acreedores/domain/creditor';
import { DomFixedAssetDTO } from '../../domain/assets/DomFixedAsset';
import { MonthlyCashSnapshot, cardPlanAmounts, pendingBillAmount } from '../../domain/cashflow/MonthlyCashPlan';
import {
  PeriodFilterState,
  formatMonthLabel,
  generateMonthSequence,
  isDateInPeriod,
  resolvePeriodRange,
} from '../../domain/shared/PeriodFilter';

export type DiarioBookId =
  | 'caja'
  | 'bancos'
  | 'bancos-usd'
  | 'tarjetas'
  | 'tarjetas-usd'
  | 'ingresos'
  | 'egresos'
  | 'egresos-usd'
  | 'deudas'
  | 'deudas-usd'
  | 'creditos'
  | 'creditos-usd';

export const DIARIO_BOOKS: { id: DiarioBookId; label: string }[] = [
  { id: 'caja', label: 'Caja' },
  { id: 'bancos', label: 'Bancos' },
  { id: 'bancos-usd', label: 'Bancos en dólares' },
  { id: 'tarjetas', label: 'Deuda en tarjetas' },
  { id: 'tarjetas-usd', label: 'Deuda en tarjetas en dólares' },
  { id: 'ingresos', label: 'Ingresos' },
  { id: 'egresos', label: 'Egresos' },
  { id: 'egresos-usd', label: 'Egresos en dólares' },
  { id: 'deudas', label: 'Deudas' },
  { id: 'deudas-usd', label: 'Deudas en dólares' },
  { id: 'creditos', label: 'Créditos' },
  { id: 'creditos-usd', label: 'Créditos en dólares' },
];

export interface DomCardDTO {
  id: string;
  name: string;
  closingDay: number;
  dueDay: number;
  creditLimit: number;
  status: string;
}

export interface DomesticSiteDataset {
  accounts: DomAccountDTO[];
  transactions: TransactionItem[];
  journalEntries: DomJournalEntryDTO[];
  ventures: DomVentureDTO[];
  expenses: DomExpenseDTO[];
  debts: Debt[];
  creditors: Creditor[];
  fixedAssets: DomFixedAssetDTO[];
  cards?: DomCardDTO[];
  cashSnapshot: MonthlyCashSnapshot | null;
  periodFilter: PeriodFilterState;
  usdExchangeRate?: number;
  ipcMonthlyRate?: number;
  ipcBaseYm?: string;
  cardAvailableOverride?: number | null;
}

export interface LedgerRow {
  id: string;
  date: string;
  concept: string;
  account: string;
  category?: string;
  debit: number;
  credit: number;
  balance: number;
  transactionId?: string;
  journalEntryId?: number;
  entryNumber?: number;
  canMutate?: boolean;
}

export interface ProviderSummaryRow {
  name: string;
  movements: number;
  expensesArs: number;
  expensesUsd: number;
  lastDate: string;
  identification: 'Identificado' | 'Por identificar';
}

export interface CategoryBarItem {
  name: string;
  amount: number;
  percent: number;
}

const SHORT_MON = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];

function toLegacyMonthKey(ym: string): string {
  const [y, m] = ym.split('-');
  const idx = Number(m) - 1;
  if (idx < 0 || idx > 11) return ym;
  return `${SHORT_MON[idx]}-${y.slice(-2)}`;
}

export function legacyMonthKeyToYm(label: string): string | null {
  if (/^\d{4}-\d{2}$/.test(label)) return label;
  const match = /^([A-Za-z]{3})-(\d{2})$/.exec(label.trim());
  if (!match) return null;
  const monIdx = SHORT_MON.findIndex((m) => m.toLowerCase() === match[1].toLowerCase());
  if (monIdx < 0) return null;
  return `20${match[2]}-${String(monIdx + 1).padStart(2, '0')}`;
}

function diffMonths(fromYm: string, toYm: string): number {
  const [fy, fm] = fromYm.split('-').map(Number);
  const [ty, tm] = toYm.split('-').map(Number);
  if (!Number.isFinite(fy) || !Number.isFinite(fm) || !Number.isFinite(ty) || !Number.isFinite(tm)) return 0;
  return (ty - fy) * 12 + (tm - fm);
}

function getExplicitProjection(projections: Record<string, number> | undefined, ym: string): number | null {
  if (!projections || Array.isArray(projections)) return null;
  if (typeof projections[ym] === 'number') return projections[ym];
  const legacy = toLegacyMonthKey(ym);
  if (typeof projections[legacy] === 'number') return projections[legacy];
  return null;
}

function computeVentureIpcFactor(v: DomVentureDTO, monthsAhead: number, ipcMonthlyRate: number): number {
  if (monthsAhead <= 0 || ipcMonthlyRate <= 0 || v.sourceType === 'extraordinario') return 1;
  const r = ipcMonthlyRate / 100;
  if (v.sourceType === 'alquiler' || normalizeText(v.category || '').includes('alquiler')) {
    const quads = Math.floor((monthsAhead - 1) / 4) + 1;
    return Math.pow(1 + r, quads * 4);
  }
  return Math.pow(1 + r, monthsAhead);
}

export function getProjectionAmount(
  projections: Record<string, number> | undefined,
  baseMonthlyAmount: number,
  ym: string
): number {
  if (!projections) return baseMonthlyAmount;
  if (typeof projections[ym] === 'number') return projections[ym];
  const legacy = toLegacyMonthKey(ym);
  if (typeof projections[legacy] === 'number') return projections[legacy];
  return baseMonthlyAmount;
}

function isUsdAccount(acc?: DomAccountDTO): boolean {
  if (!acc) return false;
  if (acc.code === '1.1.02.03') return true;
  const lower = acc.name.toLowerCase();
  return lower.includes('dólar') || lower.includes('dolar') || lower.includes('usd');
}

export function parseUsdUnitsFromMemo(text?: string | null): number | null {
  if (!text) return null;
  const match = /(?:\bUSD[:\s]+|u\$s\s*)([0-9]+(?:[.,][0-9]+)?)/i.exec(text);
  if (!match) return null;
  const normalized = match[1].replace(',', '.');
  const parsed = Number(normalized);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
}

function normalizeText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

function isCardDebt(d: Debt): boolean {
  const c = normalizeText(d.creditor);
  return c.includes('tarjeta') || c.includes('naranja');
}

function isUsdExpense(e: DomExpenseDTO): boolean {
  return (e.currency ?? 'ARS') === 'USD';
}

function isProjectedDebt(d: Debt): boolean {
  return d.status === 'projected';
}

function prevMonthYm(ym: string): string {
  const [yStr, mStr] = ym.split('-');
  const y = Number(yStr);
  const m = Number(mStr);
  if (!Number.isFinite(y) || !Number.isFinite(m)) return ym;
  if (m === 1) return `${y - 1}-12`;
  return `${y}-${String(m - 1).padStart(2, '0')}`;
}

const VENTURE_STOPWORDS = new Set([
  'srl', 'sas', 'ltda', 'sa', 'distribuidora', 'ingenieria', 'cobro', 'licencia', 'servicio', 'servicios',
]);

function matchesVentureTx(v: DomVentureDTO, tx: TransactionItem): boolean {
  if (tx.direction !== 'income' || tx.amount <= 0) return false;
  const haystack = normalizeText(`${tx.counterparty || ''} ${tx.description}`);
  if (
    haystack.includes('rendimiento') ||
    haystack.includes('reintegro') ||
    haystack.includes('recupero') ||
    haystack.includes('premio') ||
    haystack.includes('ajuste')
  ) {
    return false;
  }
  const catNorm = normalizeText(v.category || '');
  const clientNorm = normalizeText(v.clientName);
  if (catNorm.includes('alquiler') || clientNorm.includes('inquilino')) {
    return haystack.includes('alquiler') || haystack.includes('inquilino');
  }
  const keyTokens = clientNorm
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((t) => t.length >= 4 && !VENTURE_STOPWORDS.has(t));
  if (keyTokens.length === 0) return false;
  return keyTokens.some((t) => haystack.includes(t));
}

export function resolveVentureLatestCollection(
  v: DomVentureDTO,
  transactions: TransactionItem[],
  maxYm?: string
): { amount: number; date: string } | null {
  let latestDate = '';
  let latestAmount: number | null = null;
  for (const tx of transactions) {
    const txYm = tx.occurredOn?.slice(0, 7);
    if (!txYm || (maxYm && txYm > maxYm)) continue;
    if (!matchesVentureTx(v, tx)) continue;
    if (tx.occurredOn >= latestDate) {
      latestDate = tx.occurredOn;
      latestAmount = tx.amount;
    }
  }
  return latestAmount !== null ? { amount: latestAmount, date: latestDate } : null;
}

export function resolveVentureProjectedAmount(
  v: DomVentureDTO,
  ym: string,
  transactions: TransactionItem[],
  opts?: { baseYm?: string; ipcMonthlyRate?: number }
): number {
  const explicit = getExplicitProjection(v.monthlyProjections, ym);
  if (explicit !== null) return explicit;
  const baseYm = opts?.baseYm;
  const ipcRate = opts?.ipcMonthlyRate ?? 0;
  const latest = resolveVentureLatestCollection(v, transactions, baseYm ?? ym);
  const base = latest !== null ? Math.max(latest.amount, v.baseMonthlyAmount) : v.baseMonthlyAmount;
  if (!baseYm || ipcRate <= 0) return base;
  const monthsAhead = diffMonths(baseYm, ym);
  if (monthsAhead <= 0) return base;
  return Math.round(base * computeVentureIpcFactor(v, monthsAhead, ipcRate) * 100) / 100;
}

function matchesExpenseTx(e: DomExpenseDTO, tx: TransactionItem): boolean {
  if (tx.direction !== 'expense' || tx.amount <= 0) return false;
  if (tx.operationType === 'pago_tarjeta') return false;
  const haystack = normalizeText(`${tx.counterparty || ''} ${tx.description}`);
  const sup = normalizeText(e.supplierName);
  const con = normalizeText(e.concept);
  if (sup.includes('alimentaria') || con.includes('alimentaria')) return haystack.includes('alimentaria');
  if (sup.includes('afip') || con.includes('monotributo')) return haystack.includes('afip') || haystack.includes('monotributo');
  if (sup.includes('medico') || con.includes('medico')) return haystack.includes('medico') || haystack.includes('fonoaudiolog');
  if (sup.includes('epec')) return haystack.includes('epec');
  if (sup.includes('ecogas')) return haystack.includes('ecogas');
  if (sup.includes('cooperativa') || con.includes('agua')) return haystack.includes('agua');
  if (sup.includes('sitsa')) return haystack.includes('sitsa');
  if (sup.includes('claro') || sup.includes('personal')) return haystack.includes('claro') || haystack.includes('personal');
  if (sup.includes('supabase')) return haystack.includes('supabase');
  if (sup.includes('hostinger')) return haystack.includes('hostinger');
  if (sup.includes('openai')) return haystack.includes('openai') || haystack.includes('chatgpt');
  if (sup.includes('tusfacturas')) return haystack.includes('tusfacturas');
  if (sup.includes('azar') || con.includes('loteria')) {
    return (
      haystack.includes('loteria') ||
      haystack.includes('quini') ||
      haystack.includes('brinco') ||
      haystack.includes('azar') ||
      haystack.includes('telekino') ||
      haystack.includes('loto')
    );
  }
  if (sup.includes('ocio') || sup.includes('entretenimiento') || con.includes('entretenimiento')) {
    return (
      haystack.includes('bachata') ||
      haystack.includes('salsa') ||
      haystack.includes('ninjitsu') ||
      haystack.includes('running') ||
      haystack.includes('despedida') ||
      haystack.includes('joda') ||
      haystack.includes('evento') ||
      haystack.includes('cine') ||
      haystack.includes('cafeteria') ||
      /\bcafe(s)?\b/.test(haystack) ||
      haystack.includes('libro') ||
      haystack.includes('libreria') ||
      haystack.includes('ocio') ||
      haystack.includes('entretenimiento') ||
      haystack.includes('salida')
    );
  }
  if (sup.includes('almacen') || con.includes('almacen') || con.includes('panaderia')) {
    return (
      haystack.includes('almacen') ||
      haystack.includes('panaderia') ||
      haystack.includes('panificado') ||
      haystack.includes('bizcochitos') ||
      haystack.includes('leche') ||
      haystack.includes('verduleria') ||
      haystack.includes('carniceria') ||
      haystack.includes('kiosco') ||
      haystack.includes('despensa')
    );
  }
  const tokens = sup.replace(/[^a-z0-9\s]/g, ' ').split(/\s+/).filter((t) => t.length >= 5);
  return tokens.some((t) => haystack.includes(t));
}

function classifyTransactionCategory(
  tx: TransactionItem,
  acc: DomAccountDTO | undefined,
  ventureMatcher: Map<string, string>,
  expenseMatcher: Map<string, string>
): string {
  const descKey = tx.description.trim().toLowerCase();
  const pairKey = `${tx.counterparty || ''}::${tx.description}`.trim().toLowerCase();
  const matched = tx.direction === 'income'
    ? (ventureMatcher.get(pairKey) ?? ventureMatcher.get(descKey))
    : (expenseMatcher.get(pairKey) ?? expenseMatcher.get(descKey));
  if (matched) return matched;

  const haystack = normalizeText(`${tx.counterparty || ''} ${tx.description}`);
  if (tx.direction === 'income') {
    if (haystack.includes('alquiler') || haystack.includes('inquilino')) return 'Alquileres';
    if (haystack.includes('rendimiento')) return 'Rendimientos Financieros';
    if (haystack.includes('recupero') || haystack.includes('reintegro') || haystack.includes('premio')) {
      return 'Recuperos y Reintegros';
    }
    return acc?.name || 'Servicios y Honorarios';
  }

  if (acc && isUsdAccount(acc)) return 'Egresos en Dólares (USD)';
  if (haystack.includes('alimentaria')) return 'Familia & Hijos';
  if (haystack.includes('medico') || haystack.includes('fonoaudiolog') || haystack.includes('farmacia') || haystack.includes('ecofarma')) {
    return 'Salud';
  }
  if (
    haystack.includes('supermercado') ||
    haystack.includes('redolfi') ||
    haystack.includes('almacen') ||
    haystack.includes('panaderia') ||
    haystack.includes('panificado') ||
    haystack.includes('bizcochitos') ||
    haystack.includes('leche') ||
    haystack.includes('isis')
  ) {
    return 'Alimentación & Hogar';
  }
  if (haystack.includes('epec') || haystack.includes('ecogas') || haystack.includes('agua') || haystack.includes('seguridad') || haystack.includes('seguros')) {
    return 'Servicios';
  }
  if (haystack.includes('claro') || haystack.includes('sitsa') || haystack.includes('internet') || haystack.includes('personal')) {
    return 'Conectividad';
  }
  if (
    haystack.includes('supabase') ||
    haystack.includes('openai') ||
    haystack.includes('chatgpt') ||
    haystack.includes('google') ||
    haystack.includes('microsoft') ||
    haystack.includes('hostinger') ||
    haystack.includes('hbo') ||
    haystack.includes('emergent') ||
    haystack.includes('tusfacturas')
  ) {
    return 'Software & Infraestructura';
  }
  if (isTaxOrPerception(haystack)) return 'Impuestos';
  if (haystack.includes('nafta') || haystack.includes('shell') || haystack.includes('ramonda') || haystack.includes('amortiguador')) {
    return 'Vehículo y Combustible';
  }
  if (
    haystack.includes('loteria') ||
    haystack.includes('quini') ||
    haystack.includes('brinco') ||
    haystack.includes('bachata') ||
    haystack.includes('salsa') ||
    haystack.includes('ninjitsu') ||
    haystack.includes('running') ||
    haystack.includes('despedida') ||
    haystack.includes('joda') ||
    haystack.includes('evento') ||
    haystack.includes('cine') ||
    haystack.includes('cafeteria') ||
    haystack.includes('libro') ||
    haystack.includes('libreria') ||
    haystack.includes('ocio')
  ) {
    return 'Ocio y Entretenimiento';
  }
  if (haystack.includes('ajuste') || haystack.includes('arqueo')) return 'Ajustes y Reconciliación Contable';
  return acc?.code === '5.1.01.02' ? 'Alimentación & Hogar' : 'Varios';
}

export function isTaxOrPerception(label: string): boolean {
  const lower = label.toLowerCase();
  return (
    lower.includes('impuesto') ||
    lower.includes('iva') ||
    lower.includes('percepción') ||
    lower.includes('percepcion') ||
    lower.includes('arca') ||
    lower.includes('afip') ||
    lower.includes('iibb') ||
    lower.includes('monotributo') ||
    lower.includes('rg ')
  );
}

export function computeAccountBalances(
  accounts: DomAccountDTO[],
  entries: DomJournalEntryDTO[]
): Map<number, number> {
  const balances = new Map<number, number>();
  const accountMap = new Map<number, DomAccountDTO>();
  accounts.forEach((a) => {
    accountMap.set(a.id, a);
    balances.set(a.id, entries.length === 0 ? (a.currentBalance || a.openingBalance || 0) : 0);
  });

  if (entries.length === 0) return balances;

  for (const entry of entries) {
    for (const line of entry.lines) {
      const acc = accountMap.get(line.accountId);
      if (!acc) continue;
      const prev = balances.get(acc.id) ?? 0;
      const isDebitNormal = acc.nature === 'debit';
      const delta = isDebitNormal ? line.debit - line.credit : line.credit - line.debit;
      balances.set(acc.id, prev + delta);
    }
  }
  return balances;
}

export function selectResumenData(data: DomesticSiteDataset) {
  const balances = computeAccountBalances(data.accounts, data.journalEntries);
  const accountById = new Map(data.accounts.map((a) => [a.id, a]));
  const rate = data.usdExchangeRate && data.usdExchangeRate > 0 ? data.usdExchangeRate : 1550;

  // Liquidity balances
  let disponibleArs = 0;
  let cashBalanceArs = 0;
  let bankBalanceArs = 0;
  let disponibleUsdArs = 0;
  let usdUnitsDelta = 0;
  let hasUsdUnitMemos = false;

  for (const entry of data.journalEntries) {
    for (const line of entry.lines) {
      const acc = accountById.get(line.accountId);
      if (!acc || !isUsdAccount(acc) || acc.kind === 'liability' || acc.kind === 'expense' || acc.kind === 'income') continue;
      const units = parseUsdUnitsFromMemo(line.memo || entry.description);
      if (units !== null) {
        hasUsdUnitMemos = true;
        usdUnitsDelta += line.debit > 0 ? units : -units;
      }
    }
  }

  const accountLiquidity: { name: string; code: string; balanceArs: number; balanceUsd: number }[] = [];

  for (const acc of data.accounts) {
    if (acc.isArchived) continue;
    const bal = balances.get(acc.id) ?? 0;
    if (acc.code.startsWith('1.1.01.')) {
      cashBalanceArs += bal;
      disponibleArs += bal;
      accountLiquidity.push({ name: acc.name, code: acc.code, balanceArs: bal, balanceUsd: 0 });
    } else if (acc.code === '1.1.02.01' || acc.code === '1.1.02.02') {
      bankBalanceArs += bal;
      disponibleArs += bal;
      accountLiquidity.push({ name: acc.name, code: acc.code, balanceArs: bal, balanceUsd: 0 });
    } else if (isUsdAccount(acc) && acc.kind !== 'liability' && acc.kind !== 'expense' && acc.kind !== 'income') {
      disponibleUsdArs += bal;
      const usdBal = hasUsdUnitMemos && acc.code === '1.1.02.03' ? usdUnitsDelta : bal / rate;
      accountLiquidity.push({ name: acc.name, code: acc.code, balanceArs: bal, balanceUsd: usdBal });
    }
  }

  const disponibleUsd = Math.abs(disponibleUsdArs) < 0.01 && (!hasUsdUnitMemos || Math.abs(usdUnitsDelta) < 0.01)
    ? 0
    : hasUsdUnitMemos
    ? usdUnitsDelta
    : disponibleUsdArs / rate;

  // Fallback if journal lines aren't loaded yet: derive liquid balance from transactions
  if (data.journalEntries.length === 0 && data.transactions.length > 0) {
    disponibleArs = data.transactions.reduce((sum, tx) => {
      if (tx.paymentCondition === 'cta_cte') return sum;
      return sum + (tx.direction === 'income' ? tx.amount : -tx.amount);
    }, 0);
  }

  // Period transactions (ARS only — exclude USD accounts so currencies never mix)
  const isUsdTx = (tx: TransactionItem): boolean => {
    const clsAcc = tx.classificationAccountId ? accountById.get(tx.classificationAccountId) : undefined;
    const pm = (tx.paymentMethod || '').toLowerCase();
    return (
      isUsdAccount(clsAcc) ||
      tx.description.includes('[TARJETA USD') ||
      pm.includes('usd') ||
      pm.includes('dólar') ||
      pm.includes('dolar')
    );
  };
  const periodTxs = data.transactions.filter((tx) => isDateInPeriod(tx.occurredOn, data.periodFilter) && !isUsdTx(tx));
  const incomeTxs = periodTxs.filter(
    (tx) => tx.direction === 'income' && tx.operationType !== 'cobro'
  );
  const expenseTxs = periodTxs.filter(
    (tx) => tx.direction === 'expense' && tx.operationType !== 'pago' && tx.operationType !== 'pago_tarjeta'
  );

  const ingresosPeriodo = incomeTxs.reduce((s, t) => s + t.amount, 0);
  const gastosPeriodo = expenseTxs.reduce((s, t) => s + t.amount, 0);
  const isCashOrBankMethod = (pm?: string): boolean => {
    const low = (pm || '').toLowerCase();
    return low.includes('caja') || low.includes('efectivo') || low.includes('banco') || low.includes('naranja') || low.includes('transfer') || low.includes('débit') || low.includes('debit') || low.includes('mercado');
  };
  const cobradoPeriodo = periodTxs
    .filter((tx) => tx.direction === 'income' && isCashOrBankMethod(tx.paymentMethod) && !tx.paymentMethod?.toLowerCase().includes('tarjeta'))
    .reduce((s, t) => s + t.amount, 0);
  const pagadoPeriodo = periodTxs
    .filter((tx) => tx.direction === 'expense' && isCashOrBankMethod(tx.paymentMethod) && !tx.paymentMethod?.toLowerCase().includes('tarjeta'))
    .reduce((s, t) => s + t.amount, 0);
  const resultadoPeriodo = ingresosPeriodo - gastosPeriodo;

  // Upcoming 12m card + debt installments
  const cardUpcoming = (data.cashSnapshot?.plans ?? []).reduce((sum, plan) => {
    const amounts = cardPlanAmounts(plan, data.cashSnapshot?.payments ?? []);
    return sum + amounts.outstanding.toAmount();
  }, 0);
  const billsUpcoming = (data.cashSnapshot?.bills ?? []).reduce(
    (sum, b) => sum + pendingBillAmount(b).toAmount(),
    0
  );
  const confirmedDebts = data.debts.filter((d) => !isProjectedDebt(d));
  const totalDebtBalance = confirmedDebts.reduce((sum, d) => sum + (d.balance || 0), 0);
  const cardDebt = data.accounts
    .filter((a) => a.code === '2.1.01.04')
    .reduce((s, a) => s + (balances.get(a.id) ?? 0), 0);
  const cardDebtUsd = data.accounts
    .filter((a) => a.code === '2.1.01.05')
    .reduce((s, a) => s + (balances.get(a.id) ?? 0), 0);
  const cardFutureUnaccrued = data.accounts
    .filter((a) => a.code === '2.2.01.03')
    .reduce((s, a) => s + (balances.get(a.id) ?? 0), 0);
  const cardCreditLimit =
    data.cards && data.cards.length > 0
      ? data.cards
          .filter((c) => c.status === 'active')
          .reduce((s, c) => s + (c.creditLimit || 0), 0)
      : (data.cashSnapshot?.cards ?? [])
          .filter((c) => c.active !== false)
          .reduce((s, c) => s + (c.creditLimit ?? 0), 0);
  const theoreticalCardAvailable =
    cardCreditLimit > 0
      ? Math.max(0, cardCreditLimit - (cardDebt + cardFutureUnaccrued + cardDebtUsd * rate))
      : 0;
  const cardAvailableCredit =
    typeof data.cardAvailableOverride === 'number' && data.cardAvailableOverride > 0
      ? data.cardAvailableOverride
      : theoreticalCardAvailable;
  const cuotasProximas = Math.max(cardUpcoming, cardDebt) + billsUpcoming + totalDebtBalance;

  // Monthly evolution (last 3 / up to 6 months with activity, ARS only)
  const monthBuckets = new Map<string, { income: number; expense: number }>();
  for (const tx of data.transactions) {
    if (isUsdTx(tx)) continue;
    const ym = tx.occurredOn?.slice(0, 7);
    if (!ym) continue;
    const bucket = monthBuckets.get(ym) ?? { income: 0, expense: 0 };
    if (tx.direction === 'income' && tx.operationType !== 'cobro') bucket.income += tx.amount;
    if (tx.direction === 'expense' && tx.operationType !== 'pago' && tx.operationType !== 'pago_tarjeta') {
      bucket.expense += tx.amount;
    }
    monthBuckets.set(ym, bucket);
  }
  const monthlyEvolution = [...monthBuckets.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .slice(-6)
    .map(([ym, vals]) => ({
      ym,
      label: formatMonthLabel(ym, 'short'),
      income: vals.income,
      expense: vals.expense,
    }));

  // Top categories (incomes & expenses)
  const buildTopCategories = (list: TransactionItem[], total: number): CategoryBarItem[] => {
    const map = new Map<string, number>();
    for (const tx of list) {
      const acc = tx.classificationAccountId ? accountById.get(tx.classificationAccountId) : undefined;
      const cat = acc?.name || tx.operationType || 'Sin categoría';
      map.set(cat, (map.get(cat) ?? 0) + tx.amount);
    }
    return [...map.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6)
      .map(([name, amount]) => ({
        name,
        amount,
        percent: total > 0 ? Math.min(100, (amount / total) * 100) : 0,
      }));
  };

  // Net worth
  const investments = data.accounts
    .filter((a) => !a.isArchived && a.code.startsWith('1.1.04.'))
    .reduce((s, a) => s + (balances.get(a.id) ?? 0), 0);
  const inventoryAccounts = data.accounts
    .filter((a) => !a.isArchived && a.code.startsWith('1.1.05.'))
    .reduce((s, a) => s + (balances.get(a.id) ?? 0), 0);
  const receivables = data.accounts
    .filter((a) => !a.isArchived && a.code.startsWith('1.1.03.'))
    .reduce((s, a) => s + (balances.get(a.id) ?? 0), 0);
  const fixedAssetsNet = data.fixedAssets.reduce(
    (s, f) => s + Math.max(0, f.acquisitionCost - f.accumulatedDepreciation),
    0
  );
  const nonLoanLiabilities = data.accounts
    .filter((a) => !a.isArchived && a.kind === 'liability' && !a.code.startsWith('2.2.01.'))
    .reduce((s, a) => s + (balances.get(a.id) ?? 0), 0);
  const loanAccountBalance = data.accounts
    .filter((a) => !a.isArchived && a.code.startsWith('2.2.01.'))
    .reduce((s, a) => s + (balances.get(a.id) ?? 0), 0);
  const totalLiabilities = nonLoanLiabilities + Math.max(loanAccountBalance, totalDebtBalance);
  const patrimonioNeto =
    disponibleArs + disponibleUsdArs + investments + inventoryAccounts + receivables + fixedAssetsNet - totalLiabilities;

  // Providers aggregation — separated strictly by currency (ARS vs USD) and period
  const providerArsMap = new Map<string, ProviderSummaryRow>();
  const providerUsdMap = new Map<string, ProviderSummaryRow>();
  for (const tx of data.transactions) {
    if (tx.direction !== 'expense') continue;
    if (tx.operationType === 'pago' || tx.operationType === 'pago_tarjeta') continue;
    if (!isDateInPeriod(tx.occurredOn, data.periodFilter)) continue;

    const rawName = (tx.counterparty || '').trim();
    const isIdentified =
      rawName.length > 0 &&
      rawName.toLowerCase() !== 'consumidor final' &&
      rawName.toLowerCase() !== 'varios';
    const key = isIdentified ? rawName : 'Por identificar';
    const isUsd = isUsdTx(tx);
    const targetMap = isUsd ? providerUsdMap : providerArsMap;
    const current = targetMap.get(key) ?? {
      name: key,
      movements: 0,
      expensesArs: 0,
      expensesUsd: 0,
      lastDate: tx.occurredOn || '',
      identification: isIdentified ? 'Identificado' : 'Por identificar',
    };
    current.movements += 1;
    if (isUsd) current.expensesUsd += tx.amount;
    else current.expensesArs += tx.amount;
    if ((tx.occurredOn || '') > current.lastDate) current.lastDate = tx.occurredOn || '';
    targetMap.set(key, current);
  }
  const providersArs = [...providerArsMap.values()].sort((a, b) => b.expensesArs - a.expensesArs);
  const providersUsd = [...providerUsdMap.values()].sort((a, b) => b.expensesUsd - a.expensesUsd);

  // Vehicles & Real Estate from fixed assets
  const vehicles = data.fixedAssets.filter((f) => f.category === 'vehiculos');
  const realEstate = data.fixedAssets.filter((f) => f.category === 'inmuebles');

  // Creditors summary
  const creditorRows = data.creditors.map((c) => {
    const creditorDebt = confirmedDebts
      .filter((d) => d.creditor.toLowerCase() === c.name.toLowerCase())
      .reduce((s, d) => s + d.balance, 0);
    return {
      id: c.id,
      name: c.name,
      balanceArs: creditorDebt,
      balanceUsd: 0,
      note: c.kind,
    };
  });

  return {
    disponibleArs,
    cashBalanceArs,
    bankBalanceArs,
    disponibleUsd,
    disponibleUsdArs,
    resultadoPeriodo,
    ingresosPeriodo,
    cobradoPeriodo,
    gastosPeriodo,
    pagadoPeriodo,
    cuotasProximas,
    cardFutureUnaccrued,
    cardDebtUsd,
    cardCreditLimit,
    cardAvailableCredit,
    patrimonioNeto,
    accountLiquidity,
    monthlyEvolution,
    topIncomes: buildTopCategories(incomeTxs, ingresosPeriodo),
    topExpenses: buildTopCategories(expenseTxs, gastosPeriodo),
    providers: providersArs,
    providersArs,
    providersUsd,
    vehicles,
    realEstate,
    creditorRows,
    cardDebt,
    totalDebtBalance,
    debts: data.debts,
  };
}

export function selectFlowProjection(data: DomesticSiteDataset, startYm: string, monthsOverride?: string[]) {
  const months = monthsOverride && monthsOverride.length > 0 ? monthsOverride : generateMonthSequence(startYm, 12);
  const resumen = selectResumenData(data);
  const rate = data.usdExchangeRate && data.usdExchangeRate > 0 ? data.usdExchangeRate : 1550;
  const ipcBaseYm = data.ipcBaseYm || startYm;
  const ipcMonthlyRate = data.ipcMonthlyRate ?? 0;
  const accountById = new Map(data.accounts.map((a) => [a.id, a]));
  const round2 = (n: number): number => Math.round(n * 100) / 100;

  const cycleStart = `${prevMonthYm(startYm)}-28`;
  const planZCurrentCycleTxs = data.transactions.filter((tx) => {
    if (tx.direction !== 'expense') return false;
    if (tx.operationType === 'pago' || tx.operationType === 'pago_tarjeta') return false;
    if ((tx.occurredOn ?? '') < cycleStart) return false;
    if (!(tx.paymentMethod ?? '').toLowerCase().includes('tarjeta')) return false;
    const desc = tx.description ?? '';
    if (!/plan\s*z(eta)?/i.test(desc) || /devengamiento/i.test(desc)) return false;
    const acc = tx.classificationAccountId ? accountById.get(tx.classificationAccountId) : undefined;
    if (acc && isUsdAccount(acc)) return false;
    return true;
  });
  const planZCurrentCycleTotal = round2(planZCurrentCycleTxs.reduce((s, tx) => s + tx.amount, 0));
  const planZCuota1 = round2(planZCurrentCycleTotal / 3);
  const planZDeferredRaw = round2(planZCurrentCycleTotal - planZCuota1);
  const effectivePlanZDeferred =
    months[0] === startYm && resumen.cardDebt > 0 ? Math.min(resumen.cardDebt, planZDeferredRaw) : 0;
  const planZCuota2 = round2(effectivePlanZDeferred / 2);
  const planZCuota3 = round2(effectivePlanZDeferred - planZCuota2);

  // Percepciones fiscales (IIBB, IVA, RG 5617) del ciclo actual: se descuentan SOLO
  // en el flujo proyectado porque el resumen USD se cancela directamente en dólares.
  const perceptionCycleTxs = data.transactions.filter((tx) => {
    if (tx.direction !== 'expense') return false;
    if (tx.operationType === 'pago' || tx.operationType === 'pago_tarjeta') return false;
    if ((tx.occurredOn ?? '') < cycleStart) return false;
    if (!(tx.paymentMethod ?? '').toLowerCase().includes('tarjeta')) return false;
    const desc = tx.description ?? '';
    if (!/percepci[oó]n|percep\b/i.test(desc)) return false;
    const acc = tx.classificationAccountId ? accountById.get(tx.classificationAccountId) : undefined;
    if (acc && isUsdAccount(acc)) return false;
    return true;
  });
  const perceptionCycleTotal = round2(perceptionCycleTxs.reduce((s, tx) => s + tx.amount, 0));
  const effectivePerceptionDeduction =
    months[0] === startYm && resumen.cardDebt > 0 && resumen.cardDebtUsd > 0
      ? Math.min(Math.max(0, round2(resumen.cardDebt - effectivePlanZDeferred)), perceptionCycleTotal)
      : 0;

  const usdActivityByMonth = new Map<string, { compraArs: number; compraUsd: number; egresoUsd: number }>();
  for (const entry of data.journalEntries) {
    const ym = entry.entryDate?.slice(0, 7);
    if (!ym) continue;
    for (const line of entry.lines) {
      const acc = accountById.get(line.accountId);
      if (!acc || acc.code !== '1.1.02.03') continue;
      const cur = usdActivityByMonth.get(ym) ?? { compraArs: 0, compraUsd: 0, egresoUsd: 0 };
      const units = parseUsdUnitsFromMemo(line.memo || entry.description);
      if (line.debit > 0) {
        cur.compraArs += line.debit;
        cur.compraUsd += units ?? line.debit / rate;
      }
      if (line.credit > 0) {
        cur.compraArs -= line.credit;
        cur.egresoUsd += units ?? line.credit / rate;
      }
      usdActivityByMonth.set(ym, cur);
    }
  }

  const cardDebtScheduleById = new Map<string, Map<string, number>>();
  const bankDebtScheduleById = new Map<string, Map<string, number>>();
  const projectedDebtScheduleById = new Map<string, Map<string, number>>();
  for (const d of data.debts) {
    if (d.balance <= 0 || !d.terms) continue;
    const perMonth = new Map<string, number>();
    for (const inst of projectInstallments(d.terms)) {
      const ym = inst.dueOn.slice(0, 7);
      perMonth.set(ym, (perMonth.get(ym) ?? 0) + inst.paymentCents / 100);
    }
    if (isProjectedDebt(d)) {
      projectedDebtScheduleById.set(d.id, perMonth);
    } else if (isCardDebt(d)) {
      cardDebtScheduleById.set(d.id, perMonth);
    } else {
      bankDebtScheduleById.set(d.id, perMonth);
    }
  }

  const isCashOrBankExpense = (e: DomExpenseDTO): boolean =>
    !isUsdExpense(e) && (e.defaultPaymentMethod !== 'card' || normalizeText(e.supplierName).includes('afip'));

  const isPlanZRecurringExpense = (e: DomExpenseDTO): boolean => {
    const hay = normalizeText(`${e.supplierName} ${e.concept}`);
    return hay.includes('supermercado') || hay.includes('plan z');
  };

  const cardExpenseCashOutForMonth = (e: DomExpenseDTO, ym: string, idx: number): number => {
    const base = getProjectionAmount(e.monthlyProjections, e.baseMonthlyAmount, prevMonthYm(ym));
    if (!isPlanZRecurringExpense(e) || months[0] !== startYm) return base;
    if (idx === 2) return round2(base / 3);
    if (idx === 3) return round2((base * 2) / 3);
    return base;
  };

  const cardRecurringOpexForMonth = (targetYm: string, idx: number): number =>
    round2(
      data.expenses
        .filter((e) => e.status === 'activo' && !isUsdExpense(e) && !isCashOrBankExpense(e))
        .reduce((s, e) => s + cardExpenseCashOutForMonth(e, targetYm, idx), 0)
    );

  const cardRecurringUsdForMonth = (targetYm: string): number =>
    round2(
      data.expenses
        .filter((e) => e.status === 'activo' && isUsdExpense(e))
        .reduce((s, e) => s + getProjectionAmount(e.monthlyProjections, e.baseMonthlyAmount, prevMonthYm(targetYm)), 0)
    );

  let runningArs = resumen.disponibleArs;
  let runningUsd = resumen.disponibleUsd;

  const arsCols = months.map((ym, idx) => {
    const isCurrentPartial = idx === 0 && ym === startYm;
    const monthCashTxs = isCurrentPartial
      ? data.transactions.filter(
          (tx) =>
            tx.occurredOn?.slice(0, 7) === ym &&
            (tx.paymentMethod === 'Caja Efectivo' || tx.paymentMethod === 'C.A. Naranja')
        )
      : [];

    const cobros = round2(
      data.ventures
        .filter((v) => v.status === 'activo')
        .reduce((s, v) => {
          if (isCurrentPartial) {
            const alreadyCollected = data.transactions.some(
              (tx) => tx.occurredOn?.slice(0, 7) === ym && matchesVentureTx(v, tx)
            );
            if (alreadyCollected) return s;
          }
          return s + resolveVentureProjectedAmount(v, ym, data.transactions, { baseYm: ipcBaseYm, ipcMonthlyRate });
        }, 0)
    );

    const pagosEfectivo = round2(
      data.expenses
        .filter((e) => e.status === 'activo' && isCashOrBankExpense(e))
        .reduce((s, e) => {
          const projected = getProjectionAmount(e.monthlyProjections, e.baseMonthlyAmount, ym);
          if (!isCurrentPartial) return s + projected;
          const paidInMonth = monthCashTxs
            .filter((tx) => matchesExpenseTx(e, tx))
            .reduce((acc, tx) => acc + tx.amount, 0);
          return s + Math.max(0, round2(projected - paidInMonth));
        }, 0)
    );

    let cardDebtDue = 0;
    cardDebtScheduleById.forEach((perMonth) => {
      cardDebtDue += perMonth.get(ym) ?? 0;
    });

    let bankDebtDue = 0;
    bankDebtScheduleById.forEach((perMonth) => {
      bankDebtDue += perMonth.get(ym) ?? 0;
    });

    const plannedCards = (data.cashSnapshot?.plans ?? [])
      .filter((p) => p.month === ym)
      .reduce((s, p) => s + (p.planned ?? p.total), 0);

    const planZExtraForMonth =
      months[0] === startYm
        ? idx === 2
          ? planZCuota2
          : idx === 3
          ? planZCuota3
          : 0
        : 0;

    const cuotasTarjeta =
      plannedCards > 0
        ? plannedCards
        : isCurrentPartial
        ? 0
        : idx === 1 && months[0] === startYm && resumen.cardDebt > 0
        ? round2(Math.max(0, resumen.cardDebt - effectivePlanZDeferred - effectivePerceptionDeduction))
        : round2(cardDebtDue + cardRecurringOpexForMonth(ym, idx) + planZExtraForMonth);

    const deudasBancarias = bankDebtDue;

    const billsDue = (data.cashSnapshot?.bills ?? [])
      .filter((b) => (b.dueDate ?? b.date).slice(0, 7) === ym)
      .reduce((s, b) => s + pendingBillAmount(b).toAmount(), 0);
    const otrosPagos = billsDue;
    const usdMonth = usdActivityByMonth.get(ym);
    const compraUsdArs = isCurrentPartial ? 0 : Math.max(0, usdMonth?.compraArs ?? 0);
    const reintegroImpuestos = isCurrentPartial
      ? 0
      : data.transactions
          .filter((tx) => tx.occurredOn?.slice(0, 7) === ym && tx.direction === 'income')
          .filter((tx) => {
            const desc = tx.description.toLowerCase();
            return (desc.includes('reintegro') || desc.includes('devolucion') || desc.includes('devolución')) && isTaxOrPerception(desc);
          })
          .reduce((s, tx) => s + tx.amount, 0);
    const cardDebtUsdDue = isCurrentPartial
      ? 0
      : idx === 1 && months[0] === startYm
      ? resumen.cardDebtUsd
      : cardRecurringUsdForMonth(ym);
    const tarjetaUsdArs = isCurrentPartial ? 0 : round2(cardDebtUsdDue * rate);
    const neto = round2(
      cobros - pagosEfectivo - cuotasTarjeta - tarjetaUsdArs - deudasBancarias - otrosPagos - compraUsdArs + reintegroImpuestos
    );
    const saldoInicial = runningArs;
    const saldoFinal = round2(saldoInicial + neto);
    runningArs = saldoFinal;
    return {
      ym,
      saldoInicial,
      cobros,
      pagosEfectivo,
      cuotasTarjeta,
      tarjetaUsdArs,
      deudasBancarias,
      otrosPagos,
      compraUsdArs,
      reintegroImpuestos,
      neto,
      saldoFinal,
    };
  });

  const usdCols = months.map((ym, idx) => {
    const saldoInicial = runningUsd;
    const usdMonth = usdActivityByMonth.get(ym);
    const isCurrentPartial = idx === 0 && ym === startYm;
    const ingresosUsd = 0;
    const cardDebtUsdDue = isCurrentPartial
      ? 0
      : idx === 1 && months[0] === startYm
      ? resumen.cardDebtUsd
      : cardRecurringUsdForMonth(ym);
    const egresosUsd = round2((usdMonth?.egresoUsd ?? 0) + cardDebtUsdDue);
    const compraUsd = usdMonth?.compraUsd ?? 0;
    const neto = round2(ingresosUsd - egresosUsd + compraUsd);
    const saldoFinal = round2(saldoInicial + neto);
    runningUsd = saldoFinal;
    return { ym, saldoInicial, ingresosUsd, egresosUsd, cardDebtUsdDue, compraUsd, neto, saldoFinal, rate };
  });

  const bankDebtRows = data.debts
    .filter((d) => !isProjectedDebt(d) && d.balance > 0 && d.terms && !isCardDebt(d))
    .map((d) => {
      const perMonth = bankDebtScheduleById.get(d.id);
      return {
        id: `bd-${d.id}`,
        creditor: d.creditor,
        concept: d.type,
        values: months.map((ym) => -(perMonth?.get(ym) ?? 0)),
      };
    });

  const projectedDebtRows = data.debts
    .filter((d) => isProjectedDebt(d) && d.balance > 0 && d.terms)
    .map((d) => {
      const perMonth = projectedDebtScheduleById.get(d.id);
      return {
        id: `pd-${d.id}`,
        label: d.creditor,
        sublabel: d.type,
        values: months.map((ym) => -(perMonth?.get(ym) ?? 0)),
      };
    });

  type FlowDetailRow = {
    id: string;
    label: string;
    sublabel?: string;
    values: number[];
    subItems?: BreakdownLineItem[];
    subItemsTitle?: string;
  };

  const cobrosDetail: FlowDetailRow[] = data.ventures
    .filter((v) => v.status === 'activo')
    .map((v) => {
      const alreadyFirstMonth =
        months[0] === startYm &&
        data.transactions.some((tx) => tx.occurredOn?.slice(0, 7) === months[0] && matchesVentureTx(v, tx));
      const isRent = v.sourceType === 'alquiler' || normalizeText(v.category || '').includes('alquiler');
      const ipcSuffix =
        ipcMonthlyRate > 0 && v.sourceType !== 'extraordinario'
          ? isRent
            ? ' · IPC cuatrimestral'
            : ` · IPC ${ipcMonthlyRate}%/mes`
          : '';
      return {
        id: `fc-v-${v.id}`,
        label: v.clientName,
        sublabel: alreadyFirstMonth
          ? `Ya cobrado en ${startYm} · ${v.projectName}${ipcSuffix}`
          : `${v.projectName}${ipcSuffix}`,
        values: months.map((ym, idx) => {
          if (idx === 0 && ym === startYm && alreadyFirstMonth) return 0;
          return resolveVentureProjectedAmount(v, ym, data.transactions, { baseYm: ipcBaseYm, ipcMonthlyRate });
        }),
      };
    });

  const firstMonthCashTxs =
    months[0] === startYm
      ? data.transactions.filter(
          (tx) =>
            tx.occurredOn?.slice(0, 7) === startYm &&
            (tx.paymentMethod === 'Caja Efectivo' || tx.paymentMethod === 'C.A. Naranja')
        )
      : [];

  const formatShortPesos = (n: number): string =>
    `$ ${n.toLocaleString('es-AR', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;

  const pagosEfectivoDetail: FlowDetailRow[] = data.expenses
    .filter((e) => e.status === 'activo' && isCashOrBankExpense(e))
    .map((e) => {
      const firstProjected = getProjectionAmount(e.monthlyProjections, e.baseMonthlyAmount, months[0] ?? startYm);
      const matchedFirstMonthTxs =
        months[0] === startYm
          ? firstMonthCashTxs
              .filter((tx) => matchesExpenseTx(e, tx))
              .sort((a, b) => (b.occurredOn || '').localeCompare(a.occurredOn || ''))
          : [];
      const paidFirstMonth = round2(matchedFirstMonthTxs.reduce((acc, tx) => acc + tx.amount, 0));
      const firstPending = Math.max(0, round2(firstProjected - paidFirstMonth));
      const subItems: BreakdownLineItem[] = matchedFirstMonthTxs.map((tx) => ({
        id: `fc-e-${e.id}-tx-${tx.id}`,
        concept: tx.description,
        detail: tx.counterparty || tx.paymentMethod || 'Movimiento registrado',
        date: tx.occurredOn,
        amount: -tx.amount,
        currency: 'ARS',
        transactionId: tx.id,
      }));
      const sublabel =
        months[0] === startYm && paidFirstMonth > 0
          ? firstPending > 0
            ? `${e.concept} · presup. ${formatShortPesos(firstProjected)} − gastado ${formatShortPesos(paidFirstMonth)} en ${startYm}`
            : `${e.concept} · presupuesto cubierto/excedido (${formatShortPesos(paidFirstMonth)} gastado en ${startYm})`
          : e.concept;

      return {
        id: `fc-e-${e.id}`,
        label: e.supplierName,
        sublabel,
        values: months.map((ym, idx) => {
          if (idx === 0 && ym === startYm) return -firstPending;
          return -getProjectionAmount(e.monthlyProjections, e.baseMonthlyAmount, ym);
        }),
        ...(subItems.length > 0
          ? {
              subItems,
              subItemsTitle: `Consumos reales imputados en ${startYm} (${e.supplierName})`,
            }
          : {}),
      };
    });

  const cardModeByIdx = months.map((ym, idx) => {
    const plannedCards = (data.cashSnapshot?.plans ?? [])
      .filter((p) => p.month === ym)
      .reduce((s, p) => s + (p.planned ?? p.total), 0);
    if (plannedCards > 0) return { mode: 'planned' as const, plannedCards };
    if (idx === 0 && ym === startYm) return { mode: 'partial_zero' as const, plannedCards: 0 };
    if (idx === 1 && months[0] === startYm && resumen.cardDebt > 0) return { mode: 'current_card_debt' as const, plannedCards: 0 };
    return { mode: 'formula' as const, plannedCards: 0 };
  });

  const cuotasTarjetaDetail: FlowDetailRow[] = [];
  if (cardModeByIdx.some((m) => m.mode === 'planned')) {
    cuotasTarjetaDetail.push({
      id: 'fc-tc-planned',
      label: 'Planificador mensual de tarjetas',
      sublabel: 'Resúmenes programados manualmente',
      values: cardModeByIdx.map((m) => (m.mode === 'planned' ? -m.plannedCards : 0)),
    });
  }
  if (cardModeByIdx.some((m) => m.mode === 'current_card_debt')) {
    cuotasTarjetaDetail.push({
      id: 'fc-tc-current',
      label: 'Resumen en curso · Deuda en tarjetas ARS',
      sublabel: 'Saldo acumulado a vencer el mes próximo',
      values: cardModeByIdx.map((m) => (m.mode === 'current_card_debt' ? -resumen.cardDebt : 0)),
    });
  }
  if (effectivePlanZDeferred > 0 && cardModeByIdx[1]?.mode === 'current_card_debt') {
    const planZSubItems: BreakdownLineItem[] = [...planZCurrentCycleTxs]
      .sort((a, b) => (b.occurredOn || '').localeCompare(a.occurredOn || ''))
      .map((tx) => ({
        id: `fc-tc-planz-tx-${tx.id}`,
        concept: tx.description,
        detail: tx.counterparty || tx.paymentMethod || 'Tarjeta de Crédito',
        date: tx.occurredOn,
        amount: -tx.amount,
        currency: 'ARS',
        transactionId: tx.id,
      }));
    cuotasTarjetaDetail.push({
      id: 'fc-tc-planz-defer',
      label: 'Diferimiento Plan Z (3 cuotas sin interés)',
      sublabel: `${planZCurrentCycleTxs.length} consumos del ciclo · 2/3 pasan a los próx. 2 vencimientos`,
      values: months.map((_, idx) => (idx === 1 ? effectivePlanZDeferred : 0)),
      ...(planZSubItems.length > 0
        ? {
            subItems: planZSubItems,
            subItemsTitle: 'Consumos Plan Z del ciclo actual (base del diferimiento 2/3)',
          }
        : {}),
    });
    if (cardModeByIdx.some((m, idx) => (idx === 2 || idx === 3) && m.mode === 'formula')) {
      cuotasTarjetaDetail.push({
        id: 'fc-tc-planz-future',
        label: 'Plan Z ciclo actual · cuotas 2/3 y 3/3',
        sublabel: '3 cuotas sin interés (diferido del resumen actual)',
        values: months.map((_, idx) => {
          if (cardModeByIdx[idx]?.mode !== 'formula') return 0;
          if (idx === 2) return -planZCuota2;
          if (idx === 3) return -planZCuota3;
          return 0;
        }),
      });
    }
  }
  if (effectivePerceptionDeduction > 0 && cardModeByIdx[1]?.mode === 'current_card_debt') {
    const perceptionSubItems: BreakdownLineItem[] = [...perceptionCycleTxs]
      .sort((a, b) => (b.occurredOn || '').localeCompare(a.occurredOn || ''))
      .map((tx) => ({
        id: `fc-tc-percep-tx-${tx.id}`,
        concept: tx.description,
        detail: tx.counterparty || tx.paymentMethod || 'Tarjeta de Crédito',
        date: tx.occurredOn,
        amount: -tx.amount,
        currency: 'ARS',
        transactionId: tx.id,
      }));
    cuotasTarjetaDetail.push({
      id: 'fc-tc-percepciones-usd',
      label: 'Percepciones USD descontadas (se paga en dólares)',
      sublabel: `${perceptionCycleTxs.length} percepciones del ciclo · excluidas solo en proyección`,
      values: months.map((_, idx) => (idx === 1 ? effectivePerceptionDeduction : 0)),
      ...(perceptionSubItems.length > 0
        ? {
            subItems: perceptionSubItems,
            subItemsTitle: 'Percepciones del ciclo excluidas del pago en ARS',
          }
        : {}),
    });
  }
  for (const d of data.debts) {
    if (isProjectedDebt(d) || d.balance <= 0 || !d.terms || !isCardDebt(d)) continue;
    const perMonth = cardDebtScheduleById.get(d.id);
    cuotasTarjetaDetail.push({
      id: `fc-tc-d-${d.id}`,
      label: d.creditor,
      sublabel: d.type,
      values: months.map((ym, idx) => (cardModeByIdx[idx].mode === 'formula' ? -(perMonth?.get(ym) ?? 0) : 0)),
    });
  }
  for (const e of data.expenses) {
    if (e.status !== 'activo' || isUsdExpense(e) || isCashOrBankExpense(e)) continue;
    const isPlanZ = isPlanZRecurringExpense(e);
    cuotasTarjetaDetail.push({
      id: `fc-tc-e-${e.id}`,
      label: e.supplierName,
      sublabel: isPlanZ ? `${e.concept} · Plan Z 3 cuotas sin interés` : `${e.concept} (pago al vto. mes sig.)`,
      values: months.map((ym, idx) =>
        cardModeByIdx[idx].mode === 'formula'
          ? -cardExpenseCashOutForMonth(e, ym, idx)
          : 0
      ),
    });
  }

  const tarjetaUsdDetail: FlowDetailRow[] = [];
  if (months[0] === startYm && resumen.cardDebtUsd > 0 && months.length > 1) {
    tarjetaUsdDetail.push({
      id: 'fc-tusd-current',
      label: `Resumen en curso · Tarjeta USD (USD ${resumen.cardDebtUsd.toFixed(2)} × TC $ ${rate})`,
      sublabel: 'Cuenta 2.1.01.05 · Vencimiento enero',
      values: months.map((_, idx) => (idx === 1 ? -round2(resumen.cardDebtUsd * rate) : 0)),
    });
  }
  for (const e of data.expenses) {
    if (e.status !== 'activo' || !isUsdExpense(e)) continue;
    tarjetaUsdDetail.push({
      id: `fc-tusd-e-${e.id}`,
      label: e.supplierName,
      sublabel: `${e.concept} · USD × TC $ ${rate}`,
      values: months.map((ym, idx) => {
        if (idx === 0 && ym === startYm) return 0;
        if (idx === 1 && months[0] === startYm) return 0;
        const usdAmt = getProjectionAmount(e.monthlyProjections, e.baseMonthlyAmount, prevMonthYm(ym));
        return -round2(usdAmt * rate);
      }),
    });
  }

  const deudasBancariasDetail: FlowDetailRow[] = bankDebtRows.map((bd) => ({
    id: `fc-${bd.id}`,
    label: bd.creditor,
    sublabel: bd.concept,
    values: bd.values,
  }));

  const otrosPagosDetail: FlowDetailRow[] = (data.cashSnapshot?.bills ?? [])
    .map((b, i) => ({
      id: `fc-bill-${b.id ?? i}`,
      label: b.description || 'Factura programada',
      sublabel: `Vto. ${b.dueDate ?? b.date}`,
      values: months.map((ym) =>
        (b.dueDate ?? b.date).slice(0, 7) === ym ? -pendingBillAmount(b).toAmount() : 0
      ),
    }))
    .filter((row) => row.values.some((v) => Math.abs(v) > 0.005));

  const itemizedRows = [
    ...cobrosDetail.map((r) => ({ id: r.id, group: 'Cobros previstos', label: r.label, values: r.values })),
    ...pagosEfectivoDetail.map((r) => ({ id: r.id, group: 'Pagos operativos', label: r.label, values: r.values })),
    ...deudasBancariasDetail.map((r) => ({ id: r.id, group: 'Deudas bancarias', label: r.label, values: r.values })),
    ...cuotasTarjetaDetail.map((r) => ({ id: r.id, group: 'Pagos de tarjeta', label: r.label, values: r.values })),
  ];

  return {
    months,
    arsCols,
    usdCols,
    cardDebtUsd: resumen.cardDebtUsd,
    usdRate: rate,
    ipcMonthlyRate,
    planZDeferred: effectivePlanZDeferred,
    liquidAccountsArs: resumen.accountLiquidity.filter((a) => a.balanceUsd === 0),
    itemizedRows,
    bankDebtRows,
    projectedDebtRows,
    flowDetails: {
      cobros: cobrosDetail,
      pagosEfectivo: pagosEfectivoDetail,
      cuotasTarjeta: cuotasTarjetaDetail,
      tarjetaUsd: tarjetaUsdDetail,
      deudasBancarias: deudasBancariasDetail,
      otrosPagos: otrosPagosDetail,
    },
  };
}

export interface BreakdownLineItem {
  id: string;
  concept: string;
  detail?: string;
  category?: string;
  date?: string;
  amount: number;
  currency?: 'ARS' | 'USD';
  transactionId?: string;
  subItems?: BreakdownLineItem[];
  subItemsTitle?: string;
}

export function selectHistoricalCellItems(
  data: DomesticSiteDataset,
  opts: { kind: 'income' | 'expense' | 'net' | 'tax'; month: string; category?: string }
): BreakdownLineItem[] {
  const accountById = new Map(data.accounts.map((a) => [a.id, a]));
  const rate = data.usdExchangeRate && data.usdExchangeRate > 0 ? data.usdExchangeRate : 1550;
  const { expenseCategoryMatcher, ventureCategoryMatcher } = buildCategoryMatchers(data);
  const items: BreakdownLineItem[] = [];

  for (const tx of data.transactions) {
    if (tx.occurredOn?.slice(0, 7) !== opts.month) continue;
    const acc = tx.classificationAccountId ? accountById.get(tx.classificationAccountId) : undefined;
    const cat = classifyTransactionCategory(tx, acc, ventureCategoryMatcher, expenseCategoryMatcher);

    if (tx.direction === 'income' && tx.operationType !== 'cobro') {
      if (opts.kind !== 'income' && opts.kind !== 'net') continue;
      if (opts.category && cat !== opts.category) continue;
      items.push({
        id: `hist-inc-${tx.id}`,
        concept: tx.description,
        detail: tx.counterparty || tx.paymentMethod || 'Ingreso registrado',
        category: cat,
        date: tx.occurredOn,
        amount: tx.amount,
        currency: 'ARS',
        transactionId: tx.id,
      });
    } else if (
      tx.direction === 'expense' &&
      tx.operationType !== 'pago' &&
      tx.operationType !== 'pago_tarjeta'
    ) {
      if (opts.kind === 'income') continue;
      const isUsd = Boolean(acc && isUsdAccount(acc));
      const amtArs = isUsd ? tx.amount * rate : tx.amount;
      if (opts.kind === 'tax' && !isTaxOrPerception(cat) && !isTaxOrPerception(tx.description)) {
        continue;
      }
      if (opts.category && cat !== opts.category) continue;
      items.push({
        id: `hist-exp-${tx.id}`,
        concept: tx.description,
        detail: isUsd
          ? `USD ${tx.amount.toFixed(2)} × TC $ ${rate} · ${tx.paymentMethod || 'Tarjeta USD'}`
          : tx.counterparty || tx.paymentMethod || 'Egreso registrado',
        category: cat,
        date: tx.occurredOn,
        amount: opts.kind === 'net' ? -amtArs : amtArs,
        currency: 'ARS',
        transactionId: tx.id,
      });
    }
  }

  return items;
}

export function selectBudgetCellItems(
  data: DomesticSiteDataset,
  opts: { kind: 'income' | 'expense' | 'net' | 'tax' | 'usd'; month: string; category?: string; baseYm?: string }
): BreakdownLineItem[] {
  const rate = data.usdExchangeRate && data.usdExchangeRate > 0 ? data.usdExchangeRate : 1550;
  const ipcBaseYm = opts.baseYm ?? data.ipcBaseYm;
  const ipcMonthlyRate = data.ipcMonthlyRate ?? 0;
  if (opts.kind === 'usd') {
    return data.expenses
      .filter((e) => e.status === 'activo' && isUsdExpense(e))
      .map((e) => ({
        id: `bud-usd-e-${e.id}-${opts.month}`,
        concept: e.supplierName,
        detail: `${e.concept} · Tarjeta USD`,
        category: e.category || 'Egresos en Dólares (USD)',
        amount: getProjectionAmount(e.monthlyProjections, e.baseMonthlyAmount, opts.month),
        currency: 'USD' as const,
      }))
      .filter((i) => Math.abs(i.amount) >= 0.005);
  }
  const items: BreakdownLineItem[] = [];

  if (opts.kind === 'income' || opts.kind === 'net') {
    for (const v of data.ventures) {
      if (v.status !== 'activo') continue;
      const amt = resolveVentureProjectedAmount(v, opts.month, data.transactions, {
        baseYm: ipcBaseYm,
        ipcMonthlyRate,
      });
      const cat = v.category || v.projectName || 'Ingresos';
      if (opts.category && cat !== opts.category) continue;
      if (Math.abs(amt) < 0.005) continue;
      items.push({
        id: `bud-v-${v.id}-${opts.month}`,
        concept: v.clientName,
        detail: v.projectName,
        category: cat,
        amount: amt,
        currency: 'ARS',
      });
    }
  }

  if (opts.kind === 'expense' || opts.kind === 'net' || opts.kind === 'tax') {
    for (const e of data.expenses) {
      if (e.status !== 'activo') continue;
      const rawAmt = getProjectionAmount(e.monthlyProjections, e.baseMonthlyAmount, opts.month);
      const isUsd = isUsdExpense(e);
      const amt = isUsd ? Math.round(rawAmt * rate * 100) / 100 : rawAmt;
      const cat = isUsd ? 'Egresos en Dólares (USD)' : e.category || e.concept || 'Egresos';
      if (opts.kind === 'tax' && !isTaxOrPerception(cat) && !isTaxOrPerception(e.concept)) {
        continue;
      }
      if (opts.category && cat !== opts.category) continue;
      if (Math.abs(amt) < 0.005) continue;
      items.push({
        id: `bud-e-${e.id}-${opts.month}`,
        concept: e.supplierName,
        detail: isUsd
          ? `USD ${rawAmt.toFixed(2)} × TC $ ${rate} · ${e.concept}`
          : `${e.concept}${e.defaultPaymentMethod === 'card' ? ' · Tarjeta' : ' · Efectivo/Banco'}`,
        category: cat,
        amount: opts.kind === 'net' ? -amt : amt,
        currency: 'ARS',
      });
    }

    if (opts.kind !== 'tax') {
      for (const d of data.debts) {
        if (isProjectedDebt(d) || d.balance <= 0 || !d.terms) continue;
        const cat = `Deuda · ${d.creditor}`;
        if (opts.category && cat !== opts.category) continue;
        let debtMonthTotal = 0;
        for (const inst of projectInstallments(d.terms)) {
          if (inst.dueOn.slice(0, 7) === opts.month) {
            debtMonthTotal += inst.paymentCents / 100;
          }
        }
        if (debtMonthTotal <= 0) continue;
        items.push({
          id: `bud-d-${d.id}-${opts.month}`,
          concept: d.creditor,
          detail: d.type,
          category: cat,
          amount: opts.kind === 'net' ? -debtMonthTotal : debtMonthTotal,
          currency: 'ARS',
        });
      }
    }
  }

  return items;
}

function buildCategoryMatchers(data: DomesticSiteDataset) {
  const expenseCategoryMatcher = new Map<string, string>();
  for (const e of data.expenses) {
    if (e.category) {
      expenseCategoryMatcher.set(e.concept.trim().toLowerCase(), e.category);
      expenseCategoryMatcher.set(`${e.supplierName}::${e.concept}`.trim().toLowerCase(), e.category);
    }
  }
  const ventureCategoryMatcher = new Map<string, string>();
  for (const v of data.ventures) {
    if (v.category) {
      ventureCategoryMatcher.set(v.projectName.trim().toLowerCase(), v.category);
      ventureCategoryMatcher.set(`${v.clientName}::${v.projectName}`.trim().toLowerCase(), v.category);
    }
  }
  return { expenseCategoryMatcher, ventureCategoryMatcher };
}

export function selectMonthlyComparison(data: DomesticSiteDataset, startYm: string, monthsOverride?: string[]) {
  const months = monthsOverride && monthsOverride.length > 0 ? monthsOverride : generateMonthSequence(startYm, 12);
  const accountById = new Map(data.accounts.map((a) => [a.id, a]));
  const rate = data.usdExchangeRate && data.usdExchangeRate > 0 ? data.usdExchangeRate : 1550;
  const ipcBaseYm = data.ipcBaseYm || startYm;
  const ipcMonthlyRate = data.ipcMonthlyRate ?? 0;
  const round2 = (n: number): number => Math.round(n * 100) / 100;
  const { expenseCategoryMatcher, ventureCategoryMatcher } = buildCategoryMatchers(data);

  const actualByMonth = new Map<
    string,
    {
      income: number;
      expense: number;
      expenseUsd: number;
      tax: number;
      incomeCats: Map<string, number>;
      expenseCats: Map<string, number>;
    }
  >();

  for (const ym of months) {
    actualByMonth.set(ym, {
      income: 0,
      expense: 0,
      expenseUsd: 0,
      tax: 0,
      incomeCats: new Map(),
      expenseCats: new Map(),
    });
  }

  for (const tx of data.transactions) {
    const ym = tx.occurredOn?.slice(0, 7);
    if (!ym || !actualByMonth.has(ym)) continue;
    const bucket = actualByMonth.get(ym)!;
    const acc = tx.classificationAccountId ? accountById.get(tx.classificationAccountId) : undefined;
    const cat = classifyTransactionCategory(tx, acc, ventureCategoryMatcher, expenseCategoryMatcher);

    if (tx.direction === 'income' && tx.operationType !== 'cobro') {
      bucket.income += tx.amount;
      bucket.incomeCats.set(cat, (bucket.incomeCats.get(cat) ?? 0) + tx.amount);
    } else if (tx.direction === 'expense' && tx.operationType !== 'pago' && tx.operationType !== 'pago_tarjeta') {
      const isUsd = Boolean(acc && isUsdAccount(acc));
      const amtArs = isUsd ? tx.amount * rate : tx.amount;
      if (isUsd) bucket.expenseUsd += tx.amount;
      bucket.expense += amtArs;
      bucket.expenseCats.set(cat, (bucket.expenseCats.get(cat) ?? 0) + amtArs);
      if (isTaxOrPerception(cat) || isTaxOrPerception(tx.description)) {
        bucket.tax += amtArs;
      }
    }
  }

  const budgetByMonth = new Map<
    string,
    {
      income: number;
      expenseArs: number;
      expenseUsd: number;
      tax: number;
      incomeCats: Map<string, number>;
      expenseCats: Map<string, number>;
    }
  >();

  const budgetDebtSchedule: { category: string; perMonth: Map<string, number> }[] = [];
  for (const d of data.debts) {
    if (isProjectedDebt(d) || d.balance <= 0 || !d.terms) continue;
    const perMonth = new Map<string, number>();
    for (const inst of projectInstallments(d.terms)) {
      const ym = inst.dueOn.slice(0, 7);
      perMonth.set(ym, (perMonth.get(ym) ?? 0) + inst.paymentCents / 100);
    }
    budgetDebtSchedule.push({ category: `Deuda · ${d.creditor}`, perMonth });
  }

  for (const ym of months) {
    const incomeCats = new Map<string, number>();
    const expenseCats = new Map<string, number>();
    let income = 0;
    let expenseArs = 0;
    let expenseUsd = 0;
    let tax = 0;

    for (const v of data.ventures) {
      if (v.status !== 'activo') continue;
      const amt = resolveVentureProjectedAmount(v, ym, data.transactions, {
        baseYm: ipcBaseYm,
        ipcMonthlyRate,
      });
      const cat = v.category || v.projectName || 'Ingresos';
      income = round2(income + amt);
      incomeCats.set(cat, round2((incomeCats.get(cat) ?? 0) + amt));
    }

    for (const e of data.expenses) {
      if (e.status !== 'activo') continue;
      const amt = getProjectionAmount(e.monthlyProjections, e.baseMonthlyAmount, ym);
      if (isUsdExpense(e)) {
        expenseUsd += amt;
        const amtArs = Math.round(amt * rate * 100) / 100;
        expenseCats.set('Egresos en Dólares (USD)', (expenseCats.get('Egresos en Dólares (USD)') ?? 0) + amtArs);
        continue;
      }
      const cat = e.category || e.concept || 'Egresos';
      expenseArs += amt;
      expenseCats.set(cat, (expenseCats.get(cat) ?? 0) + amt);
      if (isTaxOrPerception(cat) || isTaxOrPerception(e.concept)) {
        tax += amt;
      }
    }

    for (const ds of budgetDebtSchedule) {
      const amt = ds.perMonth.get(ym) ?? 0;
      if (amt <= 0) continue;
      expenseArs += amt;
      expenseCats.set(ds.category, (expenseCats.get(ds.category) ?? 0) + amt);
    }

    budgetByMonth.set(ym, {
      income,
      expenseArs,
      expenseUsd,
      tax,
      incomeCats,
      expenseCats,
    });
  }

  const allIncomeCats = new Set<string>();
  const allExpenseCats = new Set<string>();
  for (const ym of months) {
    actualByMonth.get(ym)!.incomeCats.forEach((_, k) => allIncomeCats.add(k));
    actualByMonth.get(ym)!.expenseCats.forEach((_, k) => allExpenseCats.add(k));
    budgetByMonth.get(ym)!.incomeCats.forEach((_, k) => allIncomeCats.add(k));
    budgetByMonth.get(ym)!.expenseCats.forEach((_, k) => allExpenseCats.add(k));
  }

  return {
    months,
    rate,
    ipcMonthlyRate,
    actualByMonth,
    budgetByMonth,
    incomeCategories: [...allIncomeCats].sort((a, b) => a.localeCompare(b, 'es')),
    expenseCategories: [...allExpenseCats].sort((a, b) => a.localeCompare(b, 'es')),
  };
}

const CREDIT_NORMAL_BOOKS = new Set<DiarioBookId>(['tarjetas', 'tarjetas-usd', 'ingresos', 'deudas', 'deudas-usd']);

export function selectDiarioRows(data: DomesticSiteDataset, book: DiarioBookId): LedgerRow[] {
  const accountById = new Map(data.accounts.map((a) => [a.id, a]));
  const isCreditNormal = CREDIT_NORMAL_BOOKS.has(book);
  const periodRange = resolvePeriodRange(data.periodFilter);
  const { expenseCategoryMatcher, ventureCategoryMatcher } = buildCategoryMatchers(data);

  const matchesBook = (acc?: DomAccountDTO): boolean => {
    if (!acc) return false;
    const code = acc.code;
    switch (book) {
      case 'caja':
        return code.startsWith('1.1.01.');
      case 'bancos':
        return code === '1.1.02.01' || code === '1.1.02.02';
      case 'bancos-usd':
        return acc.kind !== 'liability' && acc.kind !== 'expense' && acc.kind !== 'income' && isUsdAccount(acc);
      case 'tarjetas':
        return code === '2.1.01.04' && !isUsdAccount(acc);
      case 'tarjetas-usd':
        return code === '2.1.01.05' || (code.startsWith('2.1.01.04') && isUsdAccount(acc));
      case 'ingresos':
        return acc.kind === 'income' && !isUsdAccount(acc);
      case 'egresos':
        return acc.kind === 'expense' && !isUsdAccount(acc);
      case 'egresos-usd':
        return acc.kind === 'expense' && isUsdAccount(acc);
      case 'deudas':
        return acc.kind === 'liability' && code !== '2.1.01.04' && code !== '2.1.01.05' && !isUsdAccount(acc);
      case 'deudas-usd':
        return acc.kind === 'liability' && code !== '2.1.01.04' && code !== '2.1.01.05' && isUsdAccount(acc);
      case 'creditos':
        return code.startsWith('1.1.03.') && !isUsdAccount(acc);
      case 'creditos-usd':
        return code.startsWith('1.1.03.') && isUsdAccount(acc);
    }
  };

  if (data.journalEntries.length > 0) {
    const txByJournalId = new Map<number, TransactionItem>();
    for (const tx of data.transactions) {
      if (tx.journalEntryId != null) {
        txByJournalId.set(tx.journalEntryId, tx);
      }
    }

    let openingBalance = 0;
    const rawRows: Omit<LedgerRow, 'balance'>[] = [];
    for (const entry of data.journalEntries) {
      const entryDay = entry.entryDate?.slice(0, 10) || '';
      const isBeforePeriod = Boolean(periodRange.start && entryDay < periodRange.start);
      const inPeriod = isDateInPeriod(entry.entryDate, data.periodFilter);
      if (!isBeforePeriod && !inPeriod) continue;
      const linkedTx = entry.id != null ? txByJournalId.get(entry.id) : undefined;
      for (const line of entry.lines) {
        const acc = accountById.get(line.accountId);
        if (!matchesBook(acc)) continue;
        const usdUnits =
          book === 'bancos-usd'
            ? parseUsdUnitsFromMemo(line.memo || entry.description)
            : null;
        const lineDebit = usdUnits !== null ? (line.debit > 0 ? usdUnits : 0) : line.debit;
        const lineCredit = usdUnits !== null ? (line.credit > 0 ? usdUnits : 0) : line.credit;
        if (isBeforePeriod) {
          openingBalance += isCreditNormal ? lineCredit - lineDebit : lineDebit - lineCredit;
          continue;
        }
        const syntheticTx: TransactionItem = linkedTx ?? {
          id: '',
          description: line.memo || entry.description,
          amount: lineDebit || lineCredit,
          direction: acc?.kind === 'income' ? 'income' : 'expense',
          paymentMethod: '',
          occurredOn: entry.entryDate,
          counterparty: '',
        };
        const clsAcc = linkedTx?.classificationAccountId
          ? accountById.get(linkedTx.classificationAccountId) ?? acc
          : acc;
        const category = classifyTransactionCategory(
          syntheticTx,
          clsAcc,
          ventureCategoryMatcher,
          expenseCategoryMatcher
        );
        rawRows.push({
          id: `${entry.id}-${line.id}`,
          date: entry.entryDate,
          concept: line.memo || entry.description,
          account: acc ? `${acc.code} · ${acc.name}` : `Cuenta #${line.accountId}`,
          category,
          debit: lineDebit,
          credit: lineCredit,
          transactionId: linkedTx?.id,
          journalEntryId: entry.id,
          entryNumber: entry.entryNumber,
          canMutate: Boolean(linkedTx),
        });
      }
    }

    rawRows.sort((a, b) =>
      a.date.localeCompare(b.date) ||
      (a.entryNumber ?? 0) - (b.entryNumber ?? 0) ||
      a.id.localeCompare(b.id)
    );
    let running = openingBalance;
    return rawRows.map((row) => {
      running += isCreditNormal ? row.credit - row.debit : row.debit - row.credit;
      return { ...row, balance: running };
    });
  }

  // Fallback from transactions if journal entries haven't been loaded
  const txRows = data.transactions
    .filter((tx) => isDateInPeriod(tx.occurredOn, data.periodFilter))
    .filter((tx) => {
      if (book === 'ingresos') return tx.direction === 'income';
      if (book === 'egresos') return tx.direction === 'expense';
      if (book === 'caja') return tx.paymentMethod === 'cash';
      if (book === 'bancos') return tx.paymentMethod === 'debit';
      if (book === 'tarjetas') return tx.paymentMethod === 'card';
      if (book === 'creditos') return tx.paymentCondition === 'cta_cte' && tx.direction === 'income';
      if (book === 'deudas') return tx.paymentCondition === 'cta_cte' && tx.direction === 'expense';
      return false;
    })
    .sort((a, b) => (a.occurredOn || '').localeCompare(b.occurredOn || ''));

  let running = 0;
  return txRows.map((tx) => {
    const debit = tx.direction === 'income' ? tx.amount : 0;
    const credit = tx.direction === 'expense' ? tx.amount : 0;
    running += debit - credit;
    const acc = tx.classificationAccountId ? accountById.get(tx.classificationAccountId) : undefined;
    const category = classifyTransactionCategory(
      tx,
      acc,
      ventureCategoryMatcher,
      expenseCategoryMatcher
    );
    return {
      id: tx.id,
      date: tx.occurredOn || '',
      concept: tx.description,
      account: acc?.name || tx.counterparty || tx.paymentMethod,
      category,
      debit,
      credit,
      balance: running,
      transactionId: tx.id,
      journalEntryId: tx.journalEntryId ?? undefined,
      canMutate: true,
    };
  });
}
