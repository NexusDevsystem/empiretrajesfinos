import React, { useState } from 'react';
import { useApp } from '../contexts/AppContext';
import { useToast } from '../contexts/ToastContext';
import { Contract } from '../types';

interface ContractInfoEditorProps {
    contract: Contract;
    isOpen: boolean;
    onClose: () => void;
}

export default function ContractInfoEditor({ contract, isOpen, onClose }: ContractInfoEditorProps) {
    const { updateContract } = useApp();
    const { showToast } = useToast();

    const [startDate, setStartDate] = useState(contract.startDate?.split('T')[0] || '');
    const [endDate, setEndDate] = useState(contract.endDate?.split('T')[0] || '');
    const [eventDate, setEventDate] = useState(contract.eventDate?.split('T')[0] || '');
    const [eventType, setEventType] = useState(contract.eventType || '');
    const [eventLocation, setEventLocation] = useState(contract.eventLocation || '');

    const [totalValue, setTotalValue] = useState(contract.totalValue || 0);
    const [paidAmount, setPaidAmount] = useState(contract.paidAmount || 0);
    const [paymentMethod, setPaymentMethod] = useState(contract.paymentMethod || 'Pix');

    const [observations, setObservations] = useState(contract.observations || '');
    const [isSaving, setIsSaving] = useState(false);

    const baseEventTypes = ['Casamento', 'Formatura', '15 Anos', 'Debutante', 'Noivado', 'Corporativo', 'Outro'];
    const eventTypes = contract.eventType && !baseEventTypes.includes(contract.eventType)
        ? [...baseEventTypes, contract.eventType]
        : baseEventTypes;

    const handleSave = async () => {
        setIsSaving(true);
        try {
            const updatedData: Partial<Contract> = {
                startDate,
                endDate,
                eventDate,
                eventType,
                eventLocation,
                totalValue,
                paidAmount,
                paymentMethod,
                observations,
                balance: totalValue - paidAmount
            };

            await updateContract(contract.id, updatedData);
            showToast('success', 'Contrato atualizado com sucesso!');
            onClose();
        } catch (error) {
            console.error('[ContractInfoEditor] Save error:', error);
            showToast('error', 'Erro ao salvar alterações.');
        } finally {
            setIsSaving(false);
        }
    };

    if (!isOpen) return null;

    const balance = totalValue - paidAmount;

    return (
        <div className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/40 backdrop-blur-[2px] p-4 animate-in fade-in duration-200">
            <div className="bg-white w-full max-w-2xl max-h-[90vh] rounded-xl border border-slate-200 shadow-2xl flex flex-col overflow-hidden animate-in zoom-in-95 duration-200">
                {/* Header */}
                <div className="px-6 py-4 border-b border-slate-100 flex justify-between items-center bg-white shrink-0">
                    <div>
                        <h2 className="text-base font-bold text-navy tracking-tight">Editar Dados do Contrato</h2>
                        <p className="text-[12px] text-slate-400 tabular-nums mt-0.5">
                            Contrato #{contract.customId || (contract.number ? `CN-${contract.number}` : contract.id.slice(-6))}
                        </p>
                    </div>
                    <button
                        type="button"
                        onClick={onClose}
                        className="size-8 rounded-lg hover:bg-slate-100 flex items-center justify-center text-slate-400 hover:text-navy transition-colors"
                    >
                        <span className="material-symbols-outlined text-[18px]">close</span>
                    </button>
                </div>

                {/* Form Body */}
                <div className="flex-1 overflow-y-auto p-6 space-y-6">
                    {/* Dates Section */}
                    <div className="space-y-3">
                        <h3 className="text-[11px] font-semibold text-slate-400 uppercase tracking-[0.08em] flex items-center gap-1.5">
                            <span className="material-symbols-outlined text-[15px]">calendar_month</span>
                            Datas e Prazos
                        </h3>
                        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                            <div>
                                <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">
                                    Retirada
                                </label>
                                <input
                                    type="date"
                                    value={startDate}
                                    onChange={e => setStartDate(e.target.value)}
                                    className="w-full h-9 px-3 rounded-lg bg-slate-50/70 border border-slate-200 focus:bg-white focus:border-slate-400 outline-none transition-colors text-[13px] font-medium text-navy tabular-nums"
                                />
                            </div>
                            <div>
                                <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">
                                    Devolução
                                </label>
                                <input
                                    type="date"
                                    value={endDate}
                                    onChange={e => setEndDate(e.target.value)}
                                    className="w-full h-9 px-3 rounded-lg bg-slate-50/70 border border-slate-200 focus:bg-white focus:border-slate-400 outline-none transition-colors text-[13px] font-medium text-navy tabular-nums"
                                />
                            </div>
                            <div>
                                <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">
                                    Data do Evento
                                </label>
                                <input
                                    type="date"
                                    value={eventDate}
                                    onChange={e => setEventDate(e.target.value)}
                                    className="w-full h-9 px-3 rounded-lg bg-slate-50/70 border border-slate-200 focus:bg-white focus:border-slate-400 outline-none transition-colors text-[13px] font-medium text-navy tabular-nums"
                                />
                            </div>
                        </div>
                    </div>

                    {/* Event Info */}
                    <div className="space-y-3 pt-4 border-t border-slate-100">
                        <h3 className="text-[11px] font-semibold text-slate-400 uppercase tracking-[0.08em] flex items-center gap-1.5">
                            <span className="material-symbols-outlined text-[15px]">celebration</span>
                            Informações do Evento
                        </h3>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                            <div>
                                <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">
                                    Ocasião
                                </label>
                                <select
                                    value={eventType}
                                    onChange={e => setEventType(e.target.value)}
                                    className="w-full h-9 px-3 rounded-lg bg-slate-50/70 border border-slate-200 focus:bg-white focus:border-slate-400 outline-none transition-colors text-[13px] font-medium text-navy"
                                >
                                    {eventTypes.map(t => (
                                        <option key={t} value={t}>{t}</option>
                                    ))}
                                </select>
                            </div>
                            <div>
                                <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">
                                    Local do Evento
                                </label>
                                <input
                                    type="text"
                                    value={eventLocation}
                                    onChange={e => setEventLocation(e.target.value)}
                                    placeholder="Ex: Maison Buffet"
                                    className="w-full h-9 px-3 rounded-lg bg-slate-50/70 border border-slate-200 focus:bg-white focus:border-slate-400 outline-none transition-colors text-[13px] text-navy"
                                />
                            </div>
                        </div>
                    </div>

                    {/* Financial Section */}
                    <div className="space-y-3 pt-4 border-t border-slate-100">
                        <h3 className="text-[11px] font-semibold text-slate-400 uppercase tracking-[0.08em] flex items-center gap-1.5">
                            <span className="material-symbols-outlined text-[15px]">payments</span>
                            Financeiro
                        </h3>
                        <div className="p-4 bg-slate-50/70 rounded-xl border border-slate-200/80 space-y-4">
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                                <div>
                                    <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">
                                        Valor Total
                                    </label>
                                    <div className="relative">
                                        <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 font-medium text-xs">R$</span>
                                        <input
                                            type="number"
                                            value={totalValue}
                                            onChange={e => setTotalValue(parseFloat(e.target.value) || 0)}
                                            className="w-full h-9 pl-9 pr-3 rounded-lg bg-white border border-slate-200 focus:border-slate-400 outline-none transition-colors font-semibold text-navy text-sm tabular-nums"
                                        />
                                    </div>
                                </div>
                                <div>
                                    <div className="flex items-center justify-between mb-1">
                                        <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                                            Valor Pago (Entrada)
                                        </label>
                                        {paidAmount < totalValue && (
                                            <button
                                                type="button"
                                                onClick={() => setPaidAmount(totalValue)}
                                                className="text-[10.5px] font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded hover:bg-emerald-100 transition-colors"
                                            >
                                                Quitar 100%
                                            </button>
                                        )}
                                    </div>
                                    <div className="relative">
                                        <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 font-medium text-xs">R$</span>
                                        <input
                                            type="number"
                                            value={paidAmount}
                                            onChange={e => setPaidAmount(parseFloat(e.target.value) || 0)}
                                            className="w-full h-9 pl-9 pr-3 rounded-lg bg-white border border-slate-200 focus:border-slate-400 outline-none transition-colors font-semibold text-navy text-sm tabular-nums"
                                        />
                                    </div>
                                </div>
                            </div>

                            <div>
                                <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1.5">
                                    Forma de Pagamento
                                </label>
                                <div className="grid grid-cols-3 sm:grid-cols-5 gap-2">
                                    {['Pix', 'Dinheiro', 'Crédito', 'Débito', 'Link'].map(method => (
                                        <button
                                            key={method}
                                            type="button"
                                            onClick={() => setPaymentMethod(method)}
                                            className={`h-8 rounded-lg text-[12px] font-medium border transition-colors ${
                                                paymentMethod === method
                                                    ? 'bg-navy border-navy text-white'
                                                    : 'bg-white border-slate-200 text-slate-600 hover:border-slate-300 hover:bg-slate-50'
                                            }`}
                                        >
                                            {method}
                                        </button>
                                    ))}
                                </div>
                            </div>

                            <div className="pt-3 border-t border-slate-200/80 flex justify-between items-center">
                                <span className="text-xs font-medium text-slate-500">Saldo Devedor</span>
                                <span className={`text-base font-bold tabular-nums ${balance > 0 ? 'text-red-600' : 'text-emerald-600'}`}>
                                    R$ {balance.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                                </span>
                            </div>
                        </div>
                    </div>

                    {/* Observations */}
                    <div className="space-y-2 pt-4 border-t border-slate-100">
                        <label className="block text-[11px] font-semibold text-slate-400 uppercase tracking-[0.08em]">
                            Observações Gerais
                        </label>
                        <textarea
                            value={observations}
                            onChange={e => setObservations(e.target.value)}
                            placeholder="Notas técnicas, ajustes solicitados ou detalhes financeiros extras..."
                            className="w-full min-h-[88px] p-3 rounded-lg bg-slate-50/70 border border-slate-200 focus:bg-white focus:border-slate-400 outline-none transition-colors text-[13px] text-navy resize-none"
                        />
                    </div>
                </div>

                {/* Footer Actions */}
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
                        disabled={isSaving}
                        className="h-9 px-4 rounded-lg bg-navy text-white text-[12.5px] font-semibold hover:bg-slate-800 disabled:opacity-60 transition-colors flex items-center gap-1.5"
                    >
                        {isSaving ? (
                            <>
                                <span className="size-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin"></span>
                                Salvando...
                            </>
                        ) : (
                            <>
                                <span className="material-symbols-outlined text-[16px]">check</span>
                                Salvar Alterações
                            </>
                        )}
                    </button>
                </div>
            </div>
        </div>
    );
}
