import { SupabaseDomAccountingRepository } from './SupabaseDomAccountingRepository';
import { supabase } from './supabaseClient';
import { IFixedAssetRepository } from '../domain/repositories/IFixedAssetRepository';
import { DomFixedAssetDTO } from '../domain/assets/DomFixedAsset';

const LOCAL_STORAGE_KEY = 'dom_fixed_assets_data';

export class SupabaseDomFixedAssetRepository implements IFixedAssetRepository {
  private getLocalAssets(): DomFixedAssetDTO[] {
    const raw = localStorage.getItem(LOCAL_STORAGE_KEY);
    if (!raw) {
      localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify([]));
      return [];
    }
    try {
      const parsed: DomFixedAssetDTO[] = JSON.parse(raw);
      let modified = false;
      const cleaned = parsed
        .filter((a) => !['fa-1', 'fa-2', 'fa-3'].includes(a.id))
        .map((a) => {
          if (!a.assetAccountId || a.assetAccountId < 30) {
            modified = true;
            if (a.category === 'vehiculos') {
              return { ...a, assetAccountId: 44, accumulatedDepreciationAccountId: 50, depreciationExpenseAccountId: 56 };
            } else if (a.category === 'inmuebles') {
              return { ...a, assetAccountId: 34, accumulatedDepreciationAccountId: 49, depreciationExpenseAccountId: 55 };
            } else {
              return { ...a, assetAccountId: 45, accumulatedDepreciationAccountId: 51, depreciationExpenseAccountId: 57 };
            }
          }
          return a;
        });

      if (cleaned.length !== parsed.length || modified) {
        this.saveLocalAssets(cleaned);
      }
      return cleaned;
    } catch {
      return [];
    }
  }

  private saveLocalAssets(assets: DomFixedAssetDTO[]) {
    localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(assets));
  }

  public async getFixedAssets(personaPadreId: number): Promise<DomFixedAssetDTO[]> {
    try {
      const { data, error } = await supabase
        .from('dom_fixed_assets')
        .select('*')
        .eq('persona_padre_id', personaPadreId)
        .order('id', { ascending: false });

      if (!error && Array.isArray(data)) {
        return data.map((row) => ({
          id: String(row.id),
          personaPadreId: row.persona_padre_id,
          code: row.code,
          name: row.name,
          category: row.category,
          acquisitionDate: row.acquisition_date,
          acquisitionCost: Number(row.acquisition_cost),
          usefulLifeYears: Number(row.useful_life_years),
          residualValue: Number(row.residual_value || 0),
          accumulatedDepreciation: Number(row.accumulated_depreciation || 0),
          assetAccountId: Number(row.asset_account_id || 0),
          accumulatedDepreciationAccountId: Number(row.accumulated_depreciation_account_id || 0),
          depreciationExpenseAccountId: Number(row.depreciation_expense_account_id || 0),
          location: row.location || undefined,
          notes: row.notes || undefined,
        }));
      }
    } catch (e) {
      console.warn('Tabla dom_fixed_assets no disponible en Supabase, utilizando fallback local persistente.', e);
    }

    return this.getLocalAssets().filter((a) => a.personaPadreId === personaPadreId);
  }

  public async createFixedAsset(asset: Omit<DomFixedAssetDTO, 'id'>): Promise<DomFixedAssetDTO> {
    const { data, error } = await supabase
      .from('dom_fixed_assets')
      .insert({
        persona_padre_id: asset.personaPadreId,
        code: asset.code,
        name: asset.name,
        category: asset.category,
        acquisition_date: asset.acquisitionDate,
        acquisition_cost: asset.acquisitionCost,
        useful_life_years: asset.usefulLifeYears,
        residual_value: asset.residualValue,
        accumulated_depreciation: asset.accumulatedDepreciation,
        asset_account_id: asset.assetAccountId || null,
        accumulated_depreciation_account_id: asset.accumulatedDepreciationAccountId || null,
        depreciation_expense_account_id: asset.depreciationExpenseAccountId || null,
        location: asset.location || null,
        notes: asset.notes || null,
      })
      .select()
      .single();

    if (!error && data) {
      return {
        ...asset,
        id: String(data.id),
      };
    }

    console.warn('Fallback local en createFixedAsset:', error?.message);
    const fullAsset: DomFixedAssetDTO = { ...asset, id: `fa-${Date.now()}` };
    const current = this.getLocalAssets();
    current.push(fullAsset);
    this.saveLocalAssets(current);
    return fullAsset;
  }

  public async updateFixedAsset(id: string, updates: Partial<DomFixedAssetDTO>): Promise<DomFixedAssetDTO> {
    if (/^\d+$/.test(id)) {
      const payload: Record<string, unknown> = { updated_at: new Date().toISOString() };
      if (updates.code !== undefined) payload.code = updates.code;
      if (updates.name !== undefined) payload.name = updates.name;
      if (updates.category !== undefined) payload.category = updates.category;
      if (updates.acquisitionDate !== undefined) payload.acquisition_date = updates.acquisitionDate;
      if (updates.acquisitionCost !== undefined) payload.acquisition_cost = updates.acquisitionCost;
      if (updates.usefulLifeYears !== undefined) payload.useful_life_years = updates.usefulLifeYears;
      if (updates.residualValue !== undefined) payload.residual_value = updates.residualValue;
      if (updates.accumulatedDepreciation !== undefined) payload.accumulated_depreciation = updates.accumulatedDepreciation;
      if (updates.assetAccountId !== undefined) payload.asset_account_id = updates.assetAccountId || null;
      if (updates.accumulatedDepreciationAccountId !== undefined) payload.accumulated_depreciation_account_id = updates.accumulatedDepreciationAccountId || null;
      if (updates.depreciationExpenseAccountId !== undefined) payload.depreciation_expense_account_id = updates.depreciationExpenseAccountId || null;
      if (updates.location !== undefined) payload.location = updates.location || null;
      if (updates.notes !== undefined) payload.notes = updates.notes || null;

      const { data, error } = await supabase
        .from('dom_fixed_assets')
        .update(payload)
        .eq('id', Number(id))
        .select()
        .single();

      if (error || !data) {
        throw new Error(error?.message || 'No se pudo actualizar el bien.');
      }

      return {
        id: String(data.id),
        personaPadreId: data.persona_padre_id,
        code: data.code,
        name: data.name,
        category: data.category,
        acquisitionDate: data.acquisition_date,
        acquisitionCost: Number(data.acquisition_cost),
        usefulLifeYears: Number(data.useful_life_years),
        residualValue: Number(data.residual_value || 0),
        accumulatedDepreciation: Number(data.accumulated_depreciation || 0),
        assetAccountId: Number(data.asset_account_id || 0),
        accumulatedDepreciationAccountId: Number(data.accumulated_depreciation_account_id || 0),
        depreciationExpenseAccountId: Number(data.depreciation_expense_account_id || 0),
        location: data.location || undefined,
        notes: data.notes || undefined,
      };
    }

    const assets = this.getLocalAssets();
    const idx = assets.findIndex((a) => a.id === id);
    if (idx < 0) throw new Error('Bien de uso no encontrado');

    const updated = { ...assets[idx], ...updates };
    assets[idx] = updated;
    this.saveLocalAssets(assets);
    return updated;
  }

  public async deleteFixedAsset(id: string): Promise<boolean> {
    if (/^\d+$/.test(id)) {
      const { error } = await supabase
        .from('dom_fixed_assets')
        .delete()
        .eq('id', Number(id));
      if (error) throw new Error(error.message || 'No se pudo eliminar el bien.');
    }

    const assets = this.getLocalAssets();
    const filtered = assets.filter((a) => a.id !== id);
    if (filtered.length !== assets.length) {
      this.saveLocalAssets(filtered);
    }

    return true;
  }

  public async recordDepreciationEntry(
    personaPadreId: number,
    assetId: string,
    amount: number,
    date: string,
    periodDescription: string
  ): Promise<{ success: boolean; entryNumber: number; message: string }> {
    const assets = await this.getFixedAssets(personaPadreId);
    const asset = assets.find((a) => a.id === assetId);
    if (!asset) {
      throw new Error(`Bien de uso no encontrado: ${assetId}`);
    }

    const accountingRepo = new SupabaseDomAccountingRepository();
    const accounts = await accountingRepo.getAccounts(personaPadreId);

    // Resolver cuentas de amortización
    let expenseAccountId = asset.depreciationExpenseAccountId;
    let accumulatedAccountId = asset.accumulatedDepreciationAccountId;

    if (!expenseAccountId || !accumulatedAccountId) {
      const codeMap: Record<string, { exp: string; acc: string }> = {
        inmuebles: { exp: '5.1.04.01', acc: '1.2.02.01' },
        vehiculos: { exp: '5.1.04.02', acc: '1.2.02.02' },
        tecnologia: { exp: '5.1.04.03', acc: '1.2.02.03' },
        muebles: { exp: '5.1.04.04', acc: '1.2.02.04' },
        maquinaria: { exp: '5.1.04.05', acc: '1.2.02.05' },
        instalaciones: { exp: '5.1.04.06', acc: '1.2.02.06' },
      };
      const mapping = codeMap[asset.category] || codeMap.tecnologia;
      const expAcc = accounts.find((a) => a.code === mapping.exp);
      const accAcc = accounts.find((a) => a.code === mapping.acc);
      if (!expAcc || !accAcc) {
        throw new Error('Faltan cuentas de amortización en el plan contable.');
      }
      expenseAccountId = expAcc.id;
      accumulatedAccountId = accAcc.id;
    }

    const res = await accountingRepo.recordJournalEntry({
      personaPadreId,
      entryDate: date,
      description: `[AMORTIZACIÓN RT 54] ${periodDescription} - ${asset.name}`,
      referenceId: `AMORT-${assetId}-${Date.now()}`,
      lines: [
        { personaPadreId, accountId: expenseAccountId, debit: amount, credit: 0, memo: `Amortización ${asset.name}` },
        { personaPadreId, accountId: accumulatedAccountId, debit: 0, credit: amount, memo: `Amortización acumulada ${asset.name}` },
      ],
    });

    if (res.success) {
      const nextAcc = Number((Number(asset.accumulatedDepreciation || 0) + amount).toFixed(2));
      asset.accumulatedDepreciation = nextAcc;
      await this.updateFixedAsset(asset.id, { accumulatedDepreciation: nextAcc });
    }

    return res;
  }
}
