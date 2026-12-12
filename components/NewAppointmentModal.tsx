import React, { useState, useMemo } from 'react';
import { useApp } from '../contexts/AppContext';
import { useToast } from '../contexts/ToastContext';
import { Appointment, AppointmentType } from '../types';

interface NewAppointmentModalProps {
    isOpen: boolean;
    onClose: () => void;
    initialDate?: string;
    initialClientId?: string;
}

const APPOINTMENT_TYPES: { type: AppointmentType; icon: string; label: string; desc: string }[] = [
    { type: 'Primeira Visita', icon: 'storefront', label: 'Primeira Visita', desc: 'Conhecer a coleção' },
    { type: 'Prova de Traje', icon: 'checkroom', label: 'Prova de Traje', desc: 'Ajustes e medidas' },
    { type: 'Retirada', icon: 'shopping_bag', label: 'Retirada', desc: 'Levar para evento' },
    { type: 'Devolução', icon: 'assignment_return', label: 'Devolução', desc: 'Retorno do traje' },
    { type: 'Ajustes Finais', icon: 'cut', label: 'Ajustes Finais', desc: 'Costura e bainha' },
    { type: 'Outro', icon: 'event', label: 'Outro', desc: 'Reunião geral' },
];

export default function NewAppointmentModal({ isOpen, onClose, initialDate, initialClientId }: NewAppointmentModalProps) {
    const { clients, addAppointment } = useApp();
    const { showToast } = useToast();

    const [clientId, setClientId] = useState(initialClientId || '');
    const [crmSearch, setCrmSearch] = useState('');
    const [date, setDate] = useState(initialDate || '');
    const [time, setTime] = useState('');
    const [type, setType] = useState<AppointmentType>('Primeira Visita');
    const [notes, setNotes] = useState('');
    const [isSaving, setIsSaving] = useState(false);

    const [entryMode, setEntryMode] = useState<'search' | 'quick'>(initialClientId ? 'search' : 'quick');
    const [clientName, setClientName] = useState('');

    React.useEffect(() => {
        if (isOpen) {
            setDate(initialDate || '');
            setClientId(initialClientId || '');
            setEntryMode(initialClientId ? 'search' : 'quick');
            setCrmSearch('');
            setClientName('');
        }
    }, [isOpen, initialDate, initialClientId]);

    const filteredCrmClients = useMemo(() => {
        if (!crmSearch.trim()) return clients;
        const q = crmSearch.toLowerCase();
        const digits = q.replace(/\D/g, '');
        return clients.filter(c => {
            const nameMatch = (c.name || '').toLowerCase().includes(q);
            const phoneDigits = (c.phone || '').replace(/\D/g, '');
            const cpfDigits = (c.cpf || '').replace(/\D/g, '');
            return nameMatch || (digits && (phoneDigits.includes(digits) || cpfDigits.includes(digits)));
        });
    }, [clients, crmSearch]);

    if (!isOpen) return null;

    const handleSave = async () => {
        if (entryMode === 'search' && !clientId) return;
        if (entryMode === 'quick' && !clientName.trim()) return;
        if (!date || !time) return;

        const selectedCrmClient = entryMode === 'search' ? clients.find(c => c.id === clientId) : undefined;

        const newAppointment: Appointment = {
            id: `APT-${Date.now()}`,
            clientId: entryMode === 'search' ? clientId : undefined,
            clientName: entryMode === 'quick' ? clientName.trim() : selectedCrmClient?.name,
            date,
            time,
            type,
            notes,
            status: 'Agendado'
        };

        setIsSaving(true);
        try {
            await addAppointment(newAppointment);
            showToast('success', 'Agendamento salvo com sucesso!');
            setClientId('');
            setCrmSearch('');
            setClientName('');
            setDate('');
            setTime('');
            setNotes('');
            onClose();
        } catch (error) {
            showToast('error', 'Erro ao criar agendamento.');
        } finally {
            setIsSaving(false);
        }
    };

    const isDisabled = isSaving || (entryMode === 'search' ? !clientId : !clientName.trim()) || !date || !time;

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <div className="absolute inset-0 bg-slate-950/40 backdrop-blur-[2px]" onClick={onClose} />

            <div className="relative w-full max-w-xl bg-white rounded-xl border border-slate-200 shadow-2xl overflow-hidden flex flex-col max-h-[90vh] animate-in zoom-in-95 duration-200">
                {/* Header */}
                <div className="px-6 py-4 shrink-0 flex justify-between items-center border-b border-slate-100">
                    <div>
                        <h2 className="text-base font-bold text-navy">Novo agendamento</h2>
                        <p className="text-[12px] text-slate-400">Vincule um cliente e defina o horário</p>
                    </div>
                    <button
                        onClick={onClose}
                        className="size-8 rounded-lg hover:bg-slate-100 flex items-center justify-center text-slate-400 hover:text-navy transition-colors"
                    >
                        <span className="material-symbols-outlined text-[18px]">close</span>
                    </button>
                </div>

                {/* Body */}
                <div className="p-6 overflow-y-auto space-y-5 bg-white">
                    {/* Client Selection */}
                    <div className="space-y-2.5">
                        <div className="flex items-center justify-between">
                            <label className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                                Cliente
                            </label>
                            <div className="inline-flex bg-slate-100 p-0.5 rounded-lg border border-slate-200/60">
                                <button
                                    type="button"
                                    onClick={() => setEntryMode('search')}
                                    className={`px-3 py-1 rounded-md text-[11.5px] font-medium transition-all ${
                                        entryMode === 'search'
                                            ? 'bg-white text-navy shadow-sm font-semibold'
                                            : 'text-slate-500 hover:text-navy'
                                    }`}
                                >
                                    Buscar CRM
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setEntryMode('quick')}
                                    className={`px-3 py-1 rounded-md text-[11.5px] font-medium transition-all ${
                                        entryMode === 'quick'
                                            ? 'bg-white text-navy shadow-sm font-semibold'
                                            : 'text-slate-500 hover:text-navy'
                                    }`}
                                >
                                    Manual
                                </button>
                            </div>
                        </div>

                        {entryMode === 'search' ? (
                            <div className="space-y-2">
                                <div className="relative">
                                    <span className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 text-[16px]">
                                        search
                                    </span>
                                    <input
                                        type="text"
                                        value={crmSearch}
                                        onChange={e => setCrmSearch(e.target.value)}
                                        placeholder="Filtrar cliente por nome, telefone ou CPF..."
                                        className="w-full h-9 pl-9 pr-3 rounded-lg border border-slate-200 bg-slate-50/70 focus:bg-white focus:border-slate-400 text-[13px] text-navy placeholder:text-slate-400 outline-none"
                                    />
                                </div>
                                <div className="relative">
                                    <select
                                        value={clientId}
                                        onChange={e => setClientId(e.target.value)}
                                        className="w-full h-9 pl-3 pr-8 rounded-lg border border-slate-200 bg-slate-50/70 focus:bg-white focus:border-slate-400 text-[13px] font-medium text-navy appearance-none cursor-pointer outline-none"
                                    >
                                        <option value="">
                                            {filteredCrmClients.length > 0
                                                ? `Selecione o cliente (${filteredCrmClients.length})...`
                                                : 'Nenhum cliente encontrado'}
                                        </option>
                                        {filteredCrmClients.map(client => (
                                            <option key={client.id} value={client.id}>
                                                {client.name} {client.phone ? `· ${client.phone}` : ''}
                                            </option>
                                        ))}
                                    </select>
                                    <span className="material-symbols-outlined absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 text-[17px] pointer-events-none">
                                        expand_more
                                    </span>
                                </div>
                            </div>
                        ) : (
                            <div className="space-y-1.5">
                                <div className="relative">
                                    <span className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 text-[17px]">
                                        person
                                    </span>
                                    <input
                                        className="w-full h-9 pl-9 pr-3 rounded-lg border border-slate-200 bg-slate-50/70 focus:bg-white focus:border-slate-400 text-[13px] text-navy placeholder:text-slate-400 outline-none"
                                        placeholder="Nome completo do cliente..."
                                        value={clientName}
                                        onChange={e => setClientName(e.target.value)}
                                        autoFocus
                                    />
                                </div>
                                <p className="text-[11px] text-slate-400">
                                    Agendamento rápido sem criar cadastro no CRM.
                                </p>
                            </div>
                        )}
                    </div>

                    {/* Type Grid */}
                    <div className="space-y-2">
                        <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                            Tipo de atendimento
                        </label>
                        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                            {APPOINTMENT_TYPES.map(t => {
                                const isSelected = type === t.type;
                                return (
                                    <button
                                        key={t.type}
                                        type="button"
                                        onClick={() => setType(t.type)}
                                        className={`flex flex-col p-3 rounded-lg border text-left transition-colors ${
                                            isSelected
                                                ? 'bg-navy text-white border-navy'
                                                : 'bg-white border-slate-200 text-slate-600 hover:border-slate-300 hover:text-navy'
                                        }`}
                                    >
                                        <span
                                            className={`material-symbols-outlined text-[18px] mb-1.5 ${
                                                isSelected ? 'text-primary' : 'text-slate-400'
                                            }`}
                                        >
                                            {t.icon}
                                        </span>
                                        <span className="text-[12.5px] font-semibold leading-tight">{t.label}</span>
                                        <span className={`text-[10.5px] mt-0.5 ${isSelected ? 'text-slate-300' : 'text-slate-400'}`}>
                                            {t.desc}
                                        </span>
                                    </button>
                                );
                            })}
                        </div>
                    </div>

                    {/* Date & Time */}
                    <div className="grid grid-cols-2 gap-3.5">
                        <div>
                            <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">
                                Data *
                            </label>
                            <input
                                type="date"
                                value={date}
                                onChange={e => setDate(e.target.value)}
                                className="w-full h-9 px-3 rounded-lg border border-slate-200 bg-slate-50/70 focus:bg-white focus:border-slate-400 text-[13px] text-navy outline-none tabular-nums"
                            />
                        </div>
                        <div>
                            <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">
                                Horário *
                            </label>
                            <input
                                type="time"
                                value={time}
                                onChange={e => setTime(e.target.value)}
                                className="w-full h-9 px-3 rounded-lg border border-slate-200 bg-slate-50/70 focus:bg-white focus:border-slate-400 text-[13px] text-navy outline-none tabular-nums"
                            />
                        </div>
                    </div>

                    {/* Notes */}
                    <div>
                        <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">
                            Observações
                        </label>
                        <textarea
                            value={notes}
                            onChange={e => setNotes(e.target.value)}
                            className="w-full p-3 rounded-lg border border-slate-200 bg-slate-50/70 focus:bg-white focus:border-slate-400 text-[13px] text-navy min-h-[80px] outline-none resize-none placeholder:text-slate-400"
                            placeholder="Alguma observação especial para este agendamento?"
                        />
                    </div>
                </div>

                {/* Footer */}
                <div className="px-6 py-3.5 border-t border-slate-100 bg-slate-50/60 flex justify-end gap-2 shrink-0">
                    <button
                        type="button"
                        onClick={onClose}
                        className="h-9 px-4 rounded-lg border border-slate-200 bg-white text-[12.5px] font-medium text-slate-600 hover:bg-slate-50 transition-colors"
                    >
                        Cancelar
                    </button>
                    <button
                        type="button"
                        onClick={handleSave}
                        disabled={isDisabled}
                        className="h-9 px-4 bg-navy text-white text-[12.5px] font-semibold rounded-lg hover:bg-slate-800 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
                    >
                        Confirmar agendamento
                    </button>
                </div>
            </div>
        </div>
    );
}
