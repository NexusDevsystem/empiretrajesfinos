import React, { useMemo, useState } from 'react';
import { useApp } from '../contexts/AppContext';
import { usePrivacy } from '../contexts/PrivacyContext';
import { Transaction } from '../types';
import NewTransactionModal from './NewTransactionModal';
import { useToast } from '../contexts/ToastContext';
import { formatDateBR, formatDateKey, parseCalendarDate, getTodayLocalKey } from '../utils/dateUtils';

export default function Payables() {
    const { transactions, deleteTransaction, updateTransaction } = useApp();
    const { showToast } = useToast();
    const { maskBRL } = usePrivacy();
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [filterStatus, setFilterStatus] = useState<'todos' | 'pendente' | 'pago'>('pendente');
    const [selectedIds, setSelectedIds] = useState<string[]>([]);
    const todayKey = getTodayLocalKey();

    const payables = useMemo(() => {
        return transactions
            .filter(t => t.type === 'expense')
            .filter(t => filterStatus === 'todos' || (t.status || 'pago') === filterStatus)
            .sort((a, b) => {
                const da = parseCalendarDate(a.dueDate || a.date)?.getTime() || 0;
                const db = parseCalendarDate(b.dueDate || b.date)?.getTime() || 0;
                return da - db;
            });
    }, [transactions, filterStatus]);

    const stats = useMemo(() => {
        const pendente = transactions
            .filter(t => t.type === 'expense' && t.status === 'pendente')
            .reduce((acc, t) => acc + t.amount, 0);

        const pago = transactions
            .filter(t => t.type === 'expense' && (t.status === 'pago' || !t.status))
            .reduce((acc, t) => acc + t.amount, 0);

        return { pendente, pago };
    }, [transactions]);

    const handleMarkAsPaid = async (transaction: Transaction) => {
        try {
            await updateTransaction(transaction.id, {
                status: 'pago',
                date: getTodayLocalKey()
            });
            showToast('success', 'Conta marcada como paga!');
        } catch (error) {
            showToast('error', 'Erro ao atualizar status.');
        }
    };

    const handleBulkMarkPaid = async () => {
        if (selectedIds.length === 0) return;
        const targets = payables.filter(p => selectedIds.includes(p.id) && p.status === 'pendente');
        if (targets.length === 0) {
            setSelectedIds([]);
            return;
        }
        try {
            await Promise.all(
                targets.map(t =>
                    updateTransaction(t.id, {
                        status: 'pago',
                        date: todayKey
                    })
                )
            );
            showToast('success', `${targets.length} conta(s) marcada(s) como paga(s)!`);
            setSelectedIds([]);
        } catch {
            showToast('error', 'Erro ao quitar contas em lote.');
        }
    };

    const handleDelete = async (id: string) => {
        if (!confirm('Excluir este lançamento?')) return;
        try {
            await deleteTransaction(id);
            showToast('info', 'Lançamento removido.');
        } catch {
            showToast('error', 'Erro ao remover lançamento.');
        }
    };

    const formatBRL = (val: number) => maskBRL(val);

    return (
        <div className="w-full flex flex-col gap-4 pb-10 animate-in fade-in duration-500">
            {/* Header */}
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
                <div>
                    <h1 className="text-xl font-bold tracking-tight text-navy">Contas a pagar</h1>
                    <p className="text-[13px] text-slate-500 mt-0.5">
                        Compromissos financeiros, vencimentos e despesas
                    </p>
                </div>
                <button
                    onClick={() => setIsModalOpen(true)}
                    className="w-full sm:w-auto h-9 px-3.5 rounded-lg bg-navy text-white text-[12.5px] font-semibold hover:bg-slate-800 transition-colors inline-flex items-center justify-center gap-1.5"
                >
                    <span className="material-symbols-outlined text-[17px]">add</span>
                    Registrar conta
                </button>
            </div>

            {/* Stats Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="bg-white p-4 rounded-xl border border-slate-200/80 flex items-center justify-between">
                    <div>
                        <p className="text-[12px] font-medium text-slate-500">Total pendente</p>
                        <h2 className="text-xl font-bold text-navy tabular-nums mt-1">{formatBRL(stats.pendente)}</h2>
                    </div>
                    <span className="material-symbols-outlined text-[22px] text-amber-500">pending_actions</span>
                </div>
                <div className="bg-white p-4 rounded-xl border border-slate-200/80 flex items-center justify-between">
                    <div>
                        <p className="text-[12px] font-medium text-slate-500">Total pago</p>
                        <h2 className="text-xl font-bold text-navy tabular-nums mt-1">{formatBRL(stats.pago)}</h2>
                    </div>
                    <span className="material-symbols-outlined text-[22px] text-emerald-600">task_alt</span>
                </div>
            </div>

            {/* Table Card */}
            <div className="bg-white rounded-xl border border-slate-200/80 overflow-hidden">
                <div className="px-4 py-3 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2">
                    <div className="inline-flex items-center bg-slate-100/80 p-0.5 rounded-lg border border-slate-200/60">
                        {(['todos', 'pendente', 'pago'] as const).map(s => (
                            <button
                                key={s}
                                onClick={() => {
                                    setFilterStatus(s);
                                    setSelectedIds([]);
                                }}
                                className={`px-3 py-1 rounded-md text-[12px] font-medium transition-all ${
                                    filterStatus === s
                                        ? 'bg-white text-navy shadow-sm font-semibold'
                                        : 'text-slate-500 hover:text-navy'
                                }`}
                            >
                                {s === 'todos' ? 'Todos' : s === 'pendente' ? 'Pendentes' : 'Pagos'}
                            </button>
                        ))}
                    </div>
                    <div className="flex items-center gap-2">
                        {selectedIds.length > 0 && (
                            <button
                                type="button"
                                onClick={handleBulkMarkPaid}
                                className="h-10 md:h-8 px-3.5 md:px-3 rounded-xl md:rounded-lg bg-emerald-600 text-white text-[12.5px] md:text-[12px] font-semibold hover:bg-emerald-700 active:scale-95 transition-all inline-flex items-center gap-1.5"
                            >
                                <span className="material-symbols-outlined text-[16px]">done_all</span>
                                Pagar selecionadas ({selectedIds.length})
                            </button>
                        )}
                        <span className="text-[11.5px] text-slate-400 tabular-nums">
                            {payables.length} {payables.length === 1 ? 'registro' : 'registros'}
                        </span>
                    </div>
                </div>

                {/* Mobile Cards */}
                <div className="md:hidden divide-y divide-slate-100">
                    {payables.length === 0 ? (
                        <div className="px-6 py-12 text-center text-slate-400 text-[13px]">
                            Nenhuma conta encontrada.
                        </div>
                    ) : (
                        payables.map(t => {
                            const isPending = t.status === 'pendente';
                            const dueKey = formatDateKey(t.dueDate || t.date);
                            const isOverdue = isPending && Boolean(dueKey) && dueKey < todayKey;
                            const isSelected = selectedIds.includes(t.id);

                            return (
                                <div
                                    key={t.id}
                                    className={`p-4 space-y-3 ${isOverdue ? 'bg-red-50/40' : ''}`}
                                >
                                    <div className="flex items-start justify-between gap-3">
                                        <div className="flex items-start gap-3 min-w-0">
                                            {isPending && (
                                                <input
                                                    type="checkbox"
                                                    checked={isSelected}
                                                    onChange={() =>
                                                        setSelectedIds(prev =>
                                                            prev.includes(t.id)
                                                                ? prev.filter(id => id !== t.id)
                                                                : [...prev, t.id]
                                                        )
                                                    }
                                                    className="size-5 mt-0.5 rounded border-slate-300 text-navy focus:ring-navy cursor-pointer shrink-0"
                                                />
                                            )}
                                            <div className="min-w-0">
                                                <p className="text-[13.5px] font-semibold text-navy leading-snug">
                                                    {t.description}
                                                </p>
                                                <div className="flex flex-wrap items-center gap-2 mt-1">
                                                    <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-600 text-[11px] font-medium">
                                                        {t.category}
                                                    </span>
                                                    {t.dueDate && (
                                                        <span
                                                            className={`text-[11px] font-medium tabular-nums ${
                                                                isOverdue ? 'text-red-600 font-semibold' : 'text-amber-600'
                                                            }`}
                                                        >
                                                            {isOverdue ? 'Venceu: ' : 'Vence: '}
                                                            {formatDateBR(t.dueDate)}
                                                        </span>
                                                    )}
                                                </div>
                                            </div>
                                        </div>
                                        <span
                                            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-medium shrink-0 ${
                                                isOverdue
                                                    ? 'bg-red-100 text-red-700'
                                                    : isPending
                                                    ? 'bg-amber-50 text-amber-700'
                                                    : 'bg-emerald-50 text-emerald-700'
                                            }`}
                                        >
                                            <span
                                                className={`size-1.5 rounded-full ${
                                                    isOverdue
                                                        ? 'bg-red-600'
                                                        : isPending
                                                        ? 'bg-amber-500'
                                                        : 'bg-emerald-500'
                                                }`}
                                            />
                                            {isOverdue ? 'Atrasada' : isPending ? 'Pendente' : 'Pago'}
                                        </span>
                                    </div>

                                    <div className="flex items-center justify-between pt-2.5 border-t border-slate-100">
                                        <div>
                                            <p className="text-[11px] text-slate-400 tabular-nums">
                                                Lançado em {formatDateBR(t.date)}
                                            </p>
                                            <p className="text-[15px] font-bold text-navy tabular-nums">
                                                {formatBRL(t.amount)}
                                            </p>
                                        </div>

                                        <div className="flex items-center gap-2">
                                            {isPending && (
                                                <button
                                                    onClick={() => handleMarkAsPaid(t)}
                                                    className="h-10 px-3.5 rounded-xl bg-emerald-600 text-white text-[12.5px] font-semibold hover:bg-emerald-700 active:scale-95 inline-flex items-center gap-1.5 transition-all"
                                                >
                                                    <span className="material-symbols-outlined text-[17px]">check</span>
                                                    Pagar
                                                </button>
                                            )}
                                            <button
                                                onClick={() => handleDelete(t.id)}
                                                className="size-10 rounded-xl border border-slate-200 text-red-500 hover:bg-red-50 active:scale-95 inline-flex items-center justify-center transition-all"
                                                title="Excluir"
                                            >
                                                <span className="material-symbols-outlined text-[19px]">delete</span>
                                            </button>
                                        </div>
                                    </div>
                                </div>
                            );
                        })
                    )}
                </div>

                {/* Desktop Table */}
                <div className="hidden md:block overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                        <thead>
                            <tr className="border-b border-slate-200/80 bg-slate-50/70">
                                <th className="px-4 py-2.5 w-10">
                                    <input
                                        type="checkbox"
                                        checked={
                                            payables.some(p => p.status === 'pendente') &&
                                            payables
                                                .filter(p => p.status === 'pendente')
                                                .every(p => selectedIds.includes(p.id))
                                        }
                                        onChange={e => {
                                            if (e.target.checked) {
                                                setSelectedIds(
                                                    payables.filter(p => p.status === 'pendente').map(p => p.id)
                                                );
                                            } else {
                                                setSelectedIds([]);
                                            }
                                        }}
                                        className="size-4 rounded border-slate-300 text-navy focus:ring-navy cursor-pointer"
                                    />
                                </th>
                                <th className="px-4 py-2.5 text-[11px] font-semibold text-slate-400 uppercase tracking-wider">Data / Vencimento</th>
                                <th className="px-4 py-2.5 text-[11px] font-semibold text-slate-400 uppercase tracking-wider">Descrição</th>
                                <th className="px-4 py-2.5 text-[11px] font-semibold text-slate-400 uppercase tracking-wider">Categoria</th>
                                <th className="px-4 py-2.5 text-[11px] font-semibold text-slate-400 uppercase tracking-wider text-right">Valor</th>
                                <th className="px-4 py-2.5 text-[11px] font-semibold text-slate-400 uppercase tracking-wider">Status</th>
                                <th className="px-4 py-2.5 text-[11px] font-semibold text-slate-400 uppercase tracking-wider text-right">Ações</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                            {payables.length === 0 ? (
                                <tr>
                                    <td colSpan={7} className="px-6 py-12 text-center text-slate-400 text-[13px]">
                                        Nenhuma conta encontrada.
                                    </td>
                                </tr>
                            ) : (
                                payables.map(t => {
                                    const isPending = t.status === 'pendente';
                                    const dueKey = formatDateKey(t.dueDate || t.date);
                                    const isOverdue = isPending && Boolean(dueKey) && dueKey < todayKey;
                                    const isSelected = selectedIds.includes(t.id);

                                    return (
                                        <tr
                                            key={t.id}
                                            className={`transition-colors ${
                                                isOverdue ? 'bg-red-50/40 hover:bg-red-50/70' : 'hover:bg-slate-50/70'
                                            }`}
                                        >
                                            <td className="px-4 py-3">
                                                {isPending ? (
                                                    <input
                                                        type="checkbox"
                                                        checked={isSelected}
                                                        onChange={() =>
                                                            setSelectedIds(prev =>
                                                                prev.includes(t.id)
                                                                    ? prev.filter(id => id !== t.id)
                                                                    : [...prev, t.id]
                                                            )
                                                        }
                                                        className="size-4 rounded border-slate-300 text-navy focus:ring-navy cursor-pointer"
                                                    />
                                                ) : null}
                                            </td>
                                            <td className="px-4 py-3">
                                                <div className="flex flex-col">
                                                    <span className="text-[12.5px] font-semibold text-navy tabular-nums">
                                                        {formatDateBR(t.date)}
                                                    </span>
                                                    {t.dueDate && (
                                                        <span
                                                            className={`text-[11px] font-medium tabular-nums ${
                                                                isOverdue ? 'text-red-600 font-semibold' : 'text-amber-600'
                                                            }`}
                                                        >
                                                            {isOverdue ? 'Venceu: ' : 'Vence: '}
                                                            {formatDateBR(t.dueDate)}
                                                        </span>
                                                    )}
                                                </div>
                                            </td>
                                            <td className="px-4 py-3 text-[13px] font-medium text-slate-700">{t.description}</td>
                                            <td className="px-4 py-3">
                                                <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-600 text-[11px] font-medium">
                                                    {t.category}
                                                </span>
                                            </td>
                                            <td className="px-4 py-3 text-[13px] font-semibold text-navy text-right tabular-nums">
                                                {formatBRL(t.amount)}
                                            </td>
                                            <td className="px-4 py-3">
                                                <span
                                                    className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[11px] font-medium ${
                                                        isOverdue
                                                            ? 'bg-red-100 text-red-700'
                                                            : isPending
                                                            ? 'bg-amber-50 text-amber-700'
                                                            : 'bg-emerald-50 text-emerald-700'
                                                    }`}
                                                >
                                                    <span
                                                        className={`size-1.5 rounded-full ${
                                                            isOverdue
                                                                ? 'bg-red-600'
                                                                : isPending
                                                                ? 'bg-amber-500'
                                                                : 'bg-emerald-500'
                                                        }`}
                                                    />
                                                    {isOverdue ? 'Atrasada' : isPending ? 'Pendente' : 'Pago'}
                                                </span>
                                            </td>
                                            <td className="px-4 py-3 text-right">
                                                <div className="inline-flex justify-end gap-1">
                                                    {isPending && (
                                                        <button
                                                            onClick={() => handleMarkAsPaid(t)}
                                                            className="size-7 rounded-md text-emerald-600 hover:bg-emerald-50 inline-flex items-center justify-center transition-colors"
                                                            title="Marcar como Pago"
                                                        >
                                                            <span className="material-symbols-outlined text-[17px]">check</span>
                                                        </button>
                                                    )}
                                                    <button
                                                        onClick={() => handleDelete(t.id)}
                                                        className="size-7 rounded-md text-slate-400 hover:text-red-600 hover:bg-red-50 inline-flex items-center justify-center transition-colors"
                                                        title="Excluir"
                                                    >
                                                        <span className="material-symbols-outlined text-[17px]">delete</span>
                                                    </button>
                                                </div>
                                            </td>
                                        </tr>
                                    );
                                })
                            )}
                        </tbody>
                    </table>
                </div>
            </div>

            <NewTransactionModal
                isOpen={isModalOpen}
                onClose={() => setIsModalOpen(false)}
                forcedType="expense"
            />
        </div>
    );
}
