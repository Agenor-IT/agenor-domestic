import { describe, expect, it, vi } from 'vitest';
import { buildAgendaItems, buildHomeDueTasks, loadHomeDueTasks } from './HomeDueTasks';
import { DomExpenseDTO } from '../../domain/expenses/DomExpense';
import { PendingBill } from '../../domain/cashflow/MonthlyCashPlan';
const expense:DomExpenseDTO={id:'expense',personaPadreId:42,supplierName:'Comercio',concept:'Servicio',category:'Servicios',
  status:'activo',expenseType:'fijo',baseMonthlyAmount:100,monthlyProjections:{},defaultPaymentMethod:'cash',paymentCondition:'cuenta_corriente',dueDate:'2026-10-27'};
const bill:PendingBill={id:'bill',description:'Factura',amount:100,date:'2026-10-26',dueDate:'2026-10-27',
  expenseId:'expense',budgetMonth:'2026-10',scheduleRevision:0,payments:[]};
describe('Lectura de avisos de Inicio',()=>{
  it('usa el vínculo explícito de presupuesto para no duplicar el aviso estimado',()=>{
    const items=buildHomeDueTasks([expense],[],[bill]);expect(items).toHaveLength(1);expect(items[0].id).toMatch(/^bill:/);
    expect(buildHomeDueTasks([expense],[],[{...bill,payments:[{amount:100,date:'2026-10-27'}]}])).toEqual([]);
  });
  it('no une facturas y presupuestos sólo porque coincidan proveedor o importe',()=>{
    expect(buildHomeDueTasks([expense],[],[{...bill,expenseId:null,budgetMonth:null}])).toHaveLength(2);
  });
  it('consulta todas las fuentes con el mismo titular y conserva avisos antiguos ante una falla parcial',async()=>{
    const sources={expenses:vi.fn(async(_owner:number)=>[expense]),receipts:vi.fn(async(_owner:number)=>[]),
      bills:vi.fn(async(_owner:number):Promise<PendingBill[]>=>{throw Error('offline');})};
    const result=await loadHomeDueTasks(42,sources);expect(result.items).toHaveLength(1);expect(result.error).toContain('incompleta');
    for(const fn of Object.values(sources))expect(fn).toHaveBeenCalledWith(42);
  });
  it('no consulta sin titular y muestra el remanente de una factura pagada parcialmente',async()=>{
    const sources={expenses:vi.fn(async()=>[]),receipts:vi.fn(async()=>[]),bills:vi.fn(async()=>[{...bill,payments:[{amount:40,date:'2026-10-27'}]}])};
    await expect(loadHomeDueTasks(0,sources)).rejects.toThrow();expect(sources.bills).not.toHaveBeenCalled();
    const result=await loadHomeDueTasks(42,sources);expect(result.items[0].detail).toContain('60,00');expect(result.error).toBeUndefined();
  });
  it('construye la agenda unificada con deudas, tarjetas, recordatorio de IPC y recordatorios manuales',()=>{
    const items=buildAgendaItems({
      today:'2026-12-17',
      horizonDays:365,
      expenses:[],
      receipts:[],
      bills:[],
      debts:[{
        id:'d1',
        creditor:'Banco Supervielle',
        type:'Refinanciación',
        openedOn:'2026-12-15',
        balance:1000000,
        status:'active',
        terms:{principal:1000000,months:12,monthlyRate:0,firstDueOn:'2026-12-22',method:'french'},
      }],
      cards:[{id:'c1',name:'Naranja X',closingDay:27,dueDay:10,status:'active'}],
      ipcMonthlyRate:1.53,
      customReminders:[{id:'rem-1',title:'Enviar F2083 a BNA',detail:'Refinanciación',dueDate:'2026-12-18'}],
      completedIds:new Set(['rem-1']),
    });
    expect(items.filter(i=>i.kind==='deuda')).toHaveLength(12);
    expect(items.some(i=>i.kind==='tarjeta' && i.dueDate==='2026-12-27')).toBe(true);
    expect(items.some(i=>i.kind==='ipc' && i.dueDate==='2026-12-15' && i.actionTab==='configuracion')).toBe(true);
    expect(items.some(i=>i.kind==='ipc' && i.dueDate==='2027-11-15')).toBe(true);
    expect(items.find(i=>i.id==='rem-1')?.completed).toBe(true);
  });
  it('marca como pagado automáticamente el vencimiento de tarjeta si ya existe pago_tarjeta en el mes',()=>{
    const items=buildAgendaItems({
      today:'2026-12-17',
      horizonDays:30,
      expenses:[],
      receipts:[],
      bills:[],
      debts:[],
      cards:[{id:'c1',name:'Naranja X',closingDay:27,dueDay:10,status:'active'}],
      transactions:[{
        id:'tx-tc',
        description:'[PAGO TARJETA] Naranja X',
        amount:1517730.03,
        direction:'expense',
        paymentMethod:'C.A. Naranja',
        occurredOn:'2026-12-10',
        operationType:'pago_tarjeta',
      }],
    });
    const due=items.find(i=>i.id==='card-due:c1:2026-12');
    expect(due?.completed).toBe(true);
    expect(due?.detail).toContain('Pagado el 2026-12-10');
  });
});
