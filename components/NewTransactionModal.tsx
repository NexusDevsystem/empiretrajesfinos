import React, { useState } from 'react';
import { Transaction } from '../types';
import { useApp } from '../contexts/AppContext';
import { useToast } from '../contexts/ToastContext';
import { getTodayLocalKey, formatDateKey, parseCalendarDate, formatContractCode } from '../utils/dateUtils';

interface NewTransactionModalProps {
    isOpen: boolean;
    onClose: () => void;
    forcedType?: 'income' | 'expense';
}

export default function NewTransactionModal({ isOpen, onClose, forcedType }: NewTransactionModalProps) {
    const { addTransaction, contracts } = useApp();
    const { showToast } = useToast();

    const [type, setType] = useState<'income' | 'expense'>(forcedType || 'expense');
    const [amount, setAmount] = useState('');
    const [description, setDescription] = useState('');
    const [category, setCategory] = useState('');
    const [date, setDate] = useState(getTodayLocalKey());
    const [status, setStatus] = useState<'pago' | 'pendente'>('pago');
    const [dueDate, setDueDate] = useState('');
    const [contractId, setContractId] = useState('');
    const [repeatMonths, setRepeatMonths] = useState(1);
    const [isSaving, setIsSaving] = useState(false);

    const categories = type === 'expense'
        ? ['Energia', 'Água', 'Internet', 'Aluguel', 'Lavanderia', 'Manutenção', 'Compra de Material', 'Marketing', 'Pro labore', 'Salários', 'Impostos', 'Costureira / Ajustes', 'Outros']
        : ['Venda Avulsa', 'Ajuste de Caixa', 'Outros'];

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();

        const parsedAmount = parseFloat(amount);
        if (!amount || isNaN(parsedAmount) || parsedAmount <= 0 || !description.trim() || !category) {
            showToast('error', 'Preencha todos os campos obrigatórios corretamente.');
            return;
        }

        const effectiveDate = status === 'pendente' ? (dueDate || date || getTodayLocalKey()) : (date || getTodayLocalKey());
        const totalInstallments = type === 'expense' && repeatMonths > 1 ? Math.min(12, repeatMonths) : 1;
        const baseParsed = parseCalendarDate(effectiveDate) || new Date();

        setIsSaving(true);
        try {
            for (let i = 0; i < totalInstallments; i++) {
                const installmentDate = new Date(
                    baseParsed.getFullYear(),
                    baseParsed.getMonth() + i,
                    baseParsed.getDate()
                );
                const installmentKey = formatDateKey(installmentDate);
                const installmentStatus =
                    type === 'income' ? 'pago' : i === 0 ? status : 'pendente';

                const newTransaction: Transaction = {
                    id: crypto.randomUUID(),
                    type,
                    amount: parsedAmount,
                    description:
                        totalInstallments > 1
                            ? `${description.trim()} (${i + 1}/${totalInstallments})`
                            : description.trim(),
                    category,
                    date: installmentKey,
                    status: installmentStatus,
                    dueDate:
                        type === 'expense' && installmentStatus === 'pendente'
                            ? installmentKey
                            : undefined,
                    ...(contractId ? { contractId } : {})
                };
                await addTransaction(newTransaction);
            }

            showToast(
                'success',
                totalInstallments > 1
                    ? `${totalInstallments} parcelas lançadas automaticamente!`
                    : `${type === 'expense' ? (status === 'pendente' ? 'Conta a pagar' : 'Despesa') : 'Receita'} registrada com sucesso!`
            );

            setAmount('');
            setDescription('');
            setCategory('');
            setDueDate('');
            setContractId('');
            setRepeatMonths(1);
            setStatus('pago');
            onClose();
        } catch (error) {
            showToast('error', 'Erro ao registrar lançamento. Tente novamente.');
        } finally {
            setIsSaving(false);
        }
    };

    if (!isOpen) return null;

    return (
        <div
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/40 backdrop-blur-[2px] animate-in fade-in duration-200"
            onClick={onClose}
        >
            <div
                className="bg-white rounded-xl border border-slate-200 shadow-2xl w-full max-w-md overflow-hidden animate-in zoom-in-95 duration-200"
                onClick={e => e.stopPropagation()}
            >
                <div className="px-6 py-4 border-b border-slate-100 flex justify-between items-center">
                    <h2 className="text-base font-bold text-navy">
                        {forcedType === 'expense' ? 'Registrar conta' : 'Novo lançamento'}
                    </h2>
                    <button
                        onClick={onClose}
                        className="size-8 rounded-lg hover:bg-slate-100 flex items-center justify-center text-slate-400 hover:text-navy transition-colors"
                    >
                        <span className="material-symbols-outlined text-[18px]">close</span>
                    </button>
                </div>

                <form onSubmit={handleSubmit}>
                    <div className="p-6 space-y-4">
                        {!forcedType && (
                            <div className="grid grid-cols-2 bg-slate-100 p-0.5 rounded-lg border border-slate-200/60">
                                <button
                                    type="button"
                                    onClick={() => { setType('income'); setStatus('pago'); }}
                                    className={`h-8 rounded-md text-[12px] font-medium transition-all flex items-center justify-center gap-1.5 ${
                                        type === 'income'
                                            ? 'bg-white text-emerald-700 shadow-sm font-semibold'
                                            : 'text-slate-500 hover:text-navy'
                                    }`}
                                >
                                    <span className="material-symbols-outlined text-[15px]">arrow_downward</span>
                                    Entrada
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setType('expense')}
                                    className={`h-8 rounded-md text-[12px] font-medium transition-all flex items-center justify-center gap-1.5 ${
                                        type === 'expense'
                                            ? 'bg-white text-red-600 shadow-sm font-semibold'
                                            : 'text-slate-500 hover:text-navy'
                                    }`}
                                >
                                    <span className="material-symbols-outlined text-[15px]">arrow_upward</span>
                                    Saída
                                </button>
                            </div>
                        )}

                        {type === 'expense' && (
                            <div className="grid grid-cols-2 bg-slate-100 p-0.5 rounded-lg border border-slate-200/60">
                                <button
                                    type="button"
                                    onClick={() => setStatus('pago')}
                                    className={`h-8 rounded-md text-[12px] font-medium transition-all ${
                                        status === 'pago'
                                            ? 'bg-white text-navy shadow-sm font-semibold'
                                            : 'text-slate-500 hover:text-navy'
                                    }`}
                                >
                                    Pago agora
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setStatus('pendente')}
                                    className={`h-8 rounded-md text-[12px] font-medium transition-all ${
                                        status === 'pendente'
                                            ? 'bg-white text-amber-700 shadow-sm font-semibold'
                                            : 'text-slate-500 hover:text-navy'
                                    }`}
                                >
                                    Em aberto
                                </button>
                            </div>
                        )}

                        <div className="grid grid-cols-2 gap-3.5">
                            <div className="col-span-2">
                                <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">
                                    Valor (R$) *
                                </label>
                                <div className="relative">
                                    <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 font-semibold text-sm">
                                        R$
                                    </span>
                                    <input
                                        type="number"
                                        step="0.01"
                                        value={amount}
                                        onChange={e => setAmount(e.target.value)}
                                        className="w-full h-11 pl-10 pr-3 bg-slate-50/70 border border-slate-200 rounded-lg focus:bg-white focus:border-slate-400 outline-none text-lg font-bold text-navy tabular-nums"
                                        placeholder="0,00"
                                        required
                                    />
                                </div>
                            </div>

                            <div className="col-span-2">
                                <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">
                                    Descrição *
                                </label>
                                <input
                                    type="text"
                                    value={description}
                                    onChange={e => setDescription(e.target.value)}
                                    className="w-full h-9 px-3 bg-slate-50/70 border border-slate-200 rounded-lg focus:bg-white focus:border-slate-400 outline-none text-[13px] text-navy"
                                    placeholder="Ex: Energia elétrica, lavanderia..."
                                    required
                                />
                            </div>

                            <div>
                                <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">
                                    Categoria *
                                </label>
                                <select
                                    value={category}
                                    onChange={e => setCategory(e.target.value)}
                                    className="w-full h-9 px-2.5 bg-slate-50/70 border border-slate-200 rounded-lg focus:bg-white focus:border-slate-400 outline-none text-[12.5px] font-medium text-navy"
                                    required
                                >
                                    <option value="">Selecionar...</option>
                                    {categories.map(c => (
                                        <option key={c} value={c}>{c}</option>
                                    ))}
                                </select>
                            </div>

                            <div>
                                <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">
                                    {status === 'pago' ? 'Data do pagamento' : 'Vencimento'} *
                                </label>
                                <input
                                    type="date"
                                    value={status === 'pago' ? date : dueDate}
                                    onChange={e => status === 'pago' ? setDate(e.target.value) : setDueDate(e.target.value)}
                                    className="w-full h-9 px-3 border border-slate-200 bg-slate-50/70 rounded-lg focus:bg-white focus:border-slate-400 outline-none text-[13px] text-navy tabular-nums"
                                    required
                                />
                            </div>

                            {type === 'expense' && (
                                <div>
                                    <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">
                                        Repetição mensal
                                    </label>
                                    <select
                                        value={repeatMonths}
                                        onChange={e => setRepeatMonths(Number(e.target.value) || 1)}
                                        className="w-full h-9 px-2.5 bg-slate-50/70 border border-slate-200 rounded-lg focus:bg-white focus:border-slate-400 outline-none text-[12.5px] font-medium text-navy"
                                    >
                                        <option value={1}>Lançamento único</option>
                                        <option value={2}>2 meses</option>
                                        <option value={3}>3 meses</option>
                                        <option value={6}>6 meses</option>
                                        <option value={12}>12 meses</option>
                                    </select>
                                </div>
                            )}

                            <div className={type === 'expense' ? '' : 'col-span-2'}>
                                <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">
                                    Vincular contrato (opcional)
                                </label>
                                <select
                                    value={contractId}
                                    onChange={e => setContractId(e.target.value)}
                                    className="w-full h-9 px-2.5 bg-slate-50/70 border border-slate-200 rounded-lg focus:bg-white focus:border-slate-400 outline-none text-[12.5px] font-medium text-navy"
                                >
                                    <option value="">Nenhum</option>
                                    {contracts
                                        .filter(c => c.status !== 'Cancelado')
                                        .slice(0, 40)
                                        .map(c => (
                                            <option key={c.id} value={formatContractCode(c)}>
                                                #{formatContractCode(c)} · {c.clientName || 'Cliente'}
                                            </option>
                                        ))}
                                </select>
                            </div>
                        </div>
                    </div>

                    <div className="px-6 py-3.5 border-t border-slate-100 bg-slate-50/60 flex justify-end gap-2">
                        <button
                            type="button"
                            onClick={onClose}
                            className="h-9 px-4 rounded-lg border border-slate-200 bg-white text-[12.5px] font-medium text-slate-600 hover:bg-slate-50 transition-colors"
                        >
                            Cancelar
                        </button>
                        <button
                            type="submit"
                            disabled={isSaving}
                            className="h-9 px-4 rounded-lg bg-navy text-white text-[12.5px] font-semibold hover:bg-slate-800 disabled:opacity-50 transition-colors inline-flex items-center gap-1.5"
                        >
                            <span className="material-symbols-outlined text-[16px]">check</span>
                            {isSaving ? 'Salvando...' : (status === 'pendente' ? 'Agendar conta' : 'Confirmar lançamento')}
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
}
