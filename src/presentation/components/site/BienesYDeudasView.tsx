import React, { useMemo, useState } from 'react';
import { Calendar, Eye, Pencil, Plus, RefreshCw, Trash2, Wallet, X } from 'lucide-react';
import { DomAccountDTO } from '../../../domain/repositories/IAccountingRepository';
import { DomFixedAssetDTO, FixedAssetCategory } from '../../../domain/assets/DomFixedAsset';
import { SupabaseDomFixedAssetRepository } from '../../../infrastructure/SupabaseDomFixedAssetRepository';
import { SupabaseDomAccountingRepository } from '../../../infrastructure/SupabaseDomAccountingRepository';
import { supabase } from '../../../infrastructure/supabaseClient';
import { argentinaDate } from '../../../domain/shared/argentinaDate';
import { formatDateShort } from '../../../domain/shared/PeriodFilter';
import { DebtRepository } from '../../../../deudas/application/debtRepository';
import { CreditorRepository } from '../../../../acreedores/application/creditorRepository';
import {
  Debt,
  InstallmentStatus,
  nominalAnnualToMonthly,
  projectInstallments,
} from '../../../../deudas/domain/debt';
import { Creditor } from '../../../../acreedores/domain/creditor';
import { confirmDomesticAction } from '../DomesticConfirmation';
import { FormattedNumberInput } from '../FormattedNumberInput';
import { SiteColumn, SiteSortableTable, formatArs } from './SitePrimitives';
import type { SourceDrilldownRequest } from './SourceDrilldownDrawer';

interface BienesYDeudasViewProps {
  personaPadreId: number;
  accounts: DomAccountDTO[];
  fixedAssets: DomFixedAssetDTO[];
  debts: Debt[];
  creditors: Creditor[];
  cardDebt: number;
  fixedAssetRepo: SupabaseDomFixedAssetRepository;
  debtRepo: DebtRepository;
  creditorRepo: CreditorRepository;
  accountingRepo: SupabaseDomAccountingRepository;
  onDataChanged: () => void;
  sectionMode?: 'all' | 'bienes' | 'deudas';
  isRefreshing?: boolean;
  onDrilldown?: (req: SourceDrilldownRequest) => void;
}

const ASSET_TYPE_LABELS: Record<FixedAssetCategory, string> = {
  inmuebles: 'Inmueble',
  vehiculos: 'Vehículo',
  muebles: 'Mueble / Hogar',
  tecnologia: 'Tecnología',
  maquinaria: 'Herramienta / Equipo',
  instalaciones: 'Otro bien',
};

const ASSET_ACCOUNT_MAP: Record<FixedAssetCategory, { asset: string; acc: string; exp: string; life: number }> = {
  inmuebles: { asset: '1.2.01.01', acc: '1.2.02.01', exp: '5.1.04.01', life: 50 },
  vehiculos: { asset: '1.2.01.02', acc: '1.2.02.02', exp: '5.1.04.02', life: 5 },
  tecnologia: { asset: '1.2.01.03', acc: '1.2.02.03', exp: '5.1.04.03', life: 3 },
  muebles: { asset: '1.2.01.04', acc: '1.2.02.04', exp: '5.1.04.04', life: 5 },
  maquinaria: { asset: '1.2.01.05', acc: '1.2.02.05', exp: '5.1.04.05', life: 5 },
  instalaciones: { asset: '1.2.01.06', acc: '1.2.02.06', exp: '5.1.04.06', life: 5 },
};

export const BienesYDeudasView: React.FC<BienesYDeudasViewProps> = ({
  personaPadreId,
  accounts,
  fixedAssets,
  debts,
  creditors,
  cardDebt,
  fixedAssetRepo,
  debtRepo,
  creditorRepo,
  accountingRepo,
  onDataChanged,
  sectionMode = 'all',
  isRefreshing = false,
  onDrilldown,
}) => {
  const [assetFilter, setAssetFilter] = useState<'todos' | 'inmuebles' | 'vehiculos' | 'otros'>('todos');
  const [bannerError, setBannerError] = useState<string | null>(null);

  // Asset modal state
  const [assetModalOpen, setAssetModalOpen] = useState(false);
  const [editingAsset, setEditingAsset] = useState<DomFixedAssetDTO | null>(null);
  const [assetName, setAssetName] = useState('');
  const [assetCategory, setAssetCategory] = useState<FixedAssetCategory>('vehiculos');
  const [assetValue, setAssetValue] = useState(0);
  const [assetDate, setAssetDate] = useState(argentinaDate());
  const [assetNote, setAssetNote] = useState('');
  const [savingAsset, setSavingAsset] = useState(false);
  const [assetError, setAssetError] = useState<string | null>(null);

  // Debt create modal state
  const [debtModalOpen, setDebtModalOpen] = useState(false);
  const [creditorName, setCreditorName] = useState('');
  const [creditorKind, setCreditorKind] = useState<'organization' | 'person'>('organization');
  const [debtConcept, setDebtConcept] = useState('Préstamo personal');
  const [debtTotal, setDebtTotal] = useState(0);
  const [debtMonths, setDebtMonths] = useState(12);
  const [debtAnnualRate, setDebtAnnualRate] = useState(0);
  const [debtFirstDue, setDebtFirstDue] = useState(argentinaDate(30));
  const [savingDebt, setSavingDebt] = useState(false);
  const [debtError, setDebtError] = useState<string | null>(null);

  // Debt payment modal state
  const [payingDebt, setPayingDebt] = useState<Debt | null>(null);
  const [payAmount, setPayAmount] = useState(0);
  const [deductFromCash, setDeductFromCash] = useState(true);
  const [paySourceAccountId, setPaySourceAccountId] = useState<string>('');
  const [savingPayment, setSavingPayment] = useState(false);
  const [payError, setPayError] = useState<string | null>(null);

  // Debt installments viewer state
  const [viewingDebt, setViewingDebt] = useState<Debt | null>(null);
  const [installmentStatuses, setInstallmentStatuses] = useState<Record<number, InstallmentStatus>>({});
  const [loadingInstallments, setLoadingInstallments] = useState(false);

  const liquidAccounts = useMemo(
    () =>
      accounts.filter(
        (a) =>
          !a.isArchived &&
          (a.code.startsWith('1.1.01.') || a.code === '1.1.02.01' || a.code === '1.1.02.02')
      ),
    [accounts]
  );

  const totalAssetsValue = useMemo(
    () =>
      fixedAssets.reduce(
        (sum, item) => sum + Math.max(0, item.acquisitionCost - item.accumulatedDepreciation),
        0
      ),
    [fixedAssets]
  );

  const totalDebtsBalance = useMemo(
    () =>
      debts
        .filter((d) => d.status !== 'projected')
        .reduce((sum, item) => sum + (item.balance || 0), 0),
    [debts]
  );

  const totalLiabilities = totalDebtsBalance + Math.max(0, cardDebt);
  const netAssetsMinusDebts = totalAssetsValue - totalLiabilities;

  const filteredAssets = useMemo(() => {
    if (assetFilter === 'todos') return fixedAssets;
    if (assetFilter === 'inmuebles') return fixedAssets.filter((a) => a.category === 'inmuebles');
    if (assetFilter === 'vehiculos') return fixedAssets.filter((a) => a.category === 'vehiculos');
    return fixedAssets.filter((a) => a.category !== 'inmuebles' && a.category !== 'vehiculos');
  }, [fixedAssets, assetFilter]);

  const openNewAssetModal = () => {
    setEditingAsset(null);
    setAssetName('');
    setAssetCategory('vehiculos');
    setAssetValue(0);
    setAssetDate(argentinaDate());
    setAssetNote('');
    setAssetError(null);
    setAssetModalOpen(true);
  };

  const openEditAssetModal = (asset: DomFixedAssetDTO) => {
    setEditingAsset(asset);
    setAssetName(asset.name);
    setAssetCategory(asset.category);
    setAssetValue(Math.max(0, asset.acquisitionCost - asset.accumulatedDepreciation));
    setAssetDate(asset.acquisitionDate || argentinaDate());
    setAssetNote(asset.location || asset.notes || '');
    setAssetError(null);
    setAssetModalOpen(true);
  };

  const handleSaveAsset = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!assetName.trim()) {
      setAssetError('Ingresá un nombre para el bien.');
      return;
    }
    if (!Number.isFinite(assetValue) || assetValue <= 0) {
      setAssetError('Ingresá un valor estimado mayor a cero.');
      return;
    }

    const mapping = ASSET_ACCOUNT_MAP[assetCategory] || ASSET_ACCOUNT_MAP.muebles;
    const assetAcc = accounts.find((a) => a.code === mapping.asset);
    const accAcc = accounts.find((a) => a.code === mapping.acc);
    const expAcc = accounts.find((a) => a.code === mapping.exp);

    setSavingAsset(true);
    setAssetError(null);
    try {
      if (editingAsset) {
        await fixedAssetRepo.updateFixedAsset(editingAsset.id, {
          name: assetName.trim(),
          category: assetCategory,
          acquisitionDate: assetDate,
          acquisitionCost: assetValue,
          accumulatedDepreciation: 0,
          assetAccountId: assetAcc?.id || editingAsset.assetAccountId || 0,
          accumulatedDepreciationAccountId: accAcc?.id || editingAsset.accumulatedDepreciationAccountId || 0,
          depreciationExpenseAccountId: expAcc?.id || editingAsset.depreciationExpenseAccountId || 0,
          location: assetNote.trim() || undefined,
          notes: assetNote.trim() || undefined,
        });
      } else {
        await fixedAssetRepo.createFixedAsset({
          personaPadreId,
          code: `BIEN-${Date.now().toString().slice(-6)}`,
          name: assetName.trim(),
          category: assetCategory,
          acquisitionDate: assetDate,
          acquisitionCost: assetValue,
          usefulLifeYears: mapping.life,
          residualValue: 0,
          accumulatedDepreciation: 0,
          assetAccountId: assetAcc?.id || 0,
          accumulatedDepreciationAccountId: accAcc?.id || 0,
          depreciationExpenseAccountId: expAcc?.id || 0,
          location: assetNote.trim() || undefined,
          notes: assetNote.trim() || undefined,
        });
      }
      setAssetModalOpen(false);
      onDataChanged();
    } catch (err) {
      setAssetError(err instanceof Error ? err.message : 'No se pudo guardar el bien.');
    } finally {
      setSavingAsset(false);
    }
  };

  const handleDeleteAsset = async (asset: DomFixedAssetDTO) => {
    const ok = await confirmDomesticAction(`¿Eliminar "${asset.name}" de tus bienes?`);
    if (!ok) return;
    setBannerError(null);
    try {
      await fixedAssetRepo.deleteFixedAsset(asset.id);
      onDataChanged();
    } catch (err) {
      setBannerError(err instanceof Error ? err.message : 'No se pudo eliminar el bien.');
    }
  };

  const openNewDebtModal = () => {
    setCreditorName('');
    setCreditorKind('organization');
    setDebtConcept('Préstamo personal');
    setDebtTotal(0);
    setDebtMonths(12);
    setDebtAnnualRate(0);
    setDebtFirstDue(argentinaDate(30));
    setDebtError(null);
    setDebtModalOpen(true);
  };

  const handleSaveDebt = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanCreditor = creditorName.trim();
    const cleanConcept = debtConcept.trim();
    if (!cleanCreditor || !cleanConcept) {
      setDebtError('Indicá a quién le debés y el concepto.');
      return;
    }
    if (!Number.isFinite(debtTotal) || debtTotal <= 0) {
      setDebtError('Ingresá un monto total válido.');
      return;
    }
    if (!Number.isInteger(debtMonths) || debtMonths < 1 || debtMonths > 360) {
      setDebtError('Ingresá una cantidad de cuotas entre 1 y 360.');
      return;
    }
    const monthlyRate = nominalAnnualToMonthly(debtAnnualRate);
    if (!Number.isFinite(monthlyRate)) {
      setDebtError('Ingresá una tasa anual válida.');
      return;
    }

    setSavingDebt(true);
    setDebtError(null);
    try {
      let existingCreditor = creditors.find(
        (c) => c.name.trim().toLowerCase() === cleanCreditor.toLowerCase()
      );
      if (!existingCreditor) {
        const created: Creditor = {
          id: crypto.randomUUID(),
          name: cleanCreditor,
          kind: creditorKind,
          document: '',
          contact: '',
        };
        await creditorRepo.create(created);
        existingCreditor = created;
      }

      const today = argentinaDate();
      const firstDue = debtFirstDue >= today ? debtFirstDue : today;
      await debtRepo.create({
        id: crypto.randomUUID(),
        creditor: existingCreditor.name,
        creditorId: existingCreditor.id,
        type: cleanConcept,
        openedOn: today,
        operationNumber: `DEU-${crypto.randomUUID().slice(0, 8).toUpperCase()}`,
        relationship: '',
        nominalAnnualRate: Number(debtAnnualRate.toFixed(4)),
        principal: Math.round(debtTotal * 100) / 100,
        months: debtMonths,
        monthlyRate,
        firstDueOn: firstDue,
        method: 'french',
      });

      setDebtModalOpen(false);
      onDataChanged();
    } catch (err) {
      setDebtError(err instanceof Error ? err.message : 'No se pudo guardar la deuda.');
    } finally {
      setSavingDebt(false);
    }
  };

  const openPayDebtModal = (debt: Debt) => {
    const firstInstallment = debt.terms ? (projectInstallments(debt.terms)[0]?.paymentCents ?? 0) / 100 : debt.balance;
    const suggested = Math.min(debt.balance, firstInstallment > 0 ? firstInstallment : debt.balance);
    setPayingDebt(debt);
    setPayAmount(Math.round(suggested * 100) / 100);
    setDeductFromCash(liquidAccounts.length > 0);
    setPaySourceAccountId(liquidAccounts[0]?.id ? String(liquidAccounts[0].id) : '');
    setPayError(null);
  };

  const handlePayDebt = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!payingDebt) return;
    if (!Number.isFinite(payAmount) || payAmount <= 0 || payAmount > payingDebt.balance) {
      setPayError('Ingresá un importe positivo que no supere el saldo pendiente.');
      return;
    }

    setSavingPayment(true);
    setPayError(null);
    try {
      const { error: rpcErr } = await supabase.rpc('dom_allocate_payment', {
        p_persona_padre_id: personaPadreId,
        p_debt_id: payingDebt.id,
        p_amount: payAmount,
      });
      if (rpcErr) throw new Error(rpcErr.message);

      if (deductFromCash && paySourceAccountId) {
        const sourceAcc = accounts.find((a) => String(a.id) === paySourceAccountId && !a.isArchived);
        if (sourceAcc && sourceAcc.currentBalance >= payAmount) {
          const loanAcc = accounts.find((a) => !a.isArchived && a.code === '2.2.01.01');
          const fallbackDebitAcc =
            accounts.find((a) => !a.isArchived && a.code === '5.2.01.01') ||
            accounts.find((a) => !a.isArchived && a.kind === 'expense' && a.nature === 'debit');
          const debitAcc =
            loanAcc && loanAcc.currentBalance >= payAmount ? loanAcc : fallbackDebitAcc;
          if (debitAcc) {
            const memo = `Pago deuda ${payingDebt.creditor} (${payingDebt.type})`;
            await accountingRepo.recordJournalEntry({
              personaPadreId,
              entryDate: argentinaDate(),
              description: `[Pago Deuda] ${payingDebt.creditor}: ${payingDebt.type}`,
              referenceId: `PDEU-${crypto.randomUUID()}`,
              lines: [
                { personaPadreId, accountId: debitAcc.id, debit: payAmount, credit: 0, memo },
                { personaPadreId, accountId: sourceAcc.id, debit: 0, credit: payAmount, memo },
              ],
            });
          }
        }
      }

      setPayingDebt(null);
      onDataChanged();
    } catch (err) {
      setPayError(err instanceof Error ? err.message : 'No se pudo registrar el pago.');
    } finally {
      setSavingPayment(false);
    }
  };

  const openInstallmentsModal = async (debt: Debt) => {
    setViewingDebt(debt);
    setInstallmentStatuses({});
    setLoadingInstallments(true);
    try {
      const statuses = await debtRepo.installmentStatuses(debt.id);
      setInstallmentStatuses(statuses);
    } catch {
      setInstallmentStatuses({});
    } finally {
      setLoadingInstallments(false);
    }
  };

  const viewingInstallments = useMemo(() => {
    if (!viewingDebt?.terms) return [];
    return projectInstallments(viewingDebt.terms);
  }, [viewingDebt]);

  const assetColumns: SiteColumn<DomFixedAssetDTO>[] = [
    {
      key: 'name',
      label: 'Bien',
      sortValue: (r) => r.name,
      render: (r) => (
        <button
          type="button"
          onClick={() =>
            onDrilldown?.({
              title: `Bien · ${r.name}`,
              book: 'egresos',
              search: r.name,
            })
          }
          className="text-left font-medium text-[var(--navy)] hover:underline cursor-pointer"
        >
          {r.name}
        </button>
      ),
    },
    {
      key: 'category',
      label: 'Tipo',
      sortValue: (r) => ASSET_TYPE_LABELS[r.category] || r.category,
      render: (r) => ASSET_TYPE_LABELS[r.category] || r.category,
    },
    {
      key: 'date',
      label: 'Fecha',
      sortValue: (r) => r.acquisitionDate,
      render: (r) => formatDateShort(r.acquisitionDate),
    },
    {
      key: 'value',
      label: 'Valor estimado',
      align: 'right',
      sortValue: (r) => Math.max(0, r.acquisitionCost - r.accumulatedDepreciation),
      render: (r) => (
        <span className="font-medium text-[var(--green)]">
          {formatArs(Math.max(0, r.acquisitionCost - r.accumulatedDepreciation))}
        </span>
      ),
    },
    {
      key: 'actions',
      label: 'Acciones',
      align: 'right',
      render: (r) => (
        <div className="inline-flex items-center justify-end gap-1">
          <button
            type="button"
            onClick={() => openEditAssetModal(r)}
            aria-label={`Editar ${r.name}`}
            title="Editar bien"
            className="rounded-md p-1.5 text-[var(--muted)] hover:bg-[var(--bg)] hover:text-[var(--text)]"
          >
            <Pencil className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => void handleDeleteAsset(r)}
            aria-label={`Eliminar ${r.name}`}
            title="Eliminar bien"
            className="rounded-md p-1.5 text-[var(--muted)] hover:bg-[var(--bg)] hover:text-[var(--red)]"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        </div>
      ),
    },
  ];

  const debtColumns: SiteColumn<Debt>[] = [
    {
      key: 'creditor',
      label: 'Acreedor',
      sortValue: (r) => r.creditor,
      render: (r) => (
        <button
          type="button"
          onClick={() =>
            onDrilldown?.({
              title: `Deuda · ${r.creditor}`,
              book: 'deudas',
              search: r.creditor,
            })
          }
          className="text-left font-medium text-[var(--navy)] hover:underline cursor-pointer"
        >
          {r.creditor}
        </button>
      ),
    },
    {
      key: 'type',
      label: 'Concepto',
      sortValue: (r) => r.type,
      render: (r) => (
        <span className="inline-flex flex-wrap items-center gap-1.5">
          <span>{r.type}</span>
          {r.status === 'projected' && (
            <span className="rounded bg-[#1b2437] px-1.5 py-0.5 text-[10px] font-medium text-[#a2baff]">
              En negociación
            </span>
          )}
        </span>
      ),
    },
    {
      key: 'months',
      label: 'Cuotas',
      align: 'right',
      sortValue: (r) => r.terms?.months ?? 1,
      render: (r) => (r.terms ? `${r.terms.months} cuotas` : '—'),
    },
    {
      key: 'balance',
      label: 'Saldo pendiente',
      align: 'right',
      sortValue: (r) => r.balance,
      render: (r) => (
        <span className="font-medium text-[var(--warn,#f1c27b)]">{formatArs(r.balance)}</span>
      ),
    },
    {
      key: 'actions',
      label: 'Acciones',
      align: 'right',
      render: (r) => (
        <div className="inline-flex items-center justify-end gap-1.5">
          {r.terms && (
            <button
              type="button"
              onClick={() => void openInstallmentsModal(r)}
              title="Ver cuotas"
              className="inline-flex items-center gap-1 rounded-md border border-[var(--line)] bg-[var(--bg)] px-2 py-1 text-xs text-[var(--muted)] hover:text-[var(--text)]"
            >
              <Eye className="h-3.5 w-3.5" />
              <span>Cuotas</span>
            </button>
          )}
          {r.balance > 0 && (
            <button
              type="button"
              onClick={() => openPayDebtModal(r)}
              title="Registrar pago de deuda"
              className="inline-flex items-center gap-1 rounded-md bg-emerald-600/20 border border-emerald-500/30 px-2.5 py-1 text-xs font-medium text-[#8fcab2] hover:bg-emerald-600/30"
            >
              <Wallet className="h-3.5 w-3.5" />
              <span>Pagar</span>
            </button>
          )}
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <header className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-medium uppercase tracking-wider text-[var(--navy)]">
            Patrimonio y compromisos
          </p>
          <h1 className="text-3xl font-semibold tracking-tight text-[var(--text)] sm:text-4xl">
            {sectionMode === 'bienes' ? 'Bienes' : sectionMode === 'deudas' ? 'Deudas' : 'Bienes y Deudas'}
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onDataChanged}
            disabled={isRefreshing}
            title="Actualizar bienes y deudas desde Supabase sin recargar el navegador"
            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--line)] bg-[var(--panel)] px-3 py-1.5 text-xs font-medium text-[var(--text)] hover:bg-[var(--panel-hover,#20252f)] disabled:opacity-60"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />
            <span>Actualizar</span>
          </button>
          {sectionMode !== 'deudas' && (
            <button
              type="button"
              onClick={openNewAssetModal}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#3b507a] bg-[#1b2437] px-3 py-1.5 text-xs font-medium text-[#a2baff] hover:bg-[#26334e]"
            >
              <Plus className="h-3.5 w-3.5" />
              Agregar bien
            </button>
          )}
          {sectionMode !== 'bienes' && (
            <button
              type="button"
              onClick={openNewDebtModal}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--line)] bg-[var(--panel)] px-3 py-1.5 text-xs font-medium text-[var(--text)] hover:bg-[var(--panel-hover,#20252f)]"
            >
              <Plus className="h-3.5 w-3.5" />
              Agregar deuda
            </button>
          )}
        </div>
      </header>

      {bannerError && (
        <p role="alert" className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-300">
          {bannerError}
        </p>
      )}

      {/* 3 KPIs */}
      <section className="grid grid-cols-1 gap-3.5 sm:grid-cols-3">
        <div className="site-hero-card p-4">
          <p className="text-xs font-medium text-[var(--muted)]">Total en Bienes</p>
          <p className="mt-1.5 text-2xl font-semibold tabular-nums text-[var(--green)]">
            {formatArs(totalAssetsValue)}
          </p>
          <p className="mt-1 text-xs text-[var(--muted)]">
            {fixedAssets.length} {fixedAssets.length === 1 ? 'bien registrado' : 'bienes registrados'}
          </p>
        </div>

        <div className="site-warn-card p-4">
          <p className="text-xs font-medium text-[var(--muted)]">Total en Deudas</p>
          <p className="mt-1.5 text-2xl font-semibold tabular-nums text-[var(--warn,#f1c27b)]">
            {formatArs(totalLiabilities)}
          </p>
          <p className="mt-1 text-xs text-[var(--muted)]">
            Préstamos ({formatArs(totalDebtsBalance)}) + tarjeta ({formatArs(Math.max(0, cardDebt))})
          </p>
        </div>

        <div className="site-card p-4">
          <p className="text-xs font-medium text-[var(--muted)]">Diferencia Bienes − Deudas</p>
          <p
            className={`mt-1.5 text-2xl font-semibold tabular-nums ${
              netAssetsMinusDebts >= 0 ? 'text-[var(--text)]' : 'text-[var(--red)]'
            }`}
          >
            {formatArs(netAssetsMinusDebts)}
          </p>
          <p className="mt-1 text-xs text-[var(--muted)]">Valor patrimonial neto estimado</p>
        </div>
      </section>

      {sectionMode !== 'deudas' && (
        <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-semibold text-[var(--text)]">
            Mis Bienes (Inmuebles, Vehículos y Muebles)
          </h2>
          <div className="inline-flex flex-wrap gap-1 rounded-lg border border-[var(--line)] bg-[var(--panel)] p-1">
            {(
              [
                ['todos', 'Todos'],
                ['inmuebles', 'Inmuebles'],
                ['vehiculos', 'Vehículos'],
                ['otros', 'Muebles y otros'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setAssetFilter(key)}
                className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                  assetFilter === key
                    ? 'bg-[#26334e] text-[#a2baff]'
                    : 'text-[var(--muted)] hover:text-[var(--text)]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <SiteSortableTable
          rows={filteredAssets}
          columns={assetColumns}
          getRowKey={(r) => r.id}
          searchPlaceholder="Buscar en mis bienes"
          searchMatcher={(r, q) =>
            r.name.toLowerCase().includes(q) ||
            (ASSET_TYPE_LABELS[r.category] || r.category).toLowerCase().includes(q)
          }
          emptyMessage="Todavía no cargaste inmuebles, vehículos ni muebles. Usá '+ Agregar bien'."
        />
      </section>
      )}

      {sectionMode !== 'bienes' && (
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-semibold text-[var(--text)]">
            Mis Deudas y Préstamos
          </h2>
          <span className="text-xs text-[var(--muted)]">
            {debts.length} {debts.length === 1 ? 'deuda registrada' : 'deudas registradas'}
          </span>
        </div>

        <SiteSortableTable
          rows={debts}
          columns={debtColumns}
          getRowKey={(r) => r.id}
          searchPlaceholder="Buscar deuda o acreedor"
          searchMatcher={(r, q) =>
            r.creditor.toLowerCase().includes(q) || r.type.toLowerCase().includes(q)
          }
          emptyMessage="Sin deudas registradas. Usá '+ Agregar deuda' si querés seguir cuotas o préstamos."
        />
      </section>
      )}

      {/* Modal: Agregar / Editar Bien */}
      {assetModalOpen && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/65 p-0 sm:p-4 backdrop-blur-xs">
          <div className="site-card w-full max-w-md overflow-hidden shadow-2xl">
            <div className="flex items-center justify-between border-b border-[var(--line)] bg-[var(--table-head,#202633)] px-5 py-4">
              <h3 className="text-base font-semibold text-[var(--text)]">
                {editingAsset ? 'Editar bien' : 'Agregar bien'}
              </h3>
              <button type="button" onClick={() => setAssetModalOpen(false)} aria-label="Cerrar modal de bien" className="rounded-lg p-1.5 text-[var(--muted)] hover:text-[var(--text)]">
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleSaveAsset} className="space-y-4 p-5 text-xs">
              {assetError && <p role="alert" className="rounded-lg border border-rose-500/40 bg-rose-500/10 p-2.5 text-rose-300">{assetError}</p>}

              <div>
                <label className="mb-1 block font-medium text-[var(--muted)]">Nombre del bien *</label>
                <input
                  type="text"
                  required
                  value={assetName}
                  onChange={(e) => setAssetName(e.target.value)}
                  placeholder="Ej: Departamento Centro, Auto Corolla, Heladera"
                  className="h-9 w-full rounded-lg border border-[var(--line)] bg-[var(--bg)] px-3 text-sm text-[var(--text)]"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block font-medium text-[var(--muted)]">Tipo *</label>
                  <select
                    value={assetCategory}
                    onChange={(e) => setAssetCategory(e.target.value as FixedAssetCategory)}
                    className="h-9 w-full rounded-lg border border-[var(--line)] bg-[var(--bg)] px-2.5 text-sm text-[var(--text)]"
                  >
                    <option value="inmuebles">Inmueble</option>
                    <option value="vehiculos">Vehículo</option>
                    <option value="muebles">Mueble / Hogar</option>
                    <option value="tecnologia">Tecnología</option>
                    <option value="instalaciones">Otro bien</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block font-medium text-[var(--muted)]">Fecha</label>
                  <input
                    type="date"
                    value={assetDate}
                    onChange={(e) => setAssetDate(e.target.value)}
                    className="h-9 w-full rounded-lg border border-[var(--line)] bg-[var(--bg)] px-2.5 text-sm text-[var(--text)] font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block font-medium text-[var(--muted)]">Valor estimado actual ($ ARS) *</label>
                <FormattedNumberInput
                  value={assetValue}
                  onChange={setAssetValue}
                  placeholder="0,00"
                  className="h-10 w-full rounded-lg border border-[var(--line)] bg-[var(--bg)] px-3 text-sm font-semibold text-[var(--text)]"
                />
              </div>

              <div>
                <label className="mb-1 block font-medium text-[var(--muted)]">Ubicación o nota (opcional)</label>
                <input
                  type="text"
                  value={assetNote}
                  onChange={(e) => setAssetNote(e.target.value)}
                  placeholder="Ej: Patente AB123CD / Dirección"
                  className="h-9 w-full rounded-lg border border-[var(--line)] bg-[var(--bg)] px-3 text-sm text-[var(--text)]"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setAssetModalOpen(false)} className="rounded-lg border border-[var(--line)] bg-[var(--bg)] px-4 py-2 text-xs font-medium text-[var(--text)]">
                  Cancelar
                </button>
                <button type="submit" disabled={savingAsset} className="rounded-lg border border-[#3b507a] bg-[#1b2437] px-4 py-2 text-xs font-medium text-[#a2baff] hover:bg-[#26334e]">
                  {savingAsset ? 'Guardando…' : 'Guardar bien'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Agregar Deuda */}
      {debtModalOpen && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/65 p-0 sm:p-4 backdrop-blur-xs">
          <div className="site-card w-full max-w-md overflow-hidden shadow-2xl">
            <div className="flex items-center justify-between border-b border-[var(--line)] bg-[var(--table-head,#202633)] px-5 py-4">
              <h3 className="text-base font-semibold text-[var(--text)]">Agregar deuda</h3>
              <button type="button" onClick={() => setDebtModalOpen(false)} aria-label="Cerrar modal de deuda" className="rounded-lg p-1.5 text-[var(--muted)] hover:text-[var(--text)]">
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleSaveDebt} className="space-y-4 p-5 text-xs">
              {debtError && <p role="alert" className="rounded-lg border border-rose-500/40 bg-rose-500/10 p-2.5 text-rose-300">{debtError}</p>}

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block font-medium text-[var(--muted)]">¿A quién le debés? *</label>
                  <input
                    type="text"
                    required
                    list="domestic-creditors-list"
                    value={creditorName}
                    onChange={(e) => setCreditorName(e.target.value)}
                    placeholder="Ej: Banco Galicia, Procrear, Juan"
                    className="h-9 w-full rounded-lg border border-[var(--line)] bg-[var(--bg)] px-3 text-sm text-[var(--text)]"
                  />
                  <datalist id="domestic-creditors-list">
                    {creditors.map((c) => (
                      <option key={c.id} value={c.name} />
                    ))}
                  </datalist>
                </div>
                <div>
                  <label className="mb-1 block font-medium text-[var(--muted)]">Tipo de acreedor</label>
                  <select
                    value={creditorKind}
                    onChange={(e) => setCreditorKind(e.target.value as 'organization' | 'person')}
                    className="h-9 w-full rounded-lg border border-[var(--line)] bg-[var(--bg)] px-2.5 text-sm text-[var(--text)]"
                  >
                    <option value="organization">Entidad / Banco</option>
                    <option value="person">Persona / Familiar</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="mb-1 block font-medium text-[var(--muted)]">Concepto *</label>
                <input
                  type="text"
                  required
                  value={debtConcept}
                  onChange={(e) => setDebtConcept(e.target.value)}
                  placeholder="Ej: Préstamo personal, Hipotecario, Auto"
                  className="h-9 w-full rounded-lg border border-[var(--line)] bg-[var(--bg)] px-3 text-sm text-[var(--text)]"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block font-medium text-[var(--muted)]">Monto total ($ ARS) *</label>
                  <FormattedNumberInput
                    value={debtTotal}
                    onChange={setDebtTotal}
                    placeholder="0,00"
                    className="h-9 w-full rounded-lg border border-[var(--line)] bg-[var(--bg)] px-3 text-sm font-semibold text-[var(--text)]"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-medium text-[var(--muted)]">Tasa anual % (opcional)</label>
                  <FormattedNumberInput
                    value={debtAnnualRate}
                    onChange={setDebtAnnualRate}
                    placeholder="0"
                    className="h-9 w-full rounded-lg border border-[var(--line)] bg-[var(--bg)] px-3 text-sm text-[var(--text)]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block font-medium text-[var(--muted)]">Cuotas *</label>
                  <input
                    type="number"
                    min={1}
                    max={360}
                    value={debtMonths}
                    onChange={(e) => setDebtMonths(Math.max(1, Number(e.target.value) || 1))}
                    className="h-9 w-full rounded-lg border border-[var(--line)] bg-[var(--bg)] px-3 text-sm text-[var(--text)]"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-medium text-[var(--muted)]">Primer vencimiento *</label>
                  <input
                    type="date"
                    required
                    value={debtFirstDue}
                    onChange={(e) => setDebtFirstDue(e.target.value)}
                    className="h-9 w-full rounded-lg border border-[var(--line)] bg-[var(--bg)] px-2.5 text-sm text-[var(--text)] font-mono"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setDebtModalOpen(false)} className="rounded-lg border border-[var(--line)] bg-[var(--bg)] px-4 py-2 text-xs font-medium text-[var(--text)]">
                  Cancelar
                </button>
                <button type="submit" disabled={savingDebt} className="rounded-lg border border-[#3b507a] bg-[#1b2437] px-4 py-2 text-xs font-medium text-[#a2baff] hover:bg-[#26334e]">
                  {savingDebt ? 'Guardando…' : 'Guardar deuda'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Pagar Deuda */}
      {payingDebt && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/65 p-0 sm:p-4 backdrop-blur-xs">
          <div className="site-card w-full max-w-md overflow-hidden shadow-2xl">
            <div className="flex items-center justify-between border-b border-[var(--line)] bg-[var(--table-head,#202633)] px-5 py-4">
              <div>
                <h3 className="text-base font-semibold text-[var(--text)]">Pagar deuda</h3>
                <p className="text-xs text-[var(--muted)]">{payingDebt.creditor} · {payingDebt.type}</p>
              </div>
              <button type="button" onClick={() => setPayingDebt(null)} aria-label="Cerrar pago de deuda" className="rounded-lg p-1.5 text-[var(--muted)] hover:text-[var(--text)]">
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handlePayDebt} className="space-y-4 p-5 text-xs">
              {payError && <p role="alert" className="rounded-lg border border-rose-500/40 bg-rose-500/10 p-2.5 text-rose-300">{payError}</p>}

              <p className="text-xs text-[var(--muted)]">
                Saldo pendiente actual: <strong className="text-[var(--text)]">{formatArs(payingDebt.balance)}</strong>
              </p>

              <div>
                <label className="mb-1 block font-medium text-[var(--muted)]">Importe a pagar ($ ARS) *</label>
                <FormattedNumberInput
                  value={payAmount}
                  onChange={setPayAmount}
                  className="h-10 w-full rounded-lg border border-[var(--line)] bg-[var(--bg)] px-3 text-sm font-semibold text-[var(--text)]"
                />
              </div>

              {liquidAccounts.length > 0 && (
                <div className="space-y-2 rounded-lg border border-[var(--line)] bg-[var(--bg)] p-3">
                  <label className="flex items-center gap-2 cursor-pointer text-[var(--text)] font-medium">
                    <input
                      type="checkbox"
                      checked={deductFromCash}
                      onChange={(e) => setDeductFromCash(e.target.checked)}
                    />
                    <span>Descontar de mi Caja / Banco ahora</span>
                  </label>
                  {deductFromCash && (
                    <select
                      value={paySourceAccountId}
                      onChange={(e) => setPaySourceAccountId(e.target.value)}
                      className="h-9 w-full rounded-lg border border-[var(--line)] bg-[var(--panel)] px-2.5 text-xs text-[var(--text)]"
                    >
                      {liquidAccounts.map((acc) => (
                        <option key={acc.id} value={acc.id}>
                          {acc.name} ({formatArs(acc.currentBalance)})
                        </option>
                      ))}
                    </select>
                  )}
                </div>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setPayingDebt(null)} className="rounded-lg border border-[var(--line)] bg-[var(--bg)] px-4 py-2 text-xs font-medium text-[var(--text)]">
                  Cancelar
                </button>
                <button type="submit" disabled={savingPayment} className="rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700">
                  {savingPayment ? 'Registrando…' : 'Confirmar pago'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Ver Cuotas */}
      {viewingDebt && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-xs">
          <div className="site-card w-full max-w-lg overflow-hidden shadow-2xl">
            <div className="flex items-center justify-between border-b border-[var(--line)] bg-[var(--table-head,#202633)] px-5 py-4">
              <div className="flex items-center gap-2">
                <Calendar className="h-4 w-4 text-[var(--navy)]" />
                <div>
                  <h3 className="text-base font-semibold text-[var(--text)]">Cuotas · {viewingDebt.creditor}</h3>
                  <p className="text-xs text-[var(--muted)]">{viewingDebt.type}</p>
                </div>
              </div>
              <button type="button" onClick={() => setViewingDebt(null)} aria-label="Cerrar cronograma de cuotas" className="rounded-lg p-1.5 text-[var(--muted)] hover:text-[var(--text)]">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="max-h-[65dvh] overflow-y-auto p-5">
              {loadingInstallments ? (
                <p className="text-xs text-[var(--muted)]">Cargando cuotas…</p>
              ) : (
                <div className="site-table-wrap">
                  <table className="w-full border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-[var(--line)] bg-[var(--table-head,#202633)] text-[var(--muted)]">
                        <th className="px-3 py-2 text-left">Cuota</th>
                        <th className="px-3 py-2 text-left">Vencimiento</th>
                        <th className="px-3 py-2 text-right">Importe</th>
                        <th className="px-3 py-2 text-right">Estado</th>
                      </tr>
                    </thead>
                    <tbody>
                      {viewingInstallments.map((inst) => {
                        const status = installmentStatuses[inst.number] || 'pending';
                        return (
                          <tr key={inst.number} className="border-b border-[var(--line)] last:border-b-0">
                            <td className="px-3 py-2 font-medium text-[var(--text)]">#{inst.number}</td>
                            <td className="px-3 py-2 text-[var(--muted)]">{formatDateShort(inst.dueOn)}</td>
                            <td className="px-3 py-2 text-right tabular-nums text-[var(--text)]">
                              {formatArs(inst.paymentCents / 100)}
                            </td>
                            <td className="px-3 py-2 text-right">
                              <span className={status === 'paid' ? 'text-[var(--green)]' : 'text-[var(--warn,#f1c27b)]'}>
                                {status === 'paid' ? 'Pagada' : 'Pendiente'}
                              </span>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
