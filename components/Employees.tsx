
import React, { useState, useMemo, useRef } from 'react';
import { AppState, Employee, AttendanceRecord, Candidate } from '../types';
import { 
  Users, UserPlus, Plus, X, ChevronRight, ChevronLeft, Edit2, Trash2, Loader2, Save, 
  Fingerprint, Smartphone, MapPin, CreditCard, Power, UserX, AlertCircle, Clock, 
  Briefcase, HeartPulse, ShieldAlert, Palmtree, Mail, DollarSign, Calendar, Users2, 
  CheckCircle2, Wallet, BarChart3, Send, Printer, Search, Filter, Phone, Sparkles, 
  Award, FileText, Check, UserCheck, Cake, UserRoundSearch, Eye, Archive, Gift
} from 'lucide-react';
import { dbSave, dbDelete, fetchCompleteCompanyData } from '../lib/supabase';
import ConfirmationModal from './ConfirmationModal';
import { EmployeeTransaction } from '../types';

interface EmployeesProps {
  state: AppState;
  setState: React.Dispatch<React.SetStateAction<AppState>>;
  notify: (msg: string, type?: 'success' | 'error') => void;
}

const Employees: React.FC<EmployeesProps> = ({ state, setState, notify }) => {
  const savingKeys = useRef<Set<string>>(new Set());
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [currentCalendarDate, setCurrentCalendarDate] = useState(new Date());
  const [showInactive, setShowInactive] = useState(false);
  const [showTimeModal, setShowTimeModal] = useState<{ emp: Employee, date: string, record?: AttendanceRecord } | null>(null);
  const [confirmStatusToggle, setConfirmStatusToggle] = useState<Employee | null>(null);
  const [selectedEmployeeFinance, setSelectedEmployeeFinance] = useState<Employee | null>(null);
  const [financeSheetStartDate, setFinanceSheetStartDate] = useState(() => {
    const d = new Date();
    return new Date(d.getFullYear(), d.getMonth(), 1).toISOString().split('T')[0];
  });
  const [financeSheetEndDate, setFinanceSheetEndDate] = useState(() => {
    const d = new Date();
    return new Date(d.getFullYear(), d.getMonth() + 1, 0).toISOString().split('T')[0];
  });
  const [newFinanceEntry, setNewFinanceEntry] = useState({
    description: '',
    value: '',
    type: 'out' as 'in' | 'out',
    date: new Date().toISOString().split('T')[0]
  });

  const initialFormState = { 
    name: '', 
    role: '', 
    defaultValue: '', 
    cpf: '', 
    phone: '', 
    pixKey: '', 
    address: '',
    admissionDate: new Date().toISOString().split('T')[0],
    paymentModality: 'DIARIA' as 'DIARIA' | 'CLT',
    workload: '44H SEMANAIS',
    startTime: '08:00',
    breakStart: '12:00',
    breakEnd: '13:00',
    endTime: '17:00'
  };
  
  const [employeeForm, setEmployeeForm] = useState(initialFormState);

  const formatCPF = (value: string) => {
    return value
      .replace(/\D/g, '')
      .replace(/(\d{3})(\d)/, '$1.$2')
      .replace(/(\d{3})(\d)/, '$1.$2')
      .replace(/(\d{3})(\d{1,2})/, '$1-$2')
      .replace(/(-\d{2})\d+?$/, '$1');
  };

  const formatPhone = (value: string) => {
    return value
      .replace(/\D/g, '')
      .replace(/(\d{2})(\d)/, '($1) $2')
      .replace(/(\d{5})(\d)/, '$1-$2')
      .replace(/(-\d{4})\d+?$/, '$1');
  };

  const [pointForm, setPointForm] = useState({
    clockIn: '',
    breakStart: '',
    breakEnd: '',
    clockOut: '',
    status: 'present' as AttendanceRecord['status'],
    observation: ''
  });

  // Controle de Abas: 'team' (Equipe e Frequência), 'inactive' (Colaboradores Desativados) ou 'candidates' (Banco de Candidatos)
  const [rhTab, setRhTab] = useState<'team' | 'inactive' | 'candidates'>('team');
  const [inactiveSearch, setInactiveSearch] = useState('');

  // Busca e Controle de Dia Mobile na Frequência da Equipe
  const [attendanceSearch, setAttendanceSearch] = useState('');
  const [attendanceFilterType, setAttendanceFilterType] = useState<'all' | 'employees' | 'candidates'>('all');
  const [selectedMobileDay, setSelectedMobileDay] = useState<number>(() => new Date().getDate());

  // Contadores de Colaboradores
  const inativosCount = useMemo(() => state.employees.filter(e => e.status === 'inactive').length, [state.employees]);
  const ativosEquipeCount = useMemo(() => state.employees.filter(e => e.status === 'active').length, [state.employees]);

  // Estados do Banco de Candidatos
  const [showCandidateModal, setShowCandidateModal] = useState(false);
  const [editingCandidateId, setEditingCandidateId] = useState<string | null>(null);
  const [candidateToDelete, setCandidateToDelete] = useState<Candidate | null>(null);
  const [candidateSearchText, setCandidateSearchText] = useState('');
  const [candidateStatusTab, setCandidateStatusTab] = useState<'ativo' | 'convocado' | 'reserva' | 'descartado'>('ativo');
  const candidateTabTouched = useRef(false);
  const [candidateRoleFilter, setCandidateRoleFilter] = useState('ALL');

  // Classificadores dos 4 grupos de status solicitados: Ativos, Convocados, Reservas e Descartados / Arquivados
  const isReserva = (status?: string) => !status || status === 'reserva' || status === 'banco_talentos' || status === 'em_analise' || status === 'entrevistado';
  const isConvocado = (status?: string) => status === 'convocado';
  const isAtivo = (status?: string) => status === 'ativo' || status === 'aprovado' || status === 'contratado';
  const isDescartado = (status?: string) => status === 'descartado' || status === 'arquivado';

  // Subtotais / Contadores dos 4 Status
  const reservasCount = useMemo(() => (state.candidates || []).filter(c => isReserva(c.status)).length, [state.candidates]);
  const convocadosCount = useMemo(() => (state.candidates || []).filter(c => isConvocado(c.status)).length, [state.candidates]);
  const ativosCount = useMemo(() => (state.candidates || []).filter(c => isAtivo(c.status)).length, [state.candidates]);
  const descartadosCount = useMemo(() => (state.candidates || []).filter(c => isDescartado(c.status)).length, [state.candidates]);

  // Seleciona automaticamente o primeiro grupo com candidatos ao carregar, caso o usuário ainda não tenha clicado
  React.useEffect(() => {
    if (candidateTabTouched.current) return;
    if (ativosCount > 0) setCandidateStatusTab('ativo');
    else if (convocadosCount > 0) setCandidateStatusTab('convocado');
    else if (reservasCount > 0) setCandidateStatusTab('reserva');
    else if (descartadosCount > 0) setCandidateStatusTab('descartado');
    else setCandidateStatusTab('reserva');
  }, [ativosCount, convocadosCount, reservasCount, descartadosCount]);

  const initialCandidateForm = {
    name: '',
    birthDate: '',
    phone: '',
    address: '',
    experience: '',
    observations: '',
    desiredRole: '',
    status: 'reserva' as Candidate['status']
  };

  const [candidateForm, setCandidateForm] = useState(initialCandidateForm);

  // Cálculo automático de idade a partir da data de nascimento
  const calculateAge = (birthDateStr: string | undefined | null): number | null => {
    if (!birthDateStr) return null;
    const parts = birthDateStr.split('-');
    if (parts.length !== 3) return null;
    const birth = new Date(parseInt(parts[0], 10), parseInt(parts[1], 10) - 1, parseInt(parts[2], 10));
    if (isNaN(birth.getTime())) return null;
    const today = new Date();
    let age = today.getFullYear() - birth.getFullYear();
    const m = today.getMonth() - birth.getMonth();
    if (m < 0 || (m === 0 && today.getDate() < birth.getDate())) {
      age--;
    }
    return age >= 0 && age < 125 ? age : null;
  };

  // Candidatos filtrados pelo botão de status selecionado, pesquisa e função
  const filteredCandidates = useMemo(() => {
    const list = state.candidates || [];
    return list.filter(c => {
      const q = candidateSearchText.toLowerCase().trim();
      const nameMatch = !q || 
        c.name.toLowerCase().includes(q) || 
        (c.experience && c.experience.toLowerCase().includes(q)) || 
        (c.address && c.address.toLowerCase().includes(q)) ||
        (c.desiredRole && c.desiredRole.toLowerCase().includes(q)) ||
        (c.observations && c.observations.toLowerCase().includes(q));

      const statusMatch = 
        candidateStatusTab === 'reserva' ? isReserva(c.status) :
        candidateStatusTab === 'convocado' ? isConvocado(c.status) :
        candidateStatusTab === 'ativo' ? isAtivo(c.status) :
        isDescartado(c.status);

      const roleMatch = candidateRoleFilter === 'ALL' || c.desiredRole === candidateRoleFilter;

      return nameMatch && statusMatch && roleMatch;
    });
  }, [state.candidates, candidateSearchText, candidateStatusTab, candidateRoleFilter]);

  const handleSaveCandidate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!candidateForm.name || !candidateForm.name.trim()) {
      return notify("Nome do candidato é obrigatório", "error");
    }
    if (!candidateForm.birthDate) {
      return notify("Data de nascimento é obrigatória", "error");
    }

    setIsLoading(true);
    try {
      if (!state.currentUser?.companyId) {
        throw new Error("Empresa não identificada");
      }

      const targetStatus = candidateForm.status || 'reserva';

      const savedCand = await dbSave('candidates', {
        id: editingCandidateId || undefined,
        companyId: state.currentUser.companyId,
        name: candidateForm.name.trim().toUpperCase(),
        birthDate: candidateForm.birthDate,
        phone: candidateForm.phone || null,
        address: candidateForm.address ? candidateForm.address.trim().toUpperCase() : null,
        experience: candidateForm.experience ? candidateForm.experience.trim().toUpperCase() : null,
        observations: candidateForm.observations ? candidateForm.observations.trim().toUpperCase() : null,
        desiredRole: candidateForm.desiredRole ? candidateForm.desiredRole.trim().toUpperCase() : null,
        status: targetStatus,
        ...(!editingCandidateId ? { createdAt: new Date().toISOString() } : {})
      });

      const candId = editingCandidateId || (savedCand as any)?.id;

      // Se o candidato foi marcado como ATIVO, garante presença também na tabela de colaboradores (employees)
      // para permitir o lançamento imediato na frequência sem violar integridade de chave estrangeira
      if (candId && isAtivo(targetStatus)) {
        await dbSave('employees', {
          id: candId,
          companyId: state.currentUser.companyId,
          name: candidateForm.name.trim().toUpperCase(),
          role: candidateForm.desiredRole ? candidateForm.desiredRole.trim().toUpperCase() : 'OPERACIONAL',
          status: 'active',
          defaultValue: 120,
          paymentModality: 'DIARIA',
          phone: candidateForm.phone || null,
          address: candidateForm.address ? candidateForm.address.trim().toUpperCase() : null
        });
      } else if (candId && (isDescartado(targetStatus) || isReserva(targetStatus) || isConvocado(targetStatus))) {
        // Se descartado, convocado ou movido para reserva e existia em employees, atualiza para inativo
        const existsInEmp = state.employees.some(e => e.id === candId);
        if (existsInEmp) {
          await dbSave('employees', {
            id: candId,
            status: 'inactive'
          });
        }
      }

      await refreshData();
      candidateTabTouched.current = true;
      if (isAtivo(targetStatus)) setCandidateStatusTab('ativo');
      else if (isConvocado(targetStatus)) setCandidateStatusTab('convocado');
      else if (isDescartado(targetStatus)) setCandidateStatusTab('descartado');
      else setCandidateStatusTab('reserva');

      setShowCandidateModal(false);
      setEditingCandidateId(null);
      setCandidateForm(initialCandidateForm);
      notify(editingCandidateId ? "Candidato atualizado com sucesso!" : "Candidato registrado no banco de dados!");
    } catch (err) {
      notify("Erro ao salvar candidato", "error");
    } finally {
      setIsLoading(false);
    }
  };

  const handleChangeCandidateStatus = async (cand: Candidate, newStatus: 'ativo' | 'convocado' | 'reserva' | 'descartado') => {
    setIsLoading(true);
    try {
      const compId = cand.companyId || state.currentUser?.companyId || state.company?.id;
      if (!compId) throw new Error("Empresa não identificada");

      await dbSave('candidates', {
        id: cand.id,
        status: newStatus
      });

      const existingEmp = state.employees.find(e => e.id === cand.id);
      if (newStatus === 'ativo') {
        await dbSave('employees', {
          id: cand.id,
          companyId: compId,
          name: cand.name.trim().toUpperCase(),
          role: cand.desiredRole ? cand.desiredRole.trim().toUpperCase() : 'OPERACIONAL',
          status: 'active',
          defaultValue: existingEmp?.defaultValue && existingEmp.defaultValue > 0 ? existingEmp.defaultValue : 120,
          paymentModality: 'DIARIA',
          phone: cand.phone || null,
          address: cand.address ? cand.address.trim().toUpperCase() : null
        });
      } else if (existingEmp) {
        await dbSave('employees', {
          id: cand.id,
          status: 'inactive'
        });
      }

      await refreshData();
      const label =
        newStatus === 'ativo' ? 'Ativos' :
        newStatus === 'convocado' ? 'Convocados' :
        newStatus === 'reserva' ? 'Reservas' :
        'Descartados / Arquivados';
      notify(`${cand.name} movido para ${label}!`);
    } catch (err) {
      notify("Erro ao alterar status do candidato", "error");
    } finally {
      setIsLoading(false);
    }
  };

  const handleEditCandidate = (cand: Candidate) => {
    setEditingCandidateId(cand.id);
    let normalizedStatus: Candidate['status'] = 'reserva';
    if (isAtivo(cand.status)) normalizedStatus = 'ativo';
    else if (isConvocado(cand.status)) normalizedStatus = 'convocado';
    else if (isDescartado(cand.status)) normalizedStatus = 'descartado';

    setCandidateForm({
      name: cand.name,
      birthDate: cand.birthDate || '',
      phone: cand.phone || '',
      address: cand.address || '',
      experience: cand.experience || '',
      observations: cand.observations || '',
      desiredRole: cand.desiredRole || '',
      status: normalizedStatus
    });
    setShowCandidateModal(true);
  };

  const handleDeleteCandidate = async () => {
    if (!candidateToDelete) return;
    setIsLoading(true);
    try {
      await dbDelete('candidates', candidateToDelete.id);
      await refreshData();
      notify("Candidato removido do banco de dados!");
    } catch (err) {
      notify("Erro ao remover candidato", "error");
    } finally {
      setIsLoading(false);
      setCandidateToDelete(null);
    }
  };

  const handleHireCandidate = (cand: Candidate) => {
    setEditingId(null);
    setEmployeeForm({
      ...initialFormState,
      name: cand.name,
      phone: cand.phone ? formatPhone(cand.phone) : '',
      address: cand.address || '',
      role: cand.desiredRole || '',
      admissionDate: new Date().toISOString().split('T')[0]
    });
    setRhTab('team');
    setShowForm(true);
    notify(`Dados de ${cand.name} importados! Preencha CPF, Chave PIX e valor da diária para contratar.`);
  };

  // Sincronização preventiva: assegura que qualquer candidato ativo possua registro correspondente em 'employees',
  // eliminando risco de violação de integridade de chave estrangeira (foreign key) ao registrar presenças na frequência
  React.useEffect(() => {
    const syncActiveCandidatesToEmployees = async () => {
      const activeCandidates = (state.candidates || []).filter(c => isAtivo(c.status));
      if (activeCandidates.length === 0) return;

      const compId = state.currentUser?.companyId || state.company?.id || '00000000-0000-0000-0000-000000000001';
      const existingEmpIds = new Set(state.employees.map(e => e.id));
      let hadNewSync = false;

      for (const cand of activeCandidates) {
        if (!existingEmpIds.has(cand.id)) {
          try {
            await dbSave('employees', {
              id: cand.id,
              companyId: cand.companyId || compId,
              name: cand.name.trim().toUpperCase(),
              role: cand.desiredRole ? cand.desiredRole.trim().toUpperCase() : 'OPERACIONAL',
              status: 'active',
              defaultValue: 120,
              paymentModality: 'DIARIA',
              phone: cand.phone || null,
              address: cand.address ? cand.address.trim().toUpperCase() : null
            });
            hadNewSync = true;
          } catch (err) {
            console.error('Erro na sincronização de candidato ativo:', err);
          }
        }
      }

      if (hadNewSync) {
        await refreshData();
      }
    };

    syncActiveCandidatesToEmployees();
  }, [state.candidates, state.employees.length, state.currentUser?.companyId, state.company?.id]);

  const refreshData = async () => {
    const compId = state.currentUser?.companyId || state.company?.id;
    if (compId) {
      const data = await fetchCompleteCompanyData(compId);
      if (data) setState(prev => ({ ...prev, ...data }));
    }
  };

  const getVirtualStatus = (record: AttendanceRecord): AttendanceRecord['status'] => {
    if (record.status !== 'absent') return record.status;
    const obs = record.discountObservation || '';
    if (obs.startsWith('[AT]')) return 'atestado';
    if (obs.startsWith('[FJ]')) return 'justified';
    if (obs.startsWith('[FE]')) return 'vacation';
    return 'absent';
  };

  const handleToggleAttendance = async (empId: string, date: string) => {
    const compId = state.currentUser?.companyId || state.company?.id || '00000000-0000-0000-0000-000000000001';
    let emp = state.employees.find(e => e.id === empId);

    // Se o colaborador não constar na lista principal de funcionários, verifica se é um candidato ativo
    if (!emp) {
      const cand = (state.candidates || []).find(c => c.id === empId);
      if (cand && isAtivo(cand.status)) {
        try {
          await dbSave('employees', {
            id: cand.id,
            companyId: cand.companyId || compId,
            name: cand.name.trim().toUpperCase(),
            role: cand.desiredRole ? cand.desiredRole.trim().toUpperCase() : 'OPERACIONAL',
            status: 'active',
            defaultValue: 120,
            paymentModality: 'DIARIA',
            phone: cand.phone || null,
            address: cand.address ? cand.address.trim().toUpperCase() : null
          });
          emp = {
            id: cand.id,
            companyId: cand.companyId || compId,
            name: cand.name.trim().toUpperCase(),
            role: cand.desiredRole ? cand.desiredRole.trim().toUpperCase() : 'OPERACIONAL',
            status: 'active',
            defaultValue: 120,
            paymentModality: 'DIARIA',
            phone: cand.phone || undefined,
            address: cand.address || undefined
          };
          setState(prev => ({ 
            ...prev, 
            employees: [...prev.employees.filter(e => e.id !== cand.id), emp!] 
          }));
        } catch (err) {
          console.error("Erro ao sincronizar candidato ativo como colaborador:", err);
          notify("Erro ao preparar cadastro do candidato para frequência", "error");
          return;
        }
      }
    }

    if (!emp) {
      notify("Colaborador não localizado", "error");
      return;
    }
    if (emp.status === 'inactive') return notify("Não é possível lançar frequência para inativos", "error");

    const key = `${empId}_${date}`;
    if (savingKeys.current.has(key)) return;
    savingKeys.current.add(key);

    try {
      const allExisting = state.attendanceRecords.filter(r => r.employeeId === empId && r.date === date);
      let existing = allExisting[0];

      // Se houver registros duplicados no estado local, removemos os excedentes no Supabase para manter integridade
      if (allExisting.length > 1) {
        console.warn(`Duplicados encontrados para o colaborador ${empId} em ${date}. Limpando...`);
        try {
          const deletePromises = allExisting.slice(1).map(r => dbDelete('attendance_records', r.id));
          await Promise.all(deletePromises);
        } catch (err) {
          console.error("Erro ao deletar registros duplicados:", err);
        }
      }

      if (emp.paymentModality === 'CLT') {
        const virtualStatus = existing ? getVirtualStatus(existing) : 'present';
        const cleanObs = (existing?.discountObservation || '').replace(/^\[(AT|FJ|FE)\]\s*/, '');

        setPointForm({
          clockIn: existing?.clockIn || emp.startTime || '08:00',
          breakStart: existing?.breakStart || emp.breakStart || '12:00',
          breakEnd: existing?.breakEnd || emp.breakEnd || '13:00',
          clockOut: existing?.clockOut || emp.endTime || '17:00',
          status: virtualStatus,
          observation: cleanObs
        });
        setShowTimeModal({ emp, date, record: existing });
        // Liberar a chave pois o fluxo vai continuar no modal
        savingKeys.current.delete(key);
        return;
      }

      const targetCompanyId = emp.companyId || compId;
      const dailyRate = Number(emp.defaultValue) > 0 ? Number(emp.defaultValue) : 120;

      // Se o colaborador estava com diária 0, atualiza seu cadastro com a diária padrão
      if (Number(emp.defaultValue) <= 0 && emp.paymentModality === 'DIARIA') {
        try {
          await dbSave('employees', { id: emp.id, defaultValue: dailyRate });
        } catch (err) {}
      }

      if (!existing) {
        await dbSave('attendance_records', {
          companyId: targetCompanyId,
          employeeId: empId,
          date,
          status: 'present',
          value: dailyRate,
          paymentStatus: 'pendente'
        });
      } else if (existing.status === 'present') {
        await dbSave('attendance_records', { 
          ...existing, 
          companyId: targetCompanyId,
          status: 'partial', 
          value: dailyRate / 2 
        });
      } else if (existing.status === 'partial') {
        await dbSave('attendance_records', { 
          ...existing, 
          companyId: targetCompanyId,
          status: 'absent', 
          value: 0 
        });
      } else {
        await dbDelete('attendance_records', existing.id);
      }
      await refreshData();
    } catch (e: any) { 
      console.error("Erro detalhado ao sincronizar presença:", e);
      notify("Erro ao sincronizar presença: " + (e?.message || "Tente novamente"), "error"); 
    } finally {
      savingKeys.current.delete(key);
    }
  };

  // Definição direta de presença (usada nos botões rápidos no celular)
  const handleSetAttendance = async (empId: string, date: string, targetStatus: 'present' | 'partial' | 'absent') => {
    const compId = state.currentUser?.companyId || state.company?.id || '00000000-0000-0000-0000-000000000001';
    let emp = state.employees.find(e => e.id === empId);

    if (!emp) {
      const cand = (state.candidates || []).find(c => c.id === empId);
      if (cand && isAtivo(cand.status)) {
        try {
          await dbSave('employees', {
            id: cand.id,
            companyId: cand.companyId || compId,
            name: cand.name.trim().toUpperCase(),
            role: cand.desiredRole ? cand.desiredRole.trim().toUpperCase() : 'OPERACIONAL',
            status: 'active',
            defaultValue: 120,
            paymentModality: 'DIARIA',
            phone: cand.phone || null,
            address: cand.address ? cand.address.trim().toUpperCase() : null
          });
          emp = {
            id: cand.id,
            companyId: cand.companyId || compId,
            name: cand.name.trim().toUpperCase(),
            role: cand.desiredRole ? cand.desiredRole.trim().toUpperCase() : 'OPERACIONAL',
            status: 'active',
            defaultValue: 120,
            paymentModality: 'DIARIA',
            phone: cand.phone || undefined,
            address: cand.address || undefined
          };
          setState(prev => ({
            ...prev,
            employees: [...prev.employees.filter(e => e.id !== cand.id), emp!]
          }));
        } catch (err) {
          notify("Erro ao preparar cadastro do colaborador para frequência", "error");
          return;
        }
      }
    }

    if (!emp) return notify("Colaborador não localizado", "error");
    if (emp.status === 'inactive') return notify("Não é possível lançar frequência para inativos", "error");

    const key = `${empId}_${date}`;
    if (savingKeys.current.has(key)) return;
    savingKeys.current.add(key);

    try {
      const allExisting = state.attendanceRecords.filter(r => r.employeeId === empId && r.date === date);
      const existing = allExisting[0];

      if (allExisting.length > 1) {
        try {
          await Promise.all(allExisting.slice(1).map(r => dbDelete('attendance_records', r.id)));
        } catch (err) {}
      }

      if (emp.paymentModality === 'CLT') {
        const virtualStatus = existing ? getVirtualStatus(existing) : 'present';
        const cleanObs = (existing?.discountObservation || '').replace(/^\[(AT|FJ|FE)\]\s*/, '');
        setPointForm({
          clockIn: existing?.clockIn || emp.startTime || '08:00',
          breakStart: existing?.breakStart || emp.breakStart || '12:00',
          breakEnd: existing?.breakEnd || emp.breakEnd || '13:00',
          clockOut: existing?.clockOut || emp.endTime || '17:00',
          status: virtualStatus,
          observation: cleanObs
        });
        setShowTimeModal({ emp, date, record: existing });
        savingKeys.current.delete(key);
        return;
      }

      const targetCompanyId = emp.companyId || compId;
      const dailyRate = Number(emp.defaultValue) > 0 ? Number(emp.defaultValue) : 120;

      if (Number(emp.defaultValue) <= 0 && emp.paymentModality === 'DIARIA') {
        try {
          await dbSave('employees', { id: emp.id, defaultValue: dailyRate });
        } catch (err) {}
      }

      // Se tocar no mesmo status já marcado, limpa o registro daquele dia
      if (existing && existing.status === targetStatus) {
        await dbDelete('attendance_records', existing.id);
      } else {
        const value = targetStatus === 'present' ? dailyRate : targetStatus === 'partial' ? dailyRate / 2 : 0;
        await dbSave('attendance_records', {
          ...(existing || {}),
          companyId: targetCompanyId,
          employeeId: empId,
          date,
          status: targetStatus,
          value,
          paymentStatus: existing?.paymentStatus || 'pendente'
        });
      }

      await refreshData();
    } catch (e: any) {
      notify("Erro ao salvar presença: " + (e?.message || "Tente novamente"), "error");
    } finally {
      savingKeys.current.delete(key);
    }
  };

  const handleSavePoint = async () => {
    if (!showTimeModal) return;
    const { emp, date, record } = showTimeModal;

    const key = `${emp.id}_${date}`;
    if (savingKeys.current.has(key)) return;
    savingKeys.current.add(key);

    setIsLoading(true);
    try {
      let dbStatus: AttendanceRecord['status'] = 'absent';
      let prefix = '';

      if (pointForm.status === 'present' || pointForm.status === 'partial') {
        dbStatus = pointForm.status;
      } else if (pointForm.status === 'atestado') {
        dbStatus = 'absent';
        prefix = '[AT] ';
      } else if (pointForm.status === 'justified') {
        dbStatus = 'absent';
        prefix = '[FJ] ';
      } else if (pointForm.status === 'vacation') {
        dbStatus = 'absent';
        prefix = '[FE] ';
      }

      const finalObservation = prefix + (pointForm.observation || '');
      const isWorking = dbStatus === 'present' || dbStatus === 'partial';
      
      let finalValue = 0;
      if (emp.paymentModality === 'CLT') {
        if (['present', 'partial', 'atestado', 'justified', 'vacation'].includes(pointForm.status)) {
          finalValue = Number(emp.defaultValue) || 0;
        }
      }

      const allExisting = state.attendanceRecords.filter(r => r.employeeId === emp.id && r.date === date);
      const existingId = record?.id || allExisting[0]?.id || undefined;

      // Limpa possíveis duplicados excedentes no banco de dados para evitar bugs
      if (allExisting.length > 1) {
        const extraRecords = allExisting.filter(r => r.id !== existingId);
        if (extraRecords.length > 0) {
          try {
            await Promise.all(extraRecords.map(r => dbDelete('attendance_records', r.id)));
          } catch (err) {
            console.error("Erro ao limpar registros duplicados excedentes:", err);
          }
        }
      }

      await dbSave('attendance_records', {
        id: existingId,
        companyId: emp.companyId || state.currentUser?.companyId || state.company?.id || '00000000-0000-0000-0000-000000000001',
        employeeId: emp.id,
        date,
        status: dbStatus,
        value: finalValue,
        paymentStatus: record?.paymentStatus || 'pendente',
        clockIn: isWorking ? (pointForm.clockIn || null) : null,
        breakStart: isWorking ? (pointForm.breakStart || null) : null,
        breakEnd: isWorking ? (pointForm.breakEnd || null) : null,
        clockOut: isWorking ? (pointForm.clockOut || null) : null,
        discountObservation: finalObservation || null
      });
      
      await refreshData();
      setShowTimeModal(null);
      notify("Registro salvo com sucesso");
    } catch (e) { 
      notify("Erro ao salvar registro de ponto", "error"); 
    } finally { 
      setIsLoading(false); 
      savingKeys.current.delete(key);
    }
  };

  const handleToggleStatus = async (emp: Employee) => {
    setIsLoading(true);
    try {
      const newStatus = emp.status === 'active' ? 'inactive' : 'active';
      await dbSave('employees', { id: emp.id, status: newStatus });
      await refreshData();
      notify(`Colaborador ${newStatus === 'active' ? 'Reativado' : 'Inativado'}`);
    } catch (e) { notify("Falha ao atualizar status", "error"); } finally { setIsLoading(false); }
  };

  const handleAddFinanceEntry = async () => {
    if (!selectedEmployeeFinance || !newFinanceEntry.description || !newFinanceEntry.value) return;
    setIsLoading(true);
    try {
      await dbSave('employee_transactions', {
        companyId: state.currentUser?.companyId,
        employeeId: selectedEmployeeFinance.id,
        date: newFinanceEntry.date,
        description: newFinanceEntry.description.toUpperCase(),
        type: newFinanceEntry.type,
        value: parseFloat(newFinanceEntry.value.replace(',', '.')),
        sentToFinance: false
      });
      await refreshData();
      setNewFinanceEntry({ ...newFinanceEntry, description: '', value: '' });
      notify("Lançamento realizado com sucesso!");
    } catch (e) {
      notify("Erro ao realizar lançamento", "error");
    } finally {
      setIsLoading(false);
    }
  };

  const handleDeleteFinanceEntry = async (id: string, source: 'manual' | 'attendance' | 'attendance_bonus') => {
    if (source === 'attendance' || source === 'attendance_bonus') {
      notify("Registros de presença devem ser alterados no calendário", "error");
      return;
    }
    setIsLoading(true);
    try {
      await dbDelete('employee_transactions', id);
      await refreshData();
      notify("Lançamento excluído");
    } catch (e) {
      notify("Erro ao excluir lançamento", "error");
    } finally {
      setIsLoading(false);
    }
  };

  const handleSendEntryToFinance = async (entry: any) => {
    if (entry.sentToFinance) return;
    setIsLoading(true);
    try {
      // Sempre gera uma SAÍDA no financeiro geral
      const cashFlowEntry = await dbSave('cash_flow', {
        companyId: state.currentUser?.companyId,
        type: 'out',
        value: entry.value,
        date: new Date().toISOString().split('T')[0],
        reference: `PAGTO/VALE: ${selectedEmployeeFinance?.name} - ${entry.description}`,
        category: 'Salários'
      });

      if (entry.source === 'manual') {
        await dbSave('employee_transactions', {
          id: entry.id,
          sentToFinance: true,
          financeId: cashFlowEntry[0].id
        });
      } else {
        const targetRecordId = entry.recordId || entry.id;
        const record = state.attendanceRecords.find(r => r.id === targetRecordId);
        if (record) {
          let newStatus = 'pago';
          if (entry.source === 'attendance_bonus') {
            newStatus = record.paymentStatus === 'diaria_paga' ? 'pago' : 'bonus_pago';
          } else {
            newStatus = (record.paymentStatus === 'bonus_pago' || (record.bonusValue || 0) <= 0) ? 'pago' : 'diaria_paga';
          }
          await dbSave('attendance_records', {
            ...record,
            paymentStatus: newStatus
          });
        }
      }
      await refreshData();
      notify("Lançamento enviado ao financeiro!");
    } catch (e) {
      notify("Erro ao enviar ao financeiro", "error");
    } finally {
      setIsLoading(false);
    }
  };

  const handleSendTotalBalanceToFinance = async () => {
    if (!selectedEmployeeFinance || ledgerEntries.length === 0) return;
    const pendingEntries = ledgerEntries.filter(e => !e.sentToFinance);
    if (pendingEntries.length === 0) return notify("Nenhum lançamento pendente", "info");

    const totalValue = pendingEntries.reduce((acc, e) => {
      // Na ficha do funcionário: IN aumenta saldo, OUT diminui saldo
      return acc + (e.type === 'in' ? e.value : -e.value);
    }, 0);

    if (totalValue <= 0) return notify("Balanço total deve ser positivo para envio", "error");

    setIsLoading(true);
    try {
      const cashFlowEntry = await dbSave('cash_flow', {
        companyId: state.currentUser?.companyId,
        type: 'out',
        value: totalValue,
        date: new Date().toISOString().split('T')[0],
        reference: `FECHAMENTO TOTAL: ${selectedEmployeeFinance.name}`,
        category: 'Salários'
      });

      const manualUpdates = pendingEntries
        .filter(e => e.source === 'manual')
        .map(entry => dbSave('employee_transactions', {
          id: entry.id,
          sentToFinance: true,
          financeId: cashFlowEntry[0].id
        }));

      const attendanceMap = new Map<string, { daily: boolean; bonus: boolean }>();
      pendingEntries
        .filter(e => e.source === 'attendance' || e.source === 'attendance_bonus')
        .forEach(entry => {
          const recId = entry.recordId || entry.id;
          const cur = attendanceMap.get(recId) || { daily: false, bonus: false };
          if (entry.source === 'attendance') cur.daily = true;
          if (entry.source === 'attendance_bonus') cur.bonus = true;
          attendanceMap.set(recId, cur);
        });

      const attendanceUpdates = Array.from(attendanceMap.entries()).map(([recId, flags]) => {
        const record = state.attendanceRecords.find(r => r.id === recId);
        if (!record) return Promise.resolve();
        const dailyDone = flags.daily || record.paymentStatus === 'pago' || record.paymentStatus === 'diaria_paga';
        const bonusDone = flags.bonus || record.paymentStatus === 'pago' || record.paymentStatus === 'bonus_pago' || (record.bonusValue || 0) <= 0;
        const newStatus = dailyDone && bonusDone ? 'pago' : dailyDone ? 'diaria_paga' : 'bonus_pago';
        return dbSave('attendance_records', {
          ...record,
          paymentStatus: newStatus
        });
      });

      await Promise.all([...manualUpdates, ...attendanceUpdates]);
      await refreshData();
      notify("Balanço total enviado ao financeiro!");
    } catch (e) {
      notify("Erro ao processar balanço total", "error");
    } finally {
      setIsLoading(false);
    }
  };

  const handleSaveEmployee = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!employeeForm.name || !employeeForm.name.trim()) return notify("Nome completo é obrigatório", "error");
    if (!employeeForm.role) return notify("Selecione um Cargo / Função", "error");
    
    const rawValue = String(employeeForm.defaultValue || '').trim();
    const finalValue = parseFloat(rawValue.replace(',', '.'));

    // Validação obrigatória da diária
    if (employeeForm.paymentModality === 'DIARIA') {
      if (!rawValue) {
        return notify("O preenchimento do valor da diária é obrigatório", "error");
      }
      if (isNaN(finalValue) || finalValue <= 0) {
        return notify("Informe um valor válido e maior que zero para a diária (R$)", "error");
      }
    }

    setIsLoading(true);
    try {
      if (!state.currentUser?.companyId) {
        throw new Error("Sessão expirada ou empresa não identificada.");
      }

      const valToSave = isNaN(finalValue) || finalValue < 0 ? 0 : finalValue;

      await dbSave('employees', {
        id: editingId || undefined,
        companyId: state.currentUser.companyId,
        name: (employeeForm.name || '').trim().toUpperCase(),
        role: (employeeForm.role || '').toUpperCase(),
        defaultValue: valToSave,
        cpf: employeeForm.cpf || null,
        phone: employeeForm.phone || null,
        pixKey: employeeForm.pixKey || null,
        address: (employeeForm.address || '').toUpperCase() || null,
        admissionDate: employeeForm.admissionDate || null,
        status: editingId ? (state.employees.find(e => e.id === editingId)?.status || 'active') : 'active',
        paymentModality: employeeForm.paymentModality,
        workload: (employeeForm.workload || '').toUpperCase() || null,
        startTime: employeeForm.startTime || null,
        breakStart: employeeForm.breakStart || null,
        breakEnd: employeeForm.breakEnd || null,
        endTime: employeeForm.endTime || null
      });
      await refreshData();
      setShowForm(false);
      setEditingId(null);
      setEmployeeForm(initialFormState);
      notify(editingId ? "Cadastro atualizado" : "Novo colaborador integrado");
    } catch (e: any) { 
      notify("Falha na sincronização.", "error"); 
    } finally { 
      setIsLoading(false); 
    }
  };

  const handleEdit = (emp: Employee) => {
    setEditingId(emp.id);
    setEmployeeForm({
      name: emp.name,
      role: emp.role,
      defaultValue: emp.defaultValue && emp.defaultValue > 0 ? String(emp.defaultValue) : '',
      cpf: formatCPF(emp.cpf || ''),
      phone: formatPhone(emp.phone || ''),
      pixKey: emp.pixKey || '',
      address: emp.address || '',
      admissionDate: emp.admissionDate || new Date().toISOString().split('T')[0],
      paymentModality: emp.paymentModality || 'DIARIA',
      workload: emp.workload || '44H SEMANAIS',
      startTime: emp.startTime || '08:00',
      breakStart: emp.breakStart || '12:00',
      breakEnd: emp.breakEnd || '13:00',
      endTime: emp.endTime || '17:00'
    });
    setShowForm(true);
  };

  const daysInMonth = useMemo(() => new Date(currentCalendarDate.getFullYear(), currentCalendarDate.getMonth() + 1, 0).getDate(), [currentCalendarDate]);
  const calendarDays = Array.from({ length: daysInMonth }, (_, i) => i + 1);

  // Lista unificada para a Frequência: Colaboradores da Equipe + Candidatos Ativos
  const roster = useMemo(() => {
    const existingIds = new Set(state.employees.map(e => e.id));
    const existingNames = new Set(state.employees.map(e => e.name.trim().toUpperCase()));

    // Colaboradores da equipe
    const list: (Employee & { isCandidate?: boolean })[] = state.employees
      .filter(e => showInactive || e.status === 'active')
      .map(e => ({
        ...e,
        isCandidate: (state.candidates || []).some(c => c.id === e.id)
      }));

    // Inclusão dos candidatos que estejam ATIVOS no banco de candidatos
    (state.candidates || []).forEach(cand => {
      if (isAtivo(cand.status)) {
        if (!existingIds.has(cand.id) && !existingNames.has(cand.name.trim().toUpperCase())) {
          list.push({
            id: cand.id,
            companyId: cand.companyId || state.currentUser?.companyId || '',
            name: cand.name,
            role: cand.desiredRole || 'OPERACIONAL',
            status: 'active',
            defaultValue: 120,
            paymentModality: 'DIARIA',
            isCandidate: true,
            phone: cand.phone,
            address: cand.address
          });
        }
      }
    });

    return list;
  }, [state.employees, state.candidates, showInactive, state.currentUser?.companyId]);

  const filteredEmployees = useMemo(() => {
    return roster.filter(emp => {
      if (attendanceFilterType === 'candidates' && !emp.isCandidate) return false;
      if (attendanceFilterType === 'employees' && emp.isCandidate) return false;

      if (!attendanceSearch.trim()) return true;
      const q = attendanceSearch.toLowerCase().trim();
      return emp.name.toLowerCase().includes(q) || (emp.role && emp.role.toLowerCase().includes(q));
    });
  }, [roster, attendanceSearch, attendanceFilterType]);

  const handlePrevMonth = () => {
    setCurrentCalendarDate(prev => new Date(prev.getFullYear(), prev.getMonth() - 1, 1));
  };

  const handleNextMonth = () => {
    setCurrentCalendarDate(prev => new Date(prev.getFullYear(), prev.getMonth() + 1, 1));
  };

  const handleCurrentMonth = () => {
    const now = new Date();
    setCurrentCalendarDate(now);
    setSelectedMobileDay(now.getDate());
  };

  const clampedMobileDay = Math.min(selectedMobileDay, daysInMonth);
  const selectedMobileDateStr = `${currentCalendarDate.getFullYear()}-${String(currentCalendarDate.getMonth() + 1).padStart(2, '0')}-${String(clampedMobileDay).padStart(2, '0')}`;
  const selectedMobileDateObj = new Date(currentCalendarDate.getFullYear(), currentCalendarDate.getMonth(), clampedMobileDay);

  const handlePrevMobileDay = () => {
    if (clampedMobileDay > 1) {
      setSelectedMobileDay(clampedMobileDay - 1);
    } else {
      const prevMonthDate = new Date(currentCalendarDate.getFullYear(), currentCalendarDate.getMonth() - 1, 1);
      const lastDayPrevMonth = new Date(prevMonthDate.getFullYear(), prevMonthDate.getMonth() + 1, 0).getDate();
      setCurrentCalendarDate(prevMonthDate);
      setSelectedMobileDay(lastDayPrevMonth);
    }
  };

  const handleNextMobileDay = () => {
    if (clampedMobileDay < daysInMonth) {
      setSelectedMobileDay(clampedMobileDay + 1);
    } else {
      const nextMonthDate = new Date(currentCalendarDate.getFullYear(), currentCalendarDate.getMonth() + 1, 1);
      setCurrentCalendarDate(nextMonthDate);
      setSelectedMobileDay(1);
    }
  };

  // Cálculos de Resumo Financeiro do Mês Visualizado - Fechamento do Mês (incluindo Bônus separado)
  const monthSummary = useMemo(() => {
    const yearMonth = `${currentCalendarDate.getFullYear()}-${String(currentCalendarDate.getMonth() + 1).padStart(2, '0')}`;
    const allEmpMap = new Map<string, Employee>();
    state.employees.forEach(e => allEmpMap.set(e.id, e));
    (state.candidates || []).forEach(c => {
      if (!allEmpMap.has(c.id)) {
        allEmpMap.set(c.id, {
          id: c.id,
          companyId: c.companyId || state.currentUser?.companyId || '',
          name: c.name,
          role: c.desiredRole || 'OPERACIONAL',
          status: isAtivo(c.status) ? 'active' : 'inactive',
          defaultValue: 120,
          paymentModality: 'DIARIA'
        });
      }
    });
    
    let paid = 0;
    let pending = 0;
    let totalBonus = 0;
    let bonusPaid = 0;
    let bonusPending = 0;
    let totalDiarias = 0;
    let dailyPaid = 0;
    let dailyPending = 0;
    let countPresencas = 0;
    let countMeias = 0;
    let countFaltas = 0;

    state.attendanceRecords.forEach(record => {
      if (record.date.startsWith(yearMonth)) {
        const emp = allEmpMap.get(record.employeeId);
        const dailyRate = Number(emp?.defaultValue) > 0 ? Number(emp?.defaultValue) : 120;
        
        let recordVal = Number(record.value) || 0;
        if (recordVal <= 0) {
          if (record.status === 'present') recordVal = dailyRate;
          else if (record.status === 'partial') recordVal = dailyRate / 2;
        }

        if (record.status === 'present') countPresencas++;
        else if (record.status === 'partial') countMeias++;
        else if (record.status === 'absent') countFaltas++;

        const bonusVal = Number(record.bonusValue) || 0;
        const discountVal = Number(record.discountValue) || 0;

        // Separa parcela da diária e parcela do bônus descontando eventuais descontos
        const dailyPart = Math.max(0, recordVal - discountVal);
        const remainingDiscount = Math.max(0, discountVal - recordVal);
        const bonusPart = Math.max(0, bonusVal - remainingDiscount);

        const isDailyDone = record.paymentStatus === 'pago' || record.paymentStatus === 'diaria_paga';
        const isBonusDone = record.paymentStatus === 'pago' || record.paymentStatus === 'bonus_pago';

        totalDiarias += dailyPart;
        totalBonus += bonusPart;

        if (isDailyDone) {
          dailyPaid += dailyPart;
          paid += dailyPart;
        } else {
          dailyPending += dailyPart;
          pending += dailyPart;
        }

        if (isBonusDone) {
          bonusPaid += bonusPart;
          paid += bonusPart;
        } else {
          bonusPending += bonusPart;
          pending += bonusPart;
        }
      }
    });

    const total = paid + pending;
    const totalDiasEquipe = countPresencas + (countMeias * 0.5);

    return { 
      paid, 
      pending, 
      total,
      totalBonus,
      bonusPaid,
      bonusPending,
      totalDiarias,
      dailyPaid,
      dailyPending,
      countPresencas, 
      countMeias, 
      countFaltas, 
      totalDiasEquipe 
    };
  }, [state.attendanceRecords, state.employees, state.candidates, currentCalendarDate]);

  // Helper para calcular métricas de frequência, diárias e bônus de um colaborador no mês selecionado
  const getEmployeeMonthStats = (emp: Employee) => {
    const yearMonth = `${currentCalendarDate.getFullYear()}-${String(currentCalendarDate.getMonth() + 1).padStart(2, '0')}`;
    const dailyRate = Number(emp.defaultValue) > 0 ? Number(emp.defaultValue) : 120;
    let pCount = 0;
    let halfCount = 0;
    let fCount = 0;
    let totalDiariasVal = 0;
    let totalBonusVal = 0;
    let bonusPaidVal = 0;
    let bonusPendingVal = 0;
    let dailyPendingVal = 0;

    state.attendanceRecords.forEach(r => {
      if (r.employeeId === emp.id && r.date.startsWith(yearMonth)) {
        const virtualStatus = getVirtualStatus(r);
        let recordVal = Number(r.value) || 0;
        if (virtualStatus === 'present') {
          pCount++;
          if (recordVal <= 0) recordVal = dailyRate;
        } else if (virtualStatus === 'partial') {
          halfCount++;
          if (recordVal <= 0) recordVal = dailyRate / 2;
        } else if (virtualStatus === 'absent') {
          fCount++;
        }

        const bonusVal = Number(r.bonusValue) || 0;
        const discountVal = Number(r.discountValue) || 0;

        const dailyPart = Math.max(0, recordVal - discountVal);
        const remainingDiscount = Math.max(0, discountVal - recordVal);
        const bonusPart = Math.max(0, bonusVal - remainingDiscount);

        const isDailyDone = r.paymentStatus === 'pago' || r.paymentStatus === 'diaria_paga';
        const isBonusDone = r.paymentStatus === 'pago' || r.paymentStatus === 'bonus_pago';

        totalDiariasVal += dailyPart;
        totalBonusVal += bonusPart;

        if (!isDailyDone) dailyPendingVal += dailyPart;
        if (isBonusDone) bonusPaidVal += bonusPart;
        else bonusPendingVal += bonusPart;
      }
    });

    const totalDaysWorked = pCount + (halfCount * 0.5);
    const totalVal = totalDiariasVal + totalBonusVal;

    return {
      dailyRate,
      pCount,
      halfCount,
      fCount,
      totalDaysWorked,
      totalDiariasVal,
      totalBonusVal,
      bonusPaidVal,
      bonusPendingVal,
      dailyPendingVal,
      totalVal
    };
  };

  // Colaboradores desativados filtrados por busca
  const filteredInactiveEmployees = useMemo(() => {
    const list = state.employees.filter(e => e.status === 'inactive');
    if (!inactiveSearch.trim()) return list;
    const q = inactiveSearch.toLowerCase().trim();
    return list.filter(e => 
      e.name.toLowerCase().includes(q) || 
      (e.role && e.role.toLowerCase().includes(q)) ||
      (e.cpf && e.cpf.toLowerCase().includes(q)) ||
      (e.phone && e.phone.toLowerCase().includes(q)) ||
      (e.address && e.address.toLowerCase().includes(q))
    );
  }, [state.employees, inactiveSearch]);

  const formatMoney = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

  const ledgerEntries = useMemo(() => {
    if (!selectedEmployeeFinance) return [];
    
    const attEntries: {
      id: string;
      recordId?: string;
      date: string;
      description: string;
      type: 'in' | 'out';
      value: number;
      source: 'attendance' | 'attendance_bonus' | 'manual';
      sentToFinance: boolean;
    }[] = [];

    state.attendanceRecords
      .filter(r => r.employeeId === selectedEmployeeFinance.id && r.date >= financeSheetStartDate && r.date <= financeSheetEndDate)
      .forEach(r => {
        const netDaily = Math.max(0, r.value - (r.discountValue || 0));
        if (netDaily > 0) {
          attEntries.push({
            id: r.id,
            recordId: r.id,
            date: r.date,
            description: 'DIÁRIA',
            type: 'in',
            value: netDaily,
            source: 'attendance',
            sentToFinance: r.paymentStatus === 'pago' || r.paymentStatus === 'diaria_paga'
          });
        }
        if ((r.bonusValue || 0) > 0) {
          attEntries.push({
            id: `${r.id}__bonus`,
            recordId: r.id,
            date: r.date,
            description: 'BÔNUS DE DIÁRIA',
            type: 'in',
            value: r.bonusValue || 0,
            source: 'attendance_bonus',
            sentToFinance: r.paymentStatus === 'pago' || r.paymentStatus === 'bonus_pago'
          });
        }
      });

    const manualTrans = (state.employeeTransactions || [])
      .filter(t => t.employeeId === selectedEmployeeFinance.id && t.date >= financeSheetStartDate && t.date <= financeSheetEndDate)
      .map(t => ({
        id: t.id,
        date: t.date,
        description: t.description,
        type: t.type,
        value: t.value,
        source: 'manual' as const,
        sentToFinance: t.sentToFinance
      }));

    return [...attEntries, ...manualTrans].sort((a, b) => b.date.localeCompare(a.date));
  }, [state.attendanceRecords, state.employeeTransactions, selectedEmployeeFinance, financeSheetStartDate, financeSheetEndDate]);

  const ledgerBalance = useMemo(() => {
    return ledgerEntries
      .filter(e => !e.sentToFinance)
      .reduce((acc, e) => acc + (e.type === 'in' ? e.value : -e.value), 0);
  }, [ledgerEntries]);

  const getAttendanceLabel = (record: AttendanceRecord | undefined, emp: Employee) => {
    if (!record) return '-';
    const virtualStatus = getVirtualStatus(record);
    switch(virtualStatus) {
      case 'present': return 'P';
      case 'partial': return '½';
      case 'absent': return 'F';
      case 'atestado': return 'AT';
      case 'justified': return 'FJ';
      case 'vacation': return 'FE';
      default: return '-';
    }
  };

  return (
    <div className="space-y-6 pb-24">
      <header className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div>
          <h2 className="text-xl font-black text-[#2d1106] uppercase tracking-tight flex items-center gap-2">
            {rhTab === 'team' && <span>Equipe & Frequência</span>}
            {rhTab === 'inactive' && <span>Colaboradores Desativados</span>}
            {rhTab === 'candidates' && <span>Banco de Candidatos & Talentos</span>}
          </h2>
          <p className="text-[10px] text-[#b0551f] font-bold uppercase tracking-widest mt-1">
            {rhTab === 'team' && 'Gestão de Pessoal Ativo e Controle de Presença / Diárias'}
            {rhTab === 'inactive' && 'Histórico e Reativação de Colaboradores Desligados / Inativos'}
            {rhTab === 'candidates' && 'Banco de Dados para Consultas e Futuras Contratações'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 w-full md:w-auto">
          {/* Alternador de 3 Abas de RH: Equipe vs Desativados vs Banco de Candidatos */}
          <div className="flex bg-slate-200/80 p-1 rounded-2xl w-full sm:w-auto overflow-x-auto">
            <button 
              type="button"
              onClick={() => setRhTab('team')} 
              className={`flex-1 sm:flex-none px-3.5 py-2.5 rounded-xl font-black text-[10px] uppercase flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                rhTab === 'team' 
                  ? 'bg-[#2d1106] text-white shadow-md' 
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Users size={14}/>
              <span>Equipe & Frequência</span>
              <span className={`text-[8px] px-1.5 py-0.5 rounded-full font-black ${
                rhTab === 'team' ? 'bg-[#e9c79b] text-[#2d1106]' : 'bg-slate-300 text-slate-700'
              }`}>
                {ativosEquipeCount}
              </span>
            </button>

            <button 
              type="button"
              onClick={() => setRhTab('inactive')} 
              className={`flex-1 sm:flex-none px-3.5 py-2.5 rounded-xl font-black text-[10px] uppercase flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                rhTab === 'inactive' 
                  ? 'bg-rose-900 text-white shadow-md' 
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <UserX size={14}/>
              <span>Desativados</span>
              <span className={`text-[8px] px-1.5 py-0.5 rounded-full font-black ${
                rhTab === 'inactive' ? 'bg-rose-200 text-rose-900' : 'bg-rose-100 text-rose-700'
              }`}>
                {inativosCount}
              </span>
            </button>

            <button 
              type="button"
              onClick={() => setRhTab('candidates')} 
              className={`flex-1 sm:flex-none px-3.5 py-2.5 rounded-xl font-black text-[10px] uppercase flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                rhTab === 'candidates' 
                  ? 'bg-[#6b2e0c] text-white shadow-md' 
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <UserRoundSearch size={14}/>
              <span>Banco de Candidatos</span>
              <span className={`text-[8px] px-1.5 py-0.5 rounded-full font-black ${
                rhTab === 'candidates' ? 'bg-[#e9c79b] text-[#2d1106]' : 'bg-slate-300 text-slate-700'
              }`}>
                {(state.candidates || []).length}
              </span>
            </button>
          </div>

          {rhTab === 'team' && (
            <>
              <button onClick={() => setShowInactive(!showInactive)} className="flex-1 md:flex-none px-4 py-2.5 bg-white border border-slate-200 rounded-xl font-black text-[9px] uppercase transition-all shadow-sm hover:border-[#e06c32] truncate">
                 {showInactive ? 'Filtrar Apenas Ativos' : 'Exibir Todos na Grade'}
              </button>
              <button onClick={() => { setEditingId(null); setEmployeeForm(initialFormState); setShowForm(true); }} className="flex-1 md:flex-none bg-[#2d1106] text-white px-5 py-2.5 rounded-xl font-black text-[9px] uppercase shadow-lg hover:bg-[#6b2e0c] transition-all flex items-center justify-center gap-2 active:scale-95 shrink-0">
                 <UserPlus size={16}/> Novo Cadastro
              </button>
            </>
          )}

          {rhTab === 'candidates' && (
            <button 
              onClick={() => {
                setEditingCandidateId(null);
                setCandidateForm({ ...initialCandidateForm, status: candidateStatusTab });
                setShowCandidateModal(true);
              }} 
              className="w-full sm:w-auto bg-[#6b2e0c] text-white px-5 py-2.5 rounded-xl font-black text-[9px] uppercase shadow-lg hover:bg-[#8a3b11] transition-all flex items-center justify-center gap-2 active:scale-95 shrink-0"
            >
              <UserPlus size={16}/> Cadastrar Candidato
            </button>
          )}
        </div>
      </header>

      {rhTab === 'team' && (
        <>
          {/* Subtotais de Fechamento do Mês em Visualização */}
          <div className="bg-white p-5 md:p-6 rounded-[32px] border border-slate-200/90 shadow-sm space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-[#2d1106] text-[#e9c79b] flex items-center justify-center shadow-xs shrink-0">
                  <Calendar size={20} />
                </div>
                <div>
                  <span className="text-[9px] font-black text-[#b0551f] uppercase tracking-widest block">
                    Fechamento do Mês em Visualização
                  </span>
                  <h3 className="text-base sm:text-lg font-black text-slate-900 uppercase tracking-tight">
                    {currentCalendarDate.toLocaleString('pt-BR', { month: 'long', year: 'numeric' })}
                  </h3>
                </div>
              </div>
              <div className="flex items-center gap-2 self-start sm:self-auto">
                <button 
                  type="button"
                  onClick={handlePrevMonth}
                  className="px-3 py-1.5 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-xl text-slate-700 font-black text-[9px] uppercase transition-all flex items-center gap-1 shadow-xs cursor-pointer active:scale-95"
                  title="Mês Anterior"
                >
                  <ChevronLeft size={14} /> Mês Anterior
                </button>
                <button 
                  type="button"
                  onClick={handleCurrentMonth}
                  className="px-3 py-1.5 bg-[#f4eddf] hover:bg-[#e9c79b] text-[#6b2e0c] border border-[#e06c32]/30 rounded-xl font-black text-[9px] uppercase transition-all shadow-xs cursor-pointer active:scale-95"
                  title="Mês Atual"
                >
                  Hoje
                </button>
                <button 
                  type="button"
                  onClick={handleNextMonth}
                  className="px-3 py-1.5 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-xl text-slate-700 font-black text-[9px] uppercase transition-all flex items-center gap-1 shadow-xs cursor-pointer active:scale-95"
                  title="Próximo Mês"
                >
                  Próximo <ChevronRight size={14} />
                </button>
              </div>
            </div>

            {/* Subtotais: Já Pago, Devendo (A Pagar), Bônus de Diárias e Fechamento Total */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {/* Subtotal Já Pago */}
              <div className="bg-gradient-to-br from-emerald-50/90 to-emerald-50/40 p-5 rounded-2xl border border-emerald-200/80 shadow-xs flex items-center gap-4 transition-all">
                 <div className="w-12 h-12 bg-emerald-600 text-white rounded-2xl flex items-center justify-center shadow-sm shrink-0">
                   <CheckCircle2 size={24} />
                 </div>
                 <div className="min-w-0">
                    <p className="text-[9px] font-black text-emerald-800 uppercase tracking-wider mb-0.5 truncate">
                      Subtotal Já Pago
                    </p>
                    <h4 className="text-2xl font-black text-emerald-950 tracking-tight truncate">
                      {formatMoney(monthSummary.paid)}
                    </h4>
                    <p className="text-[8px] font-bold text-emerald-700/80 uppercase tracking-wider mt-0.5 truncate">
                      Diárias: {formatMoney(monthSummary.dailyPaid)} • Bônus: {formatMoney(monthSummary.bonusPaid)}
                    </p>
                 </div>
              </div>

              {/* Subtotal Devendo (Pendente) */}
              <div className="bg-gradient-to-br from-amber-50/90 to-amber-50/40 p-5 rounded-2xl border border-amber-200/80 shadow-xs flex items-center gap-4 transition-all">
                 <div className="w-12 h-12 bg-amber-500 text-white rounded-2xl flex items-center justify-center shadow-sm shrink-0">
                   <Wallet size={24} />
                 </div>
                 <div className="min-w-0">
                    <p className="text-[9px] font-black text-amber-800 uppercase tracking-wider mb-0.5 truncate">
                      Subtotal Devendo (A Pagar)
                    </p>
                    <h4 className="text-2xl font-black text-amber-950 tracking-tight truncate">
                      {formatMoney(monthSummary.pending)}
                    </h4>
                    <p className="text-[8px] font-bold text-amber-700/80 uppercase tracking-wider mt-0.5 truncate">
                      Diárias: {formatMoney(monthSummary.dailyPending)} • Bônus: {formatMoney(monthSummary.bonusPending)}
                    </p>
                 </div>
              </div>

              {/* Cálculo de Bônus de Diárias */}
              <div className="bg-gradient-to-br from-[#f4eddf] to-[#eadfce]/60 p-5 rounded-2xl border border-[#e9c79b] shadow-xs flex items-center gap-4 transition-all">
                 <div className="w-12 h-12 bg-[#e06c32] text-white rounded-2xl flex items-center justify-center shadow-sm shrink-0">
                   <Gift size={24} />
                 </div>
                 <div className="min-w-0">
                    <p className="text-[9px] font-black text-[#6b2e0c] uppercase tracking-wider mb-0.5 truncate">
                      Bônus de Diárias
                    </p>
                    <h4 className="text-2xl font-black text-[#2d1106] tracking-tight truncate">
                      {formatMoney(monthSummary.totalBonus)}
                    </h4>
                    <p className="text-[8px] font-bold text-[#b0551f] uppercase tracking-wider mt-0.5 truncate">
                      Pago: {formatMoney(monthSummary.bonusPaid)} • Em aberto: {formatMoney(monthSummary.bonusPending)}
                    </p>
                 </div>
              </div>

              {/* Fechamento Consolidado do Mês */}
              <div className="bg-[#2d1106] p-5 rounded-2xl border border-[#e06c32]/30 shadow-md flex items-center gap-4 transition-all text-white">
                 <div className="w-12 h-12 bg-white/10 text-[#e9c79b] rounded-2xl flex items-center justify-center shadow-inner shrink-0">
                   <DollarSign size={24} />
                 </div>
                 <div className="min-w-0">
                    <p className="text-[9px] font-black text-[#e9c79b] uppercase tracking-wider mb-0.5 truncate">
                      Fechamento do Mês ({currentCalendarDate.toLocaleString('pt-BR', { month: 'short' }).toUpperCase()})
                    </p>
                    <h4 className="text-2xl font-black text-white tracking-tight truncate">
                      {formatMoney(monthSummary.total)}
                    </h4>
                    <p className="text-[8px] font-bold text-white/70 uppercase tracking-wider mt-0.5 truncate">
                      {monthSummary.totalDiasEquipe}d ({monthSummary.countPresencas}P • {monthSummary.countMeias}½) • Bônus {formatMoney(monthSummary.totalBonus)}
                    </p>
                 </div>
              </div>
            </div>
          </div>

          <div className="bg-white rounded-[32px] border border-slate-200 shadow-sm overflow-hidden animate-in fade-in duration-300">
            {/* Barra de Busca na Frequência */}
            <div className="p-4 md:p-5 border-b bg-slate-50/70 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
              <div className="relative w-full sm:w-96">
                <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" size={16} />
                <input 
                  type="text"
                  placeholder="PESQUISAR COLABORADOR NA FREQUÊNCIA..."
                  value={attendanceSearch}
                  onChange={e => setAttendanceSearch(e.target.value)}
                  className="w-full bg-white border-2 border-slate-200 pl-10 pr-9 py-2.5 rounded-2xl text-[10px] font-black uppercase outline-none focus:border-[#6b2e0c] transition-all placeholder:text-slate-400 shadow-xs"
                />
                {attendanceSearch && (
                  <button 
                    type="button" 
                    onClick={() => setAttendanceSearch('')}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                    title="Limpar busca"
                  >
                    <X size={14} />
                  </button>
                )}
              </div>

              <div className="flex items-center justify-between sm:justify-end gap-2">
                <span className="text-[9px] font-black uppercase text-slate-500 bg-white border border-slate-200 px-3 py-2 rounded-xl">
                  Equipe na Grade: {filteredEmployees.length}
                </span>
              </div>
            </div>

            <div className="p-4 md:p-6 border-b bg-slate-50 flex flex-col md:flex-row items-center justify-between gap-3 md:gap-4">
              <div className="flex items-center gap-3">
                <button onClick={handlePrevMonth} className="p-2 hover:bg-white rounded-lg border border-transparent hover:border-slate-200 transition-colors" title="Mês Anterior"><ChevronLeft size={18} /></button>
                <h3 className="text-xs font-black uppercase tracking-[0.2em] text-slate-900">{currentCalendarDate.toLocaleString('pt-BR', { month: 'long', year: 'numeric' }).toUpperCase()}</h3>
                <button onClick={handleNextMonth} className="p-2 hover:bg-white rounded-lg border border-transparent hover:border-slate-200 transition-colors" title="Próximo Mês"><ChevronRight size={18} /></button>
              </div>
              
              {/* Legenda Atualizada: Apenas Presença, Falta e Meia Diária com suas letras e cores */}
              <div className="flex flex-wrap items-center justify-center gap-2 sm:gap-3">
                 <span className="text-[9px] font-black uppercase tracking-widest text-slate-400">Legenda:</span>
                 <div className="inline-flex items-center gap-1.5 bg-emerald-50 border border-emerald-200/80 px-2.5 py-1 rounded-xl">
                   <span className="w-5 h-5 rounded-md bg-emerald-500 text-white font-black flex items-center justify-center text-[10px] shadow-xs">P</span>
                   <span className="text-[9px] font-black uppercase text-emerald-800 tracking-wider">Presença</span>
                 </div>
                 <div className="inline-flex items-center gap-1.5 bg-rose-50 border border-rose-200/80 px-2.5 py-1 rounded-xl">
                   <span className="w-5 h-5 rounded-md bg-rose-500 text-white font-black flex items-center justify-center text-[10px] shadow-xs">F</span>
                   <span className="text-[9px] font-black uppercase text-rose-800 tracking-wider">Falta</span>
                 </div>
                 <div className="inline-flex items-center gap-1.5 bg-amber-50 border border-amber-200/80 px-2.5 py-1 rounded-xl">
                   <span className="w-5 h-5 rounded-md bg-amber-500 text-white font-black flex items-center justify-center text-[10px] shadow-xs">½</span>
                   <span className="text-[9px] font-black uppercase text-amber-800 tracking-wider">Meia Diária</span>
                 </div>
              </div>
            </div>

            {/* ========================================================================= */}
            {/* VISUALIZAÇÃO MOBILE (CELULAR): LANÇAMENTO RÁPIDO POR DIA COM TOQUE ÚNICO */}
            {/* ========================================================================= */}
            <div className="block md:hidden">
              {/* Seletor de Dia no Celular */}
              <div className="p-4 bg-slate-50/90 border-b border-slate-200 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={handlePrevMobileDay}
                    className="p-2.5 bg-white border border-slate-200 rounded-xl text-slate-700 active:scale-95 shadow-xs"
                    title="Dia anterior"
                  >
                    <ChevronLeft size={18} />
                  </button>

                  <div className="text-center flex-1 min-w-0">
                    <span className="text-[9px] font-black uppercase text-[#b0551f] tracking-widest block">
                      Lançar Presença do Dia
                    </span>
                    <p className="text-xs font-black uppercase text-slate-900 truncate">
                      {selectedMobileDateObj.toLocaleDateString('pt-BR', { weekday: 'short', day: '2-digit', month: 'long' })}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={handleNextMobileDay}
                    className="p-2.5 bg-white border border-slate-200 rounded-xl text-slate-700 active:scale-95 shadow-xs"
                    title="Próximo dia"
                  >
                    <ChevronRight size={18} />
                  </button>
                </div>

                {/* Faixa horizontal rolável de dias do mês */}
                <div className="flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-hide">
                  {calendarDays.map(day => {
                    const dateStr = `${currentCalendarDate.getFullYear()}-${String(currentCalendarDate.getMonth() + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
                    const isSelected = day === clampedMobileDay;
                    const isToday = dateStr === new Date().toISOString().split('T')[0];
                    const hasAnyRecord = state.attendanceRecords.some(r => r.date === dateStr);
                    const weekdayShort = new Date(currentCalendarDate.getFullYear(), currentCalendarDate.getMonth(), day)
                      .toLocaleDateString('pt-BR', { weekday: 'short' })
                      .replace('.', '')
                      .slice(0, 3)
                      .toUpperCase();

                    return (
                      <button
                        key={day}
                        type="button"
                        onClick={() => setSelectedMobileDay(day)}
                        className={`min-w-[44px] py-1.5 px-1 rounded-xl border flex flex-col items-center justify-center transition-all shrink-0 cursor-pointer active:scale-95 ${
                          isSelected
                            ? 'bg-[#2d1106] text-white border-[#2d1106] shadow-md'
                            : isToday
                            ? 'bg-blue-50 text-blue-700 border-blue-300 font-black'
                            : 'bg-white text-slate-700 border-slate-200'
                        }`}
                      >
                        <span className={`text-[8px] font-bold uppercase ${isSelected ? 'text-[#e9c79b]' : 'text-slate-400'}`}>
                          {weekdayShort}
                        </span>
                        <span className="text-xs font-black leading-tight">{day}</span>
                        <span className={`w-1.5 h-1.5 rounded-full mt-0.5 ${
                          hasAnyRecord ? (isSelected ? 'bg-[#e9c79b]' : 'bg-emerald-500') : 'bg-transparent'
                        }`} />
                      </button>
                    );
                  })}
                </div>

                {/* Resumo do dia selecionado */}
                {(() => {
                  const dayRecords = state.attendanceRecords.filter(r => r.date === selectedMobileDateStr);
                  const pDay = dayRecords.filter(r => getVirtualStatus(r) === 'present').length;
                  const halfDay = dayRecords.filter(r => getVirtualStatus(r) === 'partial').length;
                  const fDay = dayRecords.filter(r => getVirtualStatus(r) === 'absent').length;
                  return (
                    <div className="flex items-center justify-between text-[9px] font-black uppercase text-slate-500 bg-white px-3 py-2 rounded-xl border border-slate-200/80">
                      <span className="text-emerald-700">Presenças: {pDay}</span>
                      <span className="text-amber-700">Meias: {halfDay}</span>
                      <span className="text-rose-700">Faltas: {fDay}</span>
                    </div>
                  );
                })()}
              </div>

              {/* Cards Mobile dos Colaboradores */}
              {filteredEmployees.length === 0 ? (
                <div className="p-8 text-center text-xs font-bold text-slate-400 uppercase">
                  Nenhum colaborador localizado para a pesquisa aplicada.
                </div>
              ) : (
                <div className="divide-y divide-slate-100">
                  {filteredEmployees.map(emp => {
                    const stats = getEmployeeMonthStats(emp);
                    const att = state.attendanceRecords.find(r => r.employeeId === emp.id && r.date === selectedMobileDateStr);
                    const virtualStatus = att ? getVirtualStatus(att) : null;

                    return (
                      <div key={emp.id} className={`p-4 space-y-3 bg-white ${emp.status === 'inactive' ? 'opacity-60' : ''}`}>
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0 flex-1" onClick={() => setSelectedEmployeeFinance(emp)}>
                            <h4 className={`text-xs font-black uppercase leading-snug break-words flex items-center gap-1.5 ${emp.status === 'inactive' ? 'text-slate-400 line-through' : 'text-slate-900'}`}>
                              {emp.paymentModality === 'CLT' && <Clock size={12} className="text-blue-500 shrink-0" />}
                              <span>{emp.name}</span>
                            </h4>
                            <p className="text-[10px] font-bold text-slate-400 uppercase mt-0.5">{emp.role}</p>
                            <div className="flex flex-wrap items-center gap-1.5 mt-1.5">
                              <span className="text-[9px] font-black bg-slate-100 text-slate-700 px-2 py-0.5 rounded-md">
                                Diária: {formatMoney(stats.dailyRate)}
                              </span>
                              <span className="text-[9px] font-black bg-emerald-50 text-emerald-800 border border-emerald-200 px-2 py-0.5 rounded-md">
                                Mês: {stats.totalDaysWorked > 0 ? stats.totalDaysWorked.toFixed(1).replace('.0', '') : '0'}d • {formatMoney(stats.totalVal)}
                              </span>
                              {stats.totalBonusVal > 0 && (
                                <span className="text-[9px] font-black bg-[#f4eddf] text-[#6b2e0c] border border-[#e9c79b] px-2 py-0.5 rounded-md inline-flex items-center gap-1">
                                  <Gift size={10} className="text-[#e06c32]" />
                                  Bônus: +{formatMoney(stats.totalBonusVal)} ({stats.bonusPendingVal <= 0 ? 'Pago' : stats.bonusPaidVal > 0 ? `Aberto ${formatMoney(stats.bonusPendingVal)}` : 'Em aberto'})
                                </span>
                              )}
                            </div>
                          </div>

                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => setSelectedEmployeeFinance(emp)}
                              className="p-2 bg-slate-100 text-slate-600 hover:text-blue-600 rounded-xl"
                              title="Extrato / Ficha"
                            >
                              <Wallet size={14} />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleEdit(emp)}
                              className="p-2 bg-slate-100 text-blue-600 rounded-xl"
                              title="Editar Colaborador"
                            >
                              <Edit2 size={14} />
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmStatusToggle(emp)}
                              className={`p-2 bg-slate-100 rounded-xl ${emp.status === 'active' ? 'text-rose-500' : 'text-emerald-600'}`}
                              title={emp.status === 'active' ? 'Desativar' : 'Ativar'}
                            >
                              <Power size={14} />
                            </button>
                          </div>
                        </div>

                        {emp.paymentModality === 'CLT' ? (
                          <button
                            type="button"
                            onClick={() => handleToggleAttendance(emp.id, selectedMobileDateStr)}
                            className={`w-full py-3 rounded-2xl text-[10px] font-black uppercase tracking-wider border transition-all flex items-center justify-center gap-2 ${
                              att
                                ? 'bg-[#2d1106] text-white border-[#2d1106]'
                                : 'bg-slate-50 text-slate-700 border-slate-200'
                            }`}
                          >
                            <Clock size={14} />
                            <span>
                              {att
                                ? `Ponto Registrado (${getAttendanceLabel(att, emp)}) • Toque para editar`
                                : 'Registrar Ponto / Presença'}
                            </span>
                          </button>
                        ) : (
                          <div className="space-y-1.5">
                            <div className="grid grid-cols-3 gap-2">
                              <button
                                type="button"
                                onClick={() => handleSetAttendance(emp.id, selectedMobileDateStr, 'present')}
                                className={`py-2.5 px-2 rounded-2xl border-2 font-black text-[10px] uppercase flex items-center justify-center gap-1.5 transition-all active:scale-95 cursor-pointer ${
                                  virtualStatus === 'present'
                                    ? 'bg-emerald-600 text-white border-emerald-600 shadow-sm'
                                    : 'bg-emerald-50/70 text-emerald-800 border-emerald-200 hover:bg-emerald-100'
                                }`}
                              >
                                <span className={`w-5 h-5 rounded-md flex items-center justify-center text-[10px] font-black ${
                                  virtualStatus === 'present' ? 'bg-white/20 text-white' : 'bg-emerald-600 text-white'
                                }`}>P</span>
                                <span>Presença</span>
                              </button>

                              <button
                                type="button"
                                onClick={() => handleSetAttendance(emp.id, selectedMobileDateStr, 'partial')}
                                className={`py-2.5 px-2 rounded-2xl border-2 font-black text-[10px] uppercase flex items-center justify-center gap-1.5 transition-all active:scale-95 cursor-pointer ${
                                  virtualStatus === 'partial'
                                    ? 'bg-amber-500 text-white border-amber-500 shadow-sm'
                                    : 'bg-amber-50/70 text-amber-800 border-amber-200 hover:bg-amber-100'
                                }`}
                              >
                                <span className={`w-5 h-5 rounded-md flex items-center justify-center text-[10px] font-black ${
                                  virtualStatus === 'partial' ? 'bg-white/20 text-white' : 'bg-amber-500 text-white'
                                }`}>½</span>
                                <span>Meia</span>
                              </button>

                              <button
                                type="button"
                                onClick={() => handleSetAttendance(emp.id, selectedMobileDateStr, 'absent')}
                                className={`py-2.5 px-2 rounded-2xl border-2 font-black text-[10px] uppercase flex items-center justify-center gap-1.5 transition-all active:scale-95 cursor-pointer ${
                                  virtualStatus === 'absent'
                                    ? 'bg-rose-500 text-white border-rose-500 shadow-sm'
                                    : 'bg-rose-50/70 text-rose-800 border-rose-200 hover:bg-rose-100'
                                }`}
                              >
                                <span className={`w-5 h-5 rounded-md flex items-center justify-center text-[10px] font-black ${
                                  virtualStatus === 'absent' ? 'bg-white/20 text-white' : 'bg-rose-500 text-white'
                                }`}>F</span>
                                <span>Falta</span>
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Rodapé Resumo Mobile */}
              <div className="p-4 bg-slate-100 border-t border-slate-200 flex items-center justify-between text-[10px] font-black uppercase text-slate-800">
                <span>Total Equipe ({filteredEmployees.length})</span>
                <span className="text-emerald-900">
                  {monthSummary.totalDiasEquipe} dias • {formatMoney(monthSummary.total)}
                </span>
              </div>
            </div>

            {/* ========================================================================= */}
            {/* VISUALIZAÇÃO DESKTOP: GRADE COMPLETA DO MÊS                               */}
            {/* ========================================================================= */}
            <div className="hidden md:block overflow-x-auto scrollbar-hide">
              <table className="w-full min-w-[1250px] border-collapse">
                <thead className="bg-slate-50 text-[9px] font-black text-slate-400 uppercase border-b">
                  <tr>
                    <th className="sticky left-0 z-20 bg-slate-50 p-3 md:p-4 text-left border-r shadow-[4px_0_10px_-4px_rgba(0,0,0,0.1)] min-w-[180px] md:min-w-[220px]">Colaborador</th>
                    {calendarDays.map(day => {
                       const dateStr = `${currentCalendarDate.getFullYear()}-${String(currentCalendarDate.getMonth() + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
                       const isToday = dateStr === new Date().toISOString().split('T')[0];
                       return (
                         <th key={day} className="p-1 md:p-2 text-center border-r min-w-[38px] md:min-w-[34px]">
                           <span className={`inline-flex items-center justify-center w-8 h-8 md:w-7 md:h-7 rounded-lg transition-all ${isToday ? 'bg-blue-600 text-white shadow-md' : ''}`}>
                            {day}
                           </span>
                         </th>
                       );
                    })}
                    {/* Colunas Resumo de Contabilização das Diárias */}
                    <th className="p-2 text-center border-r min-w-[80px] bg-slate-100 text-slate-700">Diária</th>
                    <th className="p-2 text-center border-r min-w-[38px] bg-emerald-50 text-emerald-800" title="Total de Presenças (P)">P</th>
                    <th className="p-2 text-center border-r min-w-[38px] bg-amber-50 text-amber-800" title="Total de Meias Diárias (½)">½</th>
                    <th className="p-2 text-center border-r min-w-[38px] bg-rose-50 text-rose-800" title="Total de Faltas (F)">F</th>
                    <th className="p-2 text-center border-r min-w-[50px] bg-slate-100 text-slate-700" title="Dias Equivalentes Trabalhados">Dias</th>
                    <th className="p-2 text-right border-r min-w-[100px] bg-[#f4eddf] text-[#6b2e0c] font-black" title="Bônus de Diárias inseridos em Relatórios">Bônus (R$)</th>
                    <th className="p-2 text-right border-r min-w-[115px] bg-emerald-100/70 text-emerald-950 font-black">Subtotal (R$)</th>
                    <th className="p-2 text-center min-w-[44px] bg-slate-100 text-slate-600" title="Extrato / Ficha Financeira">Ficha</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredEmployees.length === 0 ? (
                    <tr>
                      <td colSpan={calendarDays.length + 9} className="p-8 text-center text-xs font-bold text-slate-400 uppercase">
                        Nenhum colaborador localizado para o filtro aplicado.
                      </td>
                    </tr>
                  ) : filteredEmployees.map(emp => {
                    const stats = getEmployeeMonthStats(emp);
                    return (
                      <tr key={emp.id} className={`hover:bg-slate-50/50 transition-colors group ${emp.status === 'inactive' ? 'opacity-50' : ''}`}>
                        <td className="sticky left-0 z-10 bg-white p-3 md:p-4 border-r shadow-[4px_0_10px_-4px_rgba(0,0,0,0.1)]">
                          <div className="flex flex-col md:flex-row md:justify-between md:items-center gap-1 md:gap-2">
                            <div className="min-w-0">
                              <p onClick={() => setSelectedEmployeeFinance(emp)} className={`text-[9px] md:text-[10px] font-black uppercase truncate flex items-center gap-1 cursor-pointer hover:text-blue-600 transition-colors ${emp.status === 'inactive' ? 'text-slate-400 line-through' : 'text-slate-800'}`}>
                                {emp.paymentModality === 'CLT' && <Clock size={10} className="text-blue-500" />}
                                {emp.name}
                              </p>
                              <p className="text-[7px] md:text-[8px] text-slate-400 font-bold uppercase truncate">{emp.role}</p>
                            </div>
                            <div className="flex items-center gap-1">
                              <button onClick={() => handleEdit(emp)} className="p-1 text-blue-500 hover:bg-blue-50 rounded-lg cursor-pointer" title="Editar Colaborador"><Edit2 size={10}/></button>
                              <button onClick={() => setConfirmStatusToggle(emp)} className={`p-1 rounded-lg cursor-pointer ${emp.status === 'active' ? 'text-rose-400 hover:bg-rose-50' : 'text-emerald-500 hover:bg-emerald-50'}`} title={emp.status === 'active' ? 'Desativar' : 'Ativar'}><Power size={10}/></button>
                            </div>
                          </div>
                        </td>
                        {calendarDays.map(day => {
                          const dateStr = `${currentCalendarDate.getFullYear()}-${String(currentCalendarDate.getMonth() + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
                          const att = state.attendanceRecords.find(r => r.employeeId === emp.id && r.date === dateStr);
                          const isToday = dateStr === new Date().toISOString().split('T')[0];
                          const virtualStatus = att ? getVirtualStatus(att) : null;
                          let bgColor = 'text-slate-200 hover:bg-slate-100';
                          if (att) {
                              switch(virtualStatus) {
                                case 'present': bgColor = 'bg-emerald-600 text-white shadow-inner font-black'; break;
                                case 'absent': bgColor = 'bg-rose-500 text-white shadow-inner font-black'; break;
                                case 'partial': bgColor = 'bg-amber-500 text-white shadow-inner font-black'; break;
                                case 'atestado': bgColor = 'bg-purple-600 text-white shadow-inner font-black'; break;
                                case 'justified': bgColor = 'bg-sky-500 text-white shadow-inner font-black'; break;
                                case 'vacation': bgColor = 'bg-amber-400 text-white shadow-inner font-black'; break;
                              }
                          } else if (isToday) {
                              bgColor = 'bg-blue-50/40 text-blue-500 font-bold';
                          }
                          return (
                            <td key={day} onClick={() => handleToggleAttendance(emp.id, dateStr)} className={`p-0 border-r h-12 md:h-10 text-center text-[10px] font-black transition-all cursor-pointer active:scale-95 ${bgColor}`}>
                              {getAttendanceLabel(att, emp)}
                            </td>
                          );
                        })}
                        {/* Células Resumo de Diárias e Bônus do Colaborador */}
                        <td className="p-2 text-center border-r text-[10px] font-bold bg-slate-50/70 text-slate-700">
                          {formatMoney(stats.dailyRate)}
                        </td>
                        <td className="p-2 text-center border-r text-[10px] font-black bg-emerald-50/40 text-emerald-800">
                          {stats.pCount > 0 ? stats.pCount : '-'}
                        </td>
                        <td className="p-2 text-center border-r text-[10px] font-black bg-amber-50/40 text-amber-800">
                          {stats.halfCount > 0 ? stats.halfCount : '-'}
                        </td>
                        <td className="p-2 text-center border-r text-[10px] font-black bg-rose-50/40 text-rose-700">
                          {stats.fCount > 0 ? stats.fCount : '-'}
                        </td>
                        <td className="p-2 text-center border-r text-[10px] font-black bg-slate-50/80 text-slate-900">
                          {stats.totalDaysWorked > 0 ? stats.totalDaysWorked.toFixed(1).replace('.0', '') : '0'}
                        </td>
                        <td className="p-2 text-right border-r text-[10px] font-black bg-[#f4eddf]/50 text-[#6b2e0c]">
                          {stats.totalBonusVal > 0 ? (
                            <div className="flex flex-col items-end leading-tight">
                              <span>+{formatMoney(stats.totalBonusVal)}</span>
                              <span className={`text-[7px] uppercase font-black ${stats.bonusPendingVal <= 0 ? 'text-emerald-700' : stats.bonusPaidVal > 0 ? 'text-amber-700' : 'text-[#b0551f]'}`}>
                                {stats.bonusPendingVal <= 0 ? 'Pago' : stats.bonusPaidVal > 0 ? `Aberto ${formatMoney(stats.bonusPendingVal)}` : 'Em aberto'}
                              </span>
                            </div>
                          ) : '-'}
                        </td>
                        <td className="p-2 text-right border-r text-[11px] font-black bg-emerald-50/90 text-emerald-950">
                          <div className="flex flex-col items-end leading-tight">
                            <span>{formatMoney(stats.totalVal)}</span>
                            {stats.totalBonusVal > 0 && (
                              <span className="text-[7px] font-bold text-emerald-700/80 uppercase">
                                {formatMoney(stats.totalDiariasVal)} + {formatMoney(stats.totalBonusVal)}
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="p-2 text-center">
                          <button 
                            type="button"
                            onClick={() => setSelectedEmployeeFinance(emp)}
                            className="p-1.5 hover:bg-slate-200 text-slate-600 hover:text-blue-600 rounded-lg transition-colors cursor-pointer"
                            title={`Abrir extrato de diárias de ${emp.name}`}
                          >
                            <Wallet size={14} />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
                <tfoot className="bg-slate-100/90 border-t-2 border-slate-300 font-black text-[10px] uppercase text-slate-800">
                  <tr>
                    <td className="sticky left-0 z-10 bg-slate-100 p-3 md:p-4 text-left border-r shadow-[4px_0_10px_-4px_rgba(0,0,0,0.1)]">
                      Total Equipe ({filteredEmployees.length})
                    </td>
                    <td colSpan={calendarDays.length} className="p-2 text-center text-slate-500 font-bold border-r">
                      Total de diárias e bônus contabilizados no mês
                    </td>
                    <td className="p-2 text-center border-r text-slate-400">-</td>
                    <td className="p-2 text-center border-r text-emerald-800 bg-emerald-100/50">{monthSummary.countPresencas}</td>
                    <td className="p-2 text-center border-r text-amber-800 bg-amber-100/50">{monthSummary.countMeias}</td>
                    <td className="p-2 text-center border-r text-rose-800 bg-rose-100/50">{monthSummary.countFaltas}</td>
                    <td className="p-2 text-center border-r text-slate-900 bg-slate-200/70">{monthSummary.totalDiasEquipe}</td>
                    <td className="p-2 text-right border-r text-[#6b2e0c] bg-[#f4eddf] text-[10px]">
                      +{formatMoney(monthSummary.totalBonus)}
                    </td>
                    <td className="p-2 text-right border-r text-emerald-950 bg-emerald-200/80 text-xs">
                      {formatMoney(monthSummary.total)}
                    </td>
                    <td className="p-2 text-center">-</td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </div>
        </>
      )}

      {/* ========================================================================= */}
      {/* ABA: COLABORADORES DESATIVADOS                                            */}
      {/* ========================================================================= */}
      {rhTab === 'inactive' && (
        <div className="space-y-6 animate-in fade-in duration-300">
          {/* Top Banner de Colaboradores Desativados */}
          <div className="bg-white p-6 rounded-[32px] border border-slate-200/90 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              <div className="w-14 h-14 rounded-2xl bg-rose-50 text-rose-600 border border-rose-200 flex items-center justify-center shadow-xs shrink-0">
                <UserX size={28} />
              </div>
              <div>
                <span className="text-[9px] font-black uppercase text-rose-700 tracking-widest block">
                  Gestão de Inativos & Desligados
                </span>
                <h3 className="text-xl font-black text-slate-900 uppercase tracking-tight">
                  Colaboradores Desativados ({inativosCount})
                </h3>
                <p className="text-[10px] text-slate-400 font-bold uppercase mt-0.5">
                  Consulte histórico, fichas de pagamento e reative colaboradores a qualquer momento
                </p>
              </div>
            </div>

            {/* Busca de Desativados */}
            <div className="relative w-full md:w-80">
              <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" size={16} />
              <input 
                type="text"
                placeholder="BUSCAR POR NOME, CARGO, CPF OU TELEFONE..."
                value={inactiveSearch}
                onChange={e => setInactiveSearch(e.target.value)}
                className="w-full bg-slate-50 border border-slate-200 pl-10 pr-4 py-3 rounded-2xl text-[10px] font-black uppercase outline-none focus:bg-white focus:border-rose-400 shadow-xs transition-all"
              />
              {inactiveSearch && (
                <button 
                  onClick={() => setInactiveSearch('')} 
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                >
                  <X size={14} />
                </button>
              )}
            </div>
          </div>

          {/* Lista de Colaboradores Desativados */}
          <div className="bg-white rounded-[32px] border border-slate-200/90 shadow-sm overflow-hidden">
            <div className="p-5 border-b border-slate-100 bg-slate-50/50 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <span className="text-[10px] font-black text-slate-500 uppercase tracking-widest flex items-center gap-2">
                <Users size={16} className="text-rose-600"/> 
                Listagem de Inativos ({filteredInactiveEmployees.length})
              </span>
              <span className="text-[9px] font-bold text-slate-400 uppercase">
                Clique em Reativar para retornar o colaborador à equipe ativa imediatamente
              </span>
            </div>

            {filteredInactiveEmployees.length === 0 ? (
              <div className="p-16 text-center space-y-4">
                <div className="w-16 h-16 rounded-3xl bg-slate-100 flex items-center justify-center text-slate-400 mx-auto">
                  <UserCheck size={32} className="text-emerald-600" />
                </div>
                <div>
                  <h4 className="text-sm font-black text-slate-700 uppercase">
                    {inactiveSearch ? 'Nenhum colaborador desativado encontrado' : 'Nenhum colaborador desativado'}
                  </h4>
                  <p className="text-xs text-slate-400 mt-1 max-w-sm mx-auto">
                    {inactiveSearch 
                      ? 'Tente ajustar os termos de pesquisa pelo nome, cargo ou CPF.' 
                      : 'Todos os colaboradores cadastrados estão atualmente com status ativo.'}
                  </p>
                </div>
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {filteredInactiveEmployees.map(emp => {
                  return (
                    <div key={emp.id} className="p-5 md:p-6 hover:bg-slate-50/60 transition-colors flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                      {/* Dados Básicos */}
                      <div className="flex items-start sm:items-center gap-3 md:gap-4 min-w-0">
                        <div className="w-12 h-12 rounded-2xl bg-slate-100 text-slate-400 border border-slate-200 flex items-center justify-center font-black text-base shadow-xs shrink-0">
                          {emp.name.charAt(0)}
                        </div>
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <h4 className="text-sm font-black text-slate-800 uppercase tracking-tight">
                              {emp.name}
                            </h4>
                            <span className="px-2 py-0.5 rounded-md text-[8px] font-black uppercase bg-rose-100 text-rose-800 border border-rose-200 shrink-0">
                              Desativado
                            </span>
                            <span className="px-2 py-0.5 rounded-md text-[8px] font-black uppercase bg-slate-100 text-slate-600 border border-slate-200 shrink-0">
                              {emp.paymentModality === 'CLT' ? 'REGIME CLT' : `DIÁRIA • ${formatMoney(Number(emp.defaultValue) || 120)}`}
                            </span>
                          </div>
                          <p className="text-[9px] font-bold text-slate-400 uppercase mt-0.5">
                            {emp.role} {emp.admissionDate && `• Admissão: ${emp.admissionDate.split('-').reverse().join('/')}`}
                          </p>

                          {/* Detalhes de Contato */}
                          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 mt-2 text-[10px] text-slate-500 font-bold">
                            {emp.phone && (
                              <span className="inline-flex items-center gap-1">
                                <Phone size={11} className="text-slate-400"/> {emp.phone}
                              </span>
                            )}
                            {emp.cpf && (
                              <span className="inline-flex items-center gap-1">
                                <CreditCard size={11} className="text-slate-400"/> CPF: {emp.cpf}
                              </span>
                            )}
                            {emp.pixKey && (
                              <span className="inline-flex items-center gap-1">
                                <Wallet size={11} className="text-slate-400"/> PIX: {emp.pixKey}
                              </span>
                            )}
                            {emp.address && (
                              <span className="inline-flex items-center gap-1">
                                <MapPin size={11} className="text-slate-400"/> {emp.address}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      {/* Botões de Ação */}
                      <div className="flex items-center gap-2 self-start lg:self-auto shrink-0 flex-wrap">
                        {/* Botão de Reativar */}
                        <button
                          type="button"
                          onClick={() => setConfirmStatusToggle(emp)}
                          className="bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2.5 rounded-xl font-black text-[9px] uppercase tracking-wider flex items-center gap-1.5 shadow-sm transition-all active:scale-95 cursor-pointer"
                          title="Reativar colaborador para voltar à equipe ativa"
                        >
                          <Power size={13} />
                          <span>Reativar Colaborador</span>
                        </button>

                        {/* Botão de Ficha Financeira */}
                        <button
                          type="button"
                          onClick={() => setSelectedEmployeeFinance(emp)}
                          className="bg-slate-100 hover:bg-slate-200 text-slate-700 px-3.5 py-2.5 rounded-xl font-black text-[9px] uppercase tracking-wider flex items-center gap-1.5 transition-all cursor-pointer"
                          title="Ver ficha financeira e extrato histórico"
                        >
                          <Wallet size={13} className="text-slate-500" />
                          <span>Extrato / Ficha</span>
                        </button>

                        {/* Botão de Editar */}
                        <button
                          type="button"
                          onClick={() => handleEdit(emp)}
                          className="p-2.5 text-slate-600 hover:text-slate-900 bg-slate-100 hover:bg-slate-200 rounded-xl transition-all cursor-pointer"
                          title="Editar cadastro do colaborador"
                        >
                          <Edit2 size={14} />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* ABA: BANCO DE CANDIDATOS (CURRÍCULOS & TALENTOS PARA CONTRATAÇÃO)         */}
      {/* ========================================================================= */}
      {rhTab === 'candidates' && (
        /* ========================================================================= */
        /* ABA: BANCO DE CANDIDATOS (CURRÍCULOS & TALENTOS PARA CONTRATAÇÃO)         */
        /* ========================================================================= */
        <div className="space-y-6 animate-in fade-in duration-300">
          {/* Botões de Separação por Status: Ativos, Convocados, Reservas e Descartados / Arquivados */}
          <div className="bg-white p-2 rounded-[24px] border border-slate-200/90 shadow-xs grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
            <button
              type="button"
              onClick={() => {
                candidateTabTouched.current = true;
                setCandidateStatusTab('ativo');
              }}
              className={`px-4 py-3.5 rounded-2xl font-black text-[11px] uppercase tracking-wider flex items-center justify-between transition-all cursor-pointer ${
                candidateStatusTab === 'ativo'
                  ? 'bg-emerald-700 text-white shadow-md'
                  : 'bg-slate-50 text-slate-600 hover:bg-emerald-50 hover:text-emerald-800'
              }`}
            >
              <span className="flex items-center gap-2">
                <CheckCircle2 size={16} className={candidateStatusTab === 'ativo' ? 'text-emerald-200' : 'text-emerald-600'} />
                <span>Ativos</span>
              </span>
              <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-black ${
                candidateStatusTab === 'ativo' ? 'bg-white/20 text-white' : 'bg-emerald-100 text-emerald-800'
              }`}>
                {ativosCount}
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                candidateTabTouched.current = true;
                setCandidateStatusTab('convocado');
              }}
              className={`px-4 py-3.5 rounded-2xl font-black text-[11px] uppercase tracking-wider flex items-center justify-between transition-all cursor-pointer ${
                candidateStatusTab === 'convocado'
                  ? 'bg-amber-600 text-white shadow-md'
                  : 'bg-slate-50 text-slate-600 hover:bg-amber-50 hover:text-amber-800'
              }`}
            >
              <span className="flex items-center gap-2">
                <UserCheck size={16} className={candidateStatusTab === 'convocado' ? 'text-amber-100' : 'text-amber-600'} />
                <span>Convocados</span>
              </span>
              <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-black ${
                candidateStatusTab === 'convocado' ? 'bg-white/20 text-white' : 'bg-amber-100 text-amber-800'
              }`}>
                {convocadosCount}
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                candidateTabTouched.current = true;
                setCandidateStatusTab('reserva');
              }}
              className={`px-4 py-3.5 rounded-2xl font-black text-[11px] uppercase tracking-wider flex items-center justify-between transition-all cursor-pointer ${
                candidateStatusTab === 'reserva'
                  ? 'bg-blue-700 text-white shadow-md'
                  : 'bg-slate-50 text-slate-600 hover:bg-blue-50 hover:text-blue-800'
              }`}
            >
              <span className="flex items-center gap-2">
                <Users size={16} className={candidateStatusTab === 'reserva' ? 'text-blue-200' : 'text-blue-600'} />
                <span>Reservas</span>
              </span>
              <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-black ${
                candidateStatusTab === 'reserva' ? 'bg-white/20 text-white' : 'bg-blue-100 text-blue-800'
              }`}>
                {reservasCount}
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                candidateTabTouched.current = true;
                setCandidateStatusTab('descartado');
              }}
              className={`px-4 py-3.5 rounded-2xl font-black text-[11px] uppercase tracking-wider flex items-center justify-between transition-all cursor-pointer ${
                candidateStatusTab === 'descartado'
                  ? 'bg-slate-800 text-white shadow-md'
                  : 'bg-slate-50 text-slate-600 hover:bg-slate-200/70 hover:text-slate-900'
              }`}
            >
              <span className="flex items-center gap-2">
                <Archive size={16} className={candidateStatusTab === 'descartado' ? 'text-slate-300' : 'text-slate-500'} />
                <span>Descartados / Arquivados</span>
              </span>
              <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-black ${
                candidateStatusTab === 'descartado' ? 'bg-white/20 text-white' : 'bg-slate-200 text-slate-700'
              }`}>
                {descartadosCount}
              </span>
            </button>
          </div>

          {/* 4 Cards Resumo: Ativos, Convocados, Reservas e Descartados / Arquivados */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {/* Card 1: Ativos */}
            <div 
              onClick={() => {
                candidateTabTouched.current = true;
                setCandidateStatusTab('ativo');
              }}
              className={`p-5 rounded-[28px] border transition-all cursor-pointer select-none flex items-center justify-between ${
                candidateStatusTab === 'ativo' 
                  ? 'bg-emerald-50/80 border-emerald-400 shadow-sm ring-2 ring-emerald-400/30' 
                  : 'bg-white border-slate-200/80 shadow-xs hover:border-emerald-300'
              }`}
            >
              <div>
                <span className="text-[9px] font-black uppercase text-emerald-800 tracking-wider flex items-center gap-1.5">
                  <CheckCircle2 size={13} className="text-emerald-600" /> Ativos
                </span>
                <p className="text-3xl font-black text-emerald-950 mt-1">{ativosCount}</p>
                <p className="text-[9px] font-bold text-emerald-700/80 uppercase mt-0.5">
                  Disponíveis na frequência da equipe
                </p>
              </div>
              <div className="w-13 h-13 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
                <CheckCircle2 size={24} />
              </div>
            </div>

            {/* Card 2: Convocados */}
            <div 
              onClick={() => {
                candidateTabTouched.current = true;
                setCandidateStatusTab('convocado');
              }}
              className={`p-5 rounded-[28px] border transition-all cursor-pointer select-none flex items-center justify-between ${
                candidateStatusTab === 'convocado' 
                  ? 'bg-amber-50/80 border-amber-400 shadow-sm ring-2 ring-amber-400/30' 
                  : 'bg-white border-slate-200/80 shadow-xs hover:border-amber-300'
              }`}
            >
              <div>
                <span className="text-[9px] font-black uppercase text-amber-800 tracking-wider flex items-center gap-1.5">
                  <UserCheck size={13} className="text-amber-600" /> Convocados
                </span>
                <p className="text-3xl font-black text-amber-950 mt-1">{convocadosCount}</p>
                <p className="text-[9px] font-bold text-amber-700/80 uppercase mt-0.5">
                  Chamados / Aguardando início
                </p>
              </div>
              <div className="w-13 h-13 rounded-2xl bg-amber-50 text-amber-600 flex items-center justify-center">
                <UserCheck size={24} />
              </div>
            </div>

            {/* Card 3: Reservas */}
            <div 
              onClick={() => {
                candidateTabTouched.current = true;
                setCandidateStatusTab('reserva');
              }}
              className={`p-5 rounded-[28px] border transition-all cursor-pointer select-none flex items-center justify-between ${
                candidateStatusTab === 'reserva' 
                  ? 'bg-blue-50/70 border-blue-400 shadow-sm ring-2 ring-blue-400/30' 
                  : 'bg-white border-slate-200/80 shadow-xs hover:border-blue-300'
              }`}
            >
              <div>
                <span className="text-[9px] font-black uppercase text-blue-700 tracking-wider flex items-center gap-1.5">
                  <Users size={13} /> Reservas
                </span>
                <p className="text-3xl font-black text-slate-900 mt-1">{reservasCount}</p>
                <p className="text-[9px] font-bold text-slate-400 uppercase mt-0.5">
                  Banco de talentos & disponíveis
                </p>
              </div>
              <div className="w-13 h-13 rounded-2xl bg-blue-50 text-blue-600 flex items-center justify-center">
                <Users size={24} />
              </div>
            </div>

            {/* Card 4: Descartados / Arquivados */}
            <div 
              onClick={() => {
                candidateTabTouched.current = true;
                setCandidateStatusTab('descartado');
              }}
              className={`p-5 rounded-[28px] border transition-all cursor-pointer select-none flex items-center justify-between ${
                candidateStatusTab === 'descartado' 
                  ? 'bg-slate-100 border-slate-400 shadow-sm ring-2 ring-slate-400/30' 
                  : 'bg-white border-slate-200/80 shadow-xs hover:border-slate-300'
              }`}
            >
              <div>
                <span className="text-[9px] font-black uppercase text-slate-500 tracking-wider flex items-center gap-1.5">
                  <Archive size={13} /> Descartados / Arquivados
                </span>
                <p className="text-3xl font-black text-slate-700 mt-1">{descartadosCount}</p>
                <p className="text-[9px] font-bold text-slate-400 uppercase mt-0.5">
                  Histórico & desconsiderados
                </p>
              </div>
              <div className="w-13 h-13 rounded-2xl bg-slate-100 text-slate-500 flex items-center justify-center">
                <Archive size={24} />
              </div>
            </div>
          </div>

          {/* Barra de Pesquisa e Cargo */}
          <div className="bg-white p-5 rounded-[28px] border border-slate-200/80 shadow-xs flex flex-col md:flex-row items-center justify-between gap-4">
            <div className="relative w-full md:w-96">
              <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" size={18} />
              <input 
                type="text"
                placeholder="BUSCAR POR NOME, EXPERIÊNCIA, BAIRRO OU CARGO..."
                value={candidateSearchText}
                onChange={e => setCandidateSearchText(e.target.value)}
                className="w-full bg-slate-50 border-2 border-slate-100 pl-11 pr-4 py-3 rounded-2xl text-xs font-black uppercase outline-none focus:bg-white focus:border-[#6b2e0c] transition-all placeholder:text-slate-400"
              />
            </div>

            <div className="flex flex-wrap items-center gap-3 w-full md:w-auto justify-end">
              {/* Filtro por Cargo */}
              <select 
                value={candidateRoleFilter}
                onChange={e => setCandidateRoleFilter(e.target.value)}
                className="bg-slate-50 border border-slate-200 px-4 py-3 rounded-2xl text-[10px] font-black uppercase outline-none focus:border-[#6b2e0c]"
              >
                <option value="ALL">CARGO PRETENDIDO: TODOS</option>
                {state.employeeRoles.map(role => (
                  <option key={role} value={role}>{role.toUpperCase()}</option>
                ))}
              </select>

              <button 
                onClick={() => {
                  setEditingCandidateId(null);
                  setCandidateForm({ ...initialCandidateForm, status: candidateStatusTab });
                  setShowCandidateModal(true);
                }}
                className="bg-[#6b2e0c] hover:bg-[#8a3b11] text-white px-5 py-3 rounded-2xl font-black text-[10px] uppercase tracking-wider flex items-center gap-2 shadow-md transition-all active:scale-95"
              >
                <UserPlus size={16}/> CADASTRAR CANDIDATO
              </button>
            </div>
          </div>

          {/* Lista / Tabela de Candidatos Separada pelo Botão de Status */}
          <div className="bg-white rounded-[32px] border border-slate-200/80 shadow-sm overflow-hidden">
            <div className="p-5 border-b border-slate-100 bg-slate-50/50 flex flex-wrap justify-between items-center gap-2">
              <span className="text-[10px] font-black text-slate-700 uppercase tracking-widest flex items-center gap-2">
                {candidateStatusTab === 'ativo' && <CheckCircle2 size={16} className="text-emerald-600"/>}
                {candidateStatusTab === 'convocado' && <UserCheck size={16} className="text-amber-600"/>}
                {candidateStatusTab === 'reserva' && <Users size={16} className="text-blue-600"/>}
                {candidateStatusTab === 'descartado' && <Archive size={16} className="text-slate-500"/>}
                {candidateStatusTab === 'ativo' && `Candidatos Ativos (${filteredCandidates.length})`}
                {candidateStatusTab === 'convocado' && `Candidatos Convocados (${filteredCandidates.length})`}
                {candidateStatusTab === 'reserva' && `Candidatos em Reserva (${filteredCandidates.length})`}
                {candidateStatusTab === 'descartado' && `Candidatos Descartados / Arquivados (${filteredCandidates.length})`}
              </span>
              <span className="text-[9px] font-bold text-slate-400 uppercase">
                Idade calculada automaticamente a partir da data de nascimento
              </span>
            </div>

            {filteredCandidates.length === 0 ? (
              <div className="p-16 text-center space-y-4">
                <div className="w-16 h-16 rounded-3xl bg-slate-100 flex items-center justify-center text-slate-400 mx-auto">
                  <UserRoundSearch size={32} />
                </div>
                <div>
                  <h4 className="text-sm font-black text-slate-700 uppercase">
                    {candidateStatusTab === 'ativo' && 'Nenhum candidato ativo encontrado'}
                    {candidateStatusTab === 'convocado' && 'Nenhum candidato convocado encontrado'}
                    {candidateStatusTab === 'reserva' && 'Nenhum candidato em reserva encontrado'}
                    {candidateStatusTab === 'descartado' && 'Nenhum candidato descartado / arquivado'}
                  </h4>
                  <p className="text-xs text-slate-400 mt-1 max-w-sm mx-auto">
                    {candidateSearchText || candidateRoleFilter !== 'ALL'
                      ? 'Nenhum resultado corresponde à pesquisa ou cargo selecionado nesta categoria.'
                      : 'Use os botões de status acima para alternar entre Ativos, Convocados, Reservas e Descartados, ou cadastre um novo candidato.'}
                  </p>
                </div>
                <button 
                  onClick={() => {
                    setEditingCandidateId(null);
                    setCandidateForm({ ...initialCandidateForm, status: candidateStatusTab });
                    setShowCandidateModal(true);
                  }}
                  className="bg-[#2d1106] text-white px-5 py-3 rounded-2xl font-black text-[10px] uppercase tracking-wider hover:bg-[#6b2e0c] transition-all"
                >
                  <Plus size={15} className="inline mr-1"/> Cadastrar Candidato
                </button>
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {filteredCandidates.map(cand => {
                  const age = calculateAge(cand.birthDate);
                  const activeCand = isAtivo(cand.status);
                  const convocadoCand = isConvocado(cand.status);
                  const reservaCand = isReserva(cand.status);
                  const descartadoCand = isDescartado(cand.status);

                  return (
                    <div key={cand.id} className="p-6 hover:bg-slate-50/60 transition-colors space-y-4">
                      {/* Topo do Card de Candidato */}
                      <div className="flex flex-col sm:flex-row justify-between sm:items-center gap-3">
                        <div className="flex items-center gap-3">
                          <div className="w-12 h-12 rounded-2xl bg-[#2d1106] text-[#e9c79b] flex items-center justify-center font-black text-base shadow-sm shrink-0">
                            {cand.name.charAt(0)}
                          </div>
                          <div>
                            <div className="flex items-center gap-2 flex-wrap">
                              <h4 className="text-sm font-black text-slate-900 uppercase tracking-tight">
                                {cand.name}
                              </h4>
                              {cand.desiredRole && (
                                <span className="text-[9px] font-bold text-[#6b2e0c] bg-[#e9c79b]/40 px-2.5 py-0.5 rounded-lg uppercase">
                                  {cand.desiredRole}
                                </span>
                              )}
                              {activeCand && (
                                <span className="text-[8px] font-black uppercase px-2.5 py-0.5 rounded-lg border bg-emerald-100 text-emerald-900 border-emerald-300 flex items-center gap-1">
                                  <CheckCircle2 size={11} className="text-emerald-700" /> ATIVO (NA FREQUÊNCIA)
                                </span>
                              )}
                              {convocadoCand && (
                                <span className="text-[8px] font-black uppercase px-2.5 py-0.5 rounded-lg border bg-amber-100 text-amber-900 border-amber-300 flex items-center gap-1">
                                  <UserCheck size={11} className="text-amber-700" /> CONVOCADO
                                </span>
                              )}
                              {reservaCand && (
                                <span className="text-[8px] font-black uppercase px-2.5 py-0.5 rounded-lg border bg-blue-50 text-blue-800 border-blue-200 flex items-center gap-1">
                                  <Users size={11} className="text-blue-600" /> RESERVA
                                </span>
                              )}
                              {descartadoCand && (
                                <span className="text-[8px] font-black uppercase px-2.5 py-0.5 rounded-lg border bg-slate-100 text-slate-600 border-slate-200 flex items-center gap-1">
                                  <Archive size={11} className="text-slate-500" /> DESCARTADO / ARQUIVADO
                                </span>
                              )}
                            </div>
                            
                            {/* Idade calculada automaticamente em destaque */}
                            <div className="flex items-center gap-3 mt-1.5 flex-wrap text-xs text-slate-500 font-semibold">
                              <span className="inline-flex items-center gap-1.5 text-emerald-800 bg-emerald-50 px-2.5 py-0.5 rounded-md text-[10px] font-black border border-emerald-200">
                                <Cake size={13} className="text-emerald-700"/>
                                <span>
                                  {cand.birthDate ? cand.birthDate.split('-').reverse().join('/') : '---'}
                                </span>
                                <strong className="text-emerald-950 font-black">
                                  ({age !== null ? `${age} anos` : 'Idade a calcular'})
                                </strong>
                              </span>

                              {cand.phone && (
                                <a 
                                  href={`tel:${cand.phone.replace(/\D/g, '')}`} 
                                  className="inline-flex items-center gap-1 text-slate-700 hover:text-blue-600 text-[11px] font-bold bg-slate-100 px-2.5 py-0.5 rounded-md"
                                  title="Ligar ou enviar mensagem"
                                >
                                  <Smartphone size={13} className="text-slate-500"/> {cand.phone}
                                </a>
                              )}

                              {cand.address && (
                                <span className="inline-flex items-center gap-1 text-slate-500 text-[11px]">
                                  <MapPin size={13} className="text-slate-400 shrink-0"/> {cand.address}
                                </span>
                              )}

                              <span className="inline-flex items-center gap-1 text-[#6b2e0c] bg-[#f4eddf] border border-[#e9c79b]/70 px-2.5 py-0.5 rounded-md text-[10px] font-black">
                                <Calendar size={12} className="text-[#b0551f] shrink-0"/>
                                <span>
                                  Criado em: {cand.createdAt && !isNaN(new Date(cand.createdAt).getTime())
                                    ? new Date(cand.createdAt).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' })
                                    : '--/--/----'}
                                </span>
                              </span>
                            </div>
                          </div>
                        </div>

                        {/* Botões de Ação do Candidato */}
                        <div className="flex items-center gap-2 self-start sm:self-auto shrink-0 flex-wrap">
                          {/* Botões rápidos de mudança de status */}
                          {!activeCand && (
                            <button
                              type="button"
                              onClick={() => handleChangeCandidateStatus(cand, 'ativo')}
                              className="bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 px-3 py-2 rounded-xl font-black text-[9px] uppercase tracking-wider flex items-center gap-1 transition-all cursor-pointer"
                              title="Mover candidato para Ativos (disponível na frequência)"
                            >
                              <CheckCircle2 size={12} />
                              <span>Ativar</span>
                            </button>
                          )}
                          {!convocadoCand && (
                            <button
                              type="button"
                              onClick={() => handleChangeCandidateStatus(cand, 'convocado')}
                              className="bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 px-3 py-2 rounded-xl font-black text-[9px] uppercase tracking-wider flex items-center gap-1 transition-all cursor-pointer"
                              title="Mover candidato para Convocados"
                            >
                              <UserCheck size={12} />
                              <span>Convocar</span>
                            </button>
                          )}
                          {!reservaCand && (
                            <button
                              type="button"
                              onClick={() => handleChangeCandidateStatus(cand, 'reserva')}
                              className="bg-blue-50 hover:bg-blue-100 text-blue-800 border border-blue-200 px-3 py-2 rounded-xl font-black text-[9px] uppercase tracking-wider flex items-center gap-1 transition-all cursor-pointer"
                              title="Mover candidato para Reservas"
                            >
                              <Users size={12} />
                              <span>Reserva</span>
                            </button>
                          )}
                          {!descartadoCand && (
                            <button
                              type="button"
                              onClick={() => handleChangeCandidateStatus(cand, 'descartado')}
                              className="bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200 px-3 py-2 rounded-xl font-black text-[9px] uppercase tracking-wider flex items-center gap-1 transition-all cursor-pointer"
                              title="Mover candidato para Descartados / Arquivados"
                            >
                              <Archive size={12} />
                              <span>Descartar</span>
                            </button>
                          )}

                          {/* Atalho para Lançar Frequência caso o Candidato esteja Ativo */}
                          {activeCand && (
                            <button
                              type="button"
                              onClick={() => {
                                setAttendanceSearch(cand.name);
                                setAttendanceFilterType('all');
                                setRhTab('team');
                                notify(`Localizando ${cand.name} na frequência da equipe`);
                              }}
                              className="bg-[#2d1106] hover:bg-[#6b2e0c] text-white px-3.5 py-2 rounded-xl font-black text-[9px] uppercase tracking-wider flex items-center gap-1.5 shadow-sm transition-all active:scale-95"
                              title="Lançar presença na frequência da equipe"
                            >
                              <Calendar size={13} className="text-[#e9c79b]" />
                              <span>LANÇAR FREQUÊNCIA</span>
                            </button>
                          )}

                          {/* Botão de Contratação / Efetivação */}
                          <button
                            type="button"
                            onClick={() => handleHireCandidate(cand)}
                            className="bg-emerald-600 hover:bg-emerald-700 text-white px-3.5 py-2 rounded-xl font-black text-[9px] uppercase tracking-wider flex items-center gap-1.5 shadow-sm transition-all active:scale-95"
                            title="Contratar candidato: migra dados para o cadastro de colaborador"
                          >
                            <CheckCircle2 size={13} />
                            <span>CONTRATAR</span>
                          </button>

                          {/* Botão de Editar */}
                          <button
                            type="button"
                            onClick={() => handleEditCandidate(cand)}
                            className="p-2 text-slate-600 hover:text-[#2d1106] bg-slate-100 hover:bg-slate-200 rounded-xl transition-all"
                            title="Editar dados do candidato"
                          >
                            <Edit2 size={14} />
                          </button>

                          {/* Botão de Excluir */}
                          <button
                            type="button"
                            onClick={() => setCandidateToDelete(cand)}
                            className="p-2 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-xl transition-all"
                            title="Excluir candidato"
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      </div>

                      {/* Bloco de Experiência e Observações */}
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
                        {/* Experiência */}
                        <div className="bg-slate-50 p-3.5 rounded-2xl border border-slate-100 space-y-1">
                          <span className="text-[9px] font-black uppercase text-[#6b2e0c] tracking-wider flex items-center gap-1.5">
                            <Briefcase size={12}/> Experiência Profissional
                          </span>
                          <p className="text-xs text-slate-700 font-semibold leading-relaxed uppercase whitespace-pre-line">
                            {cand.experience || 'Nenhuma experiência anterior detalhada.'}
                          </p>
                        </div>

                        {/* Observações */}
                        <div className="bg-slate-50 p-3.5 rounded-2xl border border-slate-100 space-y-1">
                          <span className="text-[9px] font-black uppercase text-slate-500 tracking-wider flex items-center gap-1.5">
                            <FileText size={12}/> Observações & Anotações
                          </span>
                          <p className="text-xs text-slate-600 font-medium leading-relaxed uppercase whitespace-pre-line">
                            {cand.observations || 'Nenhuma anotação adicional informada.'}
                          </p>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {showForm && (
        <div className="fixed inset-0 bg-slate-900/80 backdrop-blur-md z-[200] flex items-center justify-center p-4">
           <form onSubmit={handleSaveEmployee} className="bg-white rounded-[40px] w-full max-w-2xl p-8 md:p-10 space-y-6 shadow-2xl overflow-y-auto max-h-[95vh] border border-slate-100 animate-in zoom-in-95">
              <div className="flex justify-between items-center border-b pb-6">
                 <div>
                    <h3 className="text-sm font-black uppercase text-slate-900">{editingId ? 'Editar Perfil Operacional' : 'Novo Cadastro Operacional'}</h3>
                    <p className="text-[9px] font-bold text-slate-400 uppercase tracking-widest mt-1">Sincronização Cloud Fera Service</p>
                 </div>
                 <button type="button" onClick={() => setShowForm(false)} className="text-slate-300 hover:text-slate-900 p-2"><X size={24}/></button>
              </div>
              
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="md:col-span-2 p-6 bg-slate-50 rounded-[32px] border border-slate-100 space-y-4">
                  <div className="flex gap-2 p-1 bg-slate-200 rounded-2xl">
                    <button type="button" onClick={() => setEmployeeForm({...employeeForm, paymentModality: 'DIARIA'})} className={`flex-1 py-3 rounded-xl text-[10px] font-black uppercase transition-all ${employeeForm.paymentModality === 'DIARIA' ? 'bg-white text-slate-900 shadow-md' : 'text-slate-500'}`}>DIARISTA / AUTÔNOMO</button>
                    <button type="button" onClick={() => setEmployeeForm({...employeeForm, paymentModality: 'CLT'})} className={`flex-1 py-3 rounded-xl text-[10px] font-black uppercase transition-all ${employeeForm.paymentModality === 'CLT' ? 'bg-blue-600 text-white shadow-md' : 'text-slate-500'}`}>REGIME CLT (MENSALISTA)</button>
                  </div>
                </div>

                <div className="space-y-1">
                   <label className="text-[9px] font-black text-slate-400 uppercase ml-1">Nome Completo</label>
                   <input required className="w-full bg-slate-50 border border-slate-200 p-4 rounded-2xl text-[11px] font-black uppercase outline-none focus:bg-white focus:border-slate-900" placeholder="EX: JOÃO DA SILVA" value={employeeForm.name} onChange={e => setEmployeeForm({...employeeForm, name: e.target.value})} />
                </div>

                <div className="space-y-1">
                   <label className="text-[9px] font-black text-slate-400 uppercase ml-1">Cargo / Função</label>
                   <select required className="w-full bg-slate-50 border border-slate-200 p-4 rounded-2xl text-[11px] font-black uppercase outline-none" value={employeeForm.role} onChange={e => setEmployeeForm({...employeeForm, role: e.target.value})}>
                     <option value="">SELECIONE UM CARGO...</option>
                     {state.employeeRoles.map(r => <option key={r} value={r}>{r.toUpperCase()}</option>)}
                   </select>
                </div>

                {employeeForm.paymentModality === 'DIARIA' ? (
                  <div className="space-y-1">
                     <label className="text-[9px] font-black text-slate-400 uppercase ml-1 flex items-center gap-1">
                       Valor da Diária (R$) <span className="text-rose-500 font-bold">*</span>
                     </label>
                     <div className="relative">
                        <DollarSign className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" size={16}/>
                        <input 
                          type="number" 
                          step="0.01" 
                          min="0.01"
                          required
                          placeholder="Ex: 150.00 (Obrigatório)" 
                          className="w-full bg-slate-50 border border-slate-200 pl-11 pr-4 py-4 rounded-2xl text-[11px] font-black outline-none focus:bg-white focus:border-slate-900" 
                          value={employeeForm.defaultValue} 
                          onChange={e => setEmployeeForm({...employeeForm, defaultValue: e.target.value})} 
                        />
                     </div>
                  </div>
                ) : (
                  <div className="space-y-1">
                     <label className="text-[9px] font-black text-slate-400 uppercase ml-1 flex items-center gap-1">
                       Valor Base Diário (R$)
                     </label>
                     <div className="relative">
                        <DollarSign className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-300" size={16}/>
                        <input 
                          type="number" 
                          step="0.01" 
                          min="0"
                          placeholder="0.00" 
                          className="w-full bg-slate-50 border border-slate-200 pl-11 pr-4 py-4 rounded-2xl text-[11px] font-black outline-none focus:bg-white focus:border-slate-900" 
                          value={employeeForm.defaultValue} 
                          onChange={e => setEmployeeForm({...employeeForm, defaultValue: e.target.value})} 
                        />
                     </div>
                  </div>
                )}

                <div className="space-y-1">
                   <label className="text-[9px] font-black text-slate-400 uppercase ml-1">CPF</label>
                   <input className="w-full bg-slate-50 border border-slate-200 p-4 rounded-2xl text-[11px] font-black outline-none focus:bg-white" placeholder="000.000.000-00" value={employeeForm.cpf} onChange={e => setEmployeeForm({...employeeForm, cpf: formatCPF(e.target.value)})} />
                </div>

                <div className="space-y-1">
                   <label className="text-[9px] font-black text-slate-400 uppercase ml-1">Telefone / WhatsApp</label>
                   <input className="w-full bg-slate-50 border border-slate-200 p-4 rounded-2xl text-[11px] font-black outline-none focus:bg-white" placeholder="(00) 00000-0000" value={employeeForm.phone} onChange={e => setEmployeeForm({...employeeForm, phone: formatPhone(e.target.value)})} />
                </div>

                <div className="space-y-1">
                   <label className="text-[9px] font-black text-slate-400 uppercase ml-1">Chave PIX (Acertos)</label>
                   <input className="w-full bg-slate-50 border border-slate-200 p-4 rounded-2xl text-[11px] font-black outline-none focus:bg-white" placeholder="E-MAIL, CPF OU ALEATÓRIA" value={employeeForm.pixKey} onChange={e => setEmployeeForm({...employeeForm, pixKey: e.target.value})} />
                </div>

                <div className="space-y-1">
                   <label className="text-[9px] font-black text-slate-400 uppercase ml-1">Data de Admissão</label>
                   <input type="date" className="w-full bg-slate-50 border border-slate-200 p-4 rounded-2xl text-[11px] font-black outline-none focus:bg-white" value={employeeForm.admissionDate} onChange={e => setEmployeeForm({...employeeForm, admissionDate: e.target.value})} />
                </div>

                <div className="md:col-span-2 space-y-1">
                   <label className="text-[9px] font-black text-slate-400 uppercase ml-1">Endereço de Residência</label>
                   <input className="w-full bg-slate-50 border border-slate-200 p-4 rounded-2xl text-[11px] font-black uppercase outline-none focus:bg-white focus:border-slate-900" placeholder="RUA, NÚMERO, BAIRRO, CIDADE" value={employeeForm.address} onChange={e => setEmployeeForm({...employeeForm, address: e.target.value})} />
                </div>

                {employeeForm.paymentModality === 'CLT' && (
                  <div className="md:col-span-2 p-6 bg-blue-50 rounded-[32px] border border-blue-100 space-y-4">
                     <h4 className="text-[10px] font-black text-blue-600 uppercase flex items-center gap-2"><Clock size={16}/> Configuração de Jornada de Trabalho</h4>
                     <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                        <div className="space-y-1">
                           <label className="text-[8px] font-black text-blue-400 uppercase">ENTRADA</label>
                           <input type="time" className="w-full bg-white border border-blue-200 p-3 rounded-xl text-[10px] font-black" value={employeeForm.startTime} onChange={e => setEmployeeForm({...employeeForm, startTime: e.target.value})}/>
                        </div>
                        <div className="space-y-1">
                           <label className="text-[8px] font-black text-blue-400 uppercase">S. INTRA-JORNADA</label>
                           <input type="time" className="w-full bg-white border border-blue-200 p-3 rounded-xl text-[10px] font-black" value={employeeForm.breakStart} onChange={e => setEmployeeForm({...employeeForm, breakStart: e.target.value})}/>
                        </div>
                        <div className="space-y-1">
                           <label className="text-[8px] font-black text-blue-400 uppercase">R. INTRA-JORNADA</label>
                           <input type="time" className="w-full bg-white border border-blue-200 p-3 rounded-xl text-[10px] font-black" value={employeeForm.breakEnd} onChange={e => setEmployeeForm({...employeeForm, breakEnd: e.target.value})}/>
                        </div>
                        <div className="space-y-1">
                           <label className="text-[8px] font-black text-blue-400 uppercase">SAÍDA FINAL</label>
                           <input type="time" className="w-full bg-white border border-blue-200 p-3 rounded-xl text-[10px] font-black" value={employeeForm.endTime} onChange={e => setEmployeeForm({...employeeForm, endTime: e.target.value})}/>
                        </div>
                     </div>
                     <div className="space-y-1">
                        <label className="text-[8px] font-black text-blue-400 uppercase">CARGA HORÁRIA TOTAL</label>
                        <input className="w-full bg-white border border-blue-200 p-3 rounded-xl text-[10px] font-black uppercase" placeholder="EX: 44H SEMANAIS" value={employeeForm.workload} onChange={e => setEmployeeForm({...employeeForm, workload: e.target.value})}/>
                     </div>
                  </div>
                )}
              </div>

              <div className="pt-4">
                <button disabled={isLoading} type="submit" className="w-full bg-slate-900 text-white py-5 rounded-3xl font-black uppercase text-[11px] tracking-[0.2em] shadow-xl transition-all hover:bg-emerald-600 active:scale-95 flex items-center justify-center gap-3">
                   {isLoading ? <Loader2 className="animate-spin" size={18} /> : <><Save size={18} /> SALVAR CADASTRO</>}
                </button>
              </div>
           </form>
        </div>
      )}

      {showTimeModal && (
        <div className="fixed inset-0 bg-slate-900/80 backdrop-blur-md z-[200] flex items-center justify-center p-4">
           <div className="bg-white rounded-[40px] w-full max-md p-10 space-y-6 shadow-2xl border border-slate-100 animate-in zoom-in-95">
              <div className="flex justify-between items-center border-b pb-4">
                 <div>
                    <h3 className="text-sm font-black uppercase text-slate-900">Registro de Ponto: {showTimeModal.emp.name.split(' ')[0]}</h3>
                    <p className="text-[9px] font-bold text-slate-400 uppercase mt-1">{showTimeModal.date.split('-').reverse().join('/')}</p>
                 </div>
                 <button onClick={() => setShowTimeModal(null)} className="p-2"><X size={20}/></button>
              </div>
              
              <div className="space-y-4">
                 <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-1">
                       <label className="text-[8px] font-black text-slate-400 uppercase ml-1">ENTRADA</label>
                       <input type="time" className="w-full bg-slate-50 border border-slate-200 p-3 rounded-xl font-black text-xs" value={pointForm.clockIn} onChange={e => setPointForm({...pointForm, clockIn: e.target.value})}/>
                    </div>
                    <div className="space-y-1">
                       <label className="text-[8px] font-black text-slate-400 uppercase ml-1">S. INTRA-JORNADA</label>
                       <input type="time" className="w-full bg-slate-50 border border-slate-200 p-3 rounded-xl font-black text-xs" value={pointForm.breakStart} onChange={e => setPointForm({...pointForm, breakStart: e.target.value})}/>
                    </div>
                    <div className="space-y-1">
                       <label className="text-[8px] font-black text-slate-400 uppercase ml-1">R. INTRA-JORNADA</label>
                       <input type="time" className="w-full bg-slate-50 border border-slate-200 p-3 rounded-xl font-black text-xs" value={pointForm.breakEnd} onChange={e => setPointForm({...pointForm, breakEnd: e.target.value})}/>
                    </div>
                    <div className="space-y-1">
                       <label className="text-[8px] font-black text-slate-400 uppercase ml-1">SAÍDA FINAL</label>
                       <input type="time" className="w-full bg-slate-50 border border-slate-200 p-3 rounded-xl font-black text-xs" value={pointForm.clockOut} onChange={e => setPointForm({...pointForm, clockOut: e.target.value})}/>
                    </div>
                 </div>

                 <div className="space-y-1">
                    <label className="text-[8px] font-black text-slate-400 uppercase ml-1">STATUS DO DIA</label>
                    <select className="w-full bg-slate-50 border border-slate-200 p-3 rounded-xl font-black text-[10px] uppercase" value={pointForm.status} onChange={e => setPointForm({...pointForm, status: e.target.value as any})}>
                       <option value="present">PRESENÇA NORMAL (P)</option>
                       <option value="partial">HORÁRIO REDUZIDO (H)</option>
                       <option value="absent">FALTA INJUSTIFICADA (F)</option>
                       <option value="atestado">ATESTADO MÉDICO (AT)</option>
                       <option value="justified">FALTA JUSTIFICADA (FJ)</option>
                       <option value="vacation">FÉRIAS / FOLGA (FE)</option>
                    </select>
                 </div>

                 <div className="space-y-1">
                    <label className="text-[8px] font-black text-slate-400 uppercase ml-1">OBSERVAÇÕES / JUSTIFICATIVA</label>
                    <textarea className="w-full bg-slate-50 border border-slate-200 p-3 rounded-xl font-black text-[10px] uppercase h-20 outline-none focus:bg-white" placeholder="DESCREVA O MOTIVO DA AUSÊNCIA OU ALTERAÇÃO..." value={pointForm.observation} onChange={e => setPointForm({...pointForm, observation: e.target.value})}/>
                 </div>
              </div>

              <button onClick={handleSavePoint} disabled={isLoading} className="w-full bg-slate-900 text-white py-4 rounded-2xl font-black uppercase text-[10px] tracking-widest shadow-xl hover:bg-emerald-600 transition-all">
                 {isLoading ? <Loader2 className="animate-spin mx-auto" size={16}/> : 'CONFIRMAR REGISTRO'}
              </button>
           </div>
        </div>
      )}

      <ConfirmationModal
        isOpen={!!confirmStatusToggle}
        onClose={() => setConfirmStatusToggle(null)}
        onConfirm={() => confirmStatusToggle && handleToggleStatus(confirmStatusToggle)}
        title={confirmStatusToggle?.status === 'active' ? 'Desativar Colaborador' : 'Reativar Colaborador'}
        message={confirmStatusToggle?.status === 'active' 
          ? `Deseja realmente desativar ${confirmStatusToggle?.name}? Ele não aparecerá mais na lista de frequência ativa.`
          : `Deseja reativar ${confirmStatusToggle?.name}?`
        }
        confirmText={confirmStatusToggle?.status === 'active' ? 'Desativar' : 'Reativar'}
        type={confirmStatusToggle?.status === 'active' ? 'danger' : 'success'}
      />

      {selectedEmployeeFinance && (
        <div className="fixed inset-0 bg-slate-900/90 backdrop-blur-md z-[250] flex items-center justify-center p-0 md:p-4 overflow-hidden">
          <div className="bg-white rounded-none md:rounded-[40px] w-full max-w-5xl h-full md:h-[90vh] flex flex-col shadow-2xl border border-slate-100 animate-in zoom-in-95 overflow-hidden">
            {/* Header */}
            <div className="p-6 md:p-8 border-b flex justify-between items-center bg-slate-50/50 gap-3">
              <div className="flex items-center gap-3 md:gap-4 min-w-0">
                <div className="w-10 h-10 md:w-14 md:h-14 bg-slate-900 text-white rounded-xl md:rounded-2xl flex items-center justify-center font-black text-base md:text-xl shadow-lg shrink-0">
                  {selectedEmployeeFinance.name.charAt(0)}
                </div>
                <div className="min-w-0">
                  <h3 className="text-sm md:text-lg font-black uppercase text-slate-900 tracking-tight truncate">Ficha Financeira: {selectedEmployeeFinance.name}</h3>
                  <p className="text-[8px] md:text-[10px] font-bold text-slate-400 uppercase tracking-widest">{selectedEmployeeFinance.role} • {selectedEmployeeFinance.paymentModality}</p>
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 mt-1.5 text-[9px] md:text-[10px] font-bold text-slate-600 uppercase">
                    <span className="inline-flex items-center gap-1"><CreditCard size={11} className="text-slate-400"/> CPF: {selectedEmployeeFinance.cpf || '--'}</span>
                    <span className="inline-flex items-center gap-1"><Smartphone size={11} className="text-slate-400"/> CONTATO: {selectedEmployeeFinance.phone || '--'}</span>
                    <span className="inline-flex items-center gap-1"><Wallet size={11} className="text-slate-400"/> CHAVE PIX: {selectedEmployeeFinance.pixKey || '--'}</span>
                  </div>
                </div>
              </div>
              <button onClick={() => setSelectedEmployeeFinance(null)} className="p-2 text-slate-300 hover:text-slate-900 transition-colors shrink-0"><X size={24}/></button>
            </div>

            <div className="flex-1 flex flex-col md:flex-row overflow-hidden">
              {/* Left Panel: Form & Balance */}
              <div className="w-full md:w-80 border-b md:border-r p-6 md:p-8 space-y-6 md:space-y-8 overflow-y-auto bg-slate-50/30">
                <div className="p-4 md:p-6 bg-emerald-50 rounded-[24px] md:rounded-[32px] border border-emerald-100 text-center shadow-inner">
                  <p className="text-[8px] md:text-[9px] font-black text-emerald-600 uppercase tracking-widest mb-1 md:mb-2">Saldo em Aberto</p>
                  <h2 className="text-2xl md:text-3xl font-black text-emerald-600 tracking-tighter">{formatMoney(ledgerBalance)}</h2>
                </div>

                <div className="space-y-4">
                  <h4 className="text-[9px] md:text-[10px] font-black text-slate-400 uppercase tracking-widest border-l-4 border-slate-900 pl-3">Filtrar Histórico</h4>
                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <label className="text-[8px] font-black text-slate-300 uppercase">Início</label>
                      <input type="date" className="w-full bg-white border border-slate-200 p-2 md:p-3 rounded-xl text-[9px] md:text-[10px] font-black" value={financeSheetStartDate} onChange={e => setFinanceSheetStartDate(e.target.value)} />
                    </div>
                    <div className="space-y-1">
                      <label className="text-[8px] font-black text-slate-300 uppercase">Fim</label>
                      <input type="date" className="w-full bg-white border border-slate-200 p-2 md:p-3 rounded-xl text-[9px] md:text-[10px] font-black" value={financeSheetEndDate} onChange={e => setFinanceSheetEndDate(e.target.value)} />
                    </div>
                  </div>
                </div>

                <div className="space-y-4 pt-4 border-t">
                  <h4 className="text-[9px] md:text-[10px] font-black text-slate-400 uppercase tracking-widest border-l-4 border-slate-900 pl-3">Novo Lançamento</h4>
                  <div className="flex p-1 bg-slate-200 rounded-2xl">
                    <button onClick={() => setNewFinanceEntry({...newFinanceEntry, type: 'out'})} className={`flex-1 py-2 rounded-xl text-[8px] md:text-[9px] font-black uppercase transition-all ${newFinanceEntry.type === 'out' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500'}`}>Despesa/Vale</button>
                    <button onClick={() => setNewFinanceEntry({...newFinanceEntry, type: 'in'})} className={`flex-1 py-2 rounded-xl text-[8px] md:text-[9px] font-black uppercase transition-all ${newFinanceEntry.type === 'in' ? 'bg-emerald-500 text-white shadow-sm' : 'text-slate-500'}`}>Receita/Extra</button>
                  </div>
                  
                  <div className="space-y-3">
                    <div className="space-y-1">
                      <label className="text-[8px] font-black text-slate-400 uppercase">Valor (R$)</label>
                      <input type="text" className="w-full bg-white border border-slate-200 p-3 md:p-4 rounded-2xl text-[10px] md:text-[11px] font-black outline-none focus:border-slate-900" placeholder="0,00" value={newFinanceEntry.value} onChange={e => setNewFinanceEntry({...newFinanceEntry, value: e.target.value})} />
                    </div>
                    <div className="space-y-1">
                      <label className="text-[8px] font-black text-slate-400 uppercase">Referência</label>
                      <input className="w-full bg-white border border-slate-200 p-3 md:p-4 rounded-2xl text-[10px] md:text-[11px] font-black uppercase outline-none focus:border-slate-900" placeholder="EX: ADIANTAMENTO, BONIFICAÇÃO..." value={newFinanceEntry.description} onChange={e => setNewFinanceEntry({...newFinanceEntry, description: e.target.value})} />
                    </div>
                    <div className="space-y-1">
                      <label className="text-[8px] font-black text-slate-400 uppercase">Data</label>
                      <input type="date" className="w-full bg-white border border-slate-200 p-3 md:p-4 rounded-2xl text-[10px] md:text-[11px] font-black outline-none focus:border-slate-900" value={newFinanceEntry.date} onChange={e => setNewFinanceEntry({...newFinanceEntry, date: e.target.value})} />
                    </div>
                    <button onClick={handleAddFinanceEntry} disabled={isLoading} className="w-full bg-emerald-600 text-white py-3 md:py-4 rounded-2xl font-black uppercase text-[9px] md:text-[10px] tracking-widest shadow-lg hover:bg-emerald-700 transition-all active:scale-95 flex items-center justify-center gap-2">
                      {isLoading ? <Loader2 className="animate-spin" size={14}/> : 'Confirmar Lançamento'}
                    </button>
                  </div>
                </div>
              </div>

              {/* Right Panel: Ledger List */}
              <div className="flex-1 p-6 md:p-8 flex flex-col overflow-hidden">
                <div className="flex flex-col md:flex-row md:justify-between md:items-center gap-4 mb-6">
                  <h4 className="text-[9px] md:text-[10px] font-black text-slate-400 uppercase tracking-widest border-l-4 border-blue-600 pl-3">Extrato Detalhado</h4>
                  <div className="flex gap-2 md:gap-3">
                    <button className="flex-1 md:flex-none flex items-center justify-center gap-2 px-3 md:px-4 py-2 md:py-2.5 bg-slate-100 text-slate-600 rounded-xl font-black text-[8px] md:text-[9px] uppercase tracking-widest hover:bg-slate-200 transition-all">
                      <Printer size={12}/> <span className="hidden sm:inline">Imprimir Ficha</span><span className="sm:hidden">Imprimir</span>
                    </button>
                    <button onClick={handleSendTotalBalanceToFinance} disabled={isLoading || ledgerBalance <= 0} className="flex-1 md:flex-none flex items-center justify-center gap-2 px-4 md:px-6 py-2 md:py-2.5 bg-blue-600 text-white rounded-xl font-black text-[8px] md:text-[9px] uppercase tracking-widest hover:bg-blue-700 transition-all shadow-lg active:scale-95 disabled:opacity-50">
                      <Send size={12}/> <span className="hidden sm:inline">Enviar Balanço Total</span><span className="sm:hidden">Enviar Tudo</span>
                    </button>
                  </div>
                </div>

                <div className="flex-1 overflow-y-auto space-y-2 md:space-y-3 pr-1 md:pr-2 scrollbar-hide">
                  {ledgerEntries.length === 0 ? (
                    <div className="h-full flex flex-col items-center justify-center text-slate-300 opacity-50">
                      <BarChart3 size={40} className="mb-4"/>
                      <p className="text-[9px] md:text-[10px] font-black uppercase tracking-widest">Nenhum lançamento no período</p>
                    </div>
                  ) : (
                    ledgerEntries.map((entry) => (
                      <div key={entry.id} className={`p-4 md:p-6 rounded-[20px] md:rounded-[24px] border transition-all flex items-center justify-between group ${entry.sentToFinance ? 'bg-slate-50 border-slate-100 opacity-60' : 'bg-white border-slate-100 hover:border-blue-200 hover:shadow-md'}`}>
                        <div className="flex items-center gap-3 md:gap-5">
                          <div className={`w-8 h-8 md:w-10 md:h-10 rounded-lg md:rounded-xl flex items-center justify-center ${entry.type === 'in' ? 'bg-emerald-50 text-emerald-600' : 'bg-rose-50 text-rose-600'}`}>
                            {entry.type === 'in' ? <ChevronRight size={16}/> : <ChevronLeft size={16}/>}
                          </div>
                          <div className="min-w-0">
                            <p className="text-[10px] md:text-[11px] font-black uppercase text-slate-900 tracking-tight truncate">{entry.description}</p>
                            <p className="text-[8px] md:text-[9px] font-bold text-slate-400 uppercase tracking-widest">
                              {entry.date.split('-').reverse().join('/')} • {entry.source === 'attendance' ? 'DIÁRIA' : entry.source === 'attendance_bonus' ? 'BÔNUS DE DIÁRIA' : 'MANUAL'}
                            </p>
                          </div>
                        </div>
                        
                        <div className="flex items-center gap-3 md:gap-6">
                          <p className={`text-xs md:text-sm font-black tracking-tighter ${entry.type === 'in' ? 'text-emerald-600' : 'text-rose-600'}`}>
                            {entry.type === 'in' ? '+' : '-'} {formatMoney(entry.value)}
                          </p>
                          
                          <div className="flex items-center gap-1 md:gap-2">
                            {!entry.sentToFinance && (
                              <>
                                <button onClick={() => handleDeleteFinanceEntry(entry.id, entry.source)} className="p-1.5 md:p-2 text-slate-300 hover:text-rose-500 hover:bg-rose-50 rounded-lg transition-all" title="Excluir">
                                  <Trash2 size={14}/>
                                </button>
                                <button onClick={() => handleSendEntryToFinance(entry)} className="p-1.5 md:p-2 text-slate-300 hover:text-emerald-500 hover:bg-emerald-50 rounded-lg transition-all" title="Enviar para Financeiro">
                                  <Send size={14}/>
                                </button>
                              </>
                            )}
                            {entry.sentToFinance && (
                              <div className="px-2 py-1 bg-emerald-100 text-emerald-600 rounded-lg text-[7px] md:text-[8px] font-black uppercase tracking-widest flex items-center gap-1">
                                <CheckCircle2 size={8}/> <span className="hidden sm:inline">Enviado</span>
                              </div>
                            )}
                          </div>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL: CADASTRO / EDIÇÃO DE CANDIDATO (BANCO DE TALENTOS)                 */}
      {/* ========================================================================= */}
      {showCandidateModal && (
        <div className="fixed inset-0 bg-slate-900/80 backdrop-blur-md z-[200] flex items-center justify-center p-4">
          <form 
            onSubmit={handleSaveCandidate} 
            className="bg-white rounded-[40px] w-full max-w-2xl p-8 md:p-10 space-y-6 shadow-2xl overflow-y-auto max-h-[95vh] border border-slate-100 animate-in zoom-in-95"
          >
            <div className="flex justify-between items-center border-b pb-5">
              <div>
                <h3 className="text-base font-black uppercase text-[#2d1106] tracking-tight flex items-center gap-2">
                  <UserRoundSearch size={20} className="text-[#6b2e0c]"/>
                  {editingCandidateId ? 'Editar Cadastro do Candidato' : 'Novo Candidato • Banco de Talentos'}
                </h3>
                <div className="flex items-center gap-2 flex-wrap mt-0.5">
                  <p className="text-[10px] text-slate-400 font-bold uppercase tracking-widest">
                    Banco de Dados para Consultas e Futuras Contratações Forttiva
                  </p>
                  <span className="inline-flex items-center gap-1 text-[#6b2e0c] bg-[#f4eddf] border border-[#e9c79b]/70 px-2 py-0.5 rounded-md text-[9px] font-black uppercase">
                    <Calendar size={11} className="text-[#b0551f]" />
                    <span>
                      Cadastro: {(() => {
                        const existingCreatedAt = editingCandidateId
                          ? (state.candidates || []).find(c => c.id === editingCandidateId)?.createdAt
                          : null;
                        const d = existingCreatedAt ? new Date(existingCreatedAt) : new Date();
                        return !isNaN(d.getTime())
                          ? d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' })
                          : '--/--/----';
                      })()}
                    </span>
                  </span>
                </div>
              </div>
              <button 
                type="button" 
                onClick={() => {
                  setShowCandidateModal(false);
                  setEditingCandidateId(null);
                }} 
                className="text-slate-400 hover:text-slate-900 p-2"
              >
                <X size={22}/>
              </button>
            </div>

            <div className="space-y-4">
              {/* Nome Completo */}
              <div className="space-y-1">
                <label className="text-[10px] font-black text-slate-500 uppercase ml-1 block">
                  Nome Completo do Candidato *
                </label>
                <input 
                  required 
                  className="w-full bg-slate-50 border-2 border-slate-200 p-4 rounded-2xl text-xs font-black uppercase outline-none focus:bg-white focus:border-[#6b2e0c] shadow-sm" 
                  placeholder="EX: CARLOS ALBERTO DE OLIVEIRA" 
                  value={candidateForm.name} 
                  onChange={e => setCandidateForm({...candidateForm, name: e.target.value})} 
                />
              </div>

              {/* Data de Nascimento e Idade Calculada Automaticamente */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-end">
                <div className="space-y-1">
                  <label className="text-[10px] font-black text-slate-500 uppercase ml-1 block flex items-center gap-1.5">
                    <Calendar size={13} className="text-[#6b2e0c]"/> Data de Nascimento *
                  </label>
                  <input 
                    type="date"
                    required 
                    className="w-full bg-slate-50 border-2 border-slate-200 p-4 rounded-2xl text-xs font-black outline-none focus:bg-white focus:border-[#6b2e0c] shadow-sm" 
                    value={candidateForm.birthDate} 
                    onChange={e => setCandidateForm({...candidateForm, birthDate: e.target.value})} 
                  />
                </div>

                {/* Exibição da Idade Calculada em Tempo Real */}
                <div className="space-y-1">
                  <label className="text-[10px] font-black text-slate-400 uppercase ml-1 block">
                    Idade Calculada (Automática)
                  </label>
                  <div className={`p-4 rounded-2xl border-2 flex items-center gap-2.5 transition-all ${
                    calculateAge(candidateForm.birthDate) !== null 
                      ? 'bg-emerald-50/80 border-emerald-300 text-emerald-950 font-black' 
                      : 'bg-slate-50 border-slate-200 text-slate-400 font-bold'
                  }`}>
                    <Cake size={18} className={calculateAge(candidateForm.birthDate) !== null ? 'text-emerald-700' : 'text-slate-300'} />
                    <span className="text-xs uppercase">
                      {calculateAge(candidateForm.birthDate) !== null 
                        ? `${calculateAge(candidateForm.birthDate)} ANOS DE IDADE` 
                        : 'Informe a data para calcular'}
                    </span>
                  </div>
                </div>
              </div>

              {/* Telefone e Vaga Pretendida */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1">
                  <label className="text-[10px] font-black text-slate-500 uppercase ml-1 block flex items-center gap-1.5">
                    <Smartphone size={13} className="text-[#6b2e0c]"/> Telefone / WhatsApp
                  </label>
                  <input 
                    className="w-full bg-slate-50 border-2 border-slate-200 p-4 rounded-2xl text-xs font-black outline-none focus:bg-white focus:border-[#6b2e0c] shadow-sm" 
                    placeholder="(00) 00000-0000" 
                    value={candidateForm.phone} 
                    onChange={e => setCandidateForm({...candidateForm, phone: formatPhone(e.target.value)})} 
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-[10px] font-black text-slate-500 uppercase ml-1 block flex items-center gap-1.5">
                    <Briefcase size={13} className="text-[#6b2e0c]"/> Cargo / Função Pretendida
                  </label>
                  <select 
                    className="w-full bg-slate-50 border-2 border-slate-200 p-4 rounded-2xl text-xs font-black uppercase outline-none focus:bg-white focus:border-[#6b2e0c] shadow-sm" 
                    value={candidateForm.desiredRole} 
                    onChange={e => setCandidateForm({...candidateForm, desiredRole: e.target.value})}
                  >
                    <option value="">SELECIONE UM CARGO...</option>
                    {state.employeeRoles.map(role => (
                      <option key={role} value={role}>{role.toUpperCase()}</option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Endereço Residencial */}
              <div className="space-y-1">
                <label className="text-[10px] font-black text-slate-500 uppercase ml-1 block flex items-center gap-1.5">
                  <MapPin size={13} className="text-[#6b2e0c]"/> Endereço Residencial
                </label>
                <input 
                  className="w-full bg-slate-50 border-2 border-slate-200 p-4 rounded-2xl text-xs font-black uppercase outline-none focus:bg-white focus:border-[#6b2e0c] shadow-sm" 
                  placeholder="EX: RUA DAS FLORES, 123, BAIRRO CENTRO - CIDADE / UF" 
                  value={candidateForm.address} 
                  onChange={e => setCandidateForm({...candidateForm, address: e.target.value})} 
                />
              </div>

              {/* Experiência Profissional */}
              <div className="space-y-1">
                <label className="text-[10px] font-black text-slate-500 uppercase ml-1 block flex items-center gap-1.5">
                  <Award size={13} className="text-[#6b2e0c]"/> Experiência Profissional & Habilidades
                </label>
                <textarea 
                  rows={3}
                  className="w-full bg-slate-50 border-2 border-slate-200 p-4 rounded-2xl text-xs font-medium uppercase outline-none focus:bg-white focus:border-[#6b2e0c] shadow-sm leading-relaxed" 
                  placeholder="DESCREVA AS EMPRESAS ONDE JÁ TRABALHOU, TEMPO DE EXPERIÊNCIA, MÁQUINAS QUE OPERA (EX: ROÇADEIRA COSTAL STIHL, TRATOR, MOTOSSERRA), ETC..." 
                  value={candidateForm.experience} 
                  onChange={e => setCandidateForm({...candidateForm, experience: e.target.value})} 
                />
              </div>

              {/* Observações & Status no Banco */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-start">
                <div className="sm:col-span-2 space-y-1">
                  <label className="text-[10px] font-black text-slate-500 uppercase ml-1 block flex items-center gap-1.5">
                    <FileText size={13} className="text-[#6b2e0c]"/> Observações & Anotações
                  </label>
                  <textarea 
                    rows={2}
                    className="w-full bg-slate-50 border-2 border-slate-200 p-4 rounded-2xl text-xs font-medium uppercase outline-none focus:bg-white focus:border-[#6b2e0c] shadow-sm leading-relaxed" 
                    placeholder="DISPONIBILIDADE DE HORÁRIO, QUEM INDICOU, IMPRESSÕES DA ENTREVISTA..." 
                    value={candidateForm.observations} 
                    onChange={e => setCandidateForm({...candidateForm, observations: e.target.value})} 
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-[10px] font-black text-slate-500 uppercase ml-1 block">
                    Status no Banco
                  </label>
                  <select 
                    className="w-full bg-slate-50 border-2 border-slate-200 p-4 rounded-2xl text-xs font-black uppercase outline-none focus:bg-white focus:border-[#6b2e0c] shadow-sm" 
                    value={candidateForm.status} 
                    onChange={e => setCandidateForm({...candidateForm, status: e.target.value as any})}
                  >
                    <option value="reserva">RESERVA (BANCO DE TALENTOS)</option>
                    <option value="convocado">CONVOCADO (CHAMADO / AGUARDANDO)</option>
                    <option value="ativo">ATIVO (DISPONÍVEL NA FREQUÊNCIA DA EQUIPE)</option>
                    <option value="descartado">DESCARTADO / ARQUIVADO</option>
                  </select>
                </div>
              </div>

              {/* Aviso Conforme Solicitado: CPF e Chave PIX permanecem na aba de Equipe */}
              <div className="p-4 bg-slate-100 rounded-2xl border border-slate-200/80 flex items-start gap-3">
                <AlertCircle size={16} className="text-[#6b2e0c] shrink-0 mt-0.5" />
                <p className="text-[10px] font-semibold text-slate-600 leading-relaxed">
                  <strong>Aviso:</strong> Os campos de <strong>CPF</strong> e <strong>Chave PIX</strong> permanecem exclusivamente na aba de <strong>Equipe</strong> e serão informados no momento da contratação e admissão.
                </p>
              </div>
            </div>

            <div className="pt-2 flex gap-3">
              <button 
                type="button" 
                onClick={() => {
                  setShowCandidateModal(false);
                  setEditingCandidateId(null);
                }} 
                className="flex-1 bg-slate-100 hover:bg-slate-200 text-slate-700 py-4 rounded-2xl font-black uppercase text-[10px] tracking-wider transition-all"
              >
                Cancelar
              </button>
              <button 
                disabled={isLoading} 
                type="submit" 
                className="flex-1 bg-[#6b2e0c] hover:bg-[#8a3b11] text-white py-4 rounded-2xl font-black uppercase text-[10px] tracking-wider shadow-xl transition-all flex items-center justify-center gap-2"
              >
                {isLoading ? <Loader2 className="animate-spin" size={16}/> : <Save size={16}/>}
                SALVAR CANDIDATO
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal de Confirmação para Remoção de Candidato */}
      <ConfirmationModal 
        isOpen={!!candidateToDelete} 
        onClose={() => setCandidateToDelete(null)} 
        onConfirm={handleDeleteCandidate} 
        title="Remover Candidato do Banco" 
        message={`Deseja realmente remover o candidato "${candidateToDelete?.name}" do banco de talentos?`}
        confirmText="Remover"
        type="danger"
      />
    </div>
  );
};

export default Employees;
