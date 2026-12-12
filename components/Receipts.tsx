import React, { useState, useEffect, useMemo } from 'react';
import { Receipt } from '../types';
import { receiptsAPI } from '../services/api';
import { useApp } from '../contexts/AppContext';
import { useToast } from '../contexts/ToastContext';
import { usePrivacy } from '../contexts/PrivacyContext';
import PrintableReceipt from './PrintableReceipt';
import ConfirmationModal from './ConfirmationModal';
import { formatDateBR, getTodayLocalKey, formatDateKey, formatContractCode } from '../utils/dateUtils';

export default function Receipts() {
    const { contracts, clients, navigateTo, setSelectedContractId } = useApp();
    const { showToast } = useToast();
    const { maskBRL } = usePrivacy();
    const [receipts, setReceipts] = useState<Receipt[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [showNewModal, setShowNewModal] = useState(false);
    const [printReceipt, setPrintReceipt] = useState<Receipt | null>(null);
    const [receiptToDelete, setReceiptToDelete] = useState<string | null>(null);
    const [searchTerm, setSearchTerm] = useState('');

    const [newReceipt, setNewReceipt] = useState<Partial<Receipt>>({
        clientName: '',
        clientDoc: '',
        value: 0,
        concept: '',
        paymentMethod: 'Pix',
        date: getTodayLocalKey()
    });

    useEffect(() => {
        loadReceipts();
    }, []);

    const loadReceipts = async () => {
        try {
            const data = await receiptsAPI.getAll();
            setReceipts(data);
        } catch (error) {
            console.error('Error loading receipts:', error);
        } finally {
            setIsLoading(false);
        }
    };

    const handleSave = async (e: React.FormEvent) => {
        e.preventDefault();
        try {
            const saved = await receiptsAPI.create(newReceipt);
            setReceipts(prev => [saved, ...prev]);
            setShowNewModal(false);
            setPrintReceipt(saved);
            setNewReceipt({
                clientName: '',
                clientDoc: '',
                value: 0,
                concept: '',
                paymentMethod: 'Pix',
                date: getTodayLocalKey()
            });
            showToast('success', 'Recibo emitido com sucesso!');
        } catch (error) {
            console.error('Error creating receipt:', error);
            showToast('error', 'Erro ao criar recibo.');
        }
    };

    const handleDelete = async () => {
        if (!receiptToDelete) return;
        try {
            await receiptsAPI.delete(receiptToDelete);
            setReceipts(prev => prev.filter(r => r.id !== receiptToDelete));
            setReceiptToDelete(null);
            showToast('info', 'Recibo removido.');
        } catch (error) {
            console.error('Error deleting receipt:', error);
            showToast('error', 'Erro ao remover recibo.');
        }
    };

    const filteredReceipts = useMemo(() => {
        const q = searchTerm.toLowerCase();
        return receipts.filter(r =>
            (r.clientName || '').toLowerCase().includes(q) ||
            (r.number !== undefined && r.number !== null ? r.number.toString().includes(q) : false) ||
            (r.concept || '').toLowerCase().includes(q)
        );
    }, [receipts, searchTerm]);

    const totalEmitted = useMemo(
        () => filteredReceipts.reduce((acc, r) => acc + (r.value || 0), 0),
        [filteredReceipts]
    );

    const formatBRL = (val: number) => maskBRL(val);

    return (
        <div className="w-full h-full flex flex-col gap-4 pb-4 animate-in fade-in duration-500">
            {/* Header */}
            <header className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 shrink-0">
                <div>
                    <h1 className="text-xl font-bold tracking-tight text-navy">Recibos</h1>
                    <p className="text-[13px] text-slate-500 mt-0.5">
                        Emissão e histórico de comprovantes de pagamento
                    </p>
                </div>

                <div className="flex flex-col sm:flex-row gap-2.5 w-full sm:w-auto">
                    <div className="relative w-full sm:w-64">
                        <span className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 text-[17px]">
                            search
                        </span>
                        <input
                            type="text"
                            placeholder="Buscar recibos..."
                            value={searchTerm}
                            onChange={(e) => setSearchTerm(e.target.value)}
                            className="w-full h-9 pl-9 pr-3 rounded-lg border border-slate-200 bg-white focus:border-slate-300 outline-none text-[13px] text-navy placeholder:text-slate-400 transition-colors"
                        />
                    </div>
                    <button
                        onClick={() => setShowNewModal(true)}
                        className="w-full sm:w-auto h-9 px-3.5 bg-navy text-white text-[12.5px] font-semibold rounded-lg hover:bg-slate-800 flex items-center justify-center gap-1.5 transition-colors"
                    >
                        <span className="material-symbols-outlined text-[17px]">add</span>
                        Novo recibo
                    </button>
                </div>
            </header>

            {/* Summary Strip */}
            <div className="grid grid-cols-2 gap-3 shrink-0 max-w-xl">
                <div className="bg-white rounded-xl border border-slate-200/80 px-4 py-3 flex items-center justify-between">
                    <div>
                        <p className="text-[11.5px] font-medium text-slate-500">Recibos listados</p>
                        <p className="text-lg font-bold text-navy tabular-nums mt-0.5">{filteredReceipts.length}</p>
                    </div>
                    <span className="material-symbols-outlined text-[20px] text-slate-400">receipt_long</span>
                </div>
                <div className="bg-white rounded-xl border border-slate-200/80 px-4 py-3 flex items-center justify-between">
                    <div>
                        <p className="text-[11.5px] font-medium text-slate-500">Volume emitido</p>
                        <p className="text-lg font-bold text-navy tabular-nums mt-0.5">{formatBRL(totalEmitted)}</p>
                    </div>
                    <span className="material-symbols-outlined text-[20px] text-emerald-600">payments</span>
                </div>
            </div>

            {/* Table / List Container */}
            <div className="bg-white rounded-xl border border-slate-200/80 flex-1 overflow-hidden flex flex-col min-h-0">
                {isLoading ? (
                    <div className="p-10 text-center text-slate-400 text-[13px]">Carregando recibos...</div>
                ) : filteredReceipts.length === 0 ? (
                    <div className="p-12 text-center flex flex-col items-center justify-center h-full">
                        <div className="size-11 rounded-xl bg-slate-50 border border-slate-100 flex items-center justify-center mb-3 text-slate-400">
                            <span className="material-symbols-outlined text-[22px]">receipt_long</span>
                        </div>
                        <h3 className="text-navy font-semibold text-[14px]">
                            {searchTerm ? 'Nenhum resultado encontrado' : 'Nenhum recibo emitido'}
                        </h3>
                        <p className="text-slate-400 text-[12.5px] mt-1 max-w-xs mx-auto">
                            {searchTerm
                                ? 'Tente buscar por outro número, cliente ou descrição.'
                                : 'Emita recibos avulsos ou via contratos para manter seu histórico organizado.'}
                        </p>
                    </div>
                ) : (
                    <>
                        {/* Mobile View */}
                        <div className="md:hidden overflow-auto flex-1 p-3 space-y-2.5">
                            {filteredReceipts.map(receipt => (
                                <div key={receipt.id} className="bg-white border border-slate-200/80 rounded-xl p-3.5 space-y-2.5">
                                    <div className="flex justify-between items-center">
                                        <span className="px-2 py-0.5 rounded bg-slate-100 text-[11px] font-semibold text-navy tabular-nums">
                                            #{(receipt.number ?? 0).toString().padStart(4, '0')}
                                        </span>
                                        <span className="text-[11.5px] text-slate-400 tabular-nums">
                                            {formatDateBR(receipt.date)}
                                        </span>
                                    </div>
                                    <div>
                                        <h3 className="text-navy font-semibold text-[13.5px]">{receipt.clientName}</h3>
                                        <p className="text-[12px] text-slate-500 line-clamp-2 mt-0.5">{receipt.concept}</p>
                                    </div>
                                    <div className="flex justify-between items-center pt-2.5 border-t border-slate-100">
                                        <span className="text-navy font-bold text-[14px] tabular-nums">
                                            {formatBRL(receipt.value)}
                                        </span>
                                        <div className="flex gap-2">
                                            <button
                                                onClick={() => setPrintReceipt(receipt)}
                                                className="size-10 md:size-8 rounded-xl md:rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 active:scale-95 flex items-center justify-center transition-all"
                                                title="Imprimir"
                                            >
                                                <span className="material-symbols-outlined text-[19px] md:text-[17px]">print</span>
                                            </button>
                                            <button
                                                onClick={() => setReceiptToDelete(receipt.id)}
                                                className="size-10 md:size-8 rounded-xl md:rounded-lg border border-slate-200 text-red-500 hover:bg-red-50 active:scale-95 flex items-center justify-center transition-all"
                                                title="Excluir"
                                            >
                                                <span className="material-symbols-outlined text-[19px] md:text-[17px]">delete</span>
                                            </button>
                                        </div>
                                    </div>
                                </div>
                            ))}
                        </div>

                        {/* Desktop Table */}
                        <div className="hidden md:block overflow-auto flex-1">
                            <table className="w-full text-left border-collapse">
                                <thead className="bg-slate-50/95 sticky top-0 z-10 border-b border-slate-200/80">
                                    <tr>
                                        <th className="py-2.5 px-4 text-[11px] font-semibold uppercase text-slate-400 tracking-wider">Número</th>
                                        <th className="py-2.5 px-4 text-[11px] font-semibold uppercase text-slate-400 tracking-wider">Cliente</th>
                                        <th className="py-2.5 px-4 text-[11px] font-semibold uppercase text-slate-400 tracking-wider">Descrição</th>
                                        <th className="py-2.5 px-4 text-[11px] font-semibold uppercase text-slate-400 tracking-wider">Data</th>
                                        <th className="py-2.5 px-4 text-[11px] font-semibold uppercase text-slate-400 tracking-wider">Forma</th>
                                        <th className="py-2.5 px-4 text-[11px] font-semibold uppercase text-slate-400 tracking-wider text-right">Valor</th>
                                        <th className="py-2.5 px-4 text-[11px] font-semibold uppercase text-slate-400 tracking-wider text-right">Ações</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100">
                                    {filteredReceipts.map(receipt => (
                                        <tr key={receipt.id} className="hover:bg-slate-50/70 transition-colors">
                                            <td className="py-3 px-4 text-[12.5px] font-semibold text-slate-500 tabular-nums">
                                                #{(receipt.number ?? 0).toString().padStart(4, '0')}
                                            </td>
                                            <td className="py-3 px-4 text-[13px] font-semibold text-navy">
                                                <div className="flex items-center gap-2">
                                                    <span>{receipt.clientName}</span>
                                                    {receipt.contractId && (
                                                        <button
                                                            type="button"
                                                            onClick={() => {
                                                                setSelectedContractId(receipt.contractId!);
                                                                navigateTo('contracts');
                                                            }}
                                                            className="px-1.5 py-0.5 rounded bg-slate-100 hover:bg-slate-200 text-[10px] font-semibold text-navy transition-colors"
                                                            title="Abrir contrato vinculado"
                                                        >
                                                            Ver contrato
                                                        </button>
                                                    )}
                                                </div>
                                            </td>
                                            <td className="py-3 px-4 text-[12.5px] text-slate-600 truncate max-w-[260px]" title={receipt.concept}>
                                                {receipt.concept}
                                            </td>
                                            <td className="py-3 px-4 text-[12.5px] text-slate-500 tabular-nums">
                                                {formatDateBR(receipt.date)}
                                            </td>
                                            <td className="py-3 px-4">
                                                <span className="px-2 py-0.5 rounded-md bg-slate-100 text-[11px] font-medium text-slate-700">
                                                    {receipt.paymentMethod}
                                                </span>
                                            </td>
                                            <td className="py-3 px-4 text-[13px] font-semibold text-navy text-right tabular-nums">
                                                {formatBRL(receipt.value)}
                                            </td>
                                            <td className="py-3 px-4 text-right">
                                                <div className="inline-flex justify-end gap-1">
                                                    <button
                                                        onClick={() => setPrintReceipt(receipt)}
                                                        className="size-7 rounded-md text-slate-400 hover:text-navy hover:bg-slate-100 transition-colors inline-flex items-center justify-center"
                                                        title="Imprimir"
                                                    >
                                                        <span className="material-symbols-outlined text-[17px]">print</span>
                                                    </button>
                                                    <button
                                                        onClick={() => setReceiptToDelete(receipt.id)}
                                                        className="size-7 rounded-md text-slate-400 hover:text-red-600 hover:bg-red-50 transition-colors inline-flex items-center justify-center"
                                                        title="Excluir"
                                                    >
                                                        <span className="material-symbols-outlined text-[17px]">delete</span>
                                                    </button>
                                                </div>
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    </>
                )}
            </div>

            {/* New Receipt Modal */}
            {showNewModal && (
                <div
                    className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/40 backdrop-blur-[2px] p-4"
                    onClick={() => setShowNewModal(false)}
                >
                    <div
                        className="bg-white w-full max-w-md rounded-xl border border-slate-200 shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-200"
                        onClick={e => e.stopPropagation()}
                    >
                        <form onSubmit={handleSave}>
                            <div className="px-6 py-4 border-b border-slate-100 flex justify-between items-center">
                                <h2 className="text-base font-bold text-navy">Novo recibo avulso</h2>
                                <button
                                    type="button"
                                    onClick={() => setShowNewModal(false)}
                                    className="size-7 rounded-md flex items-center justify-center text-slate-400 hover:text-navy hover:bg-slate-100 transition-colors"
                                >
                                    <span className="material-symbols-outlined text-[18px]">close</span>
                                </button>
                            </div>

                            <div className="p-6 space-y-3.5">
                                <div>
                                    <label className="block text-[11px] font-semibold uppercase text-slate-500 tracking-wider mb-1">
                                        Puxar dados de um contrato ativo (Opcional)
                                    </label>
                                    <select
                                        value={newReceipt.contractId || ''}
                                        onChange={e => {
                                            const cId = e.target.value;
                                            if (!cId) {
                                                setNewReceipt(prev => ({ ...prev, contractId: undefined }));
                                                return;
                                            }
                                            const c = contracts.find(x => x.id === cId);
                                            if (!c) return;
                                            const cl = clients.find(x => x.id === c.clientId);
                                            setNewReceipt(prev => ({
                                                ...prev,
                                                contractId: c.id,
                                                clientId: c.clientId,
                                                clientName: cl?.name || c.clientName || prev.clientName || '',
                                                clientDoc: cl?.cpf || prev.clientDoc || '',
                                                value: c.paidAmount || c.totalValue || 0,
                                                paymentMethod: c.paymentMethod || prev.paymentMethod || 'Pix',
                                                concept: `Pagamento referente ao contrato #${formatContractCode(c)}${c.packageName ? ` (${c.packageName})` : ''}`
                                            }));
                                        }}
                                        className="w-full h-9 px-3 rounded-lg border border-slate-200 bg-slate-50/70 focus:bg-white focus:border-slate-400 outline-none text-[12.5px] font-medium text-navy"
                                    >
                                        <option value="">Preencher manualmente...</option>
                                        {contracts
                                            .filter(c => c.status !== 'Cancelado')
                                            .map(c => (
                                                <option key={c.id} value={c.id}>
                                                    #{formatContractCode(c)} · {c.clientName || 'Cliente'} (R${' '}
                                                    {Number(c.totalValue || 0).toLocaleString('pt-BR', {
                                                        minimumFractionDigits: 2
                                                    })}
                                                    )
                                                </option>
                                            ))}
                                    </select>
                                </div>
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                                    <div>
                                        <label className="block text-[11px] font-semibold uppercase text-slate-500 tracking-wider mb-1">
                                            Pagador / Cliente *
                                        </label>
                                        <input
                                            type="text"
                                            required
                                            className="w-full h-9 px-3 rounded-lg border border-slate-200 focus:border-slate-400 outline-none text-[13px] text-navy"
                                            value={newReceipt.clientName}
                                            onChange={e => setNewReceipt({ ...newReceipt, clientName: e.target.value })}
                                            placeholder="Ex: Mario Silva"
                                        />
                                    </div>
                                    <div>
                                        <label className="block text-[11px] font-semibold uppercase text-slate-500 tracking-wider mb-1">
                                            CPF/CNPJ (Opcional)
                                        </label>
                                        <input
                                            type="text"
                                            className="w-full h-9 px-3 rounded-lg border border-slate-200 focus:border-slate-400 outline-none text-[13px] text-navy tabular-nums"
                                            value={newReceipt.clientDoc || ''}
                                            onChange={e => setNewReceipt({ ...newReceipt, clientDoc: e.target.value })}
                                            placeholder="000.000.000-00"
                                        />
                                    </div>
                                </div>

                                <div className="grid grid-cols-2 gap-3.5">
                                    <div>
                                        <label className="block text-[11px] font-semibold uppercase text-slate-500 tracking-wider mb-1">
                                            Valor (R$) *
                                        </label>
                                        <input
                                            type="number"
                                            required
                                            min="0"
                                            step="0.01"
                                            className="w-full h-9 px-3 rounded-lg border border-slate-200 focus:border-slate-400 outline-none text-[13px] text-navy tabular-nums"
                                            value={newReceipt.value ?? 0}
                                            onChange={e => setNewReceipt({ ...newReceipt, value: parseFloat(e.target.value) || 0 })}
                                        />
                                    </div>
                                    <div>
                                        <label className="block text-[11px] font-semibold uppercase text-slate-500 tracking-wider mb-1">
                                            Data *
                                        </label>
                                        <input
                                            type="date"
                                            required
                                            className="w-full h-9 px-3 rounded-lg border border-slate-200 focus:border-slate-400 outline-none text-[13px] text-navy tabular-nums"
                                            value={formatDateKey(newReceipt.date) || ''}
                                            onChange={e => setNewReceipt({ ...newReceipt, date: e.target.value })}
                                        />
                                    </div>
                                </div>

                                <div>
                                    <label className="block text-[11px] font-semibold uppercase text-slate-500 tracking-wider mb-1">
                                        Forma de pagamento
                                    </label>
                                    <select
                                        className="w-full h-9 px-3 rounded-lg border border-slate-200 focus:border-slate-400 outline-none text-[13px] text-navy bg-white"
                                        value={newReceipt.paymentMethod}
                                        onChange={e => setNewReceipt({ ...newReceipt, paymentMethod: e.target.value })}
                                    >
                                        <option value="Pix">Pix</option>
                                        <option value="Crédito">Cartão de Crédito</option>
                                        <option value="Débito">Cartão de Débito</option>
                                        <option value="Dinheiro">Dinheiro</option>
                                        <option value="Link">Link de Pagamento</option>
                                        <option value="Transferência">Transferência</option>
                                    </select>
                                </div>

                                <div>
                                    <label className="block text-[11px] font-semibold uppercase text-slate-500 tracking-wider mb-1">
                                        Referente a *
                                    </label>
                                    <textarea
                                        required
                                        className="w-full p-3 rounded-lg border border-slate-200 focus:border-slate-400 outline-none text-[13px] text-navy resize-none h-24"
                                        value={newReceipt.concept}
                                        onChange={e => setNewReceipt({ ...newReceipt, concept: e.target.value })}
                                        placeholder="Ex: Entrada do aluguel do terno azul..."
                                    />
                                </div>
                            </div>

                            <div className="px-6 py-3.5 bg-slate-50/60 flex justify-end gap-2 border-t border-slate-100">
                                <button
                                    type="button"
                                    onClick={() => setShowNewModal(false)}
                                    className="h-9 px-4 rounded-lg bg-white border border-slate-200 text-slate-600 text-[12.5px] font-medium hover:bg-slate-50 transition-colors"
                                >
                                    Cancelar
                                </button>
                                <button
                                    type="submit"
                                    className="h-9 px-4 rounded-lg bg-navy text-white text-[12.5px] font-semibold hover:bg-slate-800 transition-colors"
                                >
                                    Salvar e imprimir
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {printReceipt && (
                <PrintableReceipt
                    receipt={printReceipt}
                    onClose={() => setPrintReceipt(null)}
                />
            )}

            <ConfirmationModal
                isOpen={!!receiptToDelete}
                onClose={() => setReceiptToDelete(null)}
                onConfirm={handleDelete}
                title="Excluir Recibo"
                description="Tem certeza que deseja apagar este recibo? Esta ação não pode ser desfeita."
                confirmText="Excluir Recibo"
                cancelText="Cancelar"
                isDangerous={true}
            />
        </div>
    );
}
