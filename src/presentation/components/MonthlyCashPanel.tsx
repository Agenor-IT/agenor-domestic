import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CreditCard,
  Link2,
  Pencil,
  Plus,
  RefreshCw,
  Wallet,
  X,
} from 'lucide-react';
import { argentinaDate } from '../../domain/shared/argentinaDate';
import { Money } from '../../domain/shared/Money';
import {
  CardCashPlan,
  MonthlyCashSnapshot,
  budgetMonthLabel,
  cardPlanAmounts,
  pendingBillAmount,
  projectMonthlyCash,
} from '../../domain/cashflow/MonthlyCashPlan';
import { IMonthlyCashRepository } from '../../domain/repositories/IMonthlyCashRepository';
import { MonthlyCashNotEnabledError } from '../../infrastructure/SupabaseDomMonthlyCashRepository';
import { FormattedNumberInput } from './FormattedNumberInput';
import { SearchableSelect } from './SearchableSelect';
import { SiteDetailsAccordion } from './site/SitePrimitives';
import type { DiarioBookId } from '../../application/site/SiteAnalyticsSelectors';
import type { SourceBreakdownItem, SourceDrilldownRequest } from './site/SourceDrilldownDrawer';

const fieldCls =
  'h-9 w-full rounded-lg border border-[var(--line)] bg-[var(--bg)] px-2.5 text-sm text-[var(--text)] focus:border-[var(--navy)] focus:outline-none disabled:opacity-50';
const btnGhostCls =
  'inline-flex items-center justify-center gap-1.5 rounded-lg border border-[var(--line)] bg-[var(--panel)] px-3 py-1.5 text-xs font-medium text-[var(--text)] transition-colors hover:bg-[var(--panel-hover,#20252f)] disabled:opacity-50';
const btnPrimaryCls =
  'inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#3b507a] bg-[#1b2437] px-3 py-1.5 text-xs font-medium text-[#a2baff] transition-colors hover:bg-[#26334e] disabled:opacity-50';
const btnRowCls =
  'inline-flex items-center justify-center gap-1 rounded-md border border-[var(--line)] bg-[var(--bg)] px-2 py-1 text-[11px] font-medium text-[var(--text)] transition-colors hover:bg-[var(--panel-hover,#20252f)] disabled:opacity-50';
const labelCls = 'block space-y-1.5 text-xs font-medium text-[var(--muted)]';

const money = (value: number) => Money.fromAmount(value).toFormattedString();
const shortMonthLabel = (month: string) =>
  new Intl.DateTimeFormat('es-AR', {
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  })
    .format(new Date(month + '-01T12:00:00Z'))
    .replace('.', '');
const dateLabel = (date: string) => date.split('-').reverse().join('/');

type Form = 'card' | 'plan' | 'payment' | 'bill' | null;

export function MonthlyCashPanel({
  personaPadreId,
  repository,
  cardDebt,
  onTransactions,
  onQuickPayCard,
  onSnapshotChange,
  onDrilldown,
}: {
  personaPadreId: number;
  repository: IMonthlyCashRepository;
  cardDebt: Money | null;
  onTransactions(): void;
  onQuickPayCard?: (plan: CardCashPlan, cardName: string, pendingAmount: number) => void;
  onSnapshotChange?: () => void;
  onDrilldown?: (req: SourceDrilldownRequest) => void;
}) {
  const [snapshot, setSnapshot] = useState<MonthlyCashSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [pendingBackend, setPendingBackend] = useState(false);
  const [start, setStart] = useState(argentinaDate().slice(0, 7));
  const [periods, setPeriods] = useState(6);
  const [form, setForm] = useState<Form>(null);
  const [formError, setFormError] = useState('');
  const [cardName, setCardName] = useState('');
  const [closingDay, setClosingDay] = useState('');
  const [dueDay, setDueDay] = useState('');
  const [cardDraftId, setCardDraftId] = useState('');
  const [cardActive, setCardActive] = useState(true);
  const request = useRef(0);
  const [plan, setPlan] = useState<CardCashPlan | null>(null);
  const [payMode, setPayMode] = useState('unplanned');
  const [customPayment, setCustomPayment] = useState(0);
  const [planId, setPlanId] = useState('');
  const [paymentId, setPaymentId] = useState('');
  const [allocation, setAllocation] = useState(0);
  const [billId, setBillId] = useState('');
  const [billDate, setBillDate] = useState('');
  const [expenseId, setExpenseId] = useState('');
  const [budgetMonth, setBudgetMonth] = useState('');

  const refresh = useCallback(async () => {
    const currentRequest = ++request.current;
    setLoading(true);
    setError('');
    setPendingBackend(false);
    setSnapshot(null);
    try {
      const data = await repository.getSnapshot(personaPadreId);
      if (currentRequest === request.current) setSnapshot(data);
    } catch (cause) {
      if (currentRequest !== request.current) return;
      if (cause instanceof MonthlyCashNotEnabledError) setPendingBackend(true);
      else setError(cause instanceof Error ? cause.message : 'No se pudo leer el flujo mensual.');
    } finally {
      if (currentRequest === request.current) setLoading(false);
    }
  }, [repository, personaPadreId]);

  useEffect(() => {
    void refresh();
    return () => {
      request.current++;
    };
  }, [refresh]);

  useEffect(() => {
    if (!form) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [form]);

  const months = useMemo(() => {
    if (!/^\d{4}-\d{2}$/.test(start)) return [];
    const [year, month] = start.split('-').map(Number);
    return Array.from({ length: periods }, (_, i) =>
      new Date(Date.UTC(year, month - 1 + i, 1, 12)).toISOString().slice(0, 7)
    );
  }, [start, periods]);

  const projection = useMemo(() => {
    try {
      return { rows: snapshot ? projectMonthlyCash(snapshot, months) : [], error: '' };
    } catch (cause) {
      return {
        rows: [],
        error: cause instanceof Error ? cause.message : 'Datos del flujo inválidos.',
      };
    }
  }, [snapshot, months]);

  const visiblePlans = useMemo(
    () => (snapshot ? snapshot.plans.filter((p) => months.includes(p.month)) : []),
    [snapshot, months]
  );

  const pendingBills = useMemo(() => {
    if (!snapshot) return [];
    return snapshot.bills
      .map((b) => {
        const paid = b.payments.reduce((sum, p) => sum.add(p.amount), Money.zero());
        const remaining = Money.fromAmount(b.amount).subtract(paid);
        return { bill: b, remaining };
      })
      .filter((item) => item.remaining.isPositive());
  }, [snapshot]);

  const plannedCardsTotal = useMemo(
    () =>
      projection.rows.reduce((sum, row) => sum.add(row.cards), Money.zero()),
    [projection.rows]
  );

  const hasAnyCardBudgets = useMemo(
    () => projection.rows.some((row) => row.cardBudgets.isPositive()),
    [projection.rows]
  );

  const hasUnallocatedPayments = useMemo(() => {
    if (!snapshot) return false;
    return (
      snapshot.legacyReceipts > 0 ||
      snapshot.payments.some((p) =>
        Money.fromAmount(p.amount)
          .subtract(p.allocations.reduce((sum, a) => sum.add(a.amount), Money.zero()))
          .isPositive()
      )
    );
  }, [snapshot]);

  const nextMonthRow = projection.rows[0] ?? null;

  const cardNameOf = (id: string) => snapshot?.cards.find((c) => c.id === id)?.name || 'Tarjeta';
  const selectedBill = snapshot?.bills.find((b) => b.id === billId);
  const selectedPayment = snapshot?.payments.find((p) => p.id === paymentId);
  const planLocked = !!plan && !!snapshot && cardPlanAmounts(plan, snapshot.payments).paid.isPositive();
  const paymentAvailable = selectedPayment
    ? Money.fromAmount(selectedPayment.amount).subtract(
        selectedPayment.allocations.reduce((sum, a) => sum.add(a.amount), Money.zero())
      )
    : Money.zero();

  const isEditingCard = !!snapshot?.cards.some((c) => c.id === cardDraftId);

  const open = (next: Form) => {
    setFormError('');
    setForm(next);
  };

  const openPlan = (existing?: CardCashPlan, presetMonth?: string) => {
    const targetMonth = existing?.month || presetMonth || start;
    const defaultCardId = existing?.cardId || snapshot?.cards[0]?.id || '';
    const card = snapshot?.cards.find((c) => c.id === defaultCardId);
    let defaultDueDate = '';
    if (!existing && card && /^\d{4}-\d{2}$/.test(targetMonth)) {
      const [y, m] = targetMonth.split('-').map(Number);
      const maxDay = new Date(Date.UTC(y, m, 0)).getUTCDate();
      const clampedDue = Math.min(Math.max(1, card.dueDay || 10), maxDay);
      defaultDueDate = `${targetMonth}-${String(clampedDue).padStart(2, '0')}`;
    }
    setPlan(
      existing || {
        id: crypto.randomUUID(),
        cardId: defaultCardId,
        month: targetMonth,
        dueDate: defaultDueDate,
        closingDate: null,
        source: 'statement',
        total: 0,
        minimum: null,
        planned: null,
        plannedDate: null,
        revision: 0,
      }
    );
    setPayMode(existing?.planned == null ? 'unplanned' : 'custom');
    setCustomPayment(existing?.planned || 0);
    open('plan');
  };

  const openBill = (id: string) => {
    const bill = snapshot?.bills.find((b) => b.id === id);
    setBillId(id);
    setBillDate(bill?.dueDate || '');
    setExpenseId(bill?.expenseId || '');
    setBudgetMonth(bill?.budgetMonth || bill?.date.slice(0, 7) || start);
    open('bill');
  };

  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!snapshot || busy) return;
    setFormError('');
    setBusy(true);
    try {
      if (form === 'card') {
        await repository.saveCard(
          personaPadreId,
          {
            id: cardDraftId,
            name: cardName.trim(),
            closingDay: Number(closingDay),
            dueDay: Number(dueDay),
            active: cardActive,
          },
          snapshot.cards.find((c) => c.id === cardDraftId)
        );
      } else if (form === 'plan' && plan) {
        const planned =
          payMode === 'unplanned'
            ? null
            : payMode === 'full'
              ? plan.total
              : payMode === 'minimum'
                ? plan.minimum
                : customPayment;
        if (payMode === 'minimum' && plan.minimum === null) {
          throw new Error('Completá el mínimo informado por el banco.');
        }
        await repository.savePlan(personaPadreId, {
          ...plan,
          planned,
          plannedDate: planned === null ? null : plan.plannedDate,
        });
      } else if (form === 'payment') {
        if (
          !planId ||
          !paymentId ||
          allocation <= 0 ||
          Money.fromAmount(allocation).subtract(paymentAvailable).isPositive()
        ) {
          throw new Error('Revisá el pago y el importe disponible.');
        }
        await repository.allocatePayment(personaPadreId, planId, paymentId, allocation, 0);
      } else if (form === 'bill' && selectedBill) {
        await repository.scheduleBill(
          personaPadreId,
          billId,
          billDate,
          expenseId || null,
          expenseId ? budgetMonth : null,
          selectedBill.scheduleRevision
        );
      }
      setForm(null);
      await refresh();
      onSnapshotChange?.();
    } catch (cause) {
      setFormError(cause instanceof Error ? cause.message : 'No se pudo guardar.');
    } finally {
      setBusy(false);
    }
  };

  const removeAllocation = async (transactionId: string, id: string, revision: number) => {
    setBusy(true);
    setError('');
    try {
      await repository.allocatePayment(personaPadreId, id, transactionId, 0, revision);
      await refresh();
      onSnapshotChange?.();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'No se pudo quitar el vínculo.');
    } finally {
      setBusy(false);
    }
  };

  const setPlanField = (change: Partial<CardCashPlan>) =>
    setPlan((p) => (p ? { ...p, ...change } : null));

  const buildPlannerCellItems = (rowMonth: string, rowKey: string): SourceBreakdownItem[] => {
    if (!snapshot) return [];
    const items: SourceBreakdownItem[] = [];
    const includeFixed = rowKey === 'fixed' || rowKey === 'total';
    const includeOther = rowKey === 'otherBudgets' || rowKey === 'total';
    const includeBills = rowKey === 'bills' || rowKey === 'total';
    const includePaid = rowKey === 'paid' || rowKey === 'total';
    const includeCards = rowKey === 'cards' || rowKey === 'total';

    if (includeFixed || includeOther) {
      for (const expense of snapshot.expenses.filter((e) => e.status === 'activo')) {
        if (snapshot.bills.some((b) => b.expenseId === expense.id && b.budgetMonth === rowMonth)) continue;
        if (expense.defaultPaymentMethod === 'card') continue;
        const isFixed = (expense.expenseType || 'fijo') === 'fijo';
        if ((isFixed && !includeFixed) || (!isFixed && !includeOther)) continue;
        const amount = expense.monthlyProjections[budgetMonthLabel(rowMonth)] ?? expense.baseMonthlyAmount;
        if (Math.abs(amount) < 0.005) continue;
        items.push({
          id: `plan-exp-${expense.id}-${rowMonth}`,
          concept: expense.supplierName,
          detail: `${expense.concept} · ${isFixed ? 'Gasto fijo' : 'Otro presupuesto'}`,
          category: expense.category,
          amount,
          currency: 'ARS',
        });
      }
    }

    if (includePaid) {
      for (const p of snapshot.payments.filter((pay) => pay.date.slice(0, 7) === rowMonth)) {
        if (Math.abs(p.amount) < 0.005) continue;
        items.push({
          id: `plan-pay-${p.id}`,
          concept: p.description,
          detail: 'Pago de tarjeta registrado',
          date: p.date,
          amount: p.amount,
          currency: 'ARS',
          transactionId: p.id,
        });
      }
    }

    for (const bill of snapshot.bills) {
      if (includePaid) {
        for (const p of bill.payments.filter((pay) => pay.date.slice(0, 7) === rowMonth)) {
          if (Math.abs(p.amount) < 0.005) continue;
          items.push({
            id: `plan-bpay-${bill.id}-${p.date}`,
            concept: bill.description,
            detail: 'Pago parcial de factura registrado',
            date: p.date,
            amount: p.amount,
            currency: 'ARS',
          });
        }
      }
      if (includeBills && bill.dueDate?.slice(0, 7) === rowMonth) {
        const rem = pendingBillAmount(bill).toAmount();
        if (rem >= 0.005) {
          items.push({
            id: `plan-bill-${bill.id}`,
            concept: bill.description,
            detail: `Vence ${dateLabel(bill.dueDate)}`,
            date: bill.dueDate,
            amount: rem,
            currency: 'ARS',
          });
        }
      }
    }

    if (includeCards) {
      for (const p of snapshot.plans) {
        const values = cardPlanAmounts(p, snapshot.payments);
        if (p.plannedDate?.slice(0, 7) === rowMonth && values.plannedRemaining) {
          const rem = values.plannedRemaining.toAmount();
          if (rem >= 0.005) {
            items.push({
              id: `plan-card-${p.id}`,
              concept: `${cardNameOf(p.cardId)} · ${shortMonthLabel(p.month)}`,
              detail: `Plan de pago ${dateLabel(p.plannedDate)}`,
              date: p.plannedDate,
              amount: rem,
              currency: 'ARS',
            });
          }
        }
      }
    }

    return items;
  };

  const matrixRows = useMemo(
    () => [
      {
        key: 'fixed',
        label: 'Gastos fijos estimados',
        book: 'egresos' as DiarioBookId,
        sourceTab: 'presupuesto-editor',
        sourceTabLabel: 'Editar presupuesto',
        values: projection.rows.map((r) => r.fixed.toFormattedString()),
        tone: 'text-[var(--text)]',
        highlight: false,
      },
      {
        key: 'otherBudgets',
        label: 'Otros presupuestos',
        book: 'egresos' as DiarioBookId,
        sourceTab: 'presupuesto-editor',
        sourceTabLabel: 'Editar presupuesto',
        values: projection.rows.map((r) => r.otherBudgets.toFormattedString()),
        tone: 'text-[var(--text)]',
        highlight: false,
      },
      {
        key: 'bills',
        label: 'Facturas pendientes',
        book: 'egresos' as DiarioBookId,
        sourceTab: undefined as string | undefined,
        sourceTabLabel: undefined as string | undefined,
        values: projection.rows.map((r) => r.bills.toFormattedString()),
        tone: 'text-[var(--text)]',
        highlight: false,
      },
      {
        key: 'cards',
        label: 'Tarjetas por pagar según plan',
        book: 'tarjetas' as DiarioBookId,
        sourceTab: undefined as string | undefined,
        sourceTabLabel: undefined as string | undefined,
        values: projection.rows.map((r) => r.cards.toFormattedString()),
        tone: 'text-[var(--text)] font-medium',
        highlight: false,
      },
      {
        key: 'paid',
        label: 'Pagos ya registrados',
        book: 'tarjetas' as DiarioBookId,
        sourceTab: undefined as string | undefined,
        sourceTabLabel: undefined as string | undefined,
        values: projection.rows.map((r) => r.paid.toFormattedString()),
        tone: 'text-[var(--green)]',
        highlight: false,
      },
      {
        key: 'total',
        label: 'Total egresos previstos',
        book: 'egresos' as DiarioBookId,
        sourceTab: undefined as string | undefined,
        sourceTabLabel: undefined as string | undefined,
        values: projection.rows.map((r) => r.total.toFormattedString()),
        tone: 'text-[var(--red)] font-bold',
        highlight: true,
      },
    ],
    [projection.rows]
  );

  return (
    <section className="space-y-5" aria-label="Flujo mensual de egresos">
      {/* Header Domestic */}
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[var(--muted)]">
            PLANIFICACIÓN DE PAGOS
          </p>
          <h1 className="mt-0.5 text-2xl font-bold tracking-tight text-[var(--text)] sm:text-[26px]">
            Tarjetas y vencimientos
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            className={btnGhostCls}
            onClick={() => {
              setCardDraftId(crypto.randomUUID());
              setCardActive(true);
              setCardName('');
              setClosingDay('');
              setDueDay('');
              open('card');
            }}
          >
            <Plus className="h-3.5 w-3.5" />
            Tarjeta
          </button>
          <button type="button" className={btnPrimaryCls} onClick={() => openPlan()}>
            <Plus className="h-3.5 w-3.5" />
            Cargar resumen
          </button>
          <button
            type="button"
            aria-label="Actualizar flujo mensual"
            title="Actualizar datos del planificador"
            className={btnGhostCls}
            disabled={loading || busy}
            onClick={() => void refresh()}
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading || busy ? 'animate-spin' : ''}`} />
            Actualizar
          </button>
        </div>
      </header>

      {/* 3 KPIs de síntesis */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="site-card p-3.5">
          <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--muted)]">
            Deuda actual en tarjeta
          </p>
          <p className="mt-1 text-lg font-bold tabular-nums text-[var(--red)]">
            {cardDebt?.toFormattedString() || 'Saldo no disponible'}
          </p>
          <p className="mt-0.5 text-[11px] text-[var(--muted)]">
            Saldo contable en pesos (separado del plan)
          </p>
        </div>

        <div className="site-card p-3.5">
          <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--muted)]">
            Pagos de tarjeta planificados
          </p>
          <p className="mt-1 text-lg font-bold tabular-nums text-[var(--text)]">
            {plannedCardsTotal.toFormattedString()}
          </p>
          <p className="mt-0.5 text-[11px] text-[var(--muted)]">
            {visiblePlans.length > 0
              ? `${visiblePlans.length} resumen(es) en ${periods} meses`
              : 'Sin resúmenes cargados en el horizonte'}
          </p>
        </div>

        <div className="site-card p-3.5">
          <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--muted)]">
            Egresos estimados · {nextMonthRow ? shortMonthLabel(nextMonthRow.month) : 'próximo mes'}
          </p>
          <p className="mt-1 text-lg font-bold tabular-nums text-[var(--red)]">
            {nextMonthRow ? nextMonthRow.total.toFormattedString() : '$ 0,00'}
          </p>
          <p className="mt-0.5 text-[11px] text-[var(--muted)]">
            {pendingBills.length} factura(s) pendiente(s) de vencimiento
          </p>
        </div>
      </div>

      {/* Barra de filtros + tarjetas activas */}
      <div className="site-card flex flex-wrap items-center justify-between gap-3 p-3.5">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2">
            <label htmlFor="planificador-start-month" className="text-xs font-medium text-[var(--muted)]">
              Desde
            </label>
            <input
              id="planificador-start-month"
              aria-label="Primer mes del flujo"
              type="month"
              value={start}
              onChange={(e) => setStart(e.target.value)}
              className="h-8 rounded-lg border border-[var(--line)] bg-[var(--bg)] px-2.5 text-xs text-[var(--text)] focus:border-[var(--navy)] focus:outline-none"
            />
          </div>

          <div className="flex items-center gap-2">
            <span className="text-xs font-medium text-[var(--muted)]">Horizonte</span>
            <div
              role="group"
              aria-label="Cantidad de meses del flujo"
              className="inline-flex rounded-lg border border-[var(--line)] bg-[var(--bg)] p-0.5"
            >
              {[3, 6, 12].map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => setPeriods(n)}
                  className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                    periods === n
                      ? 'border border-[#3b507a] bg-[#26334e] text-[#a2baff]'
                      : 'text-[var(--muted)] hover:text-[var(--text)]'
                  }`}
                >
                  {n}m
                </button>
              ))}
            </div>
          </div>
        </div>

        {snapshot && snapshot.cards.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="mr-1 text-[11px] font-medium text-[var(--muted)]">Tarjetas:</span>
            {snapshot.cards.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => {
                  setCardDraftId(c.id);
                  setCardName(c.name);
                  setClosingDay(String(c.closingDay));
                  setDueDay(String(c.dueDay));
                  setCardActive(c.active !== false);
                  open('card');
                }}
                className="inline-flex items-center gap-1.5 rounded-full border border-[var(--line)] bg-[var(--bg)] px-2.5 py-1 text-[11px] font-medium text-[var(--text)] transition-colors hover:border-[#3b507a] hover:bg-[#1b2437]"
              >
                <CreditCard className="h-3 w-3 text-[#a2baff]" />
                <span>{c.name}</span>
                <span className="text-[var(--muted)]">
                  (C:{c.closingDay} · V:{c.dueDay})
                </span>
                {c.active === false && (
                  <span className="rounded bg-amber-500/15 px-1 text-[10px] text-amber-400">
                    Inactiva
                  </span>
                )}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Estados y alertas condicionales */}
      {loading && (
        <div role="status" className="site-card px-4 py-3 text-xs text-[var(--muted)]">
          Cargando compromisos y proyección mensual…
        </div>
      )}

      {pendingBackend && (
        <div
          role="status"
          className="rounded-[12px] border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-xs text-amber-300"
        >
          Preparación local pendiente de publicar el backend. Podés revisar los formularios; todavía no se pueden guardar planes.
        </div>
      )}

      {(error || projection.error) && (
        <div
          role="alert"
          className="rounded-[12px] border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-xs text-rose-300"
        >
          {error || projection.error}
        </div>
      )}

      {hasUnallocatedPayments && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-[12px] border border-amber-500/40 bg-amber-500/10 px-4 py-2.5 text-xs text-amber-200">
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0 text-amber-400" />
            <span>
              Hay pagos de tarjeta sin vincular o comprobantes cargados sólo en Egresos. Vinculalos al resumen correspondiente o revisalos en el diario.
            </span>
          </div>
          <button type="button" className={btnRowCls} onClick={onTransactions}>
            Ir al diario de tarjetas
          </button>
        </div>
      )}

      {/* Matriz horizontal mes a mes (Gemelo visual de Flujo / Presupuesto / Histórico) */}
      <section className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-semibold text-[var(--text)]">
            Flujo mensual de egresos previstos (ARS)
          </h2>
          <span className="text-[11px] text-[var(--muted)]">
            Columnas por mes · clic en &ldquo;Falta resumen&rdquo; para cargarlo directo
          </span>
        </div>

        <div className="site-table-wrap">
          <table className="w-full border-collapse text-sm">
            <thead>
              <tr className="border-b border-[var(--line)] bg-[var(--table-head,#202633)] text-xs font-medium text-[var(--muted)]">
                <th className="sticky left-0 z-10 bg-[var(--table-head,#202633)] px-3.5 py-2.5 text-left whitespace-nowrap">
                  Concepto
                </th>
                {projection.rows.map((row) => (
                  <th key={row.month} className="px-3.5 py-2.5 text-right whitespace-nowrap">
                    <div className="font-semibold capitalize text-[var(--text)]">
                      {shortMonthLabel(row.month)}
                    </div>
                    {row.incomplete ? (
                      <button
                        type="button"
                        onClick={() => openPlan(undefined, row.month)}
                        title="Falta resumen de tarjeta o vencimiento en este mes. Clic para cargar."
                        className="mt-0.5 inline-flex items-center gap-1 text-[10px] font-medium text-amber-400 hover:underline"
                      >
                        <span className="h-1.5 w-1.5 rounded-full bg-amber-400" />
                        Falta resumen
                      </button>
                    ) : (
                      <span className="mt-0.5 inline-flex items-center gap-1 text-[10px] font-medium text-[var(--green)]">
                        <span className="h-1.5 w-1.5 rounded-full bg-[var(--green)]" />
                        Completo
                      </span>
                    )}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {projection.rows.length === 0 ? (
                <tr>
                  <td colSpan={2} className="px-4 py-6 text-center text-xs text-[var(--muted)]">
                    {loading ? 'Calculando proyección…' : 'Sin datos para el período seleccionado.'}
                  </td>
                </tr>
              ) : (
                <>
                  {matrixRows.map((mRow) => (
                    <tr
                      key={mRow.key}
                      className={`border-b border-[var(--line)] last:border-b-0 hover:bg-[var(--panel-hover,#20252f)] ${
                        mRow.highlight ? 'bg-[#1b2437]/40 font-semibold' : ''
                      }`}
                    >
                      <td className="sticky left-0 z-10 bg-[var(--panel)] px-3.5 py-2.5 text-xs sm:text-sm whitespace-nowrap text-[var(--text)]">
                        <button
                          type="button"
                          onClick={() =>
                            onDrilldown?.({
                              title: `Planificador · ${mRow.label}`,
                              book: mRow.book,
                              sourceTab: mRow.sourceTab,
                              sourceTabLabel: mRow.sourceTabLabel,
                            })
                          }
                          className="text-left font-medium text-[var(--navy)] hover:underline cursor-pointer"
                        >
                          {mRow.label}
                        </button>
                      </td>
                      {mRow.values.map((val, idx) => {
                        const rowMonth = projection.rows[idx].month;
                        return (
                          <td
                            key={rowMonth}
                            className={`px-3.5 py-2.5 text-right tabular-nums whitespace-nowrap ${mRow.tone}`}
                          >
                            <button
                              type="button"
                              onClick={() =>
                                onDrilldown?.({
                                  title: `${mRow.label} · ${shortMonthLabel(rowMonth)}`,
                                  book: mRow.book,
                                  month: rowMonth,
                                  sourceTab: mRow.sourceTab,
                                  sourceTabLabel: mRow.sourceTabLabel,
                                  sourceKindLabel: 'Planificador mensual de egresos',
                                  currency: 'ARS',
                                  items: buildPlannerCellItems(rowMonth, mRow.key),
                                })
                              }
                              className="w-full text-right hover:underline hover:opacity-85 cursor-pointer"
                            >
                              {val}
                            </button>
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                  {hasAnyCardBudgets && (
                    <tr className="border-t border-[var(--line)] bg-[var(--bg)]/40 text-xs text-[var(--muted)]">
                      <td className="sticky left-0 z-10 bg-[var(--panel)] px-3.5 py-2 whitespace-nowrap">
                        Consumos c/ tarjeta (informativo, no suma doble)
                      </td>
                      {projection.rows.map((row) => (
                        <td
                          key={row.month}
                          className="px-3.5 py-2 text-right tabular-nums whitespace-nowrap"
                        >
                          {row.cardBudgets.toFormattedString()}
                        </td>
                      ))}
                    </tr>
                  )}
                </>
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Resúmenes de tarjeta */}
      {snapshot && (
        <>
          <section className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <h2 className="text-base font-semibold text-[var(--text)]">
                  Resúmenes y pagos previstos
                </h2>
                <span className="rounded-full border border-[var(--line)] bg-[var(--panel)] px-2 py-0.5 text-xs font-medium text-[var(--muted)] tabular-nums">
                  {visiblePlans.length}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button type="button" className={btnGhostCls} onClick={onTransactions}>
                  <Wallet className="h-3.5 w-3.5" />
                  Registrar pago en Diario
                </button>
                <button type="button" className={btnPrimaryCls} onClick={() => openPlan()}>
                  <Plus className="h-3.5 w-3.5" />
                  Cargar resumen
                </button>
              </div>
            </div>

            {visiblePlans.length === 0 ? (
              <div className="site-card flex flex-wrap items-center justify-between gap-3 p-4 text-xs text-[var(--muted)]">
                <span>
                  No hay resúmenes o estimaciones cargadas para los {periods} meses mostrados. Cargá el resumen real o una estimación para planificar cuánto pagar.
                </span>
                <button type="button" className={btnPrimaryCls} onClick={() => openPlan()}>
                  <Plus className="h-3.5 w-3.5" />
                  Cargar primer resumen
                </button>
              </div>
            ) : (
              <div className="site-table-wrap">
                <table className="w-full border-collapse text-sm">
                  <thead>
                    <tr className="border-b border-[var(--line)] bg-[var(--table-head,#202633)] text-xs font-medium text-[var(--muted)]">
                      <th className="sticky left-0 z-10 bg-[var(--table-head,#202633)] px-3.5 py-2.5 text-left whitespace-nowrap">
                        Tarjeta / Período
                      </th>
                      <th className="px-3.5 py-2.5 text-left whitespace-nowrap">Vencimiento</th>
                      <th className="px-3.5 py-2.5 text-right whitespace-nowrap">Total resumen</th>
                      <th className="px-3.5 py-2.5 text-right whitespace-nowrap">Mínimo</th>
                      <th className="px-3.5 py-2.5 text-right whitespace-nowrap">Plan a pagar</th>
                      <th className="px-3.5 py-2.5 text-right whitespace-nowrap">Pagado</th>
                      <th className="px-3.5 py-2.5 text-right whitespace-nowrap">Pendiente</th>
                      <th className="px-3.5 py-2.5 text-right whitespace-nowrap">Saldo post-plan</th>
                      <th className="px-3.5 py-2.5 text-right whitespace-nowrap">Acciones</th>
                    </tr>
                  </thead>
                  <tbody>
                    {visiblePlans.map((p) => {
                      const values = cardPlanAmounts(p, snapshot.payments);
                      const quickPayPending =
                        Math.round(Math.max(0, (p.planned ?? p.total) - values.paid.toAmount()) * 100) /
                        100;
                      const allocations = snapshot.payments.flatMap((payment) =>
                        payment.allocations
                          .filter((a) => a.planId === p.id)
                          .map((a) => ({ payment, alloc: a }))
                      );

                      return (
                        <React.Fragment key={p.id}>
                          <tr className="border-b border-[var(--line)] last:border-b-0 hover:bg-[var(--panel-hover,#20252f)]">
                            <td className="sticky left-0 z-10 bg-[var(--panel)] px-3.5 py-2.5 whitespace-nowrap">
                              <button
                                type="button"
                                onClick={() =>
                                  onDrilldown?.({
                                    title: `${cardNameOf(p.cardId)} · ${shortMonthLabel(p.month)}`,
                                    book: 'tarjetas',
                                    month: p.month,
                                  })
                                }
                                className="text-left font-medium text-[var(--navy)] hover:underline cursor-pointer"
                              >
                                {cardNameOf(p.cardId)} ·{' '}
                                <span className="capitalize">{shortMonthLabel(p.month)}</span>
                              </button>
                              <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-[var(--muted)]">
                                <span className="rounded border border-[var(--line)] px-1.5 py-0.2 text-[10px]">
                                  {p.source === 'statement' ? 'Resumen real' : 'Estimación'}
                                </span>
                                {values.belowMinimum && (
                                  <span className="text-amber-400" role="status">
                                    Bajo el mínimo
                                  </span>
                                )}
                                {values.afterDueDate && (
                                  <span className="text-amber-400" role="status">
                                    Post-vencimiento
                                  </span>
                                )}
                              </div>
                            </td>
                            <td className="px-3.5 py-2.5 text-xs text-[var(--muted)] whitespace-nowrap tabular-nums">
                              {dateLabel(p.dueDate)}
                            </td>
                            <td className="px-3.5 py-2.5 text-right tabular-nums whitespace-nowrap text-[var(--text)]">
                              {money(p.total)}
                            </td>
                            <td className="px-3.5 py-2.5 text-right tabular-nums whitespace-nowrap text-[var(--muted)]">
                              {p.minimum === null ? 'Sin informar' : money(p.minimum)}
                            </td>
                            <td className="px-3.5 py-2.5 text-right tabular-nums whitespace-nowrap font-medium text-[var(--text)]">
                              {p.planned === null ? 'Sin decidir' : money(p.planned)}
                            </td>
                            <td className="px-3.5 py-2.5 text-right tabular-nums whitespace-nowrap text-[var(--green)]">
                              {values.paid.toFormattedString()}
                            </td>
                            <td
                              className={`px-3.5 py-2.5 text-right tabular-nums whitespace-nowrap font-semibold ${
                                values.plannedRemaining?.isPositive()
                                  ? 'text-[var(--red)]'
                                  : 'text-[var(--muted)]'
                              }`}
                            >
                              {values.plannedRemaining?.toFormattedString() || 'Sin decidir'}
                            </td>
                            <td className="px-3.5 py-2.5 text-right tabular-nums whitespace-nowrap text-[var(--muted)]">
                              {values.financedAfterPlan?.toFormattedString() || 'Sin decidir'}
                            </td>
                            <td className="px-3.5 py-2.5 text-right whitespace-nowrap">
                              <div className="inline-flex items-center justify-end gap-1.5">
                                {onQuickPayCard && quickPayPending > 0 && (
                                  <button
                                    type="button"
                                    className="inline-flex items-center gap-1 rounded-md border border-[#3b507a] bg-[#1b2437] px-2 py-1 text-[11px] font-medium text-[#a2baff] hover:bg-[#26334e]"
                                    onClick={() =>
                                      onQuickPayCard(p, cardNameOf(p.cardId), quickPayPending)
                                    }
                                  >
                                    Pagar resumen ahora
                                  </button>
                                )}
                                <button
                                  type="button"
                                  className={btnRowCls}
                                  onClick={() => {
                                    setPlanId(p.id);
                                    setPaymentId('');
                                    setAllocation(0);
                                    open('payment');
                                  }}
                                >
                                  <Link2 className="h-3 w-3" />
                                  Vincular
                                </button>
                                <button
                                  type="button"
                                  className={btnRowCls}
                                  onClick={() => openPlan(p)}
                                >
                                  <Pencil className="h-3 w-3" />
                                  Editar
                                </button>
                              </div>
                            </td>
                          </tr>
                          {allocations.map(({ payment, alloc }) => (
                            <tr
                              key={`${p.id}-${payment.id}`}
                              className="border-b border-[var(--line)] bg-[var(--bg)]/50 text-xs text-[var(--muted)]"
                            >
                              <td colSpan={8} className="px-3.5 py-1.5 pl-6">
                                Pago vinculado: {dateLabel(payment.date)} · {payment.description} ·{' '}
                                <span className="font-semibold text-[var(--green)]">
                                  {money(alloc.amount)}
                                </span>
                              </td>
                              <td className="px-3.5 py-1.5 text-right">
                                <button
                                  type="button"
                                  className={btnRowCls}
                                  disabled={busy}
                                  onClick={() =>
                                    void removeAllocation(payment.id, p.id, alloc.revision)
                                  }
                                >
                                  Quitar vínculo
                                </button>
                              </td>
                            </tr>
                          ))}
                        </React.Fragment>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {/* Facturas pendientes de pago en acordeón Domestic */}
          <SiteDetailsAccordion
            title="Facturas pendientes de pago"
            count={pendingBills.length}
            defaultOpen={pendingBills.length > 0}
          >
            {pendingBills.length === 0 ? (
              <p className="text-xs text-[var(--muted)]">
                No hay facturas en cuenta corriente pendientes de pago.
              </p>
            ) : (
              <div className="site-table-wrap">
                <table className="w-full border-collapse text-sm">
                  <thead>
                    <tr className="border-b border-[var(--line)] bg-[var(--table-head,#202633)] text-xs font-medium text-[var(--muted)]">
                      <th className="px-3.5 py-2 text-left">Descripción</th>
                      <th className="px-3.5 py-2 text-left whitespace-nowrap">Vencimiento</th>
                      <th className="px-3.5 py-2 text-right whitespace-nowrap">Importe original</th>
                      <th className="px-3.5 py-2 text-right whitespace-nowrap">Pendiente</th>
                      <th className="px-3.5 py-2 text-right whitespace-nowrap">Acción</th>
                    </tr>
                  </thead>
                  <tbody>
                    {pendingBills.map(({ bill, remaining }) => (
                      <tr
                        key={bill.id}
                        className="border-b border-[var(--line)] last:border-b-0 hover:bg-[var(--panel-hover,#20252f)]"
                      >
                        <td className="px-3.5 py-2 font-medium text-[var(--text)]">
                          <button
                            type="button"
                            onClick={() =>
                              onDrilldown?.({
                                title: `Factura · ${bill.description}`,
                                book: 'egresos',
                                search: bill.description,
                              })
                            }
                            className="text-left font-medium text-[var(--navy)] hover:underline cursor-pointer"
                          >
                            {bill.description}
                          </button>
                        </td>
                        <td className="px-3.5 py-2 text-xs whitespace-nowrap">
                          {bill.dueDate ? (
                            <span className="text-[var(--muted)] tabular-nums">
                              Vence {dateLabel(bill.dueDate)}
                            </span>
                          ) : (
                            <span className="text-amber-400">Falta fecha de vencimiento</span>
                          )}
                        </td>
                        <td className="px-3.5 py-2 text-right tabular-nums whitespace-nowrap text-[var(--muted)]">
                          {money(bill.amount)}
                        </td>
                        <td className="px-3.5 py-2 text-right tabular-nums whitespace-nowrap font-semibold text-[var(--red)]">
                          {remaining.toFormattedString()}
                        </td>
                        <td className="px-3.5 py-2 text-right whitespace-nowrap">
                          <button
                            type="button"
                            className={btnRowCls}
                            onClick={() => openBill(bill.id)}
                          >
                            Vencimiento y gasto fijo
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </SiteDetailsAccordion>

          {/* Ayuda rápida colapsada para mantener la pantalla limpia */}
          <SiteDetailsAccordion title="Cómo se calcula este planificador" defaultOpen={false}>
            <ul className="list-disc space-y-1.5 pl-4 text-xs text-[var(--muted)]">
              <li>
                Todos los importes están en pesos (ARS). El pago que planeás en un resumen es el total que querés abonar (incluidos los pagos ya vinculados).
              </li>
              <li>
                Si decidís pagar menos que el total, el saldo restante puede generar cargos bancarios: se incorporan en el resumen siguiente, sin inventar intereses automáticos.
              </li>
              <li>
                Los consumos presupuestados con tarjeta se muestran sólo a modo informativo y no se duplican contra el efectivo, porque se pagan mediante el plan de cada tarjeta.
              </li>
            </ul>
          </SiteDetailsAccordion>
        </>
      )}

      {/* Modales con estética Domestic */}
      {form && (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center bg-black/65 p-3 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-labelledby="monthly-cash-title"
          onKeyDown={(e) => {
            if (e.key === 'Escape' && !busy) setForm(null);
          }}
        >
          <div className="flex max-h-[90dvh] w-full max-w-lg flex-col overflow-hidden rounded-[12px] border border-[var(--line)] bg-[var(--panel)] text-[var(--text)] shadow-2xl">
            <div className="flex shrink-0 items-center justify-between border-b border-[var(--line)] px-4 py-3">
              <h3 id="monthly-cash-title" className="text-sm font-semibold text-[var(--text)]">
                {form === 'card'
                  ? isEditingCard
                    ? 'Editar tarjeta'
                    : 'Agregar tarjeta'
                  : form === 'plan'
                    ? 'Resumen o estimación de pago'
                    : form === 'payment'
                      ? 'Vincular pago registrado'
                      : 'Vencimiento de la factura'}
              </h3>
              <button
                aria-label="Cerrar formulario de flujo mensual"
                type="button"
                className="rounded-lg border border-[var(--line)] bg-[var(--bg)] p-1.5 text-[var(--muted)] hover:text-[var(--text)] disabled:opacity-50"
                disabled={busy}
                onClick={() => setForm(null)}
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={(e) => void save(e)} className="flex min-h-0 flex-1 flex-col">
              <div className="min-h-0 space-y-3.5 overflow-y-auto p-4">
                {form === 'card' && (
                  <>
                    <label className={labelCls}>
                      Nombre de la tarjeta
                      <input
                        required
                        maxLength={80}
                        className={fieldCls}
                        value={cardName}
                        onChange={(e) => setCardName(e.target.value)}
                        placeholder="Ej: Naranja X, Visa Galicia"
                      />
                    </label>
                    <div className="grid grid-cols-2 gap-3">
                      <label className={labelCls}>
                        Día habitual de cierre
                        <input
                          required
                          type="number"
                          min="1"
                          max="31"
                          className={fieldCls}
                          value={closingDay}
                          onChange={(e) => setClosingDay(e.target.value)}
                        />
                      </label>
                      <label className={labelCls}>
                        Día habitual de vencimiento
                        <input
                          required
                          type="number"
                          min="1"
                          max="31"
                          className={fieldCls}
                          value={dueDay}
                          onChange={(e) => setDueDay(e.target.value)}
                        />
                      </label>
                    </div>
                    <label className="flex items-center gap-2 text-xs text-[var(--text)]">
                      <input
                        type="checkbox"
                        checked={cardActive}
                        onChange={(e) => setCardActive(e.target.checked)}
                      />
                      Tarjeta activa para planificar meses futuros
                    </label>
                    <p className="text-[11px] text-[var(--muted)]">
                      Desactivarla conserva sus resúmenes, pagos y deuda. Cada resumen usa su fecha real de vencimiento.
                    </p>
                  </>
                )}

                {form === 'plan' && plan && (
                  <>
                    <label className={labelCls}>
                      Tarjeta
                      <SearchableSelect
                        aria-label="Tarjeta del resumen"
                        required
                        disabled={planLocked}
                        className={fieldCls}
                        value={plan.cardId}
                        onChange={(e) => setPlanField({ cardId: e.target.value })}
                      >
                        <option value="">Seleccioná una tarjeta</option>
                        {snapshot?.cards.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.name}
                          </option>
                        ))}
                      </SearchableSelect>
                    </label>

                    <div className="grid grid-cols-2 gap-3">
                      <label className={labelCls}>
                        Mes del vencimiento
                        <input
                          required
                          type="month"
                          disabled={planLocked}
                          className={fieldCls}
                          value={plan.month}
                          onChange={(e) => setPlanField({ month: e.target.value })}
                        />
                      </label>
                      <label className={labelCls}>
                        Origen
                        <SearchableSelect
                          aria-label="Origen del importe de tarjeta"
                          className={fieldCls}
                          value={plan.source}
                          onChange={(e) =>
                            setPlanField({ source: e.target.value as CardCashPlan['source'] })
                          }
                        >
                          <option value="statement">Resumen real del banco</option>
                          <option value="estimate">Estimación para un mes futuro</option>
                        </SearchableSelect>
                      </label>
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      <label className={labelCls}>
                        Fecha de cierre
                        <input
                          required={plan.source === 'statement'}
                          type="date"
                          className={fieldCls}
                          value={plan.closingDate || ''}
                          onChange={(e) => setPlanField({ closingDate: e.target.value || null })}
                        />
                      </label>
                      <label className={labelCls}>
                        Vencimiento real o previsto
                        <input
                          required
                          type="date"
                          className={fieldCls}
                          value={plan.dueDate}
                          onChange={(e) => setPlanField({ dueDate: e.target.value })}
                        />
                      </label>
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      <label className={labelCls}>
                        Total del resumen o estimación
                        <FormattedNumberInput
                          className={fieldCls}
                          value={plan.total}
                          onChange={(total) => setPlanField({ total })}
                        />
                      </label>
                      <label className={labelCls}>
                        Mínimo informado por el banco
                        <FormattedNumberInput
                          className={fieldCls}
                          value={plan.minimum ?? 0}
                          onChange={(minimum) => setPlanField({ minimum })}
                        />
                      </label>
                    </div>
                    <p className="text-[11px] text-[var(--muted)]">
                      {plan.minimum === null
                        ? 'Para un resumen real, ingresá el mínimo informado por el banco (incluso si es 0).'
                        : 'Se usa el valor informado tal cual, sin recalcular porcentajes.'}
                    </p>

                    <label className={labelCls}>
                      Cuánto voy a pagar
                      <SearchableSelect
                        aria-label="Cuánto voy a pagar"
                        className={fieldCls}
                        value={payMode}
                        onChange={(e) => {
                          setPayMode(e.target.value);
                          if (e.target.value !== 'unplanned' && !plan.plannedDate) {
                            setPlanField({ plannedDate: plan.dueDate || null });
                          }
                        }}
                      >
                        <option value="unplanned">Todavía no lo decidí</option>
                        <option value="full">El total</option>
                        <option value="minimum" disabled={plan.minimum === null}>
                          El mínimo informado
                        </option>
                        <option value="custom">Otro importe, incluido cero</option>
                      </SearchableSelect>
                    </label>

                    <div className="grid grid-cols-2 gap-3">
                      {payMode === 'custom' && (
                        <label className={labelCls}>
                          Pago previsto total
                          <FormattedNumberInput
                            className={fieldCls}
                            value={customPayment}
                            onChange={setCustomPayment}
                          />
                        </label>
                      )}
                      {payMode !== 'unplanned' && (
                        <label className={labelCls}>
                          Fecha en que planeo pagar
                          <input
                            required
                            type="date"
                            className={fieldCls}
                            value={plan.plannedDate || ''}
                            onChange={(e) => setPlanField({ plannedDate: e.target.value })}
                          />
                        </label>
                      )}
                    </div>

                    <p className="text-[11px] text-[var(--muted)]">
                      Guardar este plan no registra un pago real. El total ya incluye consumos y cuotas del período.
                    </p>
                  </>
                )}

                {form === 'payment' && (
                  <>
                    <p className="text-xs text-[var(--muted)]">
                      Elegí un pago posterior al cierre que no esté descontado en el total del resumen. Vincularlo no vuelve a debitar caja ni banco.
                    </p>
                    <label className={labelCls}>
                      Pago registrado
                      <SearchableSelect
                        aria-label="Pago de tarjeta registrado"
                        required
                        className={fieldCls}
                        value={paymentId}
                        onChange={(e) => setPaymentId(e.target.value)}
                      >
                        <option value="">Seleccioná un pago</option>
                        {snapshot?.payments
                          .filter((p) =>
                            Money.fromAmount(p.amount)
                              .subtract(
                                p.allocations.reduce((sum, a) => sum.add(a.amount), Money.zero())
                              )
                              .isPositive()
                          )
                          .map((p) => (
                            <option key={p.id} value={p.id}>
                              {dateLabel(p.date)} · {p.description} · {money(p.amount)}
                            </option>
                          ))}
                      </SearchableSelect>
                    </label>
                    {selectedPayment && (
                      <p className="text-xs text-[var(--green)]">
                        Disponible para vincular: {paymentAvailable.toFormattedString()}
                      </p>
                    )}
                    <label className={labelCls}>
                      Importe de ese pago que corresponde al resumen
                      <FormattedNumberInput
                        className={fieldCls}
                        value={allocation}
                        onChange={setAllocation}
                      />
                    </label>
                  </>
                )}

                {form === 'bill' && selectedBill && (
                  <>
                    <p className="text-sm font-semibold text-[var(--text)]">
                      {selectedBill.description} · {money(selectedBill.amount)}
                    </p>
                    <label className={labelCls}>
                      Fecha de vencimiento
                      <input
                        required
                        type="date"
                        className={fieldCls}
                        value={billDate}
                        onChange={(e) => setBillDate(e.target.value)}
                      />
                    </label>
                    <label className={labelCls}>
                      Reemplaza un gasto fijo estimado
                      <SearchableSelect
                        aria-label="Gasto fijo que reemplaza la factura"
                        className={fieldCls}
                        value={expenseId}
                        onChange={(e) => setExpenseId(e.target.value)}
                      >
                        <option value="">Es un gasto adicional</option>
                        {snapshot?.expenses.map((e) => (
                          <option key={e.id} value={e.id}>
                            {e.supplierName} · {e.concept}
                          </option>
                        ))}
                      </SearchableSelect>
                    </label>
                    {expenseId && (
                      <label className={labelCls}>
                        Mes del presupuesto que reemplaza
                        <input
                          required
                          type="month"
                          className={fieldCls}
                          value={budgetMonth}
                          onChange={(e) => setBudgetMonth(e.target.value)}
                        />
                      </label>
                    )}
                    <p className="text-[11px] text-[var(--muted)]">
                      Si vinculás un gasto fijo y su mes, se usa la factura en lugar de esa estimación.
                    </p>
                  </>
                )}

                {formError && (
                  <p
                    role="alert"
                    className="rounded-lg border border-rose-500/40 bg-rose-500/10 p-2.5 text-xs text-rose-300"
                  >
                    {formError}
                  </p>
                )}
              </div>

              <div className="flex shrink-0 justify-end gap-2 border-t border-[var(--line)] px-4 py-3">
                <button
                  type="button"
                  className={btnGhostCls}
                  disabled={busy}
                  onClick={() => setForm(null)}
                >
                  Cancelar
                </button>
                <button type="submit" className={btnPrimaryCls} disabled={busy || !snapshot}>
                  {busy ? 'Guardando…' : 'Guardar'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </section>
  );
}
