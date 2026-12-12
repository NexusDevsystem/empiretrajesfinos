import React, { useState, useMemo } from 'react';
import { useApp } from '../contexts/AppContext';
import { useToast } from '../contexts/ToastContext';
import { Item, ItemStatus, Contract } from '../types';
import { getTodayLocalKey, formatDateKey, formatContractCode } from '../utils/dateUtils';

export default function Logistics() {
    const { items, updateItem, contracts, updateContractStatus, navigateTo, setSelectedContractId } = useApp();
    const { showToast } = useToast();
    const [activeTab, setActiveTab] = useState<'triagem' | 'lavanderia' | 'atelier'>('triagem');
    const [searchTerm, setSearchTerm] = useState('');
    const [selectedProcIds, setSelectedProcIds] = useState<string[]>([]);

    const today = getTodayLocalKey();

    const todayPickups = useMemo(() => {
        const q = searchTerm.trim().toLowerCase();
        return contracts
            .filter(c => {
                const targetDate = c.contractType === 'Venda'
                    ? formatDateKey(c.eventDate || c.startDate)
                    : formatDateKey(c.startDate || c.eventDate);
                return Boolean(targetDate) && targetDate === today && (c.status === 'Agendado' || c.status === 'Ativo');
            })
            .flatMap(c => {
                const allIds = [...(c.items || []), ...(c.saleItems || [])];
                return allIds
                    .map(itemId => {
                        const item = items.find(i => i.id === itemId);
                        return { item, contract: c };
                    })
                    .filter(x => {
                        if (!x.item) return false;
                        if (!q) return true;
                        return (
                            (x.item.name || '').toLowerCase().includes(q) ||
                            (x.item.code || '').toLowerCase().includes(q) ||
                            (x.contract.clientName || '').toLowerCase().includes(q)
                        );
                    });
            });
    }, [contracts, items, today, searchTerm]);

    const todayReturns = useMemo(() => {
        const q = searchTerm.trim().toLowerCase();
        return contracts
            .filter(c => {
                const endKey = formatDateKey(c.endDate || c.eventDate);
                return c.contractType !== 'Venda' && Boolean(endKey) && endKey <= today && c.status === 'Ativo';
            })
            .sort((a, b) => {
                const ea = formatDateKey(a.endDate || a.eventDate);
                const eb = formatDateKey(b.endDate || b.eventDate);
                return ea.localeCompare(eb);
            })
            .flatMap(c =>
                (c.items || [])
                    .map(itemId => {
                        const item = items.find(i => i.id === itemId);
                        return { item, contract: c };
                    })
                    .filter(x => {
                        if (!x.item) return false;
                        if (!q) return true;
                        return (
                            (x.item.name || '').toLowerCase().includes(q) ||
                            (x.item.code || '').toLowerCase().includes(q) ||
                            (x.contract.clientName || '').toLowerCase().includes(q)
                        );
                    })
            );
    }, [contracts, items, today, searchTerm]);

    const handleBulkPickupPending = async () => {
        const pendingByContract = new Set<string>();
        for (const entry of todayPickups) {
            if (!entry.item) continue;
            const isDone = entry.item.status === 'Alugado' || entry.item.status === 'Vendido';
            const signed = Boolean(entry.contract.lesseeSignature || entry.contract.isPhysicallySigned);
            if (!isDone && signed) pendingByContract.add(entry.contract.id);
        }
        if (pendingByContract.size === 0) {
            showToast('info', 'Não há saídas assinadas pendentes para liberar.');
            return;
        }
        try {
            for (const cId of pendingByContract) {
                await updateContractStatus(cId, 'Ativo');
            }
            showToast('success', `${pendingByContract.size} contrato(s) liberado(s) em lote!`);
        } catch {
            showToast('error', 'Erro ao liberar saídas em lote.');
        }
    };

    const handleBulkReceiveAllReturns = async () => {
        const pendingReturnContracts = Array.from(
            new Set(todayReturns.map(r => r.contract.id))
        );
        if (pendingReturnContracts.length === 0) return;
        try {
            for (const cId of pendingReturnContracts) {
                await updateContractStatus(cId, 'Finalizado');
            }
            showToast('success', `${pendingReturnContracts.length} contrato(s) devolvido(s) e enviados para Triagem!`);
        } catch {
            showToast('error', 'Erro ao receber devoluções em lote.');
        }
    };

    const handleBulkProcessingMove = async (status: ItemStatus, color: string, locationName: string) => {
        if (selectedProcIds.length === 0) return;
        try {
            await Promise.all(
                selectedProcIds.map(id =>
                    updateItem(id, { status, statusColor: color, loc: locationName })
                )
            );
            showToast('success', `${selectedProcIds.length} peça(s) movida(s) para ${locationName}!`);
            setSelectedProcIds([]);
        } catch {
            showToast('error', 'Erro ao processar peças em lote.');
        }
    };

    const processingItems = useMemo(() => {
        const q = searchTerm.trim().toLowerCase();
        return items.filter(i => {
            const matchesSearch =
                !q ||
                (i.name || '').toLowerCase().includes(q) ||
                (i.code || '').toLowerCase().includes(q);
            if (!matchesSearch) return false;

            if (activeTab === 'triagem') return i.status === 'Devolução';
            if (activeTab === 'lavanderia') return i.status === 'Na Lavanderia';
            if (activeTab === 'atelier') return i.status === 'No Atelier' || i.status === 'Quarentena';
            return false;
        });
    }, [items, searchTerm, activeTab]);

    const handleConfirmPickup = async (itemId: string, itemName: string, contractId: string) => {
        const contract = contracts.find(c => c.id === contractId);
        if (contract && !contract.lesseeSignature && !contract.isPhysicallySigned) {
            showToast('error', 'Saída Bloqueada: Contrato sem assinatura!');
            return;
        }

        try {
            const targetStatus: ItemStatus = contract?.contractType === 'Venda' ? 'Vendido' : 'Alugado';
            await updateItem(itemId, { status: targetStatus, statusColor: 'red' });
            showToast('success', `${itemName} confirmado para saída!`);

            if (contract) {
                const allIds = [...(contract.items || []), ...(contract.saleItems || [])];
                const allOthersPickedUp = allIds
                    .filter(id => id !== itemId)
                    .every(id => {
                        const i = items.find(x => x.id === id);
                        return i?.status === 'Alugado' || i?.status === 'Vendido';
                    });

                if (allOthersPickedUp) {
                    await updateContractStatus(contractId, 'Ativo');
                    showToast('info', `Contrato #${formatContractCode(contract)} iniciado automaticamente!`);
                }
            }
        } catch {
            showToast('error', 'Erro ao confirmar saída do item.');
        }
    };

    const handleReceiveItem = async (itemId: string, itemName: string, contractId: string) => {
        const contract = contracts.find(c => c.id === contractId);
        try {
            if (contract) {
                const balance = contract.balance !== undefined
                    ? Number(contract.balance)
                    : Math.max(0, Number(contract.totalValue || 0) - Number(contract.paidAmount || 0));
                if (balance > 0) {
                    showToast('info', `Atenção: Contrato #${formatContractCode(contract)} tinha saldo de R$ ${balance.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}, quitado na devolução.`);
                }

                const allOthersReturned = (contract.items || [])
                    .filter(id => id !== itemId)
                    .every(id => {
                        const i = items.find(x => x.id === id);
                        return ['Devolução', 'Na Lavanderia', 'No Atelier', 'Quarentena', 'Disponível'].includes(i?.status || '');
                    });

                if (allOthersReturned) {
                    await updateContractStatus(contractId, 'Finalizado');
                    showToast('success', `Contrato #${formatContractCode(contract)} finalizado automaticamente!`);
                }
            }

            await updateItem(itemId, { status: 'Devolução', statusColor: 'orange' });
            showToast('info', `${itemName} recebido. Enviado para Triagem.`);
        } catch {
            showToast('error', 'Erro ao receber devolução do item.');
        }
    };

    const handleMoveTo = async (itemId: string, status: ItemStatus, color: string, locationName: string) => {
        try {
            await updateItem(itemId, { status, statusColor: color, loc: locationName });
            showToast('success', `Item movido para ${locationName}`);
        } catch {
            showToast('error', 'Erro ao atualizar status do item.');
        }
    };

    const handleRestock = async (itemId: string) => {
        try {
            await updateItem(itemId, { status: 'Disponível', statusColor: 'primary', loc: 'Estoque' });
            showToast('success', 'Item pronto! Devolvido ao estoque.');
        } catch {
            showToast('error', 'Erro ao retornar item para o estoque.');
        }
    };

    const totalProcessing = items.filter(i => ['Devolução', 'Na Lavanderia', 'No Atelier', 'Quarentena'].includes(i.status)).length;

    const tabs = [
        {
            id: 'triagem' as const,
            label: 'Triagem',
            icon: 'inbox',
            count: items.filter(i => i.status === 'Devolução').length,
        },
        {
            id: 'lavanderia' as const,
            label: 'Lavanderia',
            icon: 'local_laundry_service',
            count: items.filter(i => i.status === 'Na Lavanderia').length,
        },
        {
            id: 'atelier' as const,
            label: 'Manutenção',
            icon: 'content_cut',
            count: items.filter(i => i.status === 'No Atelier' || i.status === 'Quarentena').length,
        },
    ];

    const renderDailyCard = (
        data: { item: Item | undefined; contract: Contract },
        action: 'pickup' | 'return'
    ) => {
        const { item, contract } = data;
        if (!item) return null;

        const isDone =
            action === 'pickup'
                ? item.status === 'Alugado' || item.status === 'Vendido'
                : ['Devolução', 'Na Lavanderia', 'No Atelier', 'Quarentena', 'Disponível'].includes(item.status);

        const needsSignature = action === 'pickup' && !contract.lesseeSignature && !contract.isPhysicallySigned;

        return (
            <div
                key={`${contract.id}-${item.id}`}
                className={`p-3.5 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition-colors ${
                    isDone
                        ? 'border-emerald-200/80 bg-emerald-50/40'
                        : needsSignature
                        ? 'border-amber-200 bg-amber-50/30'
                        : 'border-slate-200/80 bg-white hover:border-slate-300'
                }`}
            >
                <div className="flex gap-3 items-center min-w-0">
                    <div
                        className="size-12 rounded-lg bg-slate-100 bg-cover bg-center border border-slate-200 shrink-0"
                        style={{ backgroundImage: `url('${item.img}')` }}
                    />
                    <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5 mb-0.5">
                            {contract.eventType && (
                                <span className="text-[10px] font-medium text-slate-500 bg-slate-100 px-1.5 py-0.5 rounded">
                                    {contract.eventType}
                                </span>
                            )}
                            {action === 'pickup' && contract.isPhysicallySigned && !isDone && (
                                <span className="text-[10px] font-medium text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded">
                                    Assinado no papel
                                </span>
                            )}
                        </div>
                        <p className="text-[13px] font-semibold text-navy truncate">{item.name}</p>
                        <button
                            onClick={() => {
                                setSelectedContractId(contract.id);
                                navigateTo('contracts');
                            }}
                            className="text-[11.5px] text-slate-500 hover:text-navy mt-0.5 font-medium inline-flex items-center gap-1 transition-colors"
                        >
                            Contrato #{contract.customId || (contract.id.split('-').length > 2 ? contract.id.split('-')[2] : contract.id.slice(-6))}
                            <span className="material-symbols-outlined text-[13px]">open_in_new</span>
                        </button>
                    </div>
                </div>

                {isDone ? (
                    <span className="inline-flex items-center justify-center gap-1.5 text-emerald-700 bg-emerald-50 border border-emerald-200/70 px-3 py-1.5 rounded-lg text-[11.5px] font-semibold shrink-0">
                        <span className="material-symbols-outlined text-[15px]">check_circle</span>
                        Concluído
                    </span>
                ) : needsSignature ? (
                    <span className="inline-flex items-center justify-center gap-1.5 text-amber-700 bg-amber-50 border border-amber-200 px-3 py-1.5 rounded-lg text-[11.5px] font-semibold shrink-0">
                        <span className="material-symbols-outlined text-[15px]">edit_note</span>
                        Assinatura pendente
                    </span>
                ) : (
                    <button
                        onClick={() =>
                            action === 'pickup'
                                ? handleConfirmPickup(item.id, item.name, contract.id)
                                : handleReceiveItem(item.id, item.name, contract.id)
                        }
                        className={`h-8 px-3.5 rounded-lg font-semibold text-[12px] inline-flex items-center justify-center gap-1.5 shrink-0 transition-colors ${
                            action === 'pickup'
                                ? 'bg-navy text-white hover:bg-slate-800'
                                : 'bg-orange-500 text-white hover:bg-orange-600'
                        }`}
                    >
                        <span className="material-symbols-outlined text-[16px]">
                            {action === 'pickup' ? 'outbox' : 'input'}
                        </span>
                        {action === 'pickup' ? 'Liberar saída' : 'Receber'}
                    </button>
                )}
            </div>
        );
    };

    return (
        <div className="w-full h-full flex flex-col gap-4 pb-4 animate-in fade-in duration-500">
            {/* Header */}
            <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 shrink-0">
                <div>
                    <h1 className="text-xl font-bold tracking-tight text-navy">Logística</h1>
                    <p className="text-[13px] text-slate-500 mt-0.5">
                        Saídas do dia, retornos, triagem, lavanderia e manutenção
                    </p>
                </div>
            </header>

            {/* Compact KPI Strip */}
            <div className="grid grid-cols-3 gap-3 shrink-0">
                <div className="bg-white rounded-xl border border-slate-200/80 px-4 py-3 flex items-center justify-between">
                    <div>
                        <p className="text-[11.5px] font-medium text-slate-500">Saídas hoje</p>
                        <p className="text-lg font-bold text-navy tabular-nums mt-0.5">{todayPickups.length}</p>
                    </div>
                    <span className="material-symbols-outlined text-[20px] text-blue-600">outbox</span>
                </div>
                <div className="bg-white rounded-xl border border-slate-200/80 px-4 py-3 flex items-center justify-between">
                    <div>
                        <p className="text-[11.5px] font-medium text-slate-500">Retornos esperados</p>
                        <p className="text-lg font-bold text-navy tabular-nums mt-0.5">{todayReturns.length}</p>
                    </div>
                    <span className="material-symbols-outlined text-[20px] text-orange-500">input</span>
                </div>
                <div className="bg-white rounded-xl border border-slate-200/80 px-4 py-3 flex items-center justify-between">
                    <div>
                        <p className="text-[11.5px] font-medium text-slate-500">Em processamento</p>
                        <p className="text-lg font-bold text-navy tabular-nums mt-0.5">{totalProcessing}</p>
                    </div>
                    <span className="material-symbols-outlined text-[20px] text-slate-400">local_laundry_service</span>
                </div>
            </div>

            {/* Main Split Container */}
            <div className="flex-1 flex flex-col lg:flex-row bg-white border border-slate-200/80 rounded-xl lg:overflow-hidden min-h-0">
                {/* Daily Flow (Left) */}
                <div className="lg:w-[46%] border-b lg:border-b-0 lg:border-r border-slate-100 flex flex-col min-h-0">
                    <div className="px-5 py-3.5 border-b border-slate-100 shrink-0">
                        <h2 className="text-[14px] font-semibold text-navy">Fluxo diário</h2>
                        <p className="text-[12px] text-slate-400">Retiradas e devoluções programadas</p>
                    </div>

                    <div className="flex-1 p-5 lg:overflow-y-auto space-y-6">
                        <section>
                            <div className="flex items-center justify-between mb-2.5">
                                <h3 className="text-[11px] font-semibold uppercase tracking-[0.08em] text-slate-400 flex items-center gap-2">
                                    <span className="size-1.5 rounded-full bg-blue-500" />
                                    Próximas retiradas
                                </h3>
                                <span className="text-[11px] font-semibold text-slate-400 tabular-nums">
                                    {todayPickups.length}
                                </span>
                            </div>
                            <div className="space-y-2">
                                {todayPickups.length > 0 ? (
                                    todayPickups.map(data => renderDailyCard(data, 'pickup'))
                                ) : (
                                    <div className="py-6 px-4 rounded-xl border border-slate-100 bg-slate-50/50 text-center text-slate-400">
                                        <span className="material-symbols-outlined text-[22px] mb-1 block text-slate-300">
                                            check_circle
                                        </span>
                                        <p className="text-[12.5px]">Nenhuma saída pendente hoje.</p>
                                    </div>
                                )}
                            </div>
                            {todayPickups.some(x => x.item && x.item.status !== 'Alugado' && x.item.status !== 'Vendido' && (x.contract.lesseeSignature || x.contract.isPhysicallySigned)) && (
                                <button
                                    type="button"
                                    onClick={handleBulkPickupPending}
                                    className="mt-2.5 w-full h-8 rounded-lg bg-navy text-white text-[11.5px] font-semibold hover:bg-slate-800 transition-colors flex items-center justify-center gap-1.5"
                                >
                                    <span className="material-symbols-outlined text-[15px]">done_all</span>
                                    Liberar todas assinadas
                                </button>
                            )}
                        </section>

                        <section>
                            <div className="flex items-center justify-between mb-2.5">
                                <h3 className="text-[11px] font-semibold uppercase tracking-[0.08em] text-slate-400 flex items-center gap-2">
                                    <span className="size-1.5 rounded-full bg-orange-500" />
                                    Retornos esperados
                                </h3>
                                <div className="flex items-center gap-2">
                                    {todayReturns.length > 1 && (
                                        <button
                                            type="button"
                                            onClick={handleBulkReceiveAllReturns}
                                            className="text-[11px] font-semibold text-navy hover:underline"
                                        >
                                            Receber todos
                                        </button>
                                    )}
                                    <span className="text-[11px] font-semibold text-slate-400 tabular-nums">
                                        {todayReturns.length}
                                    </span>
                                </div>
                            </div>
                            <div className="space-y-2">
                                {todayReturns.length > 0 ? (
                                    todayReturns.map(data => {
                                        const isOverdue = Boolean(formatDateKey(data.contract.endDate || data.contract.eventDate) < today);
                                        return (
                                            <div key={`${data.contract.id}-${data.item?.id}`} className="relative">
                                                {isOverdue && (
                                                    <span className="absolute -top-1.5 right-3 z-10 px-1.5 py-0.5 rounded bg-red-600 text-white text-[9px] font-bold tracking-wider uppercase">
                                                        Atrasado
                                                    </span>
                                                )}
                                                {renderDailyCard(data, 'return')}
                                            </div>
                                        );
                                    })
                                ) : (
                                    <div className="py-6 px-4 rounded-xl border border-slate-100 bg-slate-50/50 text-center text-slate-400">
                                        <span className="material-symbols-outlined text-[22px] mb-1 block text-slate-300">
                                            event_available
                                        </span>
                                        <p className="text-[12.5px]">Nenhum retorno agendado hoje.</p>
                                    </div>
                                )}
                            </div>
                        </section>
                    </div>
                </div>

                {/* Processing Hub (Right) */}
                <div className="flex-1 flex flex-col bg-slate-50/30 min-h-0">
                    {/* Tabs & Search */}
                    <div className="px-5 py-3 bg-white border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shrink-0">
                        <div className="inline-flex items-center bg-slate-100/80 p-0.5 rounded-lg border border-slate-200/60 overflow-x-auto no-scrollbar">
                            {tabs.map(tab => {
                                const isActive = activeTab === tab.id;
                                return (
                                    <button
                                        key={tab.id}
                                        onClick={() => {
                                            setActiveTab(tab.id);
                                            setSelectedProcIds([]);
                                        }}
                                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-[12px] font-medium whitespace-nowrap transition-all ${
                                            isActive
                                                ? 'bg-white text-navy shadow-sm font-semibold'
                                                : 'text-slate-500 hover:text-navy'
                                        }`}
                                    >
                                        <span className="material-symbols-outlined text-[16px]">{tab.icon}</span>
                                        <span>{tab.label}</span>
                                        <span
                                            className={`px-1.5 py-0.2 rounded text-[10.5px] tabular-nums font-semibold ${
                                                isActive ? 'bg-slate-100 text-navy' : 'text-slate-400'
                                            }`}
                                        >
                                            {tab.count}
                                        </span>
                                    </button>
                                );
                            })}
                        </div>

                        <div className="relative sm:w-56">
                            <span className="material-symbols-outlined absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 text-[16px]">
                                search
                            </span>
                            <input
                                value={searchTerm}
                                onChange={e => setSearchTerm(e.target.value)}
                                placeholder="Buscar peça..."
                                className="w-full h-8 pl-8 pr-3 rounded-lg border border-slate-200 bg-slate-50/70 focus:bg-white focus:border-slate-300 outline-none text-[12.5px] text-navy"
                            />
                        </div>
                    </div>

                    {/* Process List */}
                    <div className="flex-1 overflow-y-auto p-5 space-y-2.5">
                        {processingItems.length > 0 && (
                            <div className="bg-white px-3.5 py-2.5 rounded-xl border border-slate-200/80 flex flex-wrap items-center justify-between gap-2">
                                <label className="inline-flex items-center gap-2 text-[12px] font-medium text-navy cursor-pointer">
                                    <input
                                        type="checkbox"
                                        checked={
                                            processingItems.length > 0 &&
                                            processingItems.every(i => selectedProcIds.includes(i.id))
                                        }
                                        onChange={(e) => {
                                            if (e.target.checked) {
                                                setSelectedProcIds(processingItems.map(i => i.id));
                                            } else {
                                                setSelectedProcIds([]);
                                            }
                                        }}
                                        className="size-4 rounded border-slate-300 text-navy focus:ring-navy cursor-pointer"
                                    />
                                    Selecionar todos ({processingItems.length})
                                </label>

                                {selectedProcIds.length > 0 && (
                                    <div className="flex flex-wrap items-center gap-1.5">
                                        {activeTab === 'triagem' && (
                                            <>
                                                <button
                                                    type="button"
                                                    onClick={() => handleBulkProcessingMove('Na Lavanderia', 'cyan', 'Lavanderia')}
                                                    className="h-7 px-2.5 rounded-md bg-cyan-50 text-cyan-800 border border-cyan-200 text-[11.5px] font-semibold hover:bg-cyan-100"
                                                >
                                                    Lavar ({selectedProcIds.length})
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={() => handleBulkProcessingMove('No Atelier', 'purple', 'Atelier')}
                                                    className="h-7 px-2.5 rounded-md bg-purple-50 text-purple-800 border border-purple-200 text-[11.5px] font-semibold hover:bg-purple-100"
                                                >
                                                    Reparar ({selectedProcIds.length})
                                                </button>
                                            </>
                                        )}
                                        <button
                                            type="button"
                                            onClick={() => handleBulkProcessingMove('Disponível', 'primary', 'Estoque')}
                                            className="h-7 px-2.5 rounded-md bg-emerald-600 text-white text-[11.5px] font-semibold hover:bg-emerald-700"
                                        >
                                            Liberar Estoque ({selectedProcIds.length})
                                        </button>
                                    </div>
                                )}
                            </div>
                        )}
                        {processingItems.length === 0 ? (
                            <div className="h-full min-h-[240px] flex flex-col items-center justify-center text-slate-400 text-center">
                                <span className="material-symbols-outlined text-[28px] text-slate-300 mb-2">
                                    task_alt
                                </span>
                                <p className="text-[13px] font-medium text-slate-500">Tudo em dia por aqui</p>
                                <p className="text-[11.5px] text-slate-400 mt-0.5">
                                    Nenhuma peça nesta etapa no momento.
                                </p>
                            </div>
                        ) : (
                            processingItems.map(item => (
                                <div
                                    key={item.id}
                                    className="bg-white p-3.5 rounded-xl border border-slate-200/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                                >
                                    <div className="flex gap-3 items-center min-w-0">
                                        <input
                                            type="checkbox"
                                            checked={selectedProcIds.includes(item.id)}
                                            onChange={() =>
                                                setSelectedProcIds(prev =>
                                                    prev.includes(item.id)
                                                        ? prev.filter(id => id !== item.id)
                                                        : [...prev, item.id]
                                                )
                                            }
                                            className="size-4 rounded border-slate-300 text-navy focus:ring-navy cursor-pointer shrink-0"
                                        />
                                        <div
                                            className="size-12 rounded-lg bg-slate-100 bg-cover bg-center border border-slate-200 shrink-0"
                                            style={{ backgroundImage: `url('${item.img}')` }}
                                        />
                                        <div className="min-w-0">
                                            <div className="flex items-center gap-1.5">
                                                <span className="text-[10.5px] font-medium text-slate-400 tabular-nums">
                                                    #{item.code || item.id.slice(-4)}
                                                </span>
                                                <span className="text-slate-300">·</span>
                                                <span className="text-[11px] font-medium text-slate-500">{item.status}</span>
                                            </div>
                                            <p className="text-[13.5px] font-semibold text-navy truncate mt-0.5">{item.name}</p>
                                        </div>
                                    </div>

                                    <div className="flex flex-wrap gap-1.5 shrink-0">
                                        {activeTab === 'triagem' && (
                                            <>
                                                <button
                                                    onClick={() => handleMoveTo(item.id, 'Na Lavanderia', 'cyan', 'Lavanderia')}
                                                    className="h-8 px-3 bg-cyan-50 text-cyan-800 hover:bg-cyan-100 rounded-lg text-[11.5px] font-semibold inline-flex items-center gap-1.5 border border-cyan-200/70 transition-colors"
                                                >
                                                    <span className="material-symbols-outlined text-[15px]">local_laundry_service</span>
                                                    Lavar
                                                </button>
                                                <button
                                                    onClick={() => handleMoveTo(item.id, 'No Atelier', 'purple', 'Atelier')}
                                                    className="h-8 px-3 bg-purple-50 text-purple-800 hover:bg-purple-100 rounded-lg text-[11.5px] font-semibold inline-flex items-center gap-1.5 border border-purple-200/70 transition-colors"
                                                >
                                                    <span className="material-symbols-outlined text-[15px]">content_cut</span>
                                                    Reparar
                                                </button>
                                                <button
                                                    onClick={() => handleRestock(item.id)}
                                                    className="h-8 px-3 bg-emerald-50 text-emerald-800 hover:bg-emerald-100 rounded-lg text-[11.5px] font-semibold inline-flex items-center gap-1.5 border border-emerald-200/70 transition-colors"
                                                >
                                                    <span className="material-symbols-outlined text-[15px]">check_circle</span>
                                                    Liberar
                                                </button>
                                            </>
                                        )}

                                        {activeTab === 'lavanderia' && (
                                            <button
                                                onClick={() => handleRestock(item.id)}
                                                className="h-8 px-3.5 bg-emerald-600 text-white hover:bg-emerald-700 rounded-lg text-[12px] font-semibold inline-flex items-center gap-1.5 transition-colors"
                                            >
                                                <span className="material-symbols-outlined text-[16px]">dry_cleaning</span>
                                                Pronto / Limpo
                                            </button>
                                        )}

                                        {activeTab === 'atelier' && (
                                            <button
                                                onClick={() => handleRestock(item.id)}
                                                className="h-8 px-3.5 bg-navy text-white hover:bg-slate-800 rounded-lg text-[12px] font-semibold inline-flex items-center gap-1.5 transition-colors"
                                            >
                                                <span className="material-symbols-outlined text-[16px]">check_circle</span>
                                                Pronto / Reparado
                                            </button>
                                        )}
                                    </div>
                                </div>
                            ))
                        )}
                    </div>
                </div>
            </div>
        </div>
    );
}
