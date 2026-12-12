import React, { useState, useMemo } from 'react';
import { useApp } from '../contexts/AppContext';
import { useToast } from '../contexts/ToastContext';

import NewAppointmentModal from './NewAppointmentModal';
import ConfirmationModal from './ConfirmationModal';
import AlertModal from './AlertModal';
import { formatDateKey, formatContractCode, getTodayLocalKey, parseCalendarDate, formatDateBR } from '../utils/dateUtils';

const toYMD = (d: Date) => {
    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
};

const WEEKDAYS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];

export default function Agenda() {
    const { items, contracts, clients, appointments, updateItem, updateContractStatus, deleteAppointment, updateAppointment, openWizard, navigateTo, setSelectedContractId } = useApp();
    const { showToast } = useToast();

    const [viewStartDate, setViewStartDate] = useState(() => {
        const d = new Date();
        return new Date(d.getFullYear(), d.getMonth(), 1);
    });
    const [selectedDate, setSelectedDate] = useState<Date>(new Date());
    const [isApptModalOpen, setIsApptModal] = useState(false);
    const [isMobileDetailOpen, setIsMobileDetailOpen] = useState(false);
    const [filterCategory, setFilterCategory] = useState<string>('Todos');
    const [searchTerm, setSearchTerm] = useState('');

    // Delete Modal State
    const [isDeleteApptModalOpen, setIsDeleteApptModalOpen] = useState(false);
    const [selectedApptToDelete, setSelectedApptToDelete] = useState<string | null>(null);

    // Cancel Contract State
    const [isCancelContractModalOpen, setIsCancelContractModalOpen] = useState(false);
    const [selectedContractToCancel, setSelectedContractToCancel] = useState<string | null>(null);

    // Alert Modal State
    const [alertConfig, setAlertConfig] = useState<{
        isOpen: boolean;
        title: string;
        message: string;
        type: 'warning' | 'error' | 'success' | 'info';
        contractId?: string;
    }>({
        isOpen: false,
        title: '',
        message: '',
        type: 'info'
    });

    const shiftMonth = (delta: number) => {
        const newDate = new Date(viewStartDate);
        newDate.setMonth(viewStartDate.getMonth() + delta);
        setViewStartDate(newDate);
    };

    const goToToday = () => {
        const d = new Date();
        setViewStartDate(new Date(d.getFullYear(), d.getMonth(), 1));
        setSelectedDate(d);
    };

    const jumpToDate = (dateStr: string, openMobile = false) => {
        const parsed = parseCalendarDate(dateStr);
        if (!parsed) return;
        setViewStartDate(new Date(parsed.getFullYear(), parsed.getMonth(), 1));
        setSelectedDate(parsed);
        if (openMobile || (typeof window !== 'undefined' && window.innerWidth < 1024)) {
            setIsMobileDetailOpen(true);
        }
    };

    const getDaysInMonth = (date: Date) => {
        return new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate();
    };

    const getFirstDayOfMonth = (date: Date) => {
        return new Date(date.getFullYear(), date.getMonth(), 1).getDay();
    };

    const categories = useMemo(() => {
        const types = items.map(i => i.type).filter(Boolean);
        return ['Todos', ...Array.from(new Set(types))];
    }, [items]);

    const getCalendarDays = useMemo(() => {
        const year = viewStartDate.getFullYear();
        const month = viewStartDate.getMonth();

        const daysInMonth = getDaysInMonth(viewStartDate);
        const firstDay = getFirstDayOfMonth(viewStartDate);
        const days: Date[] = [];

        const prevMonthContainer = new Date(year, month, 0);
        const daysInPrevMonth = prevMonthContainer.getDate();
        for (let i = firstDay - 1; i >= 0; i--) {
            days.push(new Date(year, month - 1, daysInPrevMonth - i));
        }

        for (let i = 1; i <= daysInMonth; i++) {
            days.push(new Date(year, month, i));
        }

        const totalCells = 42;
        const remaining = totalCells - days.length;
        for (let i = 1; i <= remaining; i++) {
            days.push(new Date(year, month + 1, i));
        }

        return days;
    }, [viewStartDate]);

    const calendarContracts = useMemo(() => {
        return contracts.filter(c => {
            const isStatusValid = c.status === 'Ativo' || c.status === 'Agendado' || c.status === 'Finalizado';
            if (!isStatusValid) return false;
            if (filterCategory === 'Todos') return true;
            const cIds = [...(c.items || []), ...(c.saleItems || [])];
            return cIds.some(itemId => {
                const item = items.find(i => i.id === itemId);
                return item?.type === filterCategory;
            });
        });
    }, [contracts, items, filterCategory]);

    const calendarAppointments = useMemo(() => {
        return appointments.filter(a => a.status !== 'Cancelado');
    }, [appointments]);

    const searchResults = useMemo(() => {
        const q = searchTerm.trim().toLowerCase();
        if (!q) return [];

        const results: {
            id: string;
            kind: 'appt' | 'contract';
            dateKey: string;
            dateLabel: string;
            title: string;
            subtitle: string;
            badge: string;
            status: string;
        }[] = [];

        calendarAppointments.forEach(a => {
            const client = clients.find(cl => cl.id === a.clientId);
            const clientName = client?.name || a.clientName || 'Cliente';
            const dateKey = formatDateKey(a.date);
            const dateLabel = formatDateBR(a.date);
            const haystack = `${clientName} ${a.type} ${a.notes || ''} ${a.status} ${dateLabel} ${dateKey}`.toLowerCase();
            if (haystack.includes(q) && dateKey) {
                results.push({
                    id: `appt-${a.id}`,
                    kind: 'appt',
                    dateKey,
                    dateLabel,
                    title: clientName,
                    subtitle: `${a.time ? `${a.time} · ` : ''}${a.type}`,
                    badge: 'Agendamento',
                    status: a.status,
                });
            }
        });

        calendarContracts.forEach(c => {
            const client = clients.find(cl => cl.id === c.clientId);
            const clientName = client?.name || c.clientName || 'Cliente';
            const code = formatContractCode(c);
            const cIds = [...(c.items || []), ...(c.saleItems || [])];
            const cItems = cIds.map(id => items.find(i => i.id === id)).filter(Boolean);
            const itemsText = cItems.map(i => `${i!.name} ${i!.code || ''} ${i!.type}`).join(' ');
            const dateKey = formatDateKey(c.startDate || c.eventDate);
            const startLabel = formatDateBR(c.startDate || c.eventDate);
            const endLabel = formatDateBR(c.endDate || c.eventDate);
            const haystack = `${clientName} #${code} ${code} ${c.contractType} ${c.status} ${itemsText} ${startLabel} ${endLabel} ${dateKey}`.toLowerCase();
            if (haystack.includes(q) && dateKey) {
                results.push({
                    id: `contract-${c.id}`,
                    kind: 'contract',
                    dateKey,
                    dateLabel: c.contractType === 'Venda' ? startLabel : `${startLabel} → ${endLabel}`,
                    title: `${clientName} · #${code}`,
                    subtitle: cItems.length > 0 ? cItems.map(i => i!.name).slice(0, 2).join(', ') : (c.contractType || 'Aluguel'),
                    badge: c.contractType === 'Venda' ? 'Venda' : 'Contrato',
                    status: c.status,
                });
            }
        });

        return results.sort((a, b) => b.dateKey.localeCompare(a.dateKey)).slice(0, 25);
    }, [searchTerm, calendarAppointments, calendarContracts, clients, items]);

    const selectedDateStr = toYMD(selectedDate);
    const todayStr = getTodayLocalKey();

    const selectedDayAppointments = useMemo(() => {
        return calendarAppointments
            .filter(a => formatDateKey(a.date) === selectedDateStr)
            .sort((a, b) => (a.time || '').localeCompare(b.time || ''));
    }, [calendarAppointments, selectedDateStr]);

    const selectedDayContracts = useMemo(() => {
        return calendarContracts.filter(c => {
            const start = formatDateKey(c.startDate || c.eventDate);
            const end = formatDateKey(c.endDate || c.eventDate);
            if (!start || !end) return false;
            return start <= selectedDateStr && end >= selectedDateStr;
        });
    }, [calendarContracts, selectedDateStr]);

    const monthTitle = useMemo(() => {
        const month = viewStartDate.toLocaleDateString('pt-BR', { month: 'long' });
        const capitalizedMonth = month.charAt(0).toUpperCase() + month.slice(1);
        return `${capitalizedMonth} ${viewStartDate.getFullYear()}`;
    }, [viewStartDate]);

    const getApptBadgeStyle = (type: string) => {
        switch (type) {
            case 'Primeira Visita':
                return { dot: 'bg-amber-500', pill: 'bg-amber-50/90 text-amber-800 border-amber-200/70' };
            case 'Prova de Traje':
                return { dot: 'bg-blue-500', pill: 'bg-blue-50/90 text-blue-800 border-blue-200/70' };
            case 'Retirada':
                return { dot: 'bg-emerald-500', pill: 'bg-emerald-50/90 text-emerald-800 border-emerald-200/70' };
            case 'Devolução':
                return { dot: 'bg-orange-500', pill: 'bg-orange-50/90 text-orange-800 border-orange-200/70' };
            case 'Ajustes Finais':
                return { dot: 'bg-pink-500', pill: 'bg-pink-50/90 text-pink-800 border-pink-200/70' };
            default:
                return { dot: 'bg-slate-500', pill: 'bg-slate-100 text-slate-700 border-slate-200/70' };
        }
    };

    const renderDayDetails = () => {
        const rawWeekday = selectedDate.toLocaleDateString('pt-BR', { weekday: 'long' });
        const weekday = rawWeekday.charAt(0).toUpperCase() + rawWeekday.slice(1);
        const dayMonth = selectedDate.toLocaleDateString('pt-BR', { day: 'numeric', month: 'long' });
        const isSelectedToday = selectedDateStr === todayStr;

        return (
            <>
                {/* Compact Minimalist Day Header */}
                <div className="px-5 py-4 border-b border-slate-100 bg-white shrink-0">
                    <div className="flex items-center justify-between gap-2 mb-1">
                        <span className="text-[11px] font-semibold uppercase tracking-[0.08em] text-slate-400">
                            {isSelectedToday ? 'Hoje' : 'Dia selecionado'}
                        </span>
                        {isSelectedToday && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-primary/10 text-primary text-[10.5px] font-semibold">
                                <span className="size-1.5 rounded-full bg-primary" />
                                Agora
                            </span>
                        )}
                    </div>

                    <h2 className="text-lg font-bold text-navy leading-snug">
                        {weekday}, {dayMonth}
                    </h2>
                    <p className="text-[12px] text-slate-400">{selectedDate.getFullYear()}</p>

                    {/* Compact Counter Strip */}
                    <div className="grid grid-cols-2 gap-2.5 mt-3.5">
                        <div className="flex items-center justify-between px-3 py-2 rounded-lg bg-slate-50/80 border border-slate-100">
                            <span className="text-[11.5px] font-medium text-slate-500">Agendamentos</span>
                            <span className="text-[13px] font-bold text-navy tabular-nums">
                                {selectedDayAppointments.length}
                            </span>
                        </div>
                        <div className="flex items-center justify-between px-3 py-2 rounded-lg bg-slate-50/80 border border-slate-100">
                            <span className="text-[11.5px] font-medium text-slate-500">Locações</span>
                            <span className="text-[13px] font-bold text-navy tabular-nums">
                                {selectedDayContracts.length}
                            </span>
                        </div>
                    </div>
                </div>

                {/* Day Content */}
                <div className="flex-1 overflow-y-auto p-5 space-y-6 bg-slate-50/40">
                    {/* Appointments Section */}
                    <div>
                        <div className="flex items-center justify-between mb-2.5">
                            <h3 className="text-[11px] font-semibold uppercase tracking-[0.08em] text-slate-400 flex items-center gap-2">
                                <span className="size-1.5 rounded-full bg-primary" />
                                Agenda
                            </h3>
                            <button
                                onClick={() => setIsApptModal(true)}
                                className="text-[11.5px] font-medium text-slate-500 hover:text-navy transition-colors"
                            >
                                + Novo
                            </button>
                        </div>

                        {selectedDayAppointments.length === 0 ? (
                            <div className="py-6 px-4 rounded-xl border border-slate-200/70 bg-white text-center">
                                <span className="material-symbols-outlined text-slate-300 text-[26px] mb-1 block">
                                    event_available
                                </span>
                                <p className="text-[12.5px] font-medium text-slate-500">Agenda livre</p>
                                <p className="text-[11px] text-slate-400 mt-0.5">
                                    Nenhum atendimento marcado para este dia.
                                </p>
                            </div>
                        ) : (
                            <div className="space-y-2.5">
                                {selectedDayAppointments.map(appt => {
                                    const client = clients.find(cl => cl.id === appt.clientId);
                                    const badgeStyle = getApptBadgeStyle(appt.type);
                                    const isCompleted = appt.status === 'Concluído';
                                    const isCancelled = appt.status === 'Cancelado';

                                    return (
                                        <div
                                            key={appt.id}
                                            className={`relative group bg-white p-3.5 rounded-xl border transition-colors ${
                                                isCompleted
                                                    ? 'border-emerald-200 bg-emerald-50/30'
                                                    : isCancelled
                                                    ? 'border-red-200 bg-red-50/30 opacity-75'
                                                    : 'border-slate-200/80 hover:border-slate-300'
                                            }`}
                                        >
                                            <button
                                                onClick={(e) => {
                                                    e.stopPropagation();
                                                    setSelectedApptToDelete(appt.id);
                                                    setIsDeleteApptModalOpen(true);
                                                }}
                                                className="absolute top-2.5 right-2.5 p-1 text-slate-400 hover:text-red-500 hover:bg-red-50 rounded-md opacity-0 group-hover:opacity-100 transition-all"
                                                title="Excluir Agendamento"
                                            >
                                                <span className="material-symbols-outlined text-[16px]">delete</span>
                                            </button>

                                            <div className="flex items-start gap-3">
                                                <div
                                                    className={`flex items-center justify-center shrink-0 w-12 h-9 rounded-lg border text-[12px] font-bold tabular-nums ${
                                                        isCompleted
                                                            ? 'bg-emerald-100 border-emerald-200 text-emerald-700'
                                                            : 'bg-slate-50 border-slate-200/70 text-navy'
                                                    }`}
                                                >
                                                    {isCompleted ? (
                                                        <span className="material-symbols-outlined text-[18px]">check</span>
                                                    ) : (
                                                        appt.time
                                                    )}
                                                </div>

                                                <div className="flex-1 min-w-0">
                                                    <h4
                                                        className={`text-[13px] font-semibold truncate pr-6 ${
                                                            isCompleted
                                                                ? 'text-emerald-800 line-through decoration-emerald-500/50'
                                                                : isCancelled
                                                                ? 'text-red-800 line-through'
                                                                : 'text-navy'
                                                        }`}
                                                    >
                                                        {appt.clientId ? (client?.name || 'Cliente Carregando...') : (appt.clientName || 'Agendamento')}
                                                    </h4>

                                                    <span className={`inline-flex items-center gap-1.5 mt-1 px-2 py-0.5 text-[10.5px] font-semibold rounded-md border ${badgeStyle.pill}`}>
                                                        <span className={`size-1.5 rounded-full ${badgeStyle.dot}`} />
                                                        {appt.type}
                                                    </span>

                                                    {appt.notes && (
                                                        <p className="text-[11.5px] text-slate-500 mt-2 line-clamp-2 bg-slate-50 px-2.5 py-1.5 rounded-lg border border-slate-100">
                                                            "{appt.notes}"
                                                        </p>
                                                    )}

                                                    {appt.status === 'Agendado' && (
                                                        <div className="flex flex-wrap gap-1.5 mt-3 pt-2.5 border-t border-slate-100">
                                                            {appt.contractId ? (
                                                                <button
                                                                    onClick={(e) => {
                                                                        e.stopPropagation();
                                                                        setSelectedContractId(appt.contractId!);
                                                                        navigateTo('contracts');
                                                                    }}
                                                                    className="w-full h-7 bg-navy hover:bg-slate-800 text-white rounded-lg text-[11.5px] font-semibold flex items-center justify-center gap-1 transition-colors"
                                                                >
                                                                    <span className="material-symbols-outlined text-[14px]">description</span>
                                                                    Ver Contrato Vinculado
                                                                </button>
                                                            ) : (
                                                                <button
                                                                    onClick={(e) => {
                                                                        e.stopPropagation();
                                                                        openWizard({
                                                                            clientId: appt.clientId,
                                                                            clientName: appt.clientName,
                                                                            notes: appt.notes,
                                                                            appointmentId: appt.id
                                                                        });
                                                                    }}
                                                                    className="w-full h-7 bg-navy hover:bg-slate-800 text-white rounded-lg text-[11.5px] font-semibold flex items-center justify-center gap-1 transition-colors"
                                                                >
                                                                    <span className="material-symbols-outlined text-[14px]">add_circle</span>
                                                                    Gerar Contrato
                                                                </button>
                                                            )}
                                                            <button
                                                                onClick={(e) => {
                                                                    e.stopPropagation();
                                                                    updateAppointment({ ...appt, status: 'Concluído' });
                                                                    showToast('success', 'Agendamento concluído!');
                                                                }}
                                                                className="flex-1 h-7 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-[11.5px] font-semibold flex items-center justify-center gap-1 transition-colors"
                                                            >
                                                                <span className="material-symbols-outlined text-[14px]">check</span>
                                                                Concluir
                                                            </button>
                                                            <button
                                                                onClick={(e) => {
                                                                    e.stopPropagation();
                                                                    updateAppointment({ ...appt, status: 'Cancelado' });
                                                                    showToast('info', 'Agendamento cancelado.');
                                                                }}
                                                                className="flex-1 h-7 bg-white hover:bg-red-50 text-slate-600 hover:text-red-600 rounded-lg text-[11.5px] font-semibold flex items-center justify-center gap-1 transition-colors border border-slate-200 hover:border-red-200"
                                                            >
                                                                <span className="material-symbols-outlined text-[14px]">close</span>
                                                                Cancelar
                                                            </button>
                                                        </div>
                                                    )}
                                                </div>
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        )}
                    </div>

                    {/* Active Rentals Section */}
                    <div>
                        <h3 className="text-[11px] font-semibold uppercase tracking-[0.08em] text-slate-400 mb-2.5 flex items-center gap-2">
                            <span className="size-1.5 rounded-full bg-slate-400" />
                            Locações ativas
                        </h3>

                        {selectedDayContracts.length === 0 ? (
                            <div className="py-6 px-4 rounded-xl border border-slate-200/70 bg-white text-center">
                                <span className="material-symbols-outlined text-slate-300 text-[26px] mb-1 block">
                                    checkroom
                                </span>
                                <p className="text-[12.5px] font-medium text-slate-500">Nenhuma locação</p>
                                <p className="text-[11px] text-slate-400 mt-0.5">
                                    Sem contratos ativos ou agendados nesta data.
                                </p>
                            </div>
                        ) : (
                            <div className="space-y-2.5">
                                {selectedDayContracts.map(contract => {
                                    const client = clients.find(cl => cl.id === contract.clientId);
                                    const contractItems = items.filter(i => contract.items.includes(i.id));

                                    const handleConfirmPickup = async (e: React.MouseEvent) => {
                                        e.stopPropagation();
                                        if (!contract.lesseeSignature && !contract.isPhysicallySigned) {
                                            setAlertConfig({
                                                isOpen: true,
                                                title: 'Retirada Bloqueada',
                                                message: 'É obrigatório que o contrato esteja assinado pelo cliente antes de confirmar a retirada dos itens.',
                                                type: 'warning',
                                                contractId: contract.id
                                            });
                                            return;
                                        }
                                        try {
                                            await updateContractStatus(contract.id, 'Ativo');
                                            const itemList = [...(contract.items || []), ...(contract.saleItems || [])];
                                            await Promise.all(
                                                itemList.map(itemId =>
                                                    updateItem(itemId, {
                                                        status: contract.contractType === 'Venda' ? 'Vendido' : 'Alugado',
                                                        statusColor: 'red'
                                                    })
                                                )
                                            );
                                            showToast('success', 'Retirada confirmada com sucesso!');
                                        } catch {
                                            showToast('error', 'Erro ao confirmar retirada.');
                                        }
                                    };

                                    const handleReceiveItem = async (e: React.MouseEvent) => {
                                        e.stopPropagation();
                                        try {
                                            await updateContractStatus(contract.id, 'Finalizado');
                                            await Promise.all(
                                                (contract.items || []).map(itemId =>
                                                    updateItem(itemId, { status: 'Devolução', statusColor: 'orange' })
                                                )
                                            );
                                            showToast('success', 'Devolução recebida com sucesso!');
                                        } catch {
                                            showToast('error', 'Erro ao receber devolução.');
                                        }
                                    };

                                    const contractStartKey = formatDateKey(contract.startDate || contract.eventDate);
                                    const isTodayOrPastStart = Boolean(contractStartKey) && todayStr >= contractStartKey;

                                    return (
                                        <div key={contract.id} className="bg-white border border-slate-200/80 rounded-xl p-3.5 hover:border-slate-300 transition-colors">
                                            <div className="flex justify-between items-start gap-2 mb-2.5">
                                                <div className="flex items-center gap-2.5 min-w-0">
                                                    {client?.img ? (
                                                        <div
                                                            className="size-8 rounded-lg bg-slate-100 bg-cover bg-center shrink-0 border border-slate-200"
                                                            style={{ backgroundImage: `url('${client.img}')` }}
                                                        />
                                                    ) : (
                                                        <div className="size-8 rounded-lg bg-slate-100 text-navy flex items-center justify-center text-[11px] font-bold shrink-0">
                                                            {(client?.name || contract.clientName || 'CL').substring(0, 2).toUpperCase()}
                                                        </div>
                                                    )}
                                                    <div className="min-w-0">
                                                        <h4 className="text-[12.5px] font-semibold text-navy truncate">
                                                            {client?.name || contract.clientName || 'Cliente'}
                                                        </h4>
                                                        <div className="flex items-center gap-1.5">
                                                            <p className="text-[11px] text-slate-400 tabular-nums">
                                                                #{formatContractCode(contract)}
                                                            </p>
                                                            {contract.contractType === 'Venda' && (
                                                                <span className="text-[9.5px] font-bold text-emerald-700 bg-emerald-50 px-1.5 py-0.2 rounded">
                                                                    VENDA
                                                                </span>
                                                            )}
                                                        </div>
                                                    </div>
                                                </div>

                                                <span
                                                    className={`px-2 py-0.5 rounded-md text-[10.5px] font-semibold shrink-0 ${
                                                        contract.status === 'Ativo'
                                                            ? 'bg-blue-50 text-blue-700'
                                                            : 'bg-slate-100 text-slate-700'
                                                    }`}
                                                >
                                                    {contract.status}
                                                </span>
                                            </div>

                                            <div className="mb-2.5">
                                                {contract.lesseeSignature || contract.isPhysicallySigned ? (
                                                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700 text-[10.5px] font-medium">
                                                        <span className="material-symbols-outlined text-[13px]">ink_pen</span>
                                                        {contract.isPhysicallySigned ? 'Assinado (Manual)' : 'Assinado'}
                                                    </span>
                                                ) : (
                                                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-50 text-amber-700 text-[10.5px] font-medium">
                                                        <span className="material-symbols-outlined text-[13px]">pending</span>
                                                        Assinatura pendente
                                                    </span>
                                                )}
                                            </div>

                                            {contractItems.length > 0 && (
                                                <div className="bg-slate-50/80 border border-slate-100 rounded-lg p-2 space-y-1.5 mb-3">
                                                    {contractItems.map(item => (
                                                        <div key={item.id} className="flex items-center gap-2">
                                                            <div
                                                                className="size-7 rounded-md bg-white border border-slate-200 bg-cover bg-center shrink-0"
                                                                style={{ backgroundImage: `url('${item.img}')` }}
                                                            />
                                                            <p className="text-[12px] font-medium text-navy truncate flex-1">
                                                                {item.name}
                                                            </p>
                                                        </div>
                                                    ))}
                                                </div>
                                            )}

                                            <div className="space-y-1.5">
                                                <button
                                                    onClick={(e) => {
                                                        e.stopPropagation();
                                                        setSelectedContractId(contract.id);
                                                        navigateTo('contracts');
                                                    }}
                                                    className="w-full h-8 bg-slate-50 text-navy text-[12px] font-semibold rounded-lg border border-slate-200/80 hover:bg-slate-100 transition-colors flex items-center justify-center gap-1.5"
                                                >
                                                    <span className="material-symbols-outlined text-[15px]">open_in_new</span>
                                                    Abrir Contrato
                                                </button>
                                                {contract.status === 'Agendado' && isTodayOrPastStart && (
                                                    <button
                                                        onClick={handleConfirmPickup}
                                                        className="w-full h-8 bg-navy text-white text-[12px] font-semibold rounded-lg hover:bg-slate-800 transition-colors flex items-center justify-center gap-1.5"
                                                    >
                                                        <span className="material-symbols-outlined text-[15px]">output</span>
                                                        Confirmar Retirada
                                                    </button>
                                                )}

                                                {contract.status === 'Ativo' && (
                                                    <button
                                                        onClick={handleReceiveItem}
                                                        className="w-full h-8 bg-orange-500 text-white text-[12px] font-semibold rounded-lg hover:bg-orange-600 transition-colors flex items-center justify-center gap-1.5"
                                                    >
                                                        <span className="material-symbols-outlined text-[15px]">input</span>
                                                        Receber Devolução
                                                    </button>
                                                )}

                                                {(contract.status === 'Agendado' || contract.status === 'Ativo') && (
                                                    <button
                                                        onClick={(e) => {
                                                            e.stopPropagation();
                                                            setSelectedContractToCancel(contract.id);
                                                            setIsCancelContractModalOpen(true);
                                                        }}
                                                        className="w-full h-8 bg-white text-slate-600 hover:text-red-600 text-[12px] font-medium rounded-lg border border-slate-200 hover:bg-red-50 hover:border-red-200 transition-colors flex items-center justify-center gap-1.5"
                                                    >
                                                        <span className="material-symbols-outlined text-[15px]">block</span>
                                                        Cancelar Contrato
                                                    </button>
                                                )}
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        )}
                    </div>
                </div>
            </>
        );
    };

    return (
        <div className="w-full h-full flex flex-col gap-3.5 animate-in fade-in duration-500">
            {/* Minimalist Page Header */}
            <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-3 shrink-0">
                <div>
                    <h1 className="text-xl font-bold tracking-tight text-navy">Agenda</h1>
                    <p className="text-[13px] text-slate-500 mt-0.5">
                        Visualização mensal de agendamentos e locações
                    </p>
                </div>

                <div className="flex flex-wrap items-center gap-2.5 w-full md:w-auto">
                    {/* Month Switcher */}
                    <div className="flex items-center bg-white border border-slate-200/90 rounded-lg h-9 px-1 flex-1 sm:flex-initial justify-between sm:justify-start">
                        <button
                            onClick={() => shiftMonth(-1)}
                            className="size-7 flex items-center justify-center rounded-md hover:bg-slate-100 text-slate-500 hover:text-navy transition-colors"
                            title="Mês anterior"
                        >
                            <span className="material-symbols-outlined text-[18px]">chevron_left</span>
                        </button>
                        <span className="px-3 text-[13px] font-semibold text-navy whitespace-nowrap min-w-[130px] text-center">
                            {monthTitle}
                        </span>
                        <button
                            onClick={() => shiftMonth(1)}
                            className="size-7 flex items-center justify-center rounded-md hover:bg-slate-100 text-slate-500 hover:text-navy transition-colors"
                            title="Próximo mês"
                        >
                            <span className="material-symbols-outlined text-[18px]">chevron_right</span>
                        </button>
                        <div className="w-px h-4 bg-slate-200 mx-1 hidden sm:block" />
                        <button
                            onClick={goToToday}
                            className="px-2.5 py-1 text-[12px] font-medium text-slate-600 hover:text-navy hover:bg-slate-100 rounded-md transition-colors"
                        >
                            Hoje
                        </button>
                    </div>

                    {/* Category Filter */}
                    <div className="relative w-full sm:w-44">
                        <select
                            value={filterCategory}
                            onChange={(e) => setFilterCategory(e.target.value)}
                            className="w-full h-9 pl-8 pr-8 rounded-lg border border-slate-200/90 bg-white focus:border-slate-300 transition-colors outline-none appearance-none font-medium text-slate-700 text-[12.5px] cursor-pointer"
                        >
                            {categories.map(cat => (
                                <option key={cat} value={cat}>{cat}</option>
                            ))}
                        </select>
                        <span className="material-symbols-outlined absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 text-[16px]">
                            filter_list
                        </span>
                        <span className="material-symbols-outlined absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 text-[16px] pointer-events-none">
                            expand_more
                        </span>
                    </div>

                    {/* Primary CTA */}
                    <button
                        onClick={() => setIsApptModal(true)}
                        className="w-full sm:w-auto h-9 inline-flex items-center justify-center gap-1.5 px-3.5 bg-navy text-white text-[12.5px] font-semibold rounded-lg hover:bg-slate-800 active:scale-[0.99] transition-all"
                    >
                        <span className="material-symbols-outlined text-[17px]">add</span>
                        <span>Agendar visita</span>
                    </button>
                </div>
            </div>

            {/* Search & Jump to Specific Date Bar */}
            <div className="bg-white rounded-xl border border-slate-200/80 p-2.5 flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 shrink-0">
                <div className="relative flex-1">
                    <span className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 text-[18px]">
                        search
                    </span>
                    <input
                        value={searchTerm}
                        onChange={(e) => setSearchTerm(e.target.value)}
                        placeholder="Buscar agendamento, contrato #, cliente ou peça..."
                        className="w-full h-10 sm:h-9 pl-9 pr-8 rounded-lg bg-slate-50/80 border border-slate-200/70 text-[13px] text-navy placeholder-slate-400 focus:outline-none focus:bg-white focus:border-slate-300 transition-colors"
                    />
                    {searchTerm && (
                        <button
                            type="button"
                            onClick={() => setSearchTerm('')}
                            className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-navy"
                            title="Limpar busca"
                        >
                            <span className="material-symbols-outlined text-[16px]">close</span>
                        </button>
                    )}
                </div>

                <div className="flex items-center gap-2 shrink-0">
                    <div className="flex items-center gap-2 bg-slate-50/80 border border-slate-200/80 rounded-lg px-2.5 h-10 sm:h-9 flex-1 sm:flex-initial">
                        <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 whitespace-nowrap">
                            Ver dia:
                        </span>
                        <input
                            type="date"
                            value={selectedDateStr}
                            onChange={(e) => jumpToDate(e.target.value)}
                            className="bg-transparent text-[12.5px] font-semibold text-navy outline-none tabular-nums cursor-pointer flex-1 min-w-0"
                        />
                    </div>
                    <button
                        type="button"
                        onClick={() => setIsMobileDetailOpen(true)}
                        className="lg:hidden h-10 px-3 rounded-lg bg-slate-100 text-navy text-[12px] font-semibold hover:bg-slate-200 active:scale-95 transition-all whitespace-nowrap inline-flex items-center gap-1"
                    >
                        <span className="material-symbols-outlined text-[16px]">visibility</span>
                        <span>Resumo ({selectedDayAppointments.length + selectedDayContracts.length})</span>
                    </button>
                </div>
            </div>

            {/* Live Search Results Panel */}
            {searchTerm.trim() !== '' && (
                <div className="bg-white rounded-xl border border-slate-200/80 overflow-hidden shrink-0 max-h-64 flex flex-col">
                    <div className="px-4 py-2.5 border-b border-slate-100 bg-slate-50/70 flex items-center justify-between">
                        <span className="text-[11.5px] font-semibold text-navy">
                            Resultados da busca ({searchResults.length})
                        </span>
                        <span className="text-[11px] text-slate-400">
                            Clique em um item para ir direto ao dia
                        </span>
                    </div>
                    {searchResults.length === 0 ? (
                        <p className="p-5 text-center text-[12.5px] text-slate-400">
                            Nenhum agendamento ou contrato encontrado para "{searchTerm}".
                        </p>
                    ) : (
                        <div className="divide-y divide-slate-100 overflow-y-auto">
                            {searchResults.map(res => (
                                <button
                                    key={res.id}
                                    type="button"
                                    onClick={() => jumpToDate(res.dateKey, true)}
                                    className="w-full text-left px-4 py-2.5 hover:bg-slate-50 transition-colors flex items-center justify-between gap-3"
                                >
                                    <div className="min-w-0 flex-1">
                                        <div className="flex items-center gap-2">
                                            <span
                                                className={`px-1.5 py-0.5 rounded text-[10px] font-semibold shrink-0 ${
                                                    res.kind === 'appt'
                                                        ? 'bg-amber-50 text-amber-800'
                                                        : 'bg-blue-50 text-blue-700'
                                                }`}
                                            >
                                                {res.badge}
                                            </span>
                                            <p className="text-[13px] font-semibold text-navy truncate">
                                                {res.title}
                                            </p>
                                            <span className="text-[10.5px] text-slate-400 shrink-0">
                                                · {res.status}
                                            </span>
                                        </div>
                                        <p className="text-[11.5px] text-slate-500 truncate mt-0.5">
                                            {res.subtitle}
                                        </p>
                                    </div>
                                    <div className="text-right shrink-0 flex items-center gap-1.5">
                                        <span className="text-[12px] font-semibold text-navy tabular-nums">
                                            {res.dateLabel}
                                        </span>
                                        <span className="material-symbols-outlined text-[16px] text-slate-400">
                                            chevron_right
                                        </span>
                                    </div>
                                </button>
                            ))}
                        </div>
                    )}
                </div>
            )}

            {/* Calendar + Side Detail Surface */}
            <div className="flex flex-1 lg:overflow-hidden bg-white border border-slate-200/80 rounded-xl flex-col lg:flex-row min-h-0">
                {/* LEFT: Calendar */}
                <div className="flex-1 lg:overflow-hidden flex flex-col min-h-0">
                    <div className="flex-1 lg:overflow-hidden p-3 lg:p-0 flex flex-col min-h-0">
                        {/* Desktop Month Grid - Fills 100% height & width */}
                        <div className="hidden lg:flex flex-col flex-1 min-h-0 overflow-x-auto">
                            <div className="grid grid-cols-7 grid-rows-[auto_repeat(6,minmax(0,1fr))] flex-1 min-w-[740px]">
                                {WEEKDAYS.map((day) => (
                                    <div
                                        key={day}
                                        className="text-center font-semibold text-slate-400 text-[11px] uppercase tracking-wider py-2.5 border-b border-r last:border-r-0 border-slate-100 bg-slate-50/70"
                                    >
                                        {day}
                                    </div>
                                ))}

                                {getCalendarDays.map((date, i) => {
                                    const dateStr = toYMD(date);
                                    const isToday = dateStr === todayStr;
                                    const isSelected = selectedDate && dateStr === selectedDateStr;
                                    const isCurrentMonth = date.getMonth() === viewStartDate.getMonth();
                                    const isLastCol = (i + 1) % 7 === 0;
                                    const isLastRow = i >= 35;

                                    const dayAppts = calendarAppointments.filter(a => formatDateKey(a.date) === dateStr && a.status === 'Agendado');
                                    const dayContractEvents = calendarContracts.flatMap(c => {
                                        const events = [];
                                        const cStartStr = formatDateKey(c.startDate || c.eventDate);
                                        const cEndStr = formatDateKey(c.endDate || c.eventDate);
                                        if (cStartStr === dateStr) {
                                            events.push({
                                                type: c.contractType === 'Venda' ? 'VENDA' : 'RETIRADA',
                                                contract: c,
                                                time: c.startTime || '09:00'
                                            });
                                        }
                                        if (c.contractType === 'Aluguel' && cEndStr === dateStr) {
                                            events.push({
                                                type: 'DEVOLUÇÃO',
                                                contract: c,
                                                time: c.endTime || '18:00'
                                            });
                                        }
                                        return events;
                                    });

                                    return (
                                        <div
                                            key={i}
                                            onClick={() => {
                                                setSelectedDate(date);
                                                setIsMobileDetailOpen(true);
                                            }}
                                            className={`border-slate-100 ${!isLastCol ? 'border-r' : ''} ${!isLastRow ? 'border-b' : ''} relative flex flex-col transition-colors cursor-pointer p-2 overflow-y-auto no-scrollbar ${
                                                isSelected
                                                    ? 'bg-primary/[0.04] ring-1 ring-inset ring-primary/80 z-10'
                                                    : isCurrentMonth
                                                    ? 'bg-white hover:bg-slate-50/70'
                                                    : 'bg-slate-50/40 text-slate-300 hover:bg-slate-50/80'
                                            }`}
                                        >
                                            <div className="flex justify-between items-center mb-1.5 shrink-0">
                                                <span
                                                    className={`inline-flex items-center justify-center text-[12px] font-semibold tabular-nums ${
                                                        isToday
                                                            ? 'size-6 rounded-full bg-navy text-white'
                                                            : isCurrentMonth
                                                            ? 'text-slate-700'
                                                            : 'text-slate-300'
                                                    }`}
                                                >
                                                    {date.getDate()}
                                                </span>
                                                {date.getDate() === 1 && (
                                                    <span className="uppercase text-[10px] font-semibold text-slate-400 tracking-wider">
                                                        {date.toLocaleString('pt-BR', { month: 'short' }).replace('.', '')}
                                                    </span>
                                                )}
                                            </div>

                                            <div className="flex flex-col gap-1 w-full">
                                                {dayContractEvents.map(evt => {
                                                    const isOut = evt.type === 'RETIRADA' || evt.type === 'VENDA';
                                                    return (
                                                        <div
                                                            key={`${evt.contract.id}-${evt.type}`}
                                                            className={`flex items-center gap-1.5 text-[11px] px-1.5 py-0.5 rounded-md border leading-tight ${
                                                                isOut
                                                                    ? 'bg-emerald-50/90 text-emerald-800 border-emerald-200/70'
                                                                    : 'bg-orange-50/90 text-orange-800 border-orange-200/70'
                                                            }`}
                                                        >
                                                            <span
                                                                className={`size-1.5 rounded-full shrink-0 ${
                                                                    isOut ? 'bg-emerald-500' : 'bg-orange-500'
                                                                }`}
                                                            />
                                                            <span className="font-semibold truncate">
                                                                {evt.time} · {clients.find(cl => cl.id === evt.contract.clientId)?.name || evt.contract.clientName || evt.type}
                                                            </span>
                                                        </div>
                                                    );
                                                })}

                                                {dayAppts.map(a => {
                                                    const style = getApptBadgeStyle(a.type);
                                                    return (
                                                        <div
                                                            key={a.id}
                                                            className={`flex items-center gap-1.5 text-[11px] px-1.5 py-0.5 rounded-md border leading-tight ${style.pill}`}
                                                        >
                                                            <span className={`size-1.5 rounded-full shrink-0 ${style.dot}`} />
                                                            <span className="font-medium truncate">
                                                                {a.time} · {a.clientName || clients.find(c => c.id === a.clientId)?.name || a.type}
                                                            </span>
                                                        </div>
                                                    );
                                                })}
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        </div>

                        {/* Mobile Month List View */}
                        <div className="block lg:hidden space-y-3">
                            {getCalendarDays.filter(d => d && d.getMonth() === viewStartDate.getMonth()).map((date, i) => {
                                const dateStr = toYMD(date);
                                const isToday = dateStr === todayStr;
                                const dayAppts = calendarAppointments
                                    .filter(a => formatDateKey(a.date) === dateStr && a.status === 'Agendado')
                                    .sort((a, b) => (a.time || '').localeCompare(b.time || ''));
                                const dayLogistics = calendarContracts.flatMap(c => {
                                    const list = [];
                                    const cStartStr = formatDateKey(c.startDate || c.eventDate);
                                    const cEndStr = formatDateKey(c.endDate || c.eventDate);
                                    if (cStartStr === dateStr) {
                                        list.push({ ...c, logType: c.contractType === 'Venda' ? 'VENDA' : 'RETIRADA' });
                                    }
                                    if (c.contractType === 'Aluguel' && cEndStr === dateStr) {
                                        list.push({ ...c, logType: 'DEVOLUÇÃO' });
                                    }
                                    return list;
                                });

                                if (dayAppts.length === 0 && dayLogistics.length === 0) return null;

                                return (
                                    <div
                                        key={i}
                                        className={`rounded-xl border ${
                                            isToday ? 'border-primary/70 bg-primary/[0.03]' : 'border-slate-200/80 bg-white'
                                        } overflow-hidden`}
                                    >
                                        <div className="px-4 py-2.5 border-b border-slate-100 flex items-center gap-3 bg-slate-50/70">
                                            <span className={`text-base font-bold tabular-nums ${isToday ? 'text-primary' : 'text-navy'}`}>
                                                {date.getDate()}
                                            </span>
                                            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                                                {date.toLocaleDateString('pt-BR', { weekday: 'long' })}
                                            </span>
                                        </div>

                                        <div className="p-2.5 space-y-2">
                                            {dayAppts.map(a => {
                                                const style = getApptBadgeStyle(a.type);
                                                return (
                                                    <div
                                                        key={a.id}
                                                        className="flex items-center gap-3 p-2.5 rounded-lg bg-white border border-slate-100 cursor-pointer"
                                                        onClick={() => {
                                                            setSelectedDate(date);
                                                            setIsMobileDetailOpen(true);
                                                        }}
                                                    >
                                                        <span className={`size-2 rounded-full shrink-0 ${style.dot}`} />
                                                        <span className="text-[11.5px] font-bold text-navy tabular-nums shrink-0">{a.time}</span>
                                                        <div className="flex-1 min-w-0">
                                                            <p className="text-[12.5px] font-semibold text-navy truncate">
                                                                {clients.find(cl => cl.id === a.clientId)?.name || a.clientName}
                                                            </p>
                                                            <p className="text-[11px] text-slate-400">{a.type}</p>
                                                        </div>
                                                        <span className="material-symbols-outlined text-slate-300 text-[18px]">chevron_right</span>
                                                    </div>
                                                );
                                            })}

                                            {dayLogistics.map((c, idx) => (
                                                <div
                                                    key={`${c.id}-${idx}`}
                                                    className="flex items-center gap-3 p-2.5 rounded-lg bg-white border border-slate-100 cursor-pointer"
                                                    onClick={() => {
                                                        setSelectedDate(date);
                                                        setIsMobileDetailOpen(true);
                                                    }}
                                                >
                                                    <span
                                                        className={`size-2 rounded-full shrink-0 ${
                                                            c.logType === 'DEVOLUÇÃO' ? 'bg-orange-500' : 'bg-emerald-500'
                                                        }`}
                                                    />
                                                    <div className="flex-1 min-w-0">
                                                        <p className="text-[12.5px] font-semibold text-navy truncate">
                                                            {clients.find(cl => cl.id === c.clientId)?.name || c.clientName}
                                                        </p>
                                                        <p className="text-[11px] text-slate-400">
                                                            {c.logType === 'DEVOLUÇÃO' ? 'Devolução' : c.logType === 'VENDA' ? 'Venda' : 'Retirada'} · #
                                                            {formatContractCode(c)}
                                                        </p>
                                                    </div>
                                                    <span className="material-symbols-outlined text-slate-300 text-[18px]">chevron_right</span>
                                                </div>
                                            ))}
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    </div>
                </div>

                {/* RIGHT COLUMN: Persistent Day Detail Panel */}
                <div className="hidden lg:flex w-[360px] xl:w-[380px] border-l border-slate-200/80 bg-white flex-col shrink-0 relative z-20 overflow-hidden">
                    {selectedDate ? renderDayDetails() : (
                        <div className="flex flex-col items-center justify-center h-full text-center p-8">
                            <span className="material-symbols-outlined text-slate-300 text-5xl mb-3">calendar_today</span>
                            <p className="text-slate-400 text-sm font-medium">Selecione uma data para ver detalhes.</p>
                        </div>
                    )}
                </div>
            </div>

            {/* Mobile Day Detail Modal */}
            {isMobileDetailOpen && selectedDate && (
                <div
                    className="fixed inset-0 z-50 lg:hidden flex items-end justify-center bg-slate-950/40 backdrop-blur-[2px]"
                    onClick={() => setIsMobileDetailOpen(false)}
                >
                    <div
                        className="w-full h-[85vh] bg-white rounded-t-2xl shadow-2xl flex flex-col overflow-hidden animate-slide-up relative"
                        onClick={e => e.stopPropagation()}
                    >
                        <div className="h-1 w-10 bg-slate-200 rounded-full mx-auto mt-2.5 shrink-0" />
                        <button
                            onClick={() => setIsMobileDetailOpen(false)}
                            className="absolute top-3 right-3 z-20 p-1.5 bg-slate-100 text-slate-500 rounded-lg hover:bg-slate-200 transition-colors"
                        >
                            <span className="material-symbols-outlined text-[18px]">close</span>
                        </button>
                        {renderDayDetails()}
                    </div>
                </div>
            )}

            <ConfirmationModal
                isOpen={isDeleteApptModalOpen}
                onClose={() => setIsDeleteApptModalOpen(false)}
                onConfirm={() => {
                    if (selectedApptToDelete) {
                        deleteAppointment(selectedApptToDelete);
                        showToast('success', 'Agendamento removido com sucesso!');
                        setIsDeleteApptModalOpen(false);
                    }
                }}
                title="Excluir Agendamento"
                description="Tem certeza que deseja remover este agendamento? Esta ação não pode ser desfeita."
                confirmText="Excluir"
                isDangerous={true}
            />

            <ConfirmationModal
                isOpen={isCancelContractModalOpen}
                onClose={() => setIsCancelContractModalOpen(false)}
                onConfirm={() => {
                    if (selectedContractToCancel) {
                        updateContractStatus(selectedContractToCancel, 'Cancelado');
                        const contract = contracts.find(c => c.id === selectedContractToCancel);
                        if (contract) {
                            contract.items.forEach(itemId => {
                                updateItem(itemId, { status: 'Disponível', statusColor: 'primary' });
                            });
                        }
                        showToast('info', 'Contrato cancelado e itens liberados.');
                        setIsCancelContractModalOpen(false);
                    }
                }}
                title="Cancelar Contrato"
                description="Tem certeza que deseja cancelar este contrato? Os itens serão liberados imediatamente para novas locações."
                confirmText="Sim, Cancelar"
                isDangerous={true}
            />

            <NewAppointmentModal
                isOpen={isApptModalOpen}
                onClose={() => setIsApptModal(false)}
                initialDate={selectedDate ? toYMD(selectedDate) : undefined}
            />

            <AlertModal
                isOpen={alertConfig.isOpen}
                onClose={() => setAlertConfig(prev => ({ ...prev, isOpen: false }))}
                title={alertConfig.title}
                message={alertConfig.message}
                type={alertConfig.type}
                actionText={alertConfig.contractId ? 'Abrir Contrato para Assinar' : undefined}
                onAction={
                    alertConfig.contractId
                        ? () => {
                              setSelectedContractId(alertConfig.contractId!);
                              navigateTo('contracts');
                          }
                        : undefined
                }
            />
        </div>
    );
}
