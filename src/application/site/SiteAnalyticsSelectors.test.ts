import { describe, expect, it } from 'vitest';
import {
  computeAccountBalances,
  DomesticSiteDataset,
  selectBudgetCellItems,
  selectDiarioRows,
  selectFlowProjection,
  selectHistoricalCellItems,
  selectMonthlyComparison,
  selectResumenData,
} from './SiteAnalyticsSelectors';
import { DomAccountDTO, DomJournalEntryDTO } from '../../domain/repositories/IAccountingRepository';
import {
  createDefaultPeriodFilter,
  resolveMatrixMonths,
} from '../../domain/shared/PeriodFilter';

function makeAccount(overrides: Partial<DomAccountDTO> & Pick<DomAccountDTO, 'id' | 'code' | 'name' | 'kind' | 'nature'>): DomAccountDTO {
  return {
    personaPadreId: 1,
    openingBalance: 0,
    currentBalance: 0,
    color: '#0088FF',
    isArchived: false,
    ...overrides,
  };
}

const sampleAccounts: DomAccountDTO[] = [
  makeAccount({ id: 9, code: '1.1.01.01', name: 'Caja Efectivo', kind: 'cash', nature: 'debit' }),
  makeAccount({ id: 10, code: '1.1.02.01', name: 'C.A. Naranja', kind: 'bank', nature: 'debit' }),
  makeAccount({ id: 41, code: '1.1.02.03', name: 'Dólares (USD)', kind: 'asset', nature: 'debit' }),
  makeAccount({ id: 42, code: '1.1.04.01', name: 'Inversiones FCI', kind: 'asset', nature: 'debit' }),
  makeAccount({ id: 13, code: '2.1.01.04', name: 'Tarjetas de Crédito', kind: 'liability', nature: 'credit' }),
  makeAccount({ id: 15, code: '4.1.01.01', name: 'Honorarios', kind: 'income', nature: 'credit' }),
  makeAccount({ id: 18, code: '5.1.01.02', name: 'Supermercado', kind: 'expense', nature: 'debit' }),
];

const sampleEntries: DomJournalEntryDTO[] = [
  {
    id: 1,
    personaPadreId: 1,
    entryNumber: 1,
    entryDate: '2026-10-15',
    description: 'Saldo inicial banco',
    lines: [
      { id: 1, personaPadreId: 1, accountId: 10, debit: 200000, credit: 0, memo: 'Ingreso' },
      { id: 2, personaPadreId: 1, accountId: 15, debit: 0, credit: 200000, memo: 'Honorarios' },
    ],
  },
  {
    id: 2,
    personaPadreId: 1,
    entryDate: '2026-11-05',
    entryNumber: 2,
    description: 'Compra USD',
    lines: [
      { id: 3, personaPadreId: 1, accountId: 41, debit: 150000, credit: 0, memo: '[Compra USD] USD 100.00 @ $ 1500.00' },
      { id: 4, personaPadreId: 1, accountId: 10, debit: 0, credit: 150000, memo: '[Compra USD] USD 100.00 @ $ 1500.00' },
    ],
  },
  {
    id: 3,
    personaPadreId: 1,
    entryDate: '2026-12-01',
    entryNumber: 3,
    description: 'Inversión FCI',
    lines: [
      { id: 5, personaPadreId: 1, accountId: 42, debit: 20000, credit: 0, memo: 'Suscripción FCI' },
      { id: 6, personaPadreId: 1, accountId: 10, debit: 0, credit: 20000, memo: 'Suscripción FCI' },
    ],
  },
  {
    id: 4,
    personaPadreId: 1,
    entryDate: '2026-12-10',
    entryNumber: 4,
    description: 'Compra supermercado tarjeta',
    lines: [
      { id: 7, personaPadreId: 1, accountId: 18, debit: 12000, credit: 0, memo: 'Almacén' },
      { id: 8, personaPadreId: 1, accountId: 13, debit: 0, credit: 12000, memo: 'Almacén' },
    ],
  },
];

function makeDataset(periodFilter = createDefaultPeriodFilter()): DomesticSiteDataset {
  return {
    accounts: sampleAccounts,
    transactions: [],
    journalEntries: sampleEntries,
    ventures: [],
    expenses: [],
    debts: [],
    creditors: [],
    fixedAssets: [],
    cashSnapshot: null,
    periodFilter,
    usdExchangeRate: 1500,
  };
}

describe('SiteAnalyticsSelectors', () => {
  it('computes debit and credit account balances using account nature (including cash/bank)', () => {
    const balances = computeAccountBalances(sampleAccounts, sampleEntries);
    expect(balances.get(10)).toBe(30000); // 200k - 150k - 20k
    expect(balances.get(41)).toBe(150000);
    expect(balances.get(42)).toBe(20000);
    expect(balances.get(13)).toBe(12000);
    expect(balances.get(15)).toBe(200000);
    expect(balances.get(18)).toBe(12000);
  });

  it('accumulates credit-normal diario books positively and carries opening balance across period filters', () => {
    const decFilter = { ...createDefaultPeriodFilter(), mode: 'mes' as const, mesFiltro: '2026-12' };
    const bankRows = selectDiarioRows(makeDataset(decFilter), 'bancos');
    // Oct (+200k) - Nov (-150k) = +50k opening, Dec (-20k) => +30k ending
    expect(bankRows).toHaveLength(1);
    expect(bankRows[0].balance).toBe(30000);

    const cardRows = selectDiarioRows(makeDataset(decFilter), 'tarjetas');
    expect(cardRows).toHaveLength(1);
    expect(cardRows[0].balance).toBe(12000); // credit - debit positive

    const incomeRows = selectDiarioRows(
      makeDataset(createDefaultPeriodFilter(undefined, 'todos')),
      'ingresos'
    );
    expect(incomeRows).toHaveLength(1);
    expect(incomeRows[0].balance).toBe(200000);
  });

  it('includes USD units, investments and card debt in selectResumenData without double counting FCI as USD', () => {
    const resumen = selectResumenData(makeDataset(createDefaultPeriodFilter(undefined, 'todos')));
    expect(resumen.disponibleArs).toBe(30000);
    expect(resumen.disponibleUsd).toBe(100);
    expect(resumen.disponibleUsdArs).toBe(150000);
    expect(resumen.cuotasProximas).toBe(12000);
    // Patrimonio = 30k (ARS) + 150k (USD ARS) + 20k (FCI) - 12k (Card) = 188k
    expect(resumen.patrimonioNeto).toBe(188000);
  });

  it('defaults period filter to current month and resolves matrix months cleanly', () => {
    const base = createDefaultPeriodFilter(new Date(2026, 11, 17));
    expect(base.mode).toBe('mes');
    expect(base.mesFiltro).toBe('2026-12');
    expect(resolveMatrixMonths({ ...base, mode: 'todos' }, '2026-01', 12)).toHaveLength(12);
    expect(resolveMatrixMonths({ ...base, mode: 'mes', mesFiltro: '2026-11' }, '2026-01', 12)).toEqual(['2026-11']);
    expect(resolveMatrixMonths({ ...base, mode: 'trimestre', anio: 2026, trimestre: '4' }, '2026-01', 12)).toEqual([
      '2026-10',
      '2026-11',
      '2026-12',
    ]);
    expect(resolveMatrixMonths({ ...base, mode: 'anio', anio: 2026 }, '2026-01', 12)).toHaveLength(12);
    expect(
      resolveMatrixMonths({ ...base, mode: 'periodo', desde: '2026-10-05', hasta: '2026-12-20' }, '2026-01', 12)
    ).toEqual(['2026-10', '2026-11', '2026-12']);
  });

  it('separates providers strictly between ARS and USD without mixing currencies', () => {
    const usdExpenseAcc = makeAccount({ id: 99, code: '5.1.01.99', name: 'Gastos en Dólares', kind: 'expense', nature: 'debit' });
    const ds: DomesticSiteDataset = {
      ...makeDataset(createDefaultPeriodFilter(undefined, 'todos')),
      accounts: [...sampleAccounts, usdExpenseAcc],
      transactions: [
        {
          id: 'tx-ars',
          description: 'Compra supermercado',
          amount: 10000,
          direction: 'expense',
          paymentMethod: 'Efectivo',
          occurredOn: '2026-12-10',
          counterparty: 'Supermercado X',
          classificationAccountId: 18,
          operationType: 'compra',
        },
        {
          id: 'tx-usd',
          description: '[TARJETA USD] Suscripción Supabase USD 25',
          amount: 25,
          direction: 'expense',
          paymentMethod: 'Tarjeta USD',
          occurredOn: '2026-12-15',
          counterparty: 'Supabase Pte. Ltd.',
          classificationAccountId: 99,
          operationType: 'compra',
        },
      ],
    };
    const resumen = selectResumenData(ds);
    expect(resumen.providersArs).toHaveLength(1);
    expect(resumen.providersArs[0].name).toBe('Supermercado X');
    expect(resumen.providersArs[0].expensesArs).toBe(10000);
    expect(resumen.providersArs[0].expensesUsd).toBe(0);

    expect(resumen.providersUsd).toHaveLength(1);
    expect(resumen.providersUsd[0].name).toBe('Supabase Pte. Ltd.');
    expect(resumen.providersUsd[0].expensesUsd).toBe(25);
    expect(resumen.providersUsd[0].expensesArs).toBe(0);
  });

  it('reconciles selectHistoricalCellItems and selectBudgetCellItems to exact monthly comparison sums', () => {
    const ds: DomesticSiteDataset = {
      ...makeDataset(createDefaultPeriodFilter(undefined, 'todos')),
      transactions: [
        {
          id: 'tx-inc',
          description: 'Cobro honorarios',
          amount: 120000,
          direction: 'income',
          paymentMethod: 'C.A. Naranja',
          occurredOn: '2026-12-05',
          counterparty: 'Cliente A',
          classificationAccountId: 15,
          operationType: 'venta',
        },
        {
          id: 'tx-exp',
          description: 'Supermercado mensual',
          amount: 45000,
          direction: 'expense',
          paymentMethod: 'Efectivo',
          occurredOn: '2026-12-10',
          counterparty: 'Supermercado X',
          classificationAccountId: 18,
          operationType: 'compra',
        },
      ],
      expenses: [
        {
          id: '1',
          personaPadreId: 1,
          supplierName: 'EPEC',
          concept: 'Luz',
          category: 'Servicios',
          expenseType: 'fijo',
          defaultPaymentMethod: 'debit',
          baseMonthlyAmount: 30000,
          monthlyProjections: {},
          status: 'activo',
        },
      ],
    };

    const cmp = selectMonthlyComparison(ds, '2026-12', ['2026-12']);
    const actualDec = cmp.actualByMonth.get('2026-12')!;
    const budgetDec = cmp.budgetByMonth.get('2026-12')!;

    const sumOf = (items: { amount: number }[]) => items.reduce((s, i) => s + i.amount, 0);

    expect(sumOf(selectHistoricalCellItems(ds, { kind: 'income', month: '2026-12' }))).toBe(actualDec.income);
    expect(sumOf(selectHistoricalCellItems(ds, { kind: 'expense', month: '2026-12' }))).toBe(actualDec.expense);
    expect(sumOf(selectHistoricalCellItems(ds, { kind: 'net', month: '2026-12' }))).toBe(actualDec.income - actualDec.expense);
    expect(sumOf(selectBudgetCellItems(ds, { kind: 'expense', month: '2026-12', category: 'Servicios' }))).toBe(
      budgetDec.expenseCats.get('Servicios') ?? 0
    );
  });

  it('defers 2/3 of Plan Z purchases in selectFlowProjection, includes USD card balance, and reconciles cell details', () => {
    const cardUsdAcc = makeAccount({
      id: 14,
      code: '2.1.01.05',
      name: 'Tarjetas de Crédito USD',
      kind: 'liability',
      nature: 'credit',
    });
    const ds: DomesticSiteDataset = {
      ...makeDataset(createDefaultPeriodFilter(undefined, 'todos')),
      accounts: [...sampleAccounts, cardUsdAcc],
      journalEntries: [
        ...sampleEntries,
        {
          id: 10,
          personaPadreId: 1,
          entryNumber: 10,
          entryDate: '2026-12-12',
          description: 'Resumen Tarjeta ARS',
          lines: [
            { id: 20, personaPadreId: 1, accountId: 18, debit: 288000, credit: 0, memo: 'Consumo' },
            { id: 21, personaPadreId: 1, accountId: 13, debit: 0, credit: 288000, memo: 'Tarjeta' },
          ],
        },
        {
          id: 11,
          personaPadreId: 1,
          entryNumber: 11,
          entryDate: '2026-12-15',
          description: '[TARJETA USD] Supabase',
          lines: [
            { id: 22, personaPadreId: 1, accountId: 18, debit: 50, credit: 0, memo: 'USD 50' },
            { id: 23, personaPadreId: 1, accountId: 14, debit: 0, credit: 50, memo: 'USD 50' },
          ],
        },
      ],
      transactions: [
        {
          id: 'tx-pz-1',
          description: '[TARJETA] Supermercado · Plan Zeta',
          amount: 150000,
          direction: 'expense',
          paymentMethod: 'Tarjeta de Crédito',
          occurredOn: '2026-12-05',
          counterparty: 'Supermercado',
          classificationAccountId: 18,
          operationType: 'compra',
        },
      ],
    };

    const flow = selectFlowProjection(ds, '2026-12', ['2026-12', '2027-01', '2027-02', '2027-03']);
    // Card debt = 12000 + 288000 = 300000. Plan Z = 150000 -> 1/3 = 50000, 2/3 deferred = 100000
    expect(flow.planZDeferred).toBe(100000);
    expect(flow.arsCols[0].cuotasTarjeta).toBe(0);
    expect(flow.arsCols[1].cuotasTarjeta).toBe(200000);
    expect(flow.arsCols[2].cuotasTarjeta).toBe(50000);
    expect(flow.arsCols[3].cuotasTarjeta).toBe(50000);

    // Detail rows must sum exactly to -cuotasTarjeta for every month
    for (let idx = 0; idx < 4; idx += 1) {
      const detailSum = flow.flowDetails.cuotasTarjeta.reduce((s, r) => s + (r.values[idx] ?? 0), 0);
      const normalizedDetail = Math.round(detailSum * 100) / 100 || 0;
      const expected = -flow.arsCols[idx].cuotasTarjeta || 0;
      expect(normalizedDetail).toBe(expected);
    }

    // Plan Z deferral attaches underlying card cycle subItems
    const planZDeferRow = flow.flowDetails.cuotasTarjeta.find((r) => r.id === 'fc-tc-planz-defer');
    expect(planZDeferRow?.subItems).toHaveLength(1);
    expect(planZDeferRow?.subItems?.[0].amount).toBe(-150000);

    // Card USD balance (u$s 50) appears in January outflows
    expect(flow.cardDebtUsd).toBe(50);
    expect(flow.usdCols[1].cardDebtUsdDue).toBe(50);
    expect(flow.usdCols[1].egresosUsd).toBe(50);
  });

  it('deducts current-cycle perceptions from projected January ARS card payment when card USD balance exists without altering accounting', () => {
    const cardUsdAcc = makeAccount({
      id: 14,
      code: '2.1.01.05',
      name: 'Tarjetas de Crédito USD',
      kind: 'liability',
      nature: 'credit',
    });
    const ds: DomesticSiteDataset = {
      ...makeDataset(createDefaultPeriodFilter(undefined, 'todos')),
      accounts: [...sampleAccounts, cardUsdAcc],
      journalEntries: [
        ...sampleEntries,
        {
          id: 12,
          personaPadreId: 1,
          entryNumber: 12,
          entryDate: '2026-12-26',
          description: 'Resumen Tarjeta ARS',
          lines: [
            { id: 30, personaPadreId: 1, accountId: 18, debit: 488000, credit: 0, memo: 'Consumo + percepciones' },
            { id: 31, personaPadreId: 1, accountId: 13, debit: 0, credit: 488000, memo: 'Tarjeta' },
          ],
        },
        {
          id: 13,
          personaPadreId: 1,
          entryNumber: 13,
          entryDate: '2026-12-15',
          description: '[TARJETA USD] Supabase',
          lines: [
            { id: 32, personaPadreId: 1, accountId: 18, debit: 100, credit: 0, memo: 'USD 100' },
            { id: 33, personaPadreId: 1, accountId: 14, debit: 0, credit: 100, memo: 'USD 100' },
          ],
        },
      ],
      transactions: [
        {
          id: 'tx-percep-1',
          description: '[TARJETA] Percepción Ingresos Brutos',
          amount: 100000,
          direction: 'expense',
          paymentMethod: 'Tarjeta de Crédito',
          occurredOn: '2026-12-26',
          counterparty: 'Rentas / IIBB',
          classificationAccountId: 18,
          operationType: 'compra',
        },
      ],
    };

    const flow = selectFlowProjection(ds, '2026-12', ['2026-12', '2027-01', '2027-02']);
    // Real cardDebt stays 500000 (12000 + 488000); projected January ARS payment deducts 100000 perception -> 400000
    expect(flow.arsCols[1].cuotasTarjeta).toBe(400000);
    const detailSumJan = flow.flowDetails.cuotasTarjeta.reduce((s, r) => s + (r.values[1] ?? 0), 0);
    expect(Math.round(detailSumJan * 100) / 100).toBe(-400000);
    const percepRow = flow.flowDetails.cuotasTarjeta.find((r) => r.id === 'fc-tc-percepciones-usd');
    expect(percepRow?.values[1]).toBe(100000);
    expect(percepRow?.subItems).toHaveLength(1);
  });

  it('discounts real cash/bank spending from Azar, Ocio and Almacén budgets and populates subItems', () => {
    const ds: DomesticSiteDataset = {
      ...makeDataset(createDefaultPeriodFilter(undefined, 'todos')),
      expenses: [
        {
          id: '16',
          personaPadreId: 1,
          supplierName: 'Azar',
          concept: 'Lotería, Quini 6 y Brinco',
          category: 'Ocio y Entretenimiento',
          expenseType: 'proyectado',
          defaultPaymentMethod: 'cash',
          baseMonthlyAmount: 30000,
          monthlyProjections: {},
          status: 'activo',
        },
        {
          id: '18',
          personaPadreId: 1,
          supplierName: 'Ocio y Entretenimiento',
          concept: 'Salidas, eventos, clases y libros',
          category: 'Ocio y Entretenimiento',
          expenseType: 'proyectado',
          defaultPaymentMethod: 'cash',
          baseMonthlyAmount: 100000,
          monthlyProjections: {},
          status: 'activo',
        },
        {
          id: '17',
          personaPadreId: 1,
          supplierName: 'Almacén y Consumos Menores',
          concept: 'Almacén, panadería y gastos varios en efectivo',
          category: 'Alimentación & Hogar',
          expenseType: 'proyectado',
          defaultPaymentMethod: 'cash',
          baseMonthlyAmount: 50000,
          monthlyProjections: {},
          status: 'activo',
        },
      ],
      transactions: [
        {
          id: 'tx-azar-1',
          description: '[EGRESO] Jugada de lotería Quini 6',
          amount: 16000,
          direction: 'expense',
          paymentMethod: 'C.A. Naranja',
          occurredOn: '2026-12-14',
          counterparty: 'Lotería Quini 6',
          operationType: 'compra',
        },
        {
          id: 'tx-azar-2',
          description: '[EGRESO] Juego lotería',
          amount: 20000,
          direction: 'expense',
          paymentMethod: 'Caja Efectivo',
          occurredOn: '2026-12-12',
          counterparty: 'Lotería',
          operationType: 'compra',
        },
        {
          id: 'tx-ocio-1',
          description: '[EGRESO] Clase de bachata',
          amount: 7000,
          direction: 'expense',
          paymentMethod: 'C.A. Naranja',
          occurredOn: '2026-12-15',
          counterparty: 'Clase de bachata',
          operationType: 'compra',
        },
        {
          id: 'tx-ocio-2',
          description: '[EGRESO] Despedida de año con gente de Ninjitsu',
          amount: 26000,
          direction: 'expense',
          paymentMethod: 'Caja Efectivo',
          occurredOn: '2026-12-11',
          counterparty: 'Ninjitsu',
          operationType: 'compra',
        },
        {
          id: 'tx-alm-1',
          description: 'Compra en panadería',
          amount: 2000,
          direction: 'expense',
          paymentMethod: 'Caja Efectivo',
          occurredOn: '2026-12-16',
          counterparty: 'Panadería',
          operationType: 'compra',
        },
        {
          id: 'tx-alm-2',
          description: '[EGRESO] Compra en almacén',
          amount: 10000,
          direction: 'expense',
          paymentMethod: 'C.A. Naranja',
          occurredOn: '2026-12-08',
          counterparty: 'Almacén',
          operationType: 'compra',
        },
      ],
    };

    const flow = selectFlowProjection(ds, '2026-12', ['2026-12', '2027-01']);
    // Remaining in 2026-12: Azar 0 (36k spent >= 30k), Ocio 67k (100k - 33k), Almacén 38k (50k - 12k) => 105k
    expect(flow.arsCols[0].pagosEfectivo).toBe(105000);
    expect(flow.arsCols[1].pagosEfectivo).toBe(180000);

    const azarRow = flow.flowDetails.pagosEfectivo.find((r) => r.id === 'fc-e-16');
    const ocioRow = flow.flowDetails.pagosEfectivo.find((r) => r.id === 'fc-e-18');
    const almRow = flow.flowDetails.pagosEfectivo.find((r) => r.id === 'fc-e-17');

    expect(Math.abs(azarRow?.values[0] ?? -1)).toBe(0);
    expect(azarRow?.subItems).toHaveLength(2);
    expect(ocioRow?.values[0]).toBe(-67000);
    expect(ocioRow?.subItems).toHaveLength(2);
    expect(almRow?.values[0]).toBe(-38000);
    expect(almRow?.subItems).toHaveLength(2);
  });

  it('uses the higher of latest actual collection or updated venture baseMonthlyAmount for future projections', () => {
    const ds: DomesticSiteDataset = {
      ...makeDataset(createDefaultPeriodFilter(undefined, 'todos')),
      ventures: [
        {
          id: '505',
          personaPadreId: 1,
          clientName: 'EZEQUIEL URQUIZA',
          projectName: 'Licencia mensual',
          category: 'Servicios',
          incomeType: 'fijo',
          defaultPaymentMethod: 'cash',
          baseMonthlyAmount: 170000,
          monthlyProjections: {},
          status: 'activo',
        },
        {
          id: '501',
          personaPadreId: 1,
          clientName: 'Inquilino Residencial',
          projectName: 'Alquiler',
          category: 'Alquileres',
          incomeType: 'fijo',
          defaultPaymentMethod: 'cash',
          baseMonthlyAmount: 450000,
          monthlyProjections: {},
          status: 'activo',
        },
      ],
      transactions: [
        {
          id: 'tx-urq',
          description: '[INGRESO] Cobro Ezequiel Urquiza',
          amount: 131000,
          direction: 'income',
          paymentMethod: 'C.A. Naranja',
          occurredOn: '2026-12-10',
          counterparty: 'Ezequiel Urquiza',
          operationType: 'venta',
        },
        {
          id: 'tx-alq',
          description: '[INGRESO] Cobro alquiler',
          amount: 558000,
          direction: 'income',
          paymentMethod: 'C.A. Naranja',
          occurredOn: '2026-12-04',
          counterparty: 'Inquilino',
          operationType: 'venta',
        },
      ],
    };

    const flow = selectFlowProjection(ds, '2026-12', ['2026-12', '2027-01']);
    // 2026-12 already collected both; 2027-01 takes max(131k, 170k) + max(558k, 450k) = 728k
    expect(flow.arsCols[0].cobros).toBe(0);
    expect(flow.arsCols[1].cobros).toBe(728000);
  });

  it('defers recurring Supermercado card expenses in 3 Plan Z installments (1/3 Feb, 2/3 Mar, 3/3 Apr+)', () => {
    const ds: DomesticSiteDataset = {
      ...makeDataset(createDefaultPeriodFilter(undefined, 'todos')),
      expenses: [
        {
          id: '6',
          personaPadreId: 1,
          supplierName: 'Supermercado & Farmacia',
          concept: 'Comida e higiene del hogar',
          category: 'Alimentación & Hogar',
          expenseType: 'fijo',
          defaultPaymentMethod: 'card',
          baseMonthlyAmount: 300000,
          monthlyProjections: {},
          status: 'activo',
        },
        {
          id: '3',
          personaPadreId: 1,
          supplierName: 'EPEC',
          concept: 'Energía Eléctrica',
          category: 'Servicios',
          expenseType: 'fijo',
          defaultPaymentMethod: 'card',
          baseMonthlyAmount: 50000,
          monthlyProjections: {},
          status: 'activo',
        },
      ],
    };

    const flow = selectFlowProjection(ds, '2026-12', ['2026-12', '2027-01', '2027-02', '2027-03', '2027-04']);
    expect(flow.arsCols[2].cuotasTarjeta).toBe(150000); // 100k (1/3 Super) + 50k EPEC
    expect(flow.arsCols[3].cuotasTarjeta).toBe(250000); // 200k (2/3 Super) + 50k EPEC
    expect(flow.arsCols[4].cuotasTarjeta).toBe(350000); // 300k (3/3 Super) + 50k EPEC

    for (let idx = 0; idx < 5; idx += 1) {
      const sum = flow.flowDetails.cuotasTarjeta.reduce((s, r) => s + (r.values[idx] ?? 0), 0);
      expect(Math.round(sum * 100) / 100 || 0).toBe(-flow.arsCols[idx].cuotasTarjeta || 0);
    }
  });

  it('projects USD recurring expenses into usdCols and tarjetaUsdArs and separates projected debts from confirmed liabilities', () => {
    const cardUsdAcc = makeAccount({
      id: 14,
      code: '2.1.01.05',
      name: 'Tarjetas de Crédito USD',
      kind: 'liability',
      nature: 'credit',
    });
    const ds: DomesticSiteDataset = {
      ...makeDataset(createDefaultPeriodFilter(undefined, 'todos')),
      accounts: [...sampleAccounts, cardUsdAcc],
      journalEntries: [
        ...sampleEntries,
        {
          id: 12,
          personaPadreId: 1,
          entryNumber: 12,
          entryDate: '2026-12-15',
          description: '[TARJETA USD] Saldo Dic',
          lines: [
            { id: 24, personaPadreId: 1, accountId: 18, debit: 200, credit: 0, memo: 'USD 200' },
            { id: 25, personaPadreId: 1, accountId: 14, debit: 0, credit: 200, memo: 'USD 200' },
          ],
        },
      ],
      expenses: [
        {
          id: '9',
          personaPadreId: 1,
          supplierName: 'OpenAI',
          concept: 'ChatGPT Plus',
          category: 'Software & Infraestructura',
          expenseType: 'fijo',
          defaultPaymentMethod: 'card',
          baseMonthlyAmount: 20,
          currency: 'USD',
          monthlyProjections: {},
          status: 'activo',
        },
        {
          id: '10',
          personaPadreId: 1,
          supplierName: 'Supabase Cloud',
          concept: 'Pro Plan',
          category: 'Software & Infraestructura',
          expenseType: 'fijo',
          defaultPaymentMethod: 'card',
          baseMonthlyAmount: 30,
          currency: 'USD',
          monthlyProjections: {},
          status: 'activo',
        },
      ],
      debts: [
        {
          id: 'debt-confirmed',
          creditor: 'Banco Supervielle',
          type: 'Refinanciación',
          openedOn: '2026-12-15',
          balance: 1000000,
          status: 'active',
          terms: {
            principal: 1000000,
            months: 10,
            monthlyRate: 0,
            firstDueOn: '2027-01-10',
            method: 'french',
          },
        },
        {
          id: 'debt-proj',
          creditor: 'Banco Nación',
          type: 'Propuesta 120c UVA',
          openedOn: '2026-12-17',
          balance: 5000000,
          status: 'projected',
          terms: {
            principal: 5000000,
            months: 100,
            monthlyRate: 0,
            firstDueOn: '2027-02-10',
            method: 'french',
          },
        },
      ],
    };

    const resumen = selectResumenData(ds);
    // Only confirmed debts count toward balance sheet debt total
    expect(resumen.totalDebtBalance).toBe(1000000);

    const flow = selectFlowProjection(ds, '2026-12', ['2026-12', '2027-01', '2027-02', '2027-03']);
    // USD expenses do not leak into ARS cuotasTarjeta
    expect(flow.arsCols[2].cuotasTarjeta).toBe(0);
    // Jan uses ledger 2.1.01.05 (u$s 200 @ 1500 = 300k); Feb+ uses active USD expenses (u$s 50 @ 1500 = 75k)
    expect(flow.usdCols[1].egresosUsd).toBe(200);
    expect(flow.arsCols[1].tarjetaUsdArs).toBe(300000);
    expect(flow.usdCols[2].egresosUsd).toBe(50);
    expect(flow.arsCols[2].tarjetaUsdArs).toBe(75000);

    for (let idx = 0; idx < 4; idx += 1) {
      const usdDetailSum = flow.flowDetails.tarjetaUsd.reduce((s, r) => s + (r.values[idx] ?? 0), 0);
      expect(Math.round(usdDetailSum * 100) / 100 || 0).toBe(-flow.arsCols[idx].tarjetaUsdArs || 0);
    }

    // Confirmed vs projected debts stay separated
    expect(flow.arsCols[1].deudasBancarias).toBe(100000);
    expect(flow.projectedDebtRows).toHaveLength(1);
    expect(flow.projectedDebtRows[0].values[1]).toBe(-0);
    expect(flow.projectedDebtRows[0].values[2]).toBe(-50000);
  });

  it('applies global ipcMonthlyRate consistently across flow, budget, comparison, and drilldown items', () => {
    const ds: DomesticSiteDataset = {
      ...makeDataset(createDefaultPeriodFilter(undefined, 'todos')),
      ipcMonthlyRate: 1.53,
      ipcBaseYm: '2026-12',
      ventures: [
        {
          id: 'v-emp',
          personaPadreId: 1,
          clientName: 'Cliente Software',
          projectName: 'Licencia mensual',
          category: 'Servicios',
          sourceType: 'emprendimiento',
          incomeType: 'fijo',
          defaultPaymentMethod: 'cash',
          baseMonthlyAmount: 1000000,
          monthlyProjections: {},
          status: 'activo',
        },
        {
          id: 'v-alq',
          personaPadreId: 1,
          clientName: 'Inquilino Residencial',
          projectName: 'Alquiler',
          category: 'Alquileres',
          sourceType: 'alquiler',
          incomeType: 'fijo',
          defaultPaymentMethod: 'cash',
          baseMonthlyAmount: 500000,
          monthlyProjections: {},
          status: 'activo',
        },
        {
          id: 'v-ext',
          personaPadreId: 1,
          clientName: 'Venta puntual',
          projectName: 'Extraordinario',
          category: 'Venta de Bienes',
          sourceType: 'extraordinario',
          incomeType: 'proyectado',
          defaultPaymentMethod: 'cash',
          baseMonthlyAmount: 100000,
          monthlyProjections: { '2027-02': 250000 },
          status: 'activo',
        },
      ],
    };

    const months = ['2026-12', '2027-01', '2027-02', '2027-05'];
    const flow = selectFlowProjection(ds, '2026-12', months);
    const cmpFromJan = selectMonthlyComparison(ds, '2026-01', months);

    const r = 0.0153;
    const empJan = Math.round(1000000 * Math.pow(1 + r, 1) * 100) / 100;
    const empFeb = Math.round(1000000 * Math.pow(1 + r, 2) * 100) / 100;
    const empMay = Math.round(1000000 * Math.pow(1 + r, 5) * 100) / 100;
    const alqQ1 = Math.round(500000 * Math.pow(1 + r, 4) * 100) / 100;
    const alqQ2 = Math.round(500000 * Math.pow(1 + r, 8) * 100) / 100;

    expect(flow.arsCols[0].cobros).toBe(1600000);
    expect(flow.arsCols[1].cobros).toBe(Math.round((empJan + alqQ1 + 100000) * 100) / 100);
    // Manual override on v-ext for 2027-02 takes precedence over base/IPC
    expect(flow.arsCols[2].cobros).toBe(Math.round((empFeb + alqQ1 + 250000) * 100) / 100);
    expect(flow.arsCols[3].cobros).toBe(Math.round((empMay + alqQ2 + 100000) * 100) / 100);

    months.forEach((ym, idx) => {
      const flowDetailSum = Math.round(flow.flowDetails.cobros.reduce((s, row) => s + (row.values[idx] ?? 0), 0) * 100) / 100;
      const cmpIncome = cmpFromJan.budgetByMonth.get(ym)?.income ?? 0;
      const drilldownSum = Math.round(
        selectBudgetCellItems(ds, { kind: 'income', month: ym }).reduce((s, it) => s + it.amount, 0) * 100
      ) / 100;

      expect(flowDetailSum).toBe(flow.arsCols[idx].cobros);
      expect(cmpIncome).toBe(flow.arsCols[idx].cobros);
      expect(drilldownSum).toBe(flow.arsCols[idx].cobros);
    });
  });
});
