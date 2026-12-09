
import React, { useState, useMemo, useEffect } from 'react';
import { AppState, AttendanceRecord, Employee } from '../types';
import { 
  Printer, Search, Calendar, FileText, User, Hash, Smartphone, Database, TableProperties,
  Users, DollarSign, Edit2, Save, Loader2, Clock, CheckCircle2, MapPin, X, BarChart3, Layers, Gift, Wallet
} from 'lucide-react';
import { dbSave, fetchCompleteCompanyData } from '../lib/supabase';

interface AnalyticsProps {
  state: AppState;
  setState: React.Dispatch<React.SetStateAction<AppState>>;
  notify: (msg: string, type?: 'success' | 'error') => void;
}

const Analytics: React.FC<AnalyticsProps> = ({ state, setState, notify }) => {
  const [viewMode, setViewMode] = useState<'employees' | 'production'>('employees');
  const [selectedEmployeeId, setSelectedEmployeeId] = useState('');
  const [searchTerm, setSearchTerm] = useState('');
  const [onlyActive, setOnlyActive] = useState(true);
  const [showPrintView, setShowPrintView] = useState(false);
  const [editingRecordId, setEditingRecordId] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  
  const [editingValue, setEditingValue] = useState('');
  const [editingDiscount, setEditingDiscount] = useState('');
  const [editingBonus, setEditingBonus] = useState('');
  const [editingObservation, setEditingObservation] = useState('');

  const [showFinanceModal, setShowFinanceModal] = useState(false);
  const [financeExitMode, setFinanceExitMode] = useState<'all' | 'bonus_only'>('all');
  const [financeTitle, setFinanceTitle] = useState('');
  const [financeCategory, setFinanceCategory] = useState('');

  const [startDate, setStartDate] = useState(() => {
    const d = new Date();
    return new Date(d.getFullYear(), d.getMonth(), 1).toISOString().split('T')[0];
  });
  const [endDate, setEndDate] = useState(() => {
    const d = new Date();
    return new Date(d.getFullYear(), d.getMonth() + 1, 0).toISOString().split('T')[0];
  });

  const formatMoney = (value: number) => value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  const formatDate = (dateStr: string) => dateStr.split('-').reverse().join('/');
  const isWithinRange = (dateStr: string) => dateStr >= startDate && dateStr <= endDate;

  // Função para formatar números para o CSV (Sem milhar, vírgula decimal)
  const formatNumberForCSV = (value: number, decimals: number = 2) => {
    return value.toLocaleString('pt-BR', {
      useGrouping: false,
      minimumFractionDigits: 0,
      maximumFractionDigits: decimals
    });
  };

  const getVirtualStatus = (record: AttendanceRecord): AttendanceRecord['status'] => {
    if (record.status !== 'absent') return record.status;
    const obs = record.discountObservation || '';
    if (obs.startsWith('[AT]')) return 'atestado';
    if (obs.startsWith('[FJ]')) return 'justified';
    if (obs.startsWith('[FE]')) return 'vacation';
    return 'absent';
  };

  const getStatusShorthand = (virtualStatus: AttendanceRecord['status'], emp: Employee, record: AttendanceRecord) => {
    switch(virtualStatus) {
      case 'present': return 'P';
      case 'partial': return 'H';
      case 'absent': return 'F';
      case 'atestado': return 'AT';
      case 'justified': return 'FJ';
      case 'vacation': return 'FE';
      default: return '-';
    }
  };

  const getStatusColorClass = (virtualStatus: AttendanceRecord['status']) => {
    switch(virtualStatus) {
      case 'present': return 'bg-emerald-50 text-emerald-600';
      case 'partial': return 'bg-amber-50 text-amber-600';
      case 'absent': return 'bg-rose-50 text-rose-600';
      case 'atestado': return 'bg-purple-50 text-purple-600';
      case 'justified': return 'bg-sky-50 text-sky-600';
      case 'vacation': return 'bg-amber-400/10 text-amber-600';
      default: return 'bg-slate-50 text-slate-400';
    }
  };

  const downloadCSV = (filename: string, content: string) => {
    const blob = new Blob(["\ufeff" + content], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement("a");
    const url = URL.createObjectURL(blob);
    link.setAttribute("href", url);
    link.setAttribute("download", `${filename}_${new Date().getTime()}.csv`);
    link.style.visibility = 'hidden';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const exportInventory = () => {
    const headers = ["ID", "ITEM", "CATEGORIA", "QTD ATUAL", "VALOR UN", "TOTAL EM ESTOQUE"];
    const rows = state.inventory.map(i => [
      i.id, 
      i.name, 
      i.category, 
      formatNumberForCSV(i.currentQty, 2), 
      formatNumberForCSV(i.unitValue || 0, 2), 
      formatNumberForCSV((i.currentQty * (i.unitValue || 0)), 2)
    ]);
    const csvContent = [headers, ...rows].map(e => e.join(";")).join("\n");
    downloadCSV("Relatorio_Estoque", csvContent);
  };

  const exportEmployees = () => {
    const headers = ["ID", "NOME", "CARGO", "STATUS", "DIARIA PADRAO", "CPF", "MODALIDADE", "CARGA HORARIA"];
    const rows = state.employees.map(e => [
      e.id, 
      e.name, 
      e.role, 
      e.status, 
      formatNumberForCSV(e.defaultValue || 0, 2), 
      e.cpf || "", 
      e.paymentModality, 
      e.workload || ""
    ]);
    const csvContent = [headers, ...rows].map(e => e.join(";")).join("\n");
    downloadCSV("Relatorio_Equipe", csvContent);
  };

  const exportFinance = () => {
    const headers = ["DATA", "TIPO", "REFERENCIA", "CATEGORIA", "VALOR"];
    const rowsIn = state.cashIn.map(i => [i.date, "ENTRADA", i.reference, i.category, formatNumberForCSV(i.value, 2)]);
    const rowsOut = state.cashOut.map(o => [o.date, "SAIDA", o.reference, o.category, formatNumberForCSV(o.value, 2)]);
    const allRows = [...rowsIn, ...rowsOut].sort((a, b) => String(a[0]).localeCompare(String(b[0])));
    const csvContent = [headers, ...allRows].map(e => e.join(";")).join("\n");
    downloadCSV("Relatorio_Financeiro", csvContent);
  };

  const exportProduction = () => {
    const headers = ["DATA", "O.S.", "TIPO SERVICO", "QUANTIDADE", "VALOR UN", "VALOR TOTAL"];
    const rows: any[] = [];
    state.areas.forEach(area => {
      (area.services || []).forEach(s => {
        rows.push([
          s.serviceDate, 
          area.name, 
          s.type, 
          formatNumberForCSV(s.areaM2, 2), 
          formatNumberForCSV(s.unitValue || 0, 2), 
          formatNumberForCSV(s.totalValue || 0, 2)
        ]);
      });
    });
    const csvContent = [headers, ...rows].sort((a, b) => String(a[0]).localeCompare(String(b[0]))).map(e => e.join(";")).join("\n");
    downloadCSV("Relatorio_Producao", csvContent);
  };

  const refreshData = async () => {
    if (state.currentUser?.companyId) {
      const data = await fetchCompleteCompanyData(state.currentUser.companyId);
      if (data) setState(prev => ({ ...prev, ...data }));
    }
  };

  const filteredEmployees = state.employees.filter(e => {
    const matchesSearch = e.name.toLowerCase().includes(searchTerm.toLowerCase());
    const matchesStatus = onlyActive ? e.status === 'active' : true;
    return matchesSearch && matchesStatus;
  });
  const selectedEmployee = state.employees.find(e => e.id === selectedEmployeeId);
  
  const attendanceHistory = useMemo(() => {
    return state.attendanceRecords
      .filter(r => r.employeeId === selectedEmployeeId && isWithinRange(r.date))
      .sort((a, b) => a.date.localeCompare(b.date));
  }, [state.attendanceRecords, selectedEmployeeId, startDate, endDate]);

  const productionSummary = useMemo(() => {
    const data: any[] = [];
    state.areas.forEach(area => {
        (area.services || []).forEach(s => {
            if (s.serviceDate >= startDate && s.serviceDate <= endDate) {
                data.push({
                    date: s.serviceDate,
                    area: area.name,
                    type: s.type,
                    qty: Number(s.areaM2),
                    val: Number(s.unitValue),
                    total: Number(s.totalValue)
                });
            }
        });
    });
    return data.sort((a, b) => a.date.localeCompare(b.date));
  }, [state.areas, startDate, endDate]);

  const isDailyPaid = (r: AttendanceRecord) => r.paymentStatus === 'pago' || r.paymentStatus === 'diaria_paga';
  const isBonusPaid = (r: AttendanceRecord) => r.paymentStatus === 'pago' || r.paymentStatus === 'bonus_pago';

  // Cálculos de Totais - Ajustado para incluir Bônus e pagamento separado de Bônus
  const { totalBaseValue, totalDiscounts, totalBonuses, totalBonusPaid, totalDailyPending, totalToPay } = useMemo(() => {
    let base = 0;
    let discounts = 0;
    let bonuses = 0;
    let bonusPaid = 0;

    attendanceHistory.forEach(r => {
      const dailyDone = isDailyPaid(r);
      const bonusDone = isBonusPaid(r);

      if (!dailyDone) {
        base += r.value;
        discounts += (r.discountValue || 0);
      }
      if (!bonusDone) {
        bonuses += (r.bonusValue || 0);
      } else {
        bonusPaid += (r.bonusValue || 0);
      }
    });

    const dailyPending = Math.max(0, base - discounts);

    return {
      totalBaseValue: base,
      totalDiscounts: discounts,
      totalBonuses: bonuses,
      totalBonusPaid: bonusPaid,
      totalDailyPending: dailyPending,
      totalToPay: Math.max(0, base + bonuses - discounts)
    };
  }, [attendanceHistory]);

  const handlePrint = () => {
    setShowPrintView(true);
    setTimeout(() => {
      window.print();
      if (selectedEmployee?.paymentModality !== 'CLT' && totalToPay > 0) {
        setFinanceExitMode('all');
        setFinanceTitle(`ACERTO: ${selectedEmployee?.name} - ${formatDate(startDate)} a ${formatDate(endDate)}`);
        setFinanceCategory('Salários');
        setShowFinanceModal(true);
      }
    }, 1000);
  };

  const handleOpenBonusOnlyPaymentModal = () => {
    if (!selectedEmployee || totalBonuses <= 0) return;
    setFinanceExitMode('bonus_only');
    setFinanceTitle(`BÔNUS: ${selectedEmployee.name} - ${formatDate(startDate)} a ${formatDate(endDate)}`);
    setFinanceCategory('Salários');
    setShowFinanceModal(true);
  };

  const handleSaveValue = async (record: AttendanceRecord) => {
    const newVal = parseFloat(editingValue.replace(',', '.'));
    const newDiscount = parseFloat(editingDiscount.replace(',', '.'));
    const newBonus = parseFloat(editingBonus.replace(',', '.'));
    setIsLoading(true);
    try {
      await dbSave('attendance_records', { 
        ...record, 
        value: isNaN(newVal) ? record.value : newVal,
        discountValue: isNaN(newDiscount) ? 0 : newDiscount,
        bonusValue: isNaN(newBonus) ? 0 : newBonus,
        discountObservation: editingObservation
      });
      await refreshData();
      setEditingRecordId(null);
      notify("Alterações salvas!");
    } catch (e) { notify("Erro ao salvar", "error"); } finally { setIsLoading(false); }
  };

  const togglePaymentStatus = async (record: AttendanceRecord) => {
    setIsLoading(true);
    try {
      const newStatus = record.paymentStatus === 'pago' ? 'pendente' : 'pago';
      await dbSave('attendance_records', { ...record, paymentStatus: newStatus });
      await refreshData();
      notify(`Status alterado para ${newStatus === 'pago' ? 'PAGO' : 'PENDENTE'}`);
    } catch (e) { notify("Erro ao alterar status", "error"); } finally { setIsLoading(false); }
  };

  const toggleBonusOnlyPayment = async (record: AttendanceRecord) => {
    if ((record.bonusValue || 0) <= 0) return;
    setIsLoading(true);
    try {
      let newStatus = 'bonus_pago';
      if (record.paymentStatus === 'bonus_pago') {
        newStatus = 'pendente';
      } else if (record.paymentStatus === 'diaria_paga') {
        newStatus = 'pago';
      } else if (record.paymentStatus === 'pago') {
        newStatus = 'diaria_paga';
      }
      await dbSave('attendance_records', { ...record, paymentStatus: newStatus });
      await refreshData();
      notify(
        newStatus === 'bonus_pago'
          ? 'Bônus pago! Diária mantida em aberto.'
          : newStatus === 'pago'
          ? 'Bônus pago (diária já quitada -> registro PAGO)!'
          : 'Pagamento do bônus estornado para pendente.'
      );
    } catch (e) { notify("Erro ao registrar pagamento do bônus", "error"); } finally { setIsLoading(false); }
  };

  const handleMarkBonusOnlyWithoutCashFlow = async () => {
    if (!selectedEmployee) return;
    setIsLoading(true);
    try {
      const updates = attendanceHistory
        .filter(r => !isBonusPaid(r) && (r.bonusValue || 0) > 0)
        .map(record => dbSave('attendance_records', {
          ...record,
          paymentStatus: record.paymentStatus === 'diaria_paga' ? 'pago' : 'bonus_pago'
        }));
      await Promise.all(updates);
      await refreshData();
      setShowFinanceModal(false);
      notify("Bônus marcados como pagos! Diárias mantidas em aberto.");
    } catch (e) {
      notify("Erro ao atualizar bônus", "error");
    } finally {
      setIsLoading(false);
    }
  };

  const handleCreateFinanceExit = async () => {
    if (!selectedEmployee) return;
    setIsLoading(true);
    try {
      const exitValue = financeExitMode === 'bonus_only' ? totalBonuses : totalToPay;
      await dbSave('cash_flow', {
        companyId: state.currentUser?.companyId,
        type: 'out',
        value: exitValue,
        date: new Date().toISOString().split('T')[0],
        reference: financeTitle || (financeExitMode === 'bonus_only' ? `BÔNUS: ${selectedEmployee.name}` : `ACERTO: ${selectedEmployee.name}`),
        category: financeCategory || 'Salários'
      });
      
      if (financeExitMode === 'bonus_only') {
        const updates = attendanceHistory
          .filter(r => !isBonusPaid(r) && (r.bonusValue || 0) > 0)
          .map(record => dbSave('attendance_records', {
            ...record,
            paymentStatus: record.paymentStatus === 'diaria_paga' ? 'pago' : 'bonus_pago'
          }));
        await Promise.all(updates);
        notify("Pagamento apenas de bônus registrado! Diárias seguem em aberto.");
      } else {
        // Marca como pago apenas os que estavam pendentes
        const updates = attendanceHistory
          .filter(r => r.paymentStatus !== 'pago')
          .map(record => dbSave('attendance_records', { ...record, paymentStatus: 'pago' }));
        await Promise.all(updates);
        notify("Saída financeira registrada!");
      }
      
      await refreshData();
      setShowFinanceModal(false);
    } catch (e: any) { notify("Falha ao registrar acerto.", "error"); } finally { setIsLoading(false); }
  };

  return (
    <div className="space-y-6">
      <header className="flex flex-col md:flex-row md:items-center justify-between gap-4 print:hidden">
        <div className="min-w-0">
          <h2 className="text-xl font-black text-[#2d1106] tracking-tight uppercase truncate">Auditoria & Relatórios</h2>
          <p className="text-[10px] text-[#b0551f] font-black uppercase tracking-widest truncate">Sincronização Cloud Forttiva</p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex bg-[#eadfce] p-1 rounded-xl">
             <button onClick={() => setViewMode('employees')} className={`px-4 py-2 rounded-lg text-[9px] font-black uppercase transition-all whitespace-nowrap ${viewMode === 'employees' ? 'bg-[#2d1106] text-[#e06c32] shadow-sm' : 'text-[#6b2e0c]/75 hover:text-[#2d1106]'}`}>Acertos de Equipe</button>
             <button onClick={() => setViewMode('production')} className={`px-4 py-2 rounded-lg text-[9px] font-black uppercase transition-all whitespace-nowrap ${viewMode === 'production' ? 'bg-[#2d1106] text-[#e06c32] shadow-sm' : 'text-[#6b2e0c]/75 hover:text-[#2d1106]'}`}>Relatório Produção</button>
          </div>
          <div className="flex items-center gap-2 bg-white border border-[#e9c79b]/60 p-2 rounded-xl shadow-sm text-[#2d1106]">
            <Calendar size={14} className="text-[#b0551f] shrink-0" />
            <input type="date" value={startDate} onChange={e => setStartDate(e.target.value)} className="text-[10px] font-black uppercase bg-transparent outline-none" />
            <span className="text-[#e9c79b]">|</span>
            <input type="date" value={endDate} onChange={e => setEndDate(e.target.value)} className="text-[10px] font-black uppercase bg-transparent outline-none" />
          </div>
        </div>
      </header>

      <section className="bg-[#2d1106] text-white rounded-[32px] p-6 shadow-2xl relative overflow-hidden print:hidden border border-[#6b2e0c]">
         <div className="relative z-10">
            <h3 className="text-[10px] font-black uppercase tracking-[0.2em] flex items-center gap-3 mb-5 text-[#e9c79b]">
              <Database size={16} className="text-[#e06c32]"/> Central de Dados e Exportação (CSV)
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
               <button onClick={exportInventory} className="bg-white/5 border border-white/10 p-4 rounded-2xl flex items-center gap-4 transition-all hover:bg-[#6b2e0c] hover:border-[#e06c32]/40 group">
                  <TableProperties size={18} className="text-[#e06c32] shrink-0"/><div className="text-left min-w-0"><span className="text-[10px] font-black uppercase block truncate">Estoque</span><span className="text-[8px] font-bold opacity-40 uppercase truncate">Materiais</span></div>
               </button>
               <button onClick={exportEmployees} className="bg-white/5 border border-white/10 p-4 rounded-2xl flex items-center gap-4 transition-all hover:bg-[#6b2e0c] hover:border-[#e06c32]/40 group">
                  <Users size={18} className="text-[#e06c32] shrink-0"/><div className="text-left min-w-0"><span className="text-[10px] font-black uppercase block truncate">Equipe</span><span className="text-[8px] font-bold opacity-40 uppercase truncate">Colaboradores</span></div>
               </button>
               <button onClick={exportFinance} className="bg-white/5 border border-white/10 p-4 rounded-2xl flex items-center gap-4 transition-all hover:bg-[#6b2e0c] hover:border-[#e06c32]/40 group">
                  <DollarSign size={18} className="text-[#e06c32] shrink-0"/><div className="text-left min-w-0"><span className="text-[10px] font-black uppercase block truncate">Financeiro</span><span className="text-[8px] font-bold opacity-40 uppercase truncate">Fluxo Caixa</span></div>
               </button>
               <button onClick={exportProduction} className="bg-white/5 border border-white/10 p-4 rounded-2xl flex items-center gap-4 transition-all hover:bg-[#6b2e0c] hover:border-[#e06c32]/40 group">
                  <MapPin size={18} className="text-[#e06c32] shrink-0"/><div className="text-left min-w-0"><span className="text-[10px] font-black uppercase block truncate">Produção</span><span className="text-[8px] font-bold opacity-40 uppercase truncate">Metragens Campo</span></div>
               </button>
            </div>
         </div>
      </section>

      {viewMode === 'employees' ? (
        <div className="grid grid-cols-1 lg:grid-cols-4 gap-6 print:hidden">
          <div className="bg-white border border-[#e9c79b]/50 rounded-[32px] overflow-hidden shadow-sm lg:col-span-1 h-[calc(100vh-320px)] min-h-[500px] flex flex-col transition-all">
            <div className="p-5 border-b border-[#e9c79b]/30 bg-[#f4eddf]/40">
               <div className="relative">
                  <Search className="absolute left-5 top-1/2 -translate-y-1/2 text-[#b0551f]/60" size={20} />
                  <input className="w-full bg-white border-2 border-[#e9c79b]/50 pl-14 pr-4 py-5 rounded-[24px] text-[13px] font-black uppercase text-[#2d1106] outline-none focus:border-[#2d1106] focus:bg-white transition-all shadow-sm" placeholder="BUSCAR NOME..." value={searchTerm} onChange={e => setSearchTerm(e.target.value)} />
               </div>
               <div className="mt-4 flex items-center justify-between px-1">
                  <label className="flex items-center gap-2 cursor-pointer group">
                    <div className={`w-5 h-5 rounded flex items-center justify-center transition-all border-2 ${onlyActive ? 'bg-[#6b2e0c] border-[#6b2e0c]' : 'bg-white border-[#e9c79b]'}`}>
                      <input 
                        type="checkbox" 
                        checked={onlyActive} 
                        onChange={e => setOnlyActive(e.target.checked)}
                        className="hidden"
                      />
                      {onlyActive && <CheckCircle2 size={14} className="text-white" />}
                    </div>
                    <span className="text-[10px] font-black text-[#6b2e0c]/75 uppercase tracking-widest group-hover:text-[#2d1106] transition-colors">Apenas Ativos</span>
                  </label>
                  <span className="text-[9px] font-bold text-[#b0551f] uppercase">{filteredEmployees.length} Resultados</span>
               </div>
            </div>
            <div className="flex-1 overflow-y-auto p-2 space-y-1 scrollbar-hide">
               {filteredEmployees.map(emp => (
                 <button key={emp.id} onClick={() => setSelectedEmployeeId(emp.id)} className={`w-full flex items-center p-5 rounded-[22px] text-left transition-all border-l-[4px] ${selectedEmployeeId === emp.id ? 'bg-[#2d1106] text-white shadow-xl border-[#e06c32] translate-x-1' : 'hover:bg-[#f4eddf]/60 text-[#2d1106]/80 border-transparent'}`}>
                    <div className="min-w-0">
                       <p className="text-[11px] font-black uppercase truncate tracking-tight flex items-center gap-2">{emp.paymentModality === 'CLT' && <Clock size={10} className={selectedEmployeeId === emp.id ? 'text-[#e06c32]' : 'text-[#b0551f]'} />}{emp.name}</p>
                       <p className={`text-[9px] font-bold uppercase tracking-[0.1em] mt-0.5 ${selectedEmployeeId === emp.id ? 'text-[#e9c79b]' : 'text-[#6b2e0c]/60'}`}>{emp.role} • {emp.paymentModality}</p>
                    </div>
                 </button>
               ))}
            </div>
          </div>

          <div className="lg:col-span-3">
             {selectedEmployee ? (
               <div className="bg-white rounded-[32px] border border-[#e9c79b]/50 shadow-sm overflow-hidden animate-in slide-in-from-right-4 duration-300 h-full flex flex-col">
                  <div className="p-8 bg-[#2d1106] text-white space-y-6 border-b border-[#6b2e0c]">
                     <div className="flex flex-col md:flex-row justify-between gap-6">
                        <div className="flex-1 space-y-4">
                           <div className="flex items-center gap-3">
                              <div className="p-3 bg-white/10 rounded-2xl border border-[#e9c79b]/15"><User size={20} className="text-[#e06c32]" /></div>
                              <div><h4 className="text-xl font-black uppercase leading-tight tracking-tight">{selectedEmployee.name}</h4><p className="text-[10px] font-black text-[#e9c79b] uppercase tracking-widest">{selectedEmployee.role} • {selectedEmployee.paymentModality}</p></div>
                           </div>
                           <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                              <div className="text-[10px] text-[#e9c79b]/70 font-bold uppercase tracking-widest flex items-center gap-2"><Hash size={12} className="shrink-0"/> CPF: <span className="text-white">{selectedEmployee.cpf || '--'}</span></div>
                              <div className="text-[10px] text-[#e9c79b]/70 font-bold uppercase tracking-widest flex items-center gap-2"><Smartphone size={12} className="shrink-0"/> CONTATO: <span className="text-white">{selectedEmployee.phone || '--'}</span></div>
                              <div className="text-[10px] text-[#e9c79b]/70 font-bold uppercase tracking-widest flex items-center gap-2 sm:col-span-2"><Wallet size={12} className="shrink-0"/> CHAVE PIX: <span className="text-white">{selectedEmployee.pixKey || '--'}</span></div>
                              {selectedEmployee.paymentModality === 'CLT' && (<div className="text-[10px] text-[#e9c79b] font-black uppercase sm:col-span-2 flex items-center gap-2"><Clock size={12} className="text-[#e06c32] shrink-0"/> JORNADA: {selectedEmployee.workload} ({selectedEmployee.startTime} às {selectedEmployee.endTime})</div>)}
                           </div>
                        </div>
                        <div className="md:w-72 bg-[#220c04]/80 p-6 rounded-[32px] border border-[#e9c79b]/15 flex flex-col justify-center text-center">
                           {selectedEmployee.paymentModality !== 'CLT' ? (
                             <>
                                <p className="text-[9px] font-black text-[#e9c79b]/80 uppercase tracking-[0.2em] mb-1">Total Líquido Pendente</p>
                                <h2 className="text-3xl font-black text-[#e9c79b] tracking-tighter">{formatMoney(totalToPay)}</h2>
                                {(totalBonuses > 0 || totalBonusPaid > 0) && (
                                  <div className="mt-2 pt-2 border-t border-white/10 space-y-0.5 text-[9px] font-bold uppercase">
                                    <p className="text-[#f4eddf]/80">Diárias em aberto: <span className="text-white font-black">{formatMoney(totalDailyPending)}</span></p>
                                    <p className="text-amber-300">Bônus pendente: <span className="font-black">{formatMoney(totalBonuses)}</span></p>
                                    {totalBonusPaid > 0 && (
                                      <p className="text-emerald-400">Bônus já pago: <span className="font-black">{formatMoney(totalBonusPaid)}</span></p>
                                    )}
                                  </div>
                                )}
                             </>
                           ) : (
                             <>
                                <p className="text-[9px] font-black text-[#e06c32] uppercase tracking-[0.2em] mb-1">Ponto Mensalista</p>
                                <h2 className="text-xl font-black text-white uppercase tracking-tighter">Ficha CLT</h2>
                             </>
                           )}
                           <button onClick={handlePrint} className="mt-4 w-full bg-[#f4eddf] text-[#2d1106] py-3.5 rounded-2xl font-black uppercase text-[10px] tracking-widest flex items-center justify-center gap-2 hover:bg-[#e06c32] hover:text-white transition-all shadow-xl active:scale-95"><Printer size={16} /> GERAR PDF / IMPRIMIR</button>
                           {selectedEmployee.paymentModality !== 'CLT' && totalBonuses > 0 && (
                             <button
                               type="button"
                               onClick={handleOpenBonusOnlyPaymentModal}
                               className="mt-2 w-full bg-emerald-600 hover:bg-emerald-500 text-white py-2.5 px-3 rounded-2xl font-black uppercase text-[9px] tracking-wider flex items-center justify-center gap-1.5 shadow-lg transition-all active:scale-95"
                               title="Pagar apenas os bônus em aberto e deixar as diárias pendentes"
                             >
                               <Gift size={14} /> PAGAR SÓ BÔNUS ({formatMoney(totalBonuses)})
                             </button>
                           )}
                        </div>
                     </div>
                  </div>
                  <div className="flex-1 overflow-y-auto scrollbar-hide">
                     <table className="w-full text-left">
                        <thead className="bg-[#f4eddf]/50 text-[9px] uppercase text-[#6b2e0c] font-black border-b border-[#e9c79b]/40 sticky top-0 z-10">
                           <tr>
                             <th className="px-8 py-4">Data</th>
                             <th className="px-8 py-4 text-center">Freq.</th>
                             {selectedEmployee.paymentModality === 'CLT' ? (
                               <th className="px-8 py-4 text-center">Horários (E-S.INT-R.INT-SF)</th>
                             ) : (
                               <>
                                 <th className="px-8 py-4 text-right">Base</th>
                                 <th className="px-8 py-4 text-right">Bônus</th>
                                 <th className="px-8 py-4 text-right">Desc.</th>
                               </>
                             )}
                             <th className="px-8 py-4 text-left">Observação</th>
                             {selectedEmployee.paymentModality !== 'CLT' && (<th className="px-8 py-4 text-center">Pagamento</th>)}
                             <th className="px-8 py-4 text-right">Ação</th>
                           </tr>
                        </thead>
                        <tbody className="divide-y divide-[#e9c79b]/20 text-[11px] font-black uppercase text-[#2d1106]">
                           {attendanceHistory.map(h => {
                               const isEditing = editingRecordId === h.id;
                               const virtualStatus = getVirtualStatus(h);
                               const shorthand = getStatusShorthand(virtualStatus, selectedEmployee, h);
                               const colorClass = getStatusColorClass(virtualStatus);
                               return (
                                 <tr key={h.id} className="hover:bg-[#f4eddf]/30 transition-colors">
                                    <td className="px-8 py-3 text-[#6b2e0c]/75">{formatDate(h.date)}</td>
                                    <td className="px-8 py-3 text-center">
                                       <span className={`px-4 py-1.5 rounded-xl text-[9px] font-black shadow-sm ${colorClass}`}>
                                          {shorthand}
                                       </span>
                                    </td>
                                    {selectedEmployee.paymentModality === 'CLT' ? (
                                      <td className="px-8 py-3 text-center font-bold text-[#6b2e0c]/60 text-[9px]">
                                        {h.clockIn ? `${h.clockIn} | ${h.breakStart || '--'} | ${h.breakEnd || '--'} | ${h.clockOut || '--'}` : '--'}
                                      </td>
                                    ) : (
                                      <>
                                        <td className="px-8 py-3 text-right">
                                          {isEditing ? (
                                            <input className="w-20 bg-white border border-[#e9c79b] p-2 rounded-lg text-[10px] font-black text-right focus:border-[#2d1106] outline-none" value={editingValue} onChange={e => setEditingValue(e.target.value)} />
                                          ) : (
                                            <span className="font-bold">{formatMoney(h.value)}</span>
                                          )}
                                        </td>
                                        <td className="px-8 py-3 text-right text-emerald-600">
                                          {isEditing ? (
                                            <input className="w-20 bg-white border border-[#e9c79b] p-2 rounded-lg text-[10px] font-black text-right focus:border-[#2d1106] outline-none" value={editingBonus} onChange={e => setEditingBonus(e.target.value)} />
                                          ) : (
                                            <div className="flex flex-col items-end">
                                              <span>+ {formatMoney(h.bonusValue || 0)}</span>
                                              {(h.bonusValue || 0) > 0 && isBonusPaid(h) && (
                                                <span className="text-[7px] font-black text-emerald-700 bg-emerald-100 px-1.5 py-0.5 rounded uppercase mt-0.5">
                                                  Bônus Pago
                                                </span>
                                              )}
                                            </div>
                                          )}
                                        </td>
                                        <td className="px-8 py-3 text-right text-rose-500">
                                          {isEditing ? (
                                            <input className="w-20 bg-white border border-[#e9c79b] p-2 rounded-lg text-[10px] font-black text-right focus:border-[#2d1106] outline-none" value={editingDiscount} onChange={e => setEditingDiscount(e.target.value)} />
                                          ) : (
                                            `- ${formatMoney(h.discountValue || 0)}`
                                          )}
                                        </td>
                                      </>
                                    )}
                                    <td className="px-8 py-3 text-left">{isEditing ? (<input className="w-full min-w-[150px] bg-white border border-[#e9c79b] p-2 rounded-lg text-[10px] font-black uppercase focus:border-[#2d1106] outline-none" placeholder="OBS..." value={editingObservation} onChange={e => setEditingObservation(e.target.value)} />) : (<span className="text-[9px] text-[#6b2e0c]/60 italic lowercase">{h.discountObservation || '--'}</span>)}</td>
                                    {selectedEmployee.paymentModality !== 'CLT' && (
                                      <td className="px-8 py-3 text-center">
                                        <div className="flex flex-col items-center gap-1">
                                          <button
                                            onClick={() => togglePaymentStatus(h)}
                                            className={`px-3 py-1.5 rounded-xl text-[8px] font-black transition-all whitespace-nowrap ${
                                              h.paymentStatus === 'pago'
                                                ? 'bg-emerald-600 text-white'
                                                : h.paymentStatus === 'bonus_pago'
                                                ? 'bg-amber-100 text-amber-800 border border-amber-300'
                                                : h.paymentStatus === 'diaria_paga'
                                                ? 'bg-emerald-100 text-emerald-800 border border-emerald-300'
                                                : 'bg-amber-100 text-amber-600'
                                            }`}
                                            title={h.paymentStatus === 'bonus_pago' ? 'Diária em aberto — clique para quitar tudo' : 'Alternar pagamento total'}
                                          >
                                            {h.paymentStatus === 'pago'
                                              ? 'PAGO'
                                              : h.paymentStatus === 'bonus_pago'
                                              ? 'DIÁRIA EM ABERTO'
                                              : h.paymentStatus === 'diaria_paga'
                                              ? 'DIÁRIA PAGA'
                                              : 'PENDENTE'}
                                          </button>
                                          {(h.bonusValue || 0) > 0 && (
                                            <button
                                              type="button"
                                              onClick={() => toggleBonusOnlyPayment(h)}
                                              className={`px-2.5 py-1 rounded-lg text-[7px] font-black uppercase transition-all whitespace-nowrap flex items-center gap-1 ${
                                                isBonusPaid(h)
                                                  ? 'bg-emerald-100 text-emerald-800 border border-emerald-300 hover:bg-emerald-200'
                                                  : 'bg-[#f4eddf] text-[#6b2e0c] border border-[#e9c79b] hover:bg-[#e06c32] hover:text-white'
                                              }`}
                                              title={isBonusPaid(h) ? 'Bônus pago (clique para estornar)' : 'Pagar apenas o bônus e deixar a diária em aberto'}
                                            >
                                              <Gift size={9} />
                                              {isBonusPaid(h) ? 'BÔNUS PAGO' : 'PAGAR SÓ BÔNUS'}
                                            </button>
                                          )}
                                        </div>
                                      </td>
                                    )}
                                    <td className="px-8 py-3 text-right">{isEditing ? (<button onClick={() => handleSaveValue(h)} className="p-1.5 text-emerald-600 bg-emerald-50 rounded-lg"><Save size={14}/></button>) : (<button onClick={() => { setEditingRecordId(h.id); setEditingValue(String(h.value)); setEditingDiscount(String(h.discountValue || 0)); setEditingBonus(String(h.bonusValue || 0)); setEditingObservation(h.discountObservation || ''); }} className="p-1.5 text-[#b0551f]/50 hover:text-[#e06c32] transition-colors"><Edit2 size={12}/></button>)}</td>
                                 </tr>
                               );
                             })
                           }
                        </tbody>
                     </table>
                  </div>
               </div>
             ) : (
               <div className="h-full flex flex-col items-center justify-center bg-[#f4eddf]/50 border-2 border-dashed border-[#e9c79b] rounded-[40px] p-20 text-center opacity-70"><FileText size={48} className="text-[#b0551f]/50 mb-6" /><h3 className="text-sm font-black text-[#6b2e0c] uppercase tracking-[0.3em]">Auditoria de Equipe</h3><p className="text-[10px] font-bold text-[#b0551f] uppercase mt-2">Selecione um colaborador para ver o acerto detalhado.</p></div>
             )}
          </div>
        </div>
      ) : (
        <div className="bg-white rounded-[32px] border border-[#e9c79b]/50 shadow-sm overflow-hidden animate-in fade-in duration-300">
           <div className="p-6 bg-[#f4eddf]/60 border-b border-[#e9c79b]/40 flex justify-between items-center">
              <h3 className="text-[10px] font-black uppercase text-[#2d1106] tracking-widest flex items-center gap-2"><BarChart3 size={16} className="text-[#e06c32]"/> Visão de Produção Consolidada</h3>
              <span className="text-[9px] font-black uppercase text-[#b0551f]">{productionSummary.length} Lançamentos no período</span>
           </div>
           <div className="overflow-x-auto">
              <table className="w-full text-left">
                 <thead className="bg-[#f4eddf]/40 text-[9px] uppercase text-[#6b2e0c] font-black border-b border-[#e9c79b]/40">
                    <tr>
                       <th className="px-8 py-5">Data do Serviço</th>
                       <th className="px-8 py-5">Área / O.S.</th>
                       <th className="px-8 py-5">Serviço</th>
                       <th className="px-8 py-5 text-right">Quantidade</th>
                       <th className="px-8 py-5 text-right">V. Unitário</th>
                       <th className="px-8 py-5 text-right">V. Bruto</th>
                    </tr>
                 </thead>
                 <tbody className="divide-y divide-[#e9c79b]/20 text-[11px] font-black uppercase text-[#2d1106]">
                    {productionSummary.length === 0 ? (
                        <tr><td colSpan={6} className="px-8 py-20 text-center text-[#b0551f]/60 italic">Nenhum dado de produção para este intervalo de datas</td></tr>
                    ) : (
                        productionSummary.map((s, idx) => (
                            <tr key={idx} className="hover:bg-[#f4eddf]/30 transition-colors">
                                <td className="px-8 py-4 text-[#6b2e0c]/75">{formatDate(s.date)}</td>
                                <td className="px-8 py-4 text-[#2d1106]">{s.area}</td>
                                <td className="px-8 py-4"><span className="bg-[#f4eddf] text-[#6b2e0c] px-3 py-1 rounded-lg text-[9px]">{s.type}</span></td>
                                <td className="px-8 py-4 text-right">{s.qty.toLocaleString('pt-BR')} {s.type.includes('KM') ? 'KM' : 'm²'}</td>
                                <td className="px-8 py-4 text-right text-[#6b2e0c]/60">{formatMoney(s.val)}</td>
                                <td className="px-8 py-4 text-right text-[#b0551f] font-black">{formatMoney(s.total)}</td>
                            </tr>
                        ))
                    )}
                 </tbody>
                 {productionSummary.length > 0 && (
                     <tfoot className="bg-[#2d1106] text-white font-black text-sm">
                        <tr>
                           <td colSpan={5} className="px-8 py-5 text-right uppercase text-[9px] tracking-widest text-[#e9c79b]">Faturamento Consolidado do Período:</td>
                           <td className="px-8 py-5 text-right text-[#e9c79b]">{formatMoney(productionSummary.reduce((acc, s) => acc + s.total, 0))}</td>
                        </tr>
                     </tfoot>
                 )}
              </table>
           </div>
        </div>
      )}

      {showPrintView && selectedEmployee && (
        <div className="fixed inset-0 z-[1000] bg-white text-[#2d1106] font-sans print-view-container overflow-y-auto">
           <style>{`
             @media print { 
               @page { margin: 1.5cm; size: A4 portrait; }
               html, body { background: white !important; color: black !important; }
               body * { visibility: hidden; }
               .print-view-container, .print-view-container * { visibility: visible; }
               .print-view-container { 
                 position: static !important; 
                 display: block !important;
                 width: 100% !important; 
                 margin: 0 !important; 
                 padding: 0 !important; 
                 background: white !important;
                 overflow: visible !important;
               }
               .no-print { display: none !important; }
               .sheet { 
                 background: white !important;
                 box-shadow: none !important; 
                 margin: 0 !important; 
                 width: 100% !important; 
                 padding: 0 !important; 
                 border: none !important; 
                 min-height: auto !important;
               }
               * { -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
               table { width: 100%; border-collapse: collapse; page-break-inside: auto; background: white !important; }
               tr { page-break-inside: avoid; page-break-after: auto; }
               th, td { border: 1px solid #d6c6b2; padding: 6px 4px; font-size: 8px; background: white !important; }
               thead { display: table-header-group; background-color: #f4eddf !important; }
               .avoid-break { break-inside: avoid; page-break-inside: avoid; }
             }
             @media screen {
                .print-view-container { display: flex; align-items: flex-start; justify-content: center; padding: 40px; background: rgba(31,11,4,0.88); backdrop-filter: blur(10px); }
                .sheet { background: white; margin: 0 auto; padding: 1.5cm; width: 210mm; min-height: 297mm; box-shadow: 0 0 50px rgba(0,0,0,0.5); border-radius: 4px; }
             }
           `}</style>
           <div className="sheet">
              <button onClick={() => setShowPrintView(false)} className="no-print absolute top-8 right-8 bg-rose-600 text-white px-8 py-4 rounded-2xl font-black text-[11px] uppercase tracking-widest shadow-2xl hover:bg-[#2d1106] transition-all z-[1100] flex items-center gap-2"><X size={18}/> FECHAR</button>
              
              {/* Header Empresa */}
              <div className="border-b-4 border-[#2d1106] pb-6 mb-6 flex justify-between items-start avoid-break">
                <div className="space-y-1">
                  <h1 className="text-2xl font-black uppercase tracking-tighter text-[#2d1106]">{(state.company?.name && !/f[o]*r?t+iva\s+servi[cç](?:e|o|os)/i.test(state.company.name)) ? state.company.name : "FORTTIVA"}</h1>
                  <p className="text-[9px] font-bold text-[#b0551f] italic">Força e eficiência em campo.</p>
                  <p className="text-[8px] font-bold text-[#6b2e0c]/75 uppercase leading-relaxed max-w-xs">{state.company?.address}</p>
                </div>
                <div className="text-right uppercase">
                  <div className="bg-[#2d1106] text-white px-4 py-2 mb-2 inline-block border-l-4 border-[#e06c32]"><h2 className="text-[11px] font-black tracking-widest">Ficha de Acerto de Jornada</h2></div>
                  <p className="text-[9px] font-bold text-[#6b2e0c]">Referência: {formatDate(startDate)} a {formatDate(endDate)}</p>
                </div>
              </div>

              {/* Dados do Colaborador - Cabeçalho Detalhado */}
              <div className="grid grid-cols-3 gap-4 mb-6 avoid-break">
                <div className="col-span-2 bg-[#f4eddf]/60 p-4 rounded-2xl border border-[#e9c79b]/60">
                  <p className="text-[7px] font-black text-[#b0551f] uppercase mb-1">Dados Profissionais</p>
                  <div className="grid grid-cols-2 gap-y-2">
                    <div>
                      <p className="text-[10px] font-black uppercase text-[#2d1106] leading-none">{selectedEmployee.name}</p>
                      <p className="text-[8px] font-bold text-[#6b2e0c]/75 uppercase mt-1">{selectedEmployee.role}</p>
                    </div>
                    <div>
                      <p className="text-[8px] font-bold text-[#6b2e0c]/75 uppercase"><span className="font-black text-[#2d1106]">CPF:</span> {selectedEmployee.cpf || '--'}</p>
                      <p className="text-[8px] font-bold text-[#6b2e0c]/75 uppercase mt-1"><span className="font-black text-[#2d1106]">CONTATO:</span> {selectedEmployee.phone || '--'}</p>
                      <p className="text-[8px] font-bold text-[#6b2e0c]/75 uppercase mt-1"><span className="font-black text-[#2d1106]">CHAVE PIX:</span> {selectedEmployee.pixKey || '--'}</p>
                    </div>
                  </div>
                  <div className="mt-3 pt-3 border-t border-[#e9c79b]/50">
                    <p className="text-[8px] font-bold text-[#6b2e0c]/75 uppercase"><span className="font-black text-[#2d1106]">Endereço:</span> {selectedEmployee.address || 'Não informado'}</p>
                  </div>
                </div>

                <div className="bg-[#f4eddf]/60 p-4 rounded-2xl border border-[#e9c79b]/60 flex flex-col justify-center">
                  <p className="text-[7px] font-black text-[#b0551f] uppercase mb-1">Regime de : </p>
                  <p className="text-[10px] font-black uppercase text-[#6b2e0c] leading-none">{selectedEmployee.paymentModality}</p>
                  {selectedEmployee.paymentModality === 'CLT' && (
                    <div className="mt-2 space-y-1">
                      <p className="text-[7px] font-bold text-[#6b2e0c]/75 uppercase">Jornada: {selectedEmployee.workload}</p>
                      <p className="text-[7px] font-bold text-[#6b2e0c]/75 uppercase">Turno: {selectedEmployee.startTime} às {selectedEmployee.endTime}</p>
                    </div>
                  )}
                </div>
              </div>

              {/* Tabela de Lançamentos Detalhada */}
              <table className="w-full text-left uppercase">
                <thead>
                  <tr className="bg-[#f4eddf] text-[8px] font-black text-[#2d1106]">
                    <th className="p-2 border-[#e9c79b]">Data</th>
                    <th className="p-2 border-[#e9c79b] text-center">FREQUÊNCIA</th>
                    {selectedEmployee.paymentModality === 'CLT' ? (
                      <>
                        <th className="p-2 border-[#e9c79b] text-center">Entrada</th>
                        <th className="p-2 border-[#e9c79b] text-center">S. Intervalo</th>
                        <th className="p-2 border-[#e9c79b] text-center">R. Intervalo</th>
                        <th className="p-2 border-[#e9c79b] text-center">Saída Final</th>
                      </>
                    ) : (
                      <>
                        <th className="p-2 border-[#e9c79b] text-right">V. Base</th>
                        <th className="p-2 border-[#e9c79b] text-right">Bônus</th>
                        <th className="p-2 border-[#e9c79b] text-right">Desconto</th>
                        <th className="p-2 border-[#e9c79b] text-right">Líquido</th>
                      </>
                    )}
                    <th className="p-2 border-[#e9c79b]">Observação</th>
                  </tr>
                </thead>
                <tbody className="text-[8px] font-bold text-[#2d1106]/85">
                  {attendanceHistory.map(h => {
                    const virtualStatus = getVirtualStatus(h);
                    const shorthand = getStatusShorthand(virtualStatus, selectedEmployee, h);
                    const isPaid = h.paymentStatus === 'pago';
                    const bonusPaidRow = isBonusPaid(h);
                    const dailyPaidRow = isDailyPaid(h);
                    const pendingRowNet = Math.max(
                      0,
                      (!dailyPaidRow ? h.value - (h.discountValue || 0) : 0) + (!bonusPaidRow ? (h.bonusValue || 0) : 0)
                    );
                    return (
                      <tr key={h.id} className={isPaid ? 'opacity-50 grayscale' : ''}>
                        <td className="p-2 border-[#e9c79b]/60 bg-[#f4eddf]/30">
                          {formatDate(h.date)} {isPaid && '(PAGO)'} {!isPaid && h.paymentStatus === 'bonus_pago' && '(BÔNUS PAGO)'} {!isPaid && h.paymentStatus === 'diaria_paga' && '(DIÁRIA PAGA)'}
                        </td>
                        <td className="p-2 text-center font-black">{shorthand}</td>
                        {selectedEmployee.paymentModality === 'CLT' ? (
                          <>
                            <td className="p-2 border-[#e9c79b]/60 text-center">{h.clockIn || '--'}</td>
                            <td className="p-2 border-[#e9c79b]/60 text-center">{h.breakStart || '--'}</td>
                            <td className="p-2 border-[#e9c79b]/60 text-center">{h.breakEnd || '--'}</td>
                            <td className="p-2 border-[#e9c79b]/60 text-center">{h.clockOut || '--'}</td>
                          </>
                        ) : (
                          <>
                            <td className="p-2 border-[#e9c79b]/60 text-right">{formatMoney(h.value)}</td>
                            <td className="p-2 border-[#e9c79b]/60 text-right text-emerald-600">
                              {formatMoney(h.bonusValue || 0)}{bonusPaidRow && (h.bonusValue || 0) > 0 && !isPaid ? ' (PAGO)' : ''}
                            </td>
                            <td className="p-2 border-[#e9c79b]/60 text-right text-rose-600">{formatMoney(h.discountValue || 0)}</td>
                            <td className="p-2 border-[#e9c79b]/60 text-right font-black">{formatMoney(isPaid ? (h.value + (h.bonusValue || 0) - (h.discountValue || 0)) : pendingRowNet)}</td>
                          </>
                        )}
                        <td className="p-2 italic lowercase text-[7px] text-[#6b2e0c]/70 truncate max-w-[150px]">{h.discountObservation || '--'}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>

              <div className="avoid-break">
                {/* Resumo Financeiro no Rodapé - Apenas Pendentes */}
                {selectedEmployee.paymentModality !== 'CLT' && (
                  <div className="mt-2 flex justify-end">
                    <div className="w-full max-w-[240px]">
                      <div className="bg-[#2d1106] p-3 rounded-2xl text-white shadow-xl grid grid-cols-2 gap-3 items-center border border-[#6b2e0c] print:bg-white print:text-black print:border-[#2d1106] print:border-2">
                          <div className="space-y-2">
                            <div>
                                <p className="text-[6px] font-black uppercase text-[#e9c79b]/70 tracking-widest mb-0.5 print:text-[#6b2e0c]">Base + Bônus (+)</p>
                                <p className="text-[10px] font-black tracking-tight">{formatMoney(totalBaseValue + totalBonuses)}</p>
                            </div>
                            <div className="pt-2 border-t border-white/10 print:border-[#e9c79b]">
                                <p className="text-[6px] font-black uppercase text-rose-400 tracking-widest mb-0.5 print:text-rose-600">Descontos (-) </p>
                                <p className="text-[10px] font-black text-rose-400 tracking-tight print:text-rose-600">{formatMoney(totalDiscounts)}</p>
                            </div>
                          </div>
                          <div className="bg-[#220c04]/80 p-2 rounded-xl flex flex-col justify-center text-center border border-[#e9c79b]/15 print:bg-[#f4eddf] print:border-[#e9c79b]">
                            <p className="text-[6px] font-black uppercase text-[#e06c32] tracking-widest mb-1 print:text-[#b0551f]">Líquido a Pagar</p>
                            <h2 className="text-lg font-black text-[#e9c79b] tracking-tighter leading-none print:text-[#2d1106]">{formatMoney(totalToPay)}</h2>
                          </div>
                      </div>
                    </div>
                  </div>
                )}

                {/* Assinaturas */}
                <div className="mt-20 pt-12 grid grid-cols-2 gap-24 text-center">
                  <div className="space-y-2">
                    <div className="border-t-2 border-[#2d1106] pt-3 text-[10px] font-black uppercase">{selectedEmployee.name}</div>
                    <p className="text-[6px] font-bold text-[#6b2e0c]/70">Assinatura do Colaborador</p>
                  </div>
                  <div className="space-y-2">
                    <div className="border-t-2 border-[#2d1106] pt-3 text-[10px] font-black uppercase">Administração Operacional</div>
                    <p className="text-[6px] font-bold text-[#b0551f]">Forttiva • Força e eficiência em campo</p>
                  </div>
                </div>

                {/* Rodapé Administrativo */}
                <div className="mt-12 text-center text-[6px] text-[#6b2e0c]/60 font-bold uppercase tracking-widest border-t border-[#e9c79b]/40 pt-4">
                  Documento emitido via Sistema Central Forttiva Cloud v3.5 • {new Date().toLocaleString('pt-BR')}
                </div>
              </div>
           </div>
        </div>
      )}

      {showFinanceModal && (
        <div className="fixed inset-0 bg-[#220c04]/90 backdrop-blur-md z-[2000] flex items-center justify-center p-4">
          <div className="bg-white rounded-[40px] w-full max-w-sm p-10 space-y-5 shadow-2xl animate-in zoom-in-95 border border-[#e9c79b]/40">
            <h3 className="text-sm font-black uppercase text-[#2d1106] text-center">
              {financeExitMode === 'bonus_only' ? 'Pagar Apenas o Bônus?' : 'Gerar Saída Financeira?'}
            </h3>
            <div className="p-4 bg-[#f4eddf] rounded-2xl border border-[#e9c79b] text-center">
              <p className="text-xl font-black text-[#6b2e0c]">
                {formatMoney(financeExitMode === 'bonus_only' ? totalBonuses : totalToPay)}
              </p>
              <p className="text-[8px] font-black text-[#b0551f] uppercase mt-1">
                {financeExitMode === 'bonus_only'
                  ? 'Apenas Bônus Pendente (Diárias ficam em aberto)'
                  : 'Valor Total Líquido Pendente'}
              </p>
            </div>
            <button onClick={handleCreateFinanceExit} disabled={isLoading} className="w-full bg-[#2d1106] text-white py-4 rounded-2xl font-black text-[10px] uppercase shadow-xl hover:bg-[#6b2e0c] transition-all">
              {financeExitMode === 'bonus_only' ? 'PAGAR BÔNUS E LANÇAR NO CAIXA' : 'CONFIRMAR E QUITAR'}
            </button>
            {financeExitMode === 'bonus_only' && (
              <button
                type="button"
                onClick={handleMarkBonusOnlyWithoutCashFlow}
                disabled={isLoading}
                className="w-full bg-emerald-50 border border-emerald-200 text-emerald-800 py-3.5 rounded-2xl font-black text-[9px] uppercase hover:bg-emerald-100 transition-all"
              >
                MARCAR SÓ BÔNUS PAGO (SEM CAIXA)
              </button>
            )}
            <button onClick={() => setShowFinanceModal(false)} className="w-full bg-[#f4eddf] text-[#6b2e0c] py-4 rounded-2xl font-black text-[10px] uppercase hover:bg-[#eadfce] transition-all">CANCELAR</button>
          </div>
        </div>
      )}
    </div>
  );
};

export default Analytics;
