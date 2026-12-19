import React, { useState, useMemo, useEffect, useRef, useCallback, Suspense } from 'react';
import { NAVIGATION_ITEMS, Sidebar } from './presentation/components/Sidebar';
import { useDomesticVoice } from './presentation/hooks/useDomesticVoice';
import { BottomNav } from './presentation/components/BottomNav';
import { ReceiptDraft, receiptTransactionFields } from './domain/receipts/ReceiptDraft';
import { confirmDomesticAction, DomesticConfirmation } from './presentation/components/DomesticConfirmation';
import { SupabaseDomMonthlyCashRepository } from './infrastructure/SupabaseDomMonthlyCashRepository';
import { supabase } from './infrastructure/supabaseClient';
import { initAgenorErrorReporter } from './infrastructure/agenorErrorReporter';
import type { AdjustmentData } from './presentation/components/AdjustmentModal';
import type { TransactionSubmitData } from './presentation/components/TransactionModal';
import type { TransactionItem } from './presentation/components/TransactionsPanel';
import { QuickTransferModal, QuickTransferData } from './presentation/components/QuickTransferModal';
import { QuickUsdModal, QuickUsdData } from './presentation/components/QuickUsdModal';
import type { CardCashPlan } from './domain/cashflow/MonthlyCashPlan';
import { SourceDrilldownDrawer, type SourceDrilldownRequest } from './presentation/components/site/SourceDrilldownDrawer';

// Lazy-loaded views and heavy modals
const ResumenView = React.lazy(() => import('./presentation/components/site/ResumenView').then(m => ({ default: m.ResumenView })));
const AgendaView = React.lazy(() => import('./presentation/components/site/AgendaView').then(m => ({ default: m.AgendaView })));
const ConfiguracionView = React.lazy(() => import('./presentation/components/site/ConfiguracionView').then(m => ({ default: m.ConfiguracionView })));
const FlujoView = React.lazy(() => import('./presentation/components/site/FlujoView').then(m => ({ default: m.FlujoView })));
const HistoricoView = React.lazy(() => import('./presentation/components/site/HistoricoView').then(m => ({ default: m.HistoricoView })));
const PresupuestoView = React.lazy(() => import('./presentation/components/site/PresupuestoView').then(m => ({ default: m.PresupuestoView })));
const PresupuestoVsHistoricoView = React.lazy(() => import('./presentation/components/site/PresupuestoVsHistoricoView').then(m => ({ default: m.PresupuestoVsHistoricoView })));
const DiarioView = React.lazy(() => import('./presentation/components/site/DiarioView').then(m => ({ default: m.DiarioView })));
const BienesYDeudasView = React.lazy(() => import('./presentation/components/site/BienesYDeudasView').then(m => ({ default: m.BienesYDeudasView })));
const CreditosView = React.lazy(() => import('./presentation/components/site/CreditosView').then(m => ({ default: m.CreditosView })));
const MonthlyCashPanel = React.lazy(() => import('./presentation/components/MonthlyCashPanel').then(m => ({ default: m.MonthlyCashPanel })));
const ExpensesPanel = React.lazy(() => import('./presentation/components/ExpensesPanel').then(m => ({ default: m.ExpensesPanel })));
const VenturesPanel = React.lazy(() => import('./presentation/components/VenturesPanel').then(m => ({ default: m.VenturesPanel })));
const OverduesPanel = React.lazy(() => import('./presentation/components/OverduesPanel').then(m => ({ default: m.OverduesPanel })));
const TransactionModal = React.lazy(() => import('./presentation/components/TransactionModal').then(m => ({ default: m.TransactionModal })));
const AdjustmentModal = React.lazy(() => import('./presentation/components/AdjustmentModal').then(m => ({ default: m.AdjustmentModal })));
const ReceiptCaptureModal = React.lazy(() => import('./presentation/components/ReceiptCaptureModal').then(m => ({ default: m.ReceiptCaptureModal })));
const DomesticVoicePanel = React.lazy(() => import('./presentation/components/DomesticVoicePanel').then(m => ({ default: m.DomesticVoicePanel })));

const PanelSkeleton: React.FC = () => (
  <div className="space-y-4 animate-pulse p-2 sm:p-4" role="status" aria-label="Cargando módulo">
    <div className="h-7 w-48 bg-gray-200 dark:bg-gray-800 rounded-xl"></div>
    <div className="h-28 w-full bg-gray-200 dark:bg-gray-800 rounded-2xl"></div>
    <div className="h-64 w-full bg-gray-200 dark:bg-gray-800 rounded-2xl"></div>
  </div>
);
import { useDarkMode } from './presentation/hooks/useDarkMode';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useDomesticVentures } from './presentation/hooks/useDomesticVentures';
import { SupabaseDomExpenseRepository } from './infrastructure/SupabaseDomExpenseRepository';
import { DomExpenseDTO } from './domain/expenses/DomExpense';
import { CustomPaymentMethod } from './domain/shared/PaymentMethod';
import { SupabaseDomTransactionRepository } from './infrastructure/SupabaseDomTransactionRepository';
import { SupabaseDomAccountingRepository } from './infrastructure/SupabaseDomAccountingRepository';
import { SupabaseDomFixedAssetRepository } from './infrastructure/SupabaseDomFixedAssetRepository';
import { SupabaseDomExpenseReceiptRepository } from './infrastructure/SupabaseDomExpenseReceiptRepository';
import { buildAgendaItems, type AgendaItem, type AgendaReminder } from './application/home/HomeDueTasks';
import { supabaseDebtRepository } from '../deudas/infrastructure/supabaseDebtRepository';
import { supabaseCreditorRepository } from '../acreedores/infrastructure/supabaseCreditorRepository';
import { createDefaultPeriodFilter, PeriodFilterState } from './domain/shared/PeriodFilter';
import type { DiarioBookId, DomesticSiteDataset } from './application/site/SiteAnalyticsSelectors';
import { useDomesticAccess } from './presentation/auth/DomesticAuthGate';
import { DomAccountDTO } from './domain/repositories/IAccountingRepository';
import { Money } from './domain/shared/Money';
import { argentinaDate } from './domain/shared/argentinaDate';

export const App: React.FC = () => {
  const { email, personaPadreId, signOut } = useDomesticAccess();
  const [domAccessToken, setDomAccessToken] = useState<string | null>(null);
  useEffect(() => {
    void supabase.auth.getSession().then(({ data }) => setDomAccessToken(data.session?.access_token ?? null));
    const { data: sub } = supabase.auth.onAuthStateChange((_ev, s) => setDomAccessToken(s?.access_token ?? null));
    return () => { sub.subscription.unsubscribe(); };
  }, []);
  useEffect(() => {
    initAgenorErrorReporter({
      product: 'domestic',
      supabaseUrl: (import.meta.env.VITE_SUPABASE_URL as string) || 'https://bjzvdgrtcveydpakgdkt.supabase.co',
      supabaseAnonKey: (import.meta.env.VITE_SUPABASE_ANON_KEY as string) || '',
      getContext: () => ({
        tenantId: personaPadreId ?? 1,
        userId: email ?? null,
        userEmail: email ?? null,
        accessToken: domAccessToken,
      }),
    });
  }, [domAccessToken, email, personaPadreId]);
  const { darkMode, toggleDarkMode } = useDarkMode();
  const [currentTab, setCurrentTab] = useState<string>('resumen');
  const [periodFilter, setPeriodFilter] = useState<PeriodFilterState>(() => createDefaultPeriodFilter());
  const [matrixPeriodFilter, setMatrixPeriodFilter] = useState<PeriodFilterState>(() =>
    createDefaultPeriodFilter(undefined, 'todos')
  );
  const [mobileMenuOpen, setMobileMenuOpen] = useState<boolean>(false);
  const [drilldownReq, setDrilldownReq] = useState<SourceDrilldownRequest | null>(null);
  const [diarioPresetFilter, setDiarioPresetFilter] = useState<{
    book: DiarioBookId;
    category?: string;
    search?: string;
    onlyTax?: boolean;
  } | null>(null);

  const handleTabChange = (tab: string) => {
    let nextTab = tab;
    if (tab === 'resumen' || tab === 'dashboard' || tab === 'home') {
      nextTab = 'resumen';
    } else if (tab === 'transacciones' || tab === 'billetera') {
      nextTab = 'diario/egresos';
    } else if (tab === 'planificador' || tab === 'tarjetas' || tab === 'atrasos' || tab === 'vencimientos') {
      nextTab = 'planificador';
    } else if (tab === 'presupuesto-ingresos' || tab === 'fuentes_ingresos') {
      nextTab = 'presupuesto-ingresos';
    } else if (tab === 'presupuesto-egresos' || tab === 'egresos' || tab === 'presupuesto-editor') {
      nextTab = 'presupuesto-egresos';
    } else if (
      tab === 'bienes-deudas' ||
      tab === 'patrimonio' ||
      tab === 'bienes_uso' ||
      tab === 'bienes_cambio' ||
      tab === 'productos_consumo'
    ) {
      nextTab = 'bienes';
    } else if (tab === 'acreedores') {
      nextTab = 'deudas';
    } else if (tab === 'parametros' || tab === 'config') {
      nextTab = 'configuracion';
    }
    if (diarioPresetFilter && nextTab !== `diario/${diarioPresetFilter.book}`) {
      setDiarioPresetFilter(null);
    }
    setCurrentTab(nextTab);
    window.scrollTo(0, 0);
  };

  const handleOpenInFullDiario = (req: SourceDrilldownRequest) => {
    setDrilldownReq(null);
    if (req.month) {
      setPeriodFilter((prev) => ({ ...prev, mode: 'mes', mesFiltro: req.month! }));
    } else {
      setPeriodFilter(createDefaultPeriodFilter());
    }
    setDiarioPresetFilter(
      req.category || req.search || req.onlyTax
        ? {
            book: req.book,
            category: req.category,
            search: req.search,
            onlyTax: req.onlyTax,
          }
        : null
    );
    setCurrentTab(`diario/${req.book}`);
    window.scrollTo(0, 0);
  };
  const voice = useDomesticVoice({
    section: currentTab, personaPadreId,
    sections: NAVIGATION_ITEMS.map(({ id, label }) => ({ id, label })),
    onNavigate: tab => { setMobileMenuOpen(false); handleTabChange(tab); }
  });
  const [isAdjustmentModalOpen, setIsAdjustmentModalOpen] = useState<boolean>(false);
  const [isTransactionModalOpen, setIsTransactionModalOpen] = useState<boolean>(false);
  const [isTransferModalOpen, setIsTransferModalOpen] = useState<boolean>(false);
  const [isUsdModalOpen, setIsUsdModalOpen] = useState<boolean>(false);
  const queryClient = useQueryClient();
  const receiptInput = useRef<HTMLInputElement>(null);
  const [receiptFile, setReceiptFile] = useState<File | null>(null);
  const [receiptDraft, setReceiptDraft] = useState<ReceiptDraft | null>(null);
  const receiptFields = useMemo(() => receiptDraft ? receiptTransactionFields(receiptDraft) : undefined, [receiptDraft]);
  const openReceiptCamera = () => receiptInput.current?.click();
  const [dbAccounts, setDbAccounts] = useState<DomAccountDTO[]>([]);
  const paymentMethods = useMemo<CustomPaymentMethod[]>(() => dbAccounts
    .filter(account =>
      account.code.startsWith('1.1.01.') ||
      ['1.1.02.01', '1.1.02.02', '2.1.01.04'].includes(account.code)
    )
    .map(account => ({
      id: account.code,
      name: account.name,
      type: account.code === '2.1.01.04' ? 'card' as const
        : account.code.startsWith('1.1.01.') ? 'cash' as const : 'bank' as const,
      active: !account.isArchived,
      accountId: account.id,
      accountCode: account.code,
      accountName: account.name
    })), [dbAccounts]);
  const [accountsLoading, setAccountsLoading] = useState(true);
  const [accountsError, setAccountsError] = useState<string | null>(null);

  const INITIAL_TRANSACTIONS: TransactionItem[] = [];

  const [transactions, setTransactions] = useState<TransactionItem[]>(INITIAL_TRANSACTIONS);
  const [editingTransaction, setEditingTransaction] = useState<TransactionItem | null>(null);
  const [transactionModalMode, setTransactionModalMode] = useState<'nuevo' | 'editar' | 'ver'>('nuevo');
  const [transactionError, setTransactionError] = useState<string | null>(null);

  const [adjustments, setAdjustments] = useState<Record<string, number>>({});

  const transactionRepo = useMemo(() => new SupabaseDomTransactionRepository(), []);
  const monthlyCashRepo = useMemo(() => new SupabaseDomMonthlyCashRepository(), []);
  const accountingRepo = useMemo(() => new SupabaseDomAccountingRepository(), []);
  const expenseRepo = useMemo(() => new SupabaseDomExpenseRepository(), []);
  const fixedAssetRepo = useMemo(() => new SupabaseDomFixedAssetRepository(), []);
  const receiptRepo = useMemo(() => new SupabaseDomExpenseReceiptRepository(), []);
  const debtRepo = useMemo(() => supabaseDebtRepository(personaPadreId), [personaPadreId]);
  const creditorRepo = useMemo(() => supabaseCreditorRepository(personaPadreId), [personaPadreId]);

  const venturesQuery = useDomesticVentures(personaPadreId);
  const dbVentures = useMemo(() => venturesQuery.isSuccess ? venturesQuery.data : [], [venturesQuery.isSuccess, venturesQuery.data]);
  const budgetExpenses = useQuery({
    queryKey: ['domestic', 'budget-expenses', personaPadreId],
    queryFn: () => expenseRepo.getExpenses(personaPadreId),
  });
  const dbExpenses = useMemo<DomExpenseDTO[]>(() => budgetExpenses.data ?? [], [budgetExpenses.data]);

  const journalQuery = useQuery({
    queryKey: ['domestic', 'journal-entries', personaPadreId, adjustments._refresh || 0],
    queryFn: () => accountingRepo.getJournalEntries(personaPadreId),
  });
  const debtsQuery = useQuery({
    queryKey: ['domestic', 'debts', personaPadreId],
    queryFn: () => debtRepo.list(),
  });
  const creditorsQuery = useQuery({
    queryKey: ['domestic', 'creditors', personaPadreId],
    queryFn: () => creditorRepo.list(),
  });
  const fixedAssetsQuery = useQuery({
    queryKey: ['domestic', 'fixed-assets', personaPadreId],
    queryFn: () => fixedAssetRepo.getFixedAssets(personaPadreId),
  });
  const cardsQuery = useQuery({
    queryKey: ['domestic', 'cards', personaPadreId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('dom_cards')
        .select('id, name, closing_day, due_day, credit_limit, status')
        .eq('persona_padre_id', personaPadreId)
        .order('name', { ascending: true });
      if (error) return [];
      return (data || []).map((c: any) => ({
        id: String(c.id),
        name: String(c.name),
        closingDay: Number(c.closing_day || 27),
        dueDay: Number(c.due_day || 10),
        creditLimit: Number(c.credit_limit || 0),
        status: String(c.status || 'active'),
      }));
    },
  });
  const cashSnapshotQuery = useQuery({
    queryKey: ['domestic', 'cash-snapshot', personaPadreId],
    queryFn: () => monthlyCashRepo.getSnapshot(personaPadreId),
  });
  const usdRateQuery = useQuery({
    queryKey: ['domestic', 'usd-rate', personaPadreId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('dom_parameters')
        .select('param_value')
        .eq('persona_padre_id', personaPadreId)
        .eq('param_key', 'usd_exchange_rate')
        .maybeSingle();
      if (error || !data?.param_value) return 1550;
      const raw = typeof data.param_value === 'number'
        ? data.param_value
        : Number((data.param_value as { rate?: number })?.rate ?? 1550);
      return Number.isFinite(raw) && raw > 0 ? raw : 1550;
    },
  });
  const usdExchangeRate = usdRateQuery.data ?? 1550;

  const ipcRateQuery = useQuery({
    queryKey: ['domestic', 'ipc-rate', personaPadreId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('dom_parameters')
        .select('param_value')
        .eq('persona_padre_id', personaPadreId)
        .eq('param_key', 'ipc_monthly_rate')
        .maybeSingle();
      if (error || !data?.param_value) return 0;
      const raw = typeof data.param_value === 'number'
        ? data.param_value
        : Number((data.param_value as { rate?: number })?.rate ?? 0);
      return Number.isFinite(raw) && raw >= 0 && raw <= 50 ? raw : 0;
    },
  });
  const ipcMonthlyRate = ipcRateQuery.data ?? 0;
  const ipcBaseYm = argentinaDate().slice(0, 7);

  const cardAvailableOverrideQuery = useQuery({
    queryKey: ['domestic', 'card-available-override', personaPadreId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('dom_parameters')
        .select('param_value')
        .eq('persona_padre_id', personaPadreId)
        .eq('param_key', 'card_available_override')
        .maybeSingle();
      if (error || !data?.param_value) return null;
      const raw = typeof data.param_value === 'number'
        ? data.param_value
        : Number((data.param_value as { amount?: number })?.amount ?? 0);
      return Number.isFinite(raw) && raw > 0 ? raw : null;
    },
  });
  const cardAvailableOverride = cardAvailableOverrideQuery.data ?? null;

  const receiptsQuery = useQuery({
    queryKey: ['domestic', 'expense-receipts', personaPadreId],
    queryFn: () => receiptRepo.list(personaPadreId).then((res) => res.items),
  });

  const agendaRemindersQuery = useQuery({
    queryKey: ['domestic', 'agenda-reminders', personaPadreId],
    queryFn: async (): Promise<AgendaReminder[]> => {
      const { data, error } = await supabase
        .from('dom_parameters')
        .select('param_value')
        .eq('persona_padre_id', personaPadreId)
        .eq('param_key', 'agenda_reminders')
        .maybeSingle();
      if (error || !data?.param_value) return [];
      const raw = (data.param_value as { items?: AgendaReminder[] })?.items;
      return Array.isArray(raw) ? raw : [];
    },
  });

  const agendaCompletedQuery = useQuery({
    queryKey: ['domestic', 'agenda-completed', personaPadreId],
    queryFn: async (): Promise<string[]> => {
      const { data, error } = await supabase
        .from('dom_parameters')
        .select('param_value')
        .eq('persona_padre_id', personaPadreId)
        .eq('param_key', 'agenda_completed_ids')
        .maybeSingle();
      if (!error && data?.param_value) {
        const raw = (data.param_value as { ids?: string[] })?.ids;
        if (Array.isArray(raw)) return raw;
      }
      try {
        const legacy = JSON.parse(localStorage.getItem(`dom_due_tasks_completed_${personaPadreId}`) || '[]');
        return Array.isArray(legacy) ? legacy.filter((id): id is string => typeof id === 'string') : [];
      } catch {
        return [];
      }
    },
  });

  const siteDataset = useMemo<DomesticSiteDataset>(() => ({
    accounts: dbAccounts,
    transactions,
    journalEntries: journalQuery.data ?? [],
    ventures: dbVentures,
    expenses: dbExpenses,
    debts: debtsQuery.data ?? [],
    creditors: creditorsQuery.data ?? [],
    fixedAssets: fixedAssetsQuery.data ?? [],
    cards: cardsQuery.data ?? [],
    cashSnapshot: cashSnapshotQuery.data ?? null,
    periodFilter,
    usdExchangeRate,
    ipcMonthlyRate,
    ipcBaseYm,
    cardAvailableOverride,
  }), [
    dbAccounts,
    transactions,
    journalQuery.data,
    dbVentures,
    dbExpenses,
    debtsQuery.data,
    creditorsQuery.data,
    fixedAssetsQuery.data,
    cardsQuery.data,
    cashSnapshotQuery.data,
    periodFilter,
    usdExchangeRate,
    ipcMonthlyRate,
    ipcBaseYm,
    cardAvailableOverride,
  ]);

  const agendaCompletedSet = useMemo(
    () => new Set(agendaCompletedQuery.data ?? []),
    [agendaCompletedQuery.data]
  );

  const agendaItems = useMemo(
    () =>
      buildAgendaItems({
        today: argentinaDate(),
        horizonDays: 90,
        expenses: dbExpenses,
        receipts: receiptsQuery.data ?? [],
        bills: cashSnapshotQuery.data?.bills ?? [],
        debts: debtsQuery.data ?? [],
        transactions,
        cards: cardsQuery.data ?? [],
        cardPlans: cashSnapshotQuery.data?.plans ?? [],
        ipcMonthlyRate,
        customReminders: agendaRemindersQuery.data ?? [],
        completedIds: agendaCompletedSet,
      }),
    [
      dbExpenses,
      receiptsQuery.data,
      cashSnapshotQuery.data,
      debtsQuery.data,
      transactions,
      cardsQuery.data,
      ipcMonthlyRate,
      agendaRemindersQuery.data,
      agendaCompletedSet,
    ]
  );

  const refreshAccounts = useCallback(() => {
    setAccountsLoading(true);
    accountingRepo.getAccounts(personaPadreId, true)
      .then(accs => {
        setDbAccounts(accs);
        setAccountsError(null);
      })
      .catch(err => {
        console.error('Error al cargar cuentas contables:', err);
        setAccountsError('No se pudo cargar el plan de cuentas. Los saldos no están disponibles.');
      })
      .finally(() => setAccountsLoading(false));
  }, [accountingRepo, personaPadreId]);

  const reloadTransactions = useCallback(() => {
    transactionRepo.getTransactionsByTenant(personaPadreId)
      .then(data => {
          const mapped: TransactionItem[] = data.map(item => ({
            id: item.id || '',
            description: item.description,
            amount: item.amount.toAmount(),
            direction: item.direction,
            paymentMethod: item.paymentMethod,
            occurredOn: item.occurredOn,
            opNumber: item.opNumber,
            counterparty: item.counterparty,
            operationType: item.operationType,
            paymentCondition: item.paymentCondition,
            settlesTransactionId: item.settlesTransactionId,
            classificationAccountId: item.classificationAccountId,
            revision: item.revision,
            journalEntryId: item.journalEntryId,
            purchaseItems: item.purchaseItems,
            billDueDate: item.billDueDate,
            billScheduleRevision: item.billScheduleRevision
          }));
          setTransactions(mapped);
          setTransactionError(null);
      })
      .catch(err => {
        console.error('Error cargando dom_transactions desde Supabase:', err);
        setTransactionError('No se pudieron cargar las operaciones.');
      });
  }, [transactionRepo, personaPadreId]);

  const invalidateAllDomesticQueries = useCallback(() => {
    refreshAccounts();
    reloadTransactions();
    setAdjustments(prev => ({ ...prev, _refresh: (prev._refresh || 0) + 1 }));
    void queryClient.invalidateQueries({ queryKey: ['domestic'] });
  }, [refreshAccounts, reloadTransactions, queryClient]);

  useEffect(() => {
    refreshAccounts();
  }, [accountingRepo, personaPadreId]);

  // CARGAR TRANSACCIONES DESDE SUPABASE AL INICIAR
  useEffect(() => {
    reloadTransactions();
  }, [transactionRepo, personaPadreId]);

  const [modalInitialData, setModalInitialData] = useState<Partial<TransactionSubmitData> | undefined>(undefined);
  const [pendingAgendaItemId, setPendingAgendaItemId] = useState<string | null>(null);

  const handleRegisterAgendaPayment = (item: AgendaItem) => {
    if (item.kind === 'ipc') {
      handleTabChange('configuracion');
      return;
    }
    if (!item.paymentPreset || item.completed) {
      void toggleAgendaItemComplete(item.id);
      return;
    }
    setPendingAgendaItemId(item.id);
    setReceiptDraft(null);
    setEditingTransaction(null);
    setModalInitialData({
      ...item.paymentPreset,
      occurredOn: item.dueDate <= argentinaDate() ? item.dueDate : argentinaDate(),
    });
    setTransactionModalMode('nuevo');
    setIsTransactionModalOpen(true);
  };

  const handleOpenNewTransactionModal = (forcedDirection?: 'income' | 'expense' | React.MouseEvent) => {
    const direction = (forcedDirection === 'income' || forcedDirection === 'expense') ? forcedDirection : undefined;
    setReceiptDraft(null);
    setEditingTransaction(null);
    setModalInitialData(direction ? {
      direction,
      operationType: direction === 'expense' ? 'compra' : 'venta',
      paymentCondition: 'contado'
    } : undefined);
    setTransactionModalMode('nuevo');
    setIsTransactionModalOpen(true);
  };

  const handleOpenViewTransactionModal = (tx: TransactionItem) => {
    setReceiptDraft(null);
    setEditingTransaction(tx);
    setTransactionModalMode('ver');
    setIsTransactionModalOpen(true);
  };

  const handleOpenEditTransactionModal = (tx: TransactionItem) => {
    setReceiptDraft(null);
    setEditingTransaction(tx);
    setTransactionModalMode('editar');
    setIsTransactionModalOpen(true);
  };

  const handleDeleteTransaction = async (id: string) => {
    const transaction = transactions.find(item => item.id === id);
    if (!transaction || !await confirmDomesticAction(`¿Anular ${transaction.description}? Se conservará el asiento original y se registrará su reversión.`)) return;
    setTransactionError(null);
    try {
      await transactionRepo.voidTransaction(id, personaPadreId, transaction.revision || 0);
      setTransactions(prev => prev.filter(item => item.id !== id));
      invalidateAllDomesticQueries();
    } catch (err) {
      setTransactionError(err instanceof Error ? err.message : 'No se pudo anular la operación.');
    }
  };

  const handleCreateOrUpdateTransaction = async (data: TransactionSubmitData): Promise<void> => {
    if (!Number.isFinite(data.amount) || data.amount <= 0 ||
        Math.abs(data.amount * 100 - Math.round(data.amount * 100)) > 0.000001) {
      throw new Error('El importe debe ser positivo y tener hasta dos decimales.');
    }
    if (data.operationType === 'canje') {
      throw new Error('El canje requiere una registración específica.');
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(data.occurredOn)) {
      throw new Error('Seleccioná una fecha válida.');
    }
    if (data.occurredOn > argentinaDate()) {
      throw new Error('No se puede registrar una operación futura como realizada.');
    }
    if (!data.description.trim() || !data.counterparty.trim() || !data.opNumber.trim()) {
      throw new Error('Completá concepto, contraparte y número de operación.');
    }

    const condition = data.paymentCondition;
    const opType = data.operationType;
    const isIncome = ['venta', 'honorarios', 'alquiler_ganado', 'cobro'].includes(opType);
    if ((isIncome ? 'income' : 'expense') !== data.direction) {
      throw new Error('El tipo de operación y su dirección no coinciden.');
    }
    if ((opType === 'cobro' || opType === 'pago' || opType === 'pago_tarjeta') && condition !== 'contado') {
      throw new Error('Cobros y pagos requieren una cuenta de tesorería.');
    }

    const method = condition === 'contado'
      ? paymentMethods.find(item => item.id === data.paymentMethod && item.active)
      : undefined;
    if (condition === 'contado' && !method) {
      throw new Error('Seleccioná un medio de pago activo.');
    }
    const methodKind: 'cash' | 'bank' | 'card' = method?.type || 'cash';
    if (methodKind === 'card' && !['compra', 'alquiler_perdido'].includes(opType)) {
      throw new Error('Este tipo de operación no admite tarjeta de crédito.');
    }

    const accounts = await accountingRepo.getAccounts(personaPadreId);
    const account = (code: string): DomAccountDTO => {
      const found = accounts.find(item => item.code === code && !item.isArchived);
      if (!found) throw new Error('Falta una cuenta activa del plan contable: ' + code);
      return found;
    };
    const requiresClassification = !['cobro', 'pago', 'pago_tarjeta'].includes(opType);
    const classification = requiresClassification
      ? accounts.find(item => item.id === data.classificationAccountId && !item.isArchived)
      : undefined;
    const isCapitalizableAsset = opType === 'compra' && classification?.kind === 'asset' &&
      (classification.code.startsWith('1.2.01.') || classification.code.startsWith('1.1.05.'));
    if (requiresClassification && (!classification ||
        (classification.kind !== data.direction && !isCapitalizableAsset) ||
        classification.nature !== (data.direction === 'income' ? 'credit' : 'debit'))) {
      throw new Error('Seleccioná una cuenta válida de resultado o un bien capitalizable para esta operación.');
    }
    const financialAccount = condition === 'contado' && methodKind !== 'card'
      ? accounts.find(item => !item.isArchived && (
          (method?.accountId && item.id === method.accountId) ||
          (method?.accountCode && item.code === method.accountCode)
        ))
      : null;
    if (condition === 'contado' && methodKind !== 'card' && !financialAccount) {
      throw new Error('El medio de pago no tiene una cuenta contable activa vinculada.');
    }
    if (financialAccount && (
        !['asset', 'cash', 'bank', 'wallet'].includes(financialAccount.kind) ||
        (methodKind === 'cash' && !financialAccount.code.startsWith('1.1.01.')) ||
        (methodKind === 'bank' && !['1.1.02.01', '1.1.02.02'].includes(financialAccount.code))
      )) {
      throw new Error('El medio de pago no está vinculado a una cuenta de tesorería.');
    }

    const financial = () => {
      if (!financialAccount) throw new Error('Seleccioná una cuenta de tesorería.');
      return financialAccount;
    };

    let debitAccount: DomAccountDTO;
    let creditAccount: DomAccountDTO;
    if (opType === 'venta' || opType === 'honorarios') {
      debitAccount = condition === 'cta_cte' ? account('1.1.03.01') : financial();
      creditAccount = classification!;
    } else if (opType === 'alquiler_ganado') {
      debitAccount = condition === 'cta_cte' ? account('1.1.03.01') : financial();
      creditAccount = classification!;
    } else if (opType === 'compra' || opType === 'alquiler_perdido') {
      debitAccount = classification!;
      creditAccount = condition === 'cta_cte' ? account('2.1.01.01')
        : methodKind === 'card' ? account('2.1.01.04') : financial();
    } else if (opType === 'cobro') {
      debitAccount = financial();
      creditAccount = account('1.1.03.01');
    } else if (opType === 'pago') {
      debitAccount = account('2.1.01.01');
      creditAccount = financial();
    } else if (opType === 'pago_tarjeta') {
      debitAccount = account('2.1.01.04');
      creditAccount = financial();
    } else {
      throw new Error('Tipo de operación no admitido.');
    }

    const amount = Money.fromAmount(data.amount);
    const operationId = editingTransaction?.id || data.requestId;
    const expectedRevision = editingTransaction?.revision || 0;
    const opNumber = data.opNumber.trim();
    const counterparty = data.counterparty.trim();
    const saved = await transactionRepo.saveTransaction({
      id: operationId,
      personaPadreId,
      direction: data.direction,
      amount,
      description: data.description.trim(),
      occurredOn: data.occurredOn,
      paymentMethod: condition === 'cta_cte' ? 'cta_cte' : data.paymentMethod,
      status: 'confirmed',
      opNumber,
      counterparty,
      operationType: opType,
      paymentCondition: condition,
      settlesTransactionId: data.settlesTransactionId || null,
      classificationAccountId: classification?.id || null,
      purchaseItems: data.purchaseItems,
      billDueDate: data.billDueDate,
      billScheduleRevision: data.billScheduleRevision
    }, [
      { accountId: debitAccount.id, debit: amount.toAmount(), credit: 0, memo: data.description },
      { accountId: creditAccount.id, debit: 0, credit: amount.toAmount(), memo: data.description }
    ], methodKind, financialAccount?.id || null, expectedRevision);

    const item: TransactionItem = {
      id: saved.id || operationId,
      description: saved.description,
      amount: saved.amount.toAmount(),
      direction: saved.direction,
      paymentMethod: saved.paymentMethod,
      occurredOn: saved.occurredOn,
      opNumber: saved.opNumber,
      counterparty: saved.counterparty,
      operationType: saved.operationType,
      paymentCondition: saved.paymentCondition,
      settlesTransactionId: saved.settlesTransactionId,
      classificationAccountId: saved.classificationAccountId,
      revision: saved.revision,
      journalEntryId: saved.journalEntryId,
      purchaseItems: saved.purchaseItems,
      billDueDate: saved.billDueDate,
      billScheduleRevision: saved.billScheduleRevision
    };
    setTransactions(previous => editingTransaction
      ? previous.map(tx => tx.id === item.id ? item : tx)
      : [item, ...previous]);

    if (!editingTransaction && methodKind === 'card' && data.installments && data.installments > 1) {
      try {
        let cardId = data.cardId || cashSnapshotQuery.data?.cards.find(c => c.active !== false)?.id;
        if (!cardId) {
          cardId = crypto.randomUUID();
          await monthlyCashRepo.saveCard(personaPadreId, {
            id: cardId,
            name: 'Tarjeta Principal',
            closingDay: 25,
            dueDay: 10,
            active: true,
          });
        }
        const purchaseId = crypto.randomUUID();
        const { error: purchaseErr } = await supabase.from('dom_card_purchases').insert({
          id: purchaseId,
          persona_padre_id: personaPadreId,
          card_id: cardId,
          purchase_date: data.occurredOn,
          description: data.description.trim(),
          total_amount: data.amount,
          installments_count: data.installments,
        });
        if (!purchaseErr) {
          const [yStr, mStr] = data.occurredOn.split('-');
          const startYear = Number(yStr);
          const startMonth = Number(mStr);
          const perInstallment = Math.round((data.amount / data.installments) * 100) / 100;
          const rows = Array.from({ length: data.installments }, (_, idx) => {
            const d = new Date(Date.UTC(startYear, startMonth - 1 + idx, 15));
            const ym = d.toISOString().slice(0, 7);
            const isLast = idx === data.installments! - 1;
            const instAmount = isLast
              ? Math.round((data.amount - perInstallment * (data.installments! - 1)) * 100) / 100
              : perInstallment;
            return {
              id: crypto.randomUUID(),
              persona_padre_id: personaPadreId,
              purchase_id: purchaseId,
              installment_number: idx + 1,
              amount: instAmount,
              statement_period: ym,
              status: 'pending',
            };
          });
          await supabase.from('dom_card_installments').insert(rows);
        }
      } catch (instErr) {
        console.warn('Movimiento guardado, pero no se pudo generar el plan de cuotas:', instErr);
      }
    }

    invalidateAllDomesticQueries();
    if (pendingAgendaItemId) {
      const doneId = pendingAgendaItemId;
      setPendingAgendaItemId(null);
      if (!agendaCompletedSet.has(doneId)) {
        void toggleAgendaItemComplete(doneId);
      }
    }
    setEditingTransaction(null);
    setTransactionModalMode('nuevo');
  };

  const saveUsdExchangeRate = async (rate: number) => {
    if (!Number.isFinite(rate) || rate <= 0) throw new Error('Cotización inválida.');
    const { data: existing } = await supabase
      .from('dom_parameters')
      .select('id')
      .eq('persona_padre_id', personaPadreId)
      .eq('param_key', 'usd_exchange_rate')
      .maybeSingle();
    if (existing?.id) {
      const { error } = await supabase
        .from('dom_parameters')
        .update({ param_value: { rate }, updated_at: new Date().toISOString() })
        .eq('id', existing.id);
      if (error) throw new Error(error.message);
    } else {
      const { error } = await supabase
        .from('dom_parameters')
        .insert({
          persona_padre_id: personaPadreId,
          param_key: 'usd_exchange_rate',
          param_value: { rate },
          description: 'Cotización USD/ARS de referencia',
        });
      if (error) throw new Error(error.message);
    }
    void queryClient.invalidateQueries({ queryKey: ['domestic', 'usd-rate', personaPadreId] });
  };

  const saveIpcMonthlyRate = async (rate: number) => {
    if (!Number.isFinite(rate) || rate < 0 || rate > 50) throw new Error('Porcentaje de IPC inválido (0 a 50).');
    const { data: existing } = await supabase
      .from('dom_parameters')
      .select('id')
      .eq('persona_padre_id', personaPadreId)
      .eq('param_key', 'ipc_monthly_rate')
      .maybeSingle();
    if (existing?.id) {
      const { error } = await supabase
        .from('dom_parameters')
        .update({ param_value: { rate }, updated_at: new Date().toISOString() })
        .eq('id', existing.id);
      if (error) throw new Error(error.message);
    } else {
      const { error } = await supabase
        .from('dom_parameters')
        .insert({
          persona_padre_id: personaPadreId,
          param_key: 'ipc_monthly_rate',
          param_value: { rate },
          description: 'IPC mensual proyectado (%) para ingresos',
        });
      if (error) throw new Error(error.message);
    }
    void queryClient.invalidateQueries({ queryKey: ['domestic', 'ipc-rate', personaPadreId] });
  };

  const saveCardAvailableOverride = async (amount: number | null) => {
    const clean = amount !== null && Number.isFinite(amount) && amount > 0 ? amount : 0;
    const { data: existing } = await supabase
      .from('dom_parameters')
      .select('id')
      .eq('persona_padre_id', personaPadreId)
      .eq('param_key', 'card_available_override')
      .maybeSingle();
    if (existing?.id) {
      const { error } = await supabase
        .from('dom_parameters')
        .update({ param_value: { amount: clean }, updated_at: new Date().toISOString() })
        .eq('id', existing.id);
      if (error) throw new Error(error.message);
    } else {
      const { error } = await supabase
        .from('dom_parameters')
        .insert({
          persona_padre_id: personaPadreId,
          param_key: 'card_available_override',
          param_value: { amount: clean },
          description: 'Disponible real informado por Tarjeta Naranja X (ARS, override visual sin afectar contabilidad)',
        });
      if (error) throw new Error(error.message);
    }
    void queryClient.invalidateQueries({ queryKey: ['domestic', 'card-available-override', personaPadreId] });
  };

  const toggleAgendaItemComplete = async (id: string) => {
    const next = new Set(agendaCompletedSet);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    const ids = [...next];
    try {
      localStorage.setItem(`dom_due_tasks_completed_${personaPadreId}`, JSON.stringify(ids));
    } catch {
      // Ignore storage quota issues
    }
    const { error } = await supabase
      .from('dom_parameters')
      .upsert(
        {
          persona_padre_id: personaPadreId,
          param_key: 'agenda_completed_ids',
          param_value: { ids },
          description: 'Ítems completados de Agenda y Recordatorios',
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'persona_padre_id,param_key' }
      );
    if (error) throw new Error(error.message);
    void queryClient.invalidateQueries({ queryKey: ['domestic', 'agenda-completed', personaPadreId] });
  };

  const addAgendaReminder = async (reminder: Omit<AgendaReminder, 'id' | 'createdAt'>) => {
    const current = agendaRemindersQuery.data ?? [];
    const nextItem: AgendaReminder = {
      ...reminder,
      id: `rem:${crypto.randomUUID()}`,
      createdAt: new Date().toISOString(),
    };
    const { error } = await supabase
      .from('dom_parameters')
      .upsert(
        {
          persona_padre_id: personaPadreId,
          param_key: 'agenda_reminders',
          param_value: { items: [...current, nextItem] },
          description: 'Recordatorios personales de Agenda',
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'persona_padre_id,param_key' }
      );
    if (error) throw new Error(error.message);
    void queryClient.invalidateQueries({ queryKey: ['domestic', 'agenda-reminders', personaPadreId] });
  };

  const deleteAgendaReminder = async (id: string) => {
    const current = agendaRemindersQuery.data ?? [];
    const nextItems = current.filter((r) => r.id !== id);
    const { error } = await supabase
      .from('dom_parameters')
      .upsert(
        {
          persona_padre_id: personaPadreId,
          param_key: 'agenda_reminders',
          param_value: { items: nextItems },
          description: 'Recordatorios personales de Agenda',
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'persona_padre_id,param_key' }
      );
    if (error) throw new Error(error.message);
    void queryClient.invalidateQueries({ queryKey: ['domestic', 'agenda-reminders', personaPadreId] });
  };

  const handleQuickTransfer = async (data: QuickTransferData) => {
    const accs = await accountingRepo.getAccounts(personaPadreId);
    const fromAcc = accs.find(a => a.id === data.fromAccountId && !a.isArchived);
    const toAcc = accs.find(a => a.id === data.toAccountId && !a.isArchived);
    if (!fromAcc || !toAcc || fromAcc.id === toAcc.id) {
      throw new Error('Elegí dos cuentas activas distintas.');
    }
    if (fromAcc.currentBalance < data.amount) {
      throw new Error(`Saldo insuficiente en ${fromAcc.name}.`);
    }
    const label = data.note || `Transferencia ${fromAcc.name} -> ${toAcc.name}`;
    await accountingRepo.recordJournalEntry({
      personaPadreId,
      entryDate: data.occurredOn,
      description: `[Transferencia] ${label}`,
      referenceId: `TRF-${crypto.randomUUID()}`,
      lines: [
        { personaPadreId, accountId: toAcc.id, debit: data.amount, credit: 0, memo: label },
        { personaPadreId, accountId: fromAcc.id, debit: 0, credit: data.amount, memo: label },
      ],
    });
    invalidateAllDomesticQueries();
  };

  const handleQuickUsd = async (data: QuickUsdData) => {
    const accs = await accountingRepo.getAccounts(personaPadreId);
    const arsAcc = accs.find(a => a.id === data.arsAccountId && !a.isArchived);
    const usdAcc = accs.find(a => a.code === '1.1.02.03' && !a.isArchived);
    if (!arsAcc || !usdAcc) {
      throw new Error('Falta la cuenta de Moneda Extranjera (1.1.02.03) o la cuenta en pesos.');
    }
    const arsTotal = Math.round(data.usdAmount * data.exchangeRate * 100) / 100;
    if (arsTotal <= 0) throw new Error('El importe total debe ser positivo.');
    if (data.action === 'buy' && arsAcc.currentBalance < arsTotal) {
      throw new Error(`Saldo insuficiente en ${arsAcc.name}.`);
    }
    if (data.action === 'sell' && usdAcc.currentBalance < arsTotal) {
      throw new Error('Saldo insuficiente en Dólares (USD).');
    }
    const desc = `${data.action === 'buy' ? '[Compra USD]' : '[Venta USD]'} USD ${data.usdAmount.toFixed(2)} @ $ ${data.exchangeRate.toFixed(2)}`;
    const debitId = data.action === 'buy' ? usdAcc.id : arsAcc.id;
    const creditId = data.action === 'buy' ? arsAcc.id : usdAcc.id;
    await accountingRepo.recordJournalEntry({
      personaPadreId,
      entryDate: data.occurredOn,
      description: desc,
      referenceId: `USD-${crypto.randomUUID()}`,
      lines: [
        { personaPadreId, accountId: debitId, debit: arsTotal, credit: 0, memo: desc },
        { personaPadreId, accountId: creditId, debit: 0, credit: arsTotal, memo: desc },
      ],
    });
    try {
      await saveUsdExchangeRate(data.exchangeRate);
    } catch {
      // Non-blocking preference save
    }
    invalidateAllDomesticQueries();
  };

  const handleQuickPayCard = (_plan: CardCashPlan, cardName: string, pendingAmount: number) => {
    setReceiptDraft(null);
    setEditingTransaction(null);
    setModalInitialData({
      direction: 'expense',
      operationType: 'pago_tarjeta',
      paymentCondition: 'contado',
      amount: pendingAmount,
      counterparty: cardName,
      description: `Pago resumen ${cardName} ${_plan.month}`,
    });
    setTransactionModalMode('nuevo');
    setIsTransactionModalOpen(true);
  };

  const handleQuickPayExpense = (expense: DomExpenseDTO) => {
    const words = `${expense.category} ${expense.concept}`.toLowerCase().split(/[\s,&/-]+/).filter(w => w.length >= 3);
    const expenseAccounts = dbAccounts.filter(a => !a.isArchived && a.kind === 'expense' && a.nature === 'debit');
    const matched =
      expenseAccounts.find(a => words.some(w => a.name.toLowerCase().includes(w))) ||
      expenseAccounts[0];
    setReceiptDraft(null);
    setEditingTransaction(null);
    setModalInitialData({
      direction: 'expense',
      operationType: 'compra',
      paymentCondition: 'contado',
      amount: expense.baseMonthlyAmount,
      counterparty: expense.supplierName,
      description: expense.concept,
      linkedExpenseId: expense.id,
      classificationAccountId: matched?.id ?? null,
    });
    setTransactionModalMode('nuevo');
    setIsTransactionModalOpen(true);
  };

  const handleApplyAdjustment = async (data: AdjustmentData) => {
    try {
      const dbAccs = await accountingRepo.getAccounts(personaPadreId);

      const accountCodeMap: Record<string, string> = {
        bank_available: '1.1.02.01',
        bank_accounts: '1.1.02.02',
        cash_available: '1.1.01.01',
        receivables: '1.1.03.01',
        payables: '2.1.01.01',
        card_installments: '2.1.01.04'
      };

      const targetCode = accountCodeMap[data.componentKey];
      const targetAcc = dbAccs.find((a: DomAccountDTO) => a.code === targetCode);
      const contraAcc = dbAccs.find((a: DomAccountDTO) => a.id === data.contraAccountId);
      if (!targetAcc || !contraAcc || targetAcc.isArchived || contraAcc.isArchived ||
          targetAcc.id === contraAcc.id) {
        throw new Error('Elegí una cuenta objetivo y una contrapartida activas y diferentes.');
      }
      const current = targetAcc.currentBalance;
      const computedDelta = data.adjustmentType === 'set_balance'
        ? data.amount - current
        : data.adjustmentType === 'increase' ? data.amount : -data.amount;
      if (Math.round((current + computedDelta) * 100) < 0) {
        throw new Error('El ajuste dejaría la cuenta con saldo negativo.');
      }
      if (Math.abs(computedDelta) < 0.01) {
        throw new Error('El importe no modifica el saldo actual.');
      }

      if (Math.abs(computedDelta) >= 0.01) {
        const absDelta = Math.abs(computedDelta);
        const targetIsDebit = (targetAcc.nature === 'debit') === (computedDelta > 0);
        const lines = [
          { personaPadreId, accountId: targetAcc.id, debit: targetIsDebit ? absDelta : 0,
            credit: targetIsDebit ? 0 : absDelta, memo: `Ajuste: ${data.reason}` },
          { personaPadreId, accountId: contraAcc.id, debit: targetIsDebit ? 0 : absDelta,
            credit: targetIsDebit ? absDelta : 0, memo: `Contrapartida: ${data.reason}` }
        ];
        const contraMovement = contraAcc.nature === 'debit'
          ? lines[1].debit - lines[1].credit
          : lines[1].credit - lines[1].debit;
        if (['asset', 'cash', 'bank', 'wallet', 'liability', 'card'].includes(contraAcc.kind) &&
            Math.round((contraAcc.currentBalance + contraMovement) * 100) < 0) {
          throw new Error('La contrapartida quedaría con saldo negativo.');
        }

        const todayStr = argentinaDate();
        const entryRef = `AJU-${crypto.randomUUID()}`;

        await accountingRepo.recordJournalEntry({
          personaPadreId,
          entryDate: todayStr,
          description: `[Ajuste Contable] ${data.componentLabel}: ${data.reason}`,
          referenceId: entryRef,
          lines
        });

        console.log('Asiento de ajuste registrado exitosamente en Supabase dom_journal_entries:', entryRef);
      }
      invalidateAllDomesticQueries();
    } catch (err) {
      console.error('Error al registrar asiento de ajuste en Supabase:', err);
      throw err;
    }
  };

  const verifiedAccountBalance = (code: string) => dbAccounts.find(account => account.code === code)?.currentBalance;
  const cardDebtBalance = verifiedAccountBalance('2.1.01.04');
  const cardDebt = cardDebtBalance == null ? null : Money.fromAmount(cardDebtBalance);

  return (
    <div className="flex min-h-dvh min-w-0 bg-[#F4F6F8] dark:bg-[#101216] text-[#172033] dark:text-[#f3f4f7] transition-colors duration-200">
      <Sidebar
        currentTab={currentTab}
        onTabChange={handleTabChange}
        darkMode={darkMode}
        onToggleDarkMode={toggleDarkMode}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
        userEmail={email}
        onSignOut={() => void signOut()}
        onOpenVoice={voice.open}
        voiceActive={voice.active}
        voiceVisible={voice.visible}
        onNewTransaction={() => handleOpenNewTransactionModal()}
        onOpenReceipt={openReceiptCamera}
      />

      <div className="flex-1 flex flex-col min-w-0">
        <BottomNav
          currentTab={currentTab}
          onTabChange={handleTabChange}
          onNewAdjustment={() => setIsAdjustmentModalOpen(true)}
          onNewTransaction={() => handleOpenNewTransactionModal()}
          onOpenVoice={voice.open}
          voiceActive={voice.active}
          voiceVisible={voice.visible}
          onOpenCamera={openReceiptCamera}
          onOpenMore={() => setMobileMenuOpen(true)}
          moreOpen={mobileMenuOpen}
        />

        <main id="main-content" className="flex-1 min-w-0 w-full px-3 pt-[max(1rem,env(safe-area-inset-top))] pb-[calc(6rem+env(safe-area-inset-bottom))] sm:px-5 sm:pt-5 lg:px-6 lg:pt-6 lg:pb-8 xl:px-8 2xl:px-10">
          {accountsError && (
            <p role="alert" className="mb-4 rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 text-xs text-amber-200">
              {accountsError}
            </p>
          )}
          {transactionError && (
            <p role="alert" className="mb-4 rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-200">
              {transactionError}
            </p>
          )}
          <Suspense fallback={<PanelSkeleton />}>
          {currentTab === 'resumen' && (
            <ResumenView
              dataset={siteDataset}
              periodFilter={periodFilter}
              onApplyPeriod={setPeriodFilter}
              onNavigate={handleTabChange}
              onNewTransaction={() => handleOpenNewTransactionModal()}
              onOpenTransfer={() => setIsTransferModalOpen(true)}
              onOpenUsdExchange={() => setIsUsdModalOpen(true)}
              onRefresh={invalidateAllDomesticQueries}
              onDrilldown={setDrilldownReq}
              agendaItems={agendaItems}
              onToggleAgendaItem={toggleAgendaItemComplete}
              onRegisterAgendaPayment={handleRegisterAgendaPayment}
              isRefreshing={
                journalQuery.isFetching ||
                accountsLoading ||
                debtsQuery.isFetching ||
                fixedAssetsQuery.isFetching ||
                cardsQuery.isFetching ||
                cashSnapshotQuery.isFetching
              }
            />
          )}
          {currentTab === 'agenda' && (
            <AgendaView
              dataset={siteDataset}
              receipts={receiptsQuery.data ?? []}
              customReminders={agendaRemindersQuery.data ?? []}
              completedIds={agendaCompletedSet}
              onToggleComplete={toggleAgendaItemComplete}
              onRegisterPayment={handleRegisterAgendaPayment}
              onAddReminder={addAgendaReminder}
              onDeleteReminder={deleteAgendaReminder}
              onNavigate={handleTabChange}
              onRefresh={invalidateAllDomesticQueries}
              isRefreshing={
                debtsQuery.isFetching ||
                cardsQuery.isFetching ||
                cashSnapshotQuery.isFetching ||
                receiptsQuery.isFetching
              }
            />
          )}
          {currentTab === 'configuracion' && (
            <ConfiguracionView
              paymentMethods={paymentMethods}
              cards={cardsQuery.data ?? []}
              usdExchangeRate={usdExchangeRate}
              ipcMonthlyRate={ipcMonthlyRate}
              cardAvailableOverride={cardAvailableOverride}
              onSaveUsdRate={saveUsdExchangeRate}
              onSaveIpcRate={saveIpcMonthlyRate}
              onSaveCardAvailableOverride={saveCardAvailableOverride}
              onNavigate={handleTabChange}
            />
          )}
          {currentTab === 'flujo' && (
            <FlujoView
              dataset={siteDataset}
              periodFilter={matrixPeriodFilter}
              onApplyPeriod={setMatrixPeriodFilter}
              onOpenCardsPlanner={() => handleTabChange('planificador')}
              onSaveIpcRate={saveIpcMonthlyRate}
              onRefresh={invalidateAllDomesticQueries}
              onDrilldown={setDrilldownReq}
              onOpenInDiario={handleOpenInFullDiario}
              onNavigateTab={handleTabChange}
              isRefreshing={
                journalQuery.isFetching ||
                accountsLoading ||
                debtsQuery.isFetching ||
                cashSnapshotQuery.isFetching
              }
            />
          )}
          {currentTab === 'historico' && (
            <HistoricoView
              dataset={siteDataset}
              periodFilter={matrixPeriodFilter}
              onApplyPeriod={setMatrixPeriodFilter}
              onRefresh={invalidateAllDomesticQueries}
              onDrilldown={setDrilldownReq}
              onOpenInDiario={handleOpenInFullDiario}
              isRefreshing={journalQuery.isFetching || accountsLoading}
            />
          )}
          {currentTab === 'presupuesto' && (
            <PresupuestoView
              dataset={siteDataset}
              periodFilter={matrixPeriodFilter}
              onApplyPeriod={setMatrixPeriodFilter}
              onOpenBudgetEditor={() => handleTabChange('presupuesto-editor')}
              onSaveUsdRate={saveUsdExchangeRate}
              onSaveIpcRate={saveIpcMonthlyRate}
              onRefresh={invalidateAllDomesticQueries}
              onDrilldown={setDrilldownReq}
              onNavigateTab={handleTabChange}
              isRefreshing={
                journalQuery.isFetching ||
                accountsLoading ||
                debtsQuery.isFetching ||
                budgetExpenses.isFetching ||
                venturesQuery.isFetching
              }
            />
          )}
          {currentTab === 'presupuesto-vs-historico' && (
            <PresupuestoVsHistoricoView
              dataset={siteDataset}
              periodFilter={matrixPeriodFilter}
              onApplyPeriod={setMatrixPeriodFilter}
              onRefresh={invalidateAllDomesticQueries}
              onDrilldown={setDrilldownReq}
              onOpenInDiario={handleOpenInFullDiario}
              onNavigateTab={handleTabChange}
              isRefreshing={
                journalQuery.isFetching ||
                accountsLoading ||
                debtsQuery.isFetching ||
                budgetExpenses.isFetching ||
                venturesQuery.isFetching
              }
            />
          )}
          {(currentTab === 'bienes' || currentTab === 'deudas' || currentTab === 'bienes-deudas') && (
            <BienesYDeudasView
              personaPadreId={personaPadreId}
              accounts={dbAccounts}
              fixedAssets={fixedAssetsQuery.data ?? []}
              debts={debtsQuery.data ?? []}
              creditors={creditorsQuery.data ?? []}
              cardDebt={cardDebtBalance ?? 0}
              fixedAssetRepo={fixedAssetRepo}
              debtRepo={debtRepo}
              creditorRepo={creditorRepo}
              accountingRepo={accountingRepo}
              onDataChanged={invalidateAllDomesticQueries}
              sectionMode={currentTab === 'deudas' ? 'deudas' : 'bienes'}
              onDrilldown={setDrilldownReq}
              isRefreshing={debtsQuery.isFetching || fixedAssetsQuery.isFetching || accountsLoading}
            />
          )}
          {currentTab === 'creditos' && (
            <CreditosView
              personaPadreId={personaPadreId}
              cards={cardsQuery.data ?? []}
              cardDebtArs={cardDebtBalance ?? 0}
              cardDebtUsd={
                dbAccounts.find((a) => a.code === '2.1.01.05')?.currentBalance ?? 0
              }
              cardFutureUnaccrued={
                dbAccounts.find((a) => a.code === '2.2.01.03')?.currentBalance ?? 0
              }
              usdExchangeRate={usdExchangeRate}
              onDataChanged={invalidateAllDomesticQueries}
              onDrilldown={setDrilldownReq}
              isRefreshing={cardsQuery.isFetching || accountsLoading}
            />
          )}
          {currentTab.startsWith('diario/') && (
            <DiarioView
              book={currentTab.replace('diario/', '') as DiarioBookId}
              dataset={siteDataset}
              periodFilter={periodFilter}
              onApplyPeriod={setPeriodFilter}
              onNewTransaction={() => handleOpenNewTransactionModal()}
              onOpenAdjustment={() => setIsAdjustmentModalOpen(true)}
              onOpenTransfer={() => setIsTransferModalOpen(true)}
              onOpenUsdExchange={() => setIsUsdModalOpen(true)}
              onViewTransaction={handleOpenViewTransactionModal}
              onEditTransaction={handleOpenEditTransactionModal}
              onDeleteTransaction={handleDeleteTransaction}
              onRefresh={invalidateAllDomesticQueries}
              isRefreshing={journalQuery.isFetching || accountsLoading}
              presetFilter={
                diarioPresetFilter &&
                diarioPresetFilter.book === (currentTab.replace('diario/', '') as DiarioBookId)
                  ? {
                      category: diarioPresetFilter.category,
                      search: diarioPresetFilter.search,
                      onlyTax: diarioPresetFilter.onlyTax,
                    }
                  : null
              }
              onClearPresetFilter={() => setDiarioPresetFilter(null)}
            />
          )}

          {currentTab === 'planificador' && (
            <div className="space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => handleTabChange('flujo')}
                  className="rounded-lg border border-[var(--line)] bg-[var(--panel)] px-3 py-1.5 text-xs font-medium text-[var(--text)] hover:bg-[var(--panel-hover,#20252f)]"
                >
                  ← Volver a Flujo de caja
                </button>
              </div>
              <MonthlyCashPanel
                personaPadreId={personaPadreId}
                repository={monthlyCashRepo}
                cardDebt={accountsLoading || accountsError ? null : cardDebt}
                onTransactions={() => handleTabChange('diario/tarjetas')}
                onQuickPayCard={handleQuickPayCard}
                onSnapshotChange={invalidateAllDomesticQueries}
                onDrilldown={setDrilldownReq}
              />
              <OverduesPanel transactions={transactions} />
            </div>
          )}

          {currentTab === 'presupuesto-egresos' && (
            <ExpensesPanel
              onExpensesChange={invalidateAllDomesticQueries}
              onQuickPayExpense={handleQuickPayExpense}
              onBack={() => handleTabChange('presupuesto')}
            />
          )}

          {currentTab === 'presupuesto-ingresos' && (
            <VenturesPanel
              key={personaPadreId}
              transactions={transactions}
              ipcMonthlyRate={ipcMonthlyRate}
              onSaveIpcRate={saveIpcMonthlyRate}
              onVenturesChange={invalidateAllDomesticQueries}
              onBack={() => handleTabChange('presupuesto')}
            />
          )}
          </Suspense>
        </main>
      </div>

      <Suspense fallback={null}>
        <DomesticVoicePanel voice={voice} onOpenReceipt={openReceiptCamera} />
        {receiptFile && <ReceiptCaptureModal file={receiptFile} onClose={() => setReceiptFile(null)} onRetake={openReceiptCamera}
          onDraft={draft => {
            setReceiptDraft(draft); setReceiptFile(null); setEditingTransaction(null);
            setTransactionModalMode('nuevo'); setIsTransactionModalOpen(true); handleTabChange('diario/egresos');
          }} />}
        {isTransactionModalOpen && (
          <TransactionModal
            isOpen={isTransactionModalOpen}
            mode={transactionModalMode}
            onClose={() => { setIsTransactionModalOpen(false); setReceiptDraft(null); setModalInitialData(undefined); }}
            onSubmit={handleCreateOrUpdateTransaction}
            paymentMethods={paymentMethods}
            accounts={dbAccounts}
            transactions={transactions}
            cards={cashSnapshotQuery.data?.cards ?? []}
            initialData={receiptFields ?? (editingTransaction ? (editingTransaction as Partial<TransactionSubmitData>) : modalInitialData)}
            receiptDraft={receiptDraft ?? undefined}
          />
        )}
        {isTransferModalOpen && (
          <QuickTransferModal
            isOpen={isTransferModalOpen}
            onClose={() => setIsTransferModalOpen(false)}
            accounts={dbAccounts}
            onSubmit={handleQuickTransfer}
          />
        )}
        {isUsdModalOpen && (
          <QuickUsdModal
            isOpen={isUsdModalOpen}
            onClose={() => setIsUsdModalOpen(false)}
            accounts={dbAccounts}
            defaultRate={usdExchangeRate}
            onSubmit={handleQuickUsd}
          />
        )}
        {isAdjustmentModalOpen && (
          <AdjustmentModal
            isOpen={isAdjustmentModalOpen}
            onClose={() => setIsAdjustmentModalOpen(false)}
            onApplyAdjustment={handleApplyAdjustment}
            accounts={dbAccounts}
            liveValues={{
              bank_available: verifiedAccountBalance('1.1.02.01'),
              bank_accounts: verifiedAccountBalance('1.1.02.02'),
              cash_available: verifiedAccountBalance('1.1.01.01'),
              receivables: verifiedAccountBalance('1.1.03.01'),
              payables: verifiedAccountBalance('2.1.01.01'),
              card_installments: verifiedAccountBalance('2.1.01.04')
            }}
          />
        )}
      </Suspense>
      <DomesticConfirmation />
      <SourceDrilldownDrawer
        request={drilldownReq}
        dataset={siteDataset}
        onClose={() => setDrilldownReq(null)}
        onOpenInDiario={handleOpenInFullDiario}
        onNavigateTab={(tab) => {
          setDrilldownReq(null);
          handleTabChange(tab);
        }}
        onViewTransaction={handleOpenViewTransactionModal}
      />
      <input ref={receiptInput} type="file" accept="image/*" capture="environment" className="hidden" aria-label="Foto de ticket o factura"
        onChange={event => {
          const file = event.target.files?.[0];
          event.target.value = '';
          if (file) setReceiptFile(file);
        }} />
    </div>
  );
};

export default App;
