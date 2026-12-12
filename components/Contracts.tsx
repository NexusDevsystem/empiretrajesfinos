import React, { useState, useMemo } from 'react';
import { useApp } from '../contexts/AppContext';
import { usePrivacy } from '../contexts/PrivacyContext';
import { Contract } from '../types';
import PrintableContract from './PrintableContract';
import ContractDetails from './ContractDetails';
import { formatContractCode, formatDateBR, parseCalendarDate } from '../utils/dateUtils';

export default function Contracts() {
    const { contracts, clients, items, openWizard, selectedContractId, setSelectedContractId } = useApp();
    const { maskBRL } = usePrivacy();
    const [searchTerm, setSearchTerm] = useState('');
    const [statusFilter, setStatusFilter] = useState('Todos');
    const [viewMode, setViewMode] = useState<'details' | 'print'>('details');

    const selectedContract = useMemo(
        () => contracts.find(c => c.id === selectedContractId) || null,
        [contracts, selectedContractId]
    );

    const setSelectedContract = (c: Contract | null) => {
        setSelectedContractId(c ? c.id : null);
        if (c) setViewMode('details');
    };

    const getClientName = (contract: Contract) =>
        contract.clientName || clients.find(c => c.id === contract.clientId)?.name || 'Cliente Removido';

    const getContractCode = (contract: Contract) => formatContractCode(contract);

    const getContractItemCount = (contract: Contract) =>
        (contract.items?.length || 0) + (contract.saleItems?.length || 0);

    const getResolvedContractItems = (contract: Contract) => {
        const allIds = [...(contract.items || []), ...(contract.saleItems || [])];
        return allIds
            .map(id => items.find(i => i.id === id))
            .filter(Boolean) as typeof items;
    };

    const stats = useMemo(() => {
        const ativos = contracts.filter(c => c.status === 'Ativo').length;
        const agendados = contracts.filter(c => c.status === 'Agendado').length;
        const pendingSig = contracts.filter(
            c =>
                (c.status === 'Ativo' || c.status === 'Agendado') &&
                (!c.lesseeSignature || !c.attendantSignature) &&
                !c.isPhysicallySigned
        ).length;
        return { total: contracts.length, ativos, agendados, pendingSig };
    }, [contracts]);

    const filteredContracts = useMemo(() => {
        const q = searchTerm.trim().toLowerCase();
        return contracts
            .filter(c => {
                const clientName = getClientName(c).toLowerCase();
                const code = (getContractCode(c) || '').toLowerCase();
                const matchesSearch =
                    !q ||
                    c.id.toLowerCase().includes(q) ||
                    code.includes(q) ||
                    (c.number && c.number.toString().includes(q)) ||
                    clientName.includes(q);
                const isPendingSig =
                    (c.status === 'Ativo' || c.status === 'Agendado') &&
                    (!c.lesseeSignature || !c.attendantSignature) &&
                    !c.isPhysicallySigned;
                const matchesStatus =
                    statusFilter === 'Todos' ||
                    (statusFilter === 'Assinatura pendente' ? isPendingSig : c.status === statusFilter);
                return matchesSearch && matchesStatus;
            })
            .sort((a, b) => {
                const statusOrder: Record<string, number> = { Ativo: 1, Agendado: 2, Finalizado: 3, Cancelado: 4 };
                return (statusOrder[a.status] || 99) - (statusOrder[b.status] || 99);
            });
    }, [contracts, clients, searchTerm, statusFilter]);

    const getInitials = (name: string) =>
        name
            .split(' ')
            .filter(Boolean)
            .map(n => n[0])
            .slice(0, 2)
            .join('')
            .toUpperCase() || 'CL';

    const getProgress = (start: string, end: string) => {
        const sDate = parseCalendarDate(start);
        const eDate = parseCalendarDate(end);
        if (!sDate || !eDate) return 0;
        const s = sDate.getTime();
        const e = eDate.getTime();
        const now = Date.now();
        const total = e - s;
        if (total <= 0) return 100;
        const elapsed = now - s;
        if (elapsed <= 0) return 0;
        if (elapsed >= total) return 100;
        return (elapsed / total) * 100;
    };

    const getStatusStyle = (status: string) => {
        switch (status) {
            case 'Ativo':
                return { dot: 'bg-emerald-500', pill: 'bg-emerald-50 text-emerald-700', bar: 'bg-emerald-500' };
            case 'Agendado':
                return { dot: 'bg-blue-500', pill: 'bg-blue-50 text-blue-700', bar: 'bg-blue-500' };
            case 'Finalizado':
                return { dot: 'bg-slate-400', pill: 'bg-slate-100 text-slate-600', bar: 'bg-slate-400' };
            case 'Cancelado':
                return { dot: 'bg-red-500', pill: 'bg-red-50 text-red-600', bar: 'bg-red-400' };
            default:
                return { dot: 'bg-primary', pill: 'bg-amber-50 text-amber-700', bar: 'bg-primary' };
        }
    };

    const formatBRL = (val: number) => maskBRL(val);

    return (
        <div className="w-full h-full flex flex-col gap-4 pb-6 animate-in fade-in duration-500">
            {/* Header */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 shrink-0">
                <div>
                    <h1 className="text-xl font-bold tracking-tight text-navy">Contratos</h1>
                    <p className="text-[13px] text-slate-500 mt-0.5">
                        Gestão de locações, reservas e assinaturas
                    </p>
                </div>
                <button
                    onClick={() => openWizard()}
                    className="w-full sm:w-auto h-9 inline-flex items-center justify-center gap-1.5 px-3.5 rounded-lg bg-navy text-white text-[12.5px] font-semibold hover:bg-slate-800 active:scale-[0.99] transition-all"
                >
                    <span className="material-symbols-outlined text-[17px]">add</span>
                    <span>Novo contrato</span>
                </button>
            </div>

            {/* Compact KPI Strip */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 shrink-0">
                <button
                    type="button"
                    onClick={() => setStatusFilter('Todos')}
                    className={`bg-white rounded-xl border px-4 py-3 flex items-center justify-between text-left transition-colors ${
                        statusFilter === 'Todos'
                            ? 'border-navy ring-1 ring-navy/10'
                            : 'border-slate-200/80 hover:border-slate-300'
                    }`}
                >
                    <div>
                        <p className="text-[11.5px] font-medium text-slate-500">Total de contratos</p>
                        <p className="text-lg font-bold text-navy tabular-nums mt-0.5">{stats.total}</p>
                    </div>
                    <span className="material-symbols-outlined text-[20px] text-slate-400">description</span>
                </button>
                <button
                    type="button"
                    onClick={() => setStatusFilter(statusFilter === 'Ativo' ? 'Todos' : 'Ativo')}
                    className={`bg-white rounded-xl border px-4 py-3 flex items-center justify-between text-left transition-colors ${
                        statusFilter === 'Ativo'
                            ? 'border-emerald-400 ring-1 ring-emerald-500/15'
                            : 'border-slate-200/80 hover:border-slate-300'
                    }`}
                >
                    <div>
                        <p className="text-[11.5px] font-medium text-slate-500">Ativos agora</p>
                        <p className="text-lg font-bold text-navy tabular-nums mt-0.5">{stats.ativos}</p>
                    </div>
                    <span className="material-symbols-outlined text-[20px] text-emerald-600">check_circle</span>
                </button>
                <button
                    type="button"
                    onClick={() => setStatusFilter(statusFilter === 'Agendado' ? 'Todos' : 'Agendado')}
                    className={`bg-white rounded-xl border px-4 py-3 flex items-center justify-between text-left transition-colors ${
                        statusFilter === 'Agendado'
                            ? 'border-blue-400 ring-1 ring-blue-500/15'
                            : 'border-slate-200/80 hover:border-slate-300'
                    }`}
                >
                    <div>
                        <p className="text-[11.5px] font-medium text-slate-500">Agendados</p>
                        <p className="text-lg font-bold text-navy tabular-nums mt-0.5">{stats.agendados}</p>
                    </div>
                    <span className="material-symbols-outlined text-[20px] text-blue-600">event</span>
                </button>
                <button
                    type="button"
                    onClick={() =>
                        setStatusFilter(
                            statusFilter === 'Assinatura pendente' ? 'Todos' : 'Assinatura pendente'
                        )
                    }
                    className={`bg-white rounded-xl border px-4 py-3 flex items-center justify-between text-left transition-colors ${
                        statusFilter === 'Assinatura pendente'
                            ? 'border-amber-400 ring-1 ring-amber-500/15'
                            : 'border-slate-200/80 hover:border-slate-300'
                    }`}
                >
                    <div>
                        <p className="text-[11.5px] font-medium text-slate-500">Assinatura pendente</p>
                        <p className="text-lg font-bold text-navy tabular-nums mt-0.5">{stats.pendingSig}</p>
                    </div>
                    <span className={`material-symbols-outlined text-[20px] ${stats.pendingSig > 0 ? 'text-amber-500' : 'text-slate-400'}`}>
                        ink_pen
                    </span>
                </button>
            </div>

            {/* Toolbar */}
            <div className="bg-white rounded-xl border border-slate-200/80 p-2.5 flex flex-col md:flex-row items-stretch md:items-center justify-between gap-2.5 shrink-0">
                <div className="relative flex-1 max-w-md">
                    <span className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 text-[18px]">
                        search
                    </span>
                    <input
                        value={searchTerm}
                        onChange={(e) => setSearchTerm(e.target.value)}
                        className="w-full h-9 pl-9 pr-8 rounded-lg bg-slate-50/80 border border-slate-200/70 text-[13px] text-navy placeholder-slate-400 focus:outline-none focus:bg-white focus:border-slate-300 transition-colors"
                        placeholder="Buscar por número ou cliente..."
                    />
                </div>

                <div className="inline-flex items-center bg-slate-100/80 p-0.5 rounded-lg border border-slate-200/60 overflow-x-auto no-scrollbar">
                    {['Todos', 'Ativo', 'Agendado', 'Assinatura pendente', 'Finalizado', 'Cancelado'].map(status => (
                        <button
                            key={status}
                            onClick={() => setStatusFilter(status)}
                            className={`whitespace-nowrap px-3.5 py-2 md:py-1 rounded-lg md:rounded-md text-[12.5px] md:text-[12px] font-medium transition-all ${
                                statusFilter === status
                                    ? 'bg-white text-navy shadow-sm font-semibold'
                                    : 'text-slate-500 hover:text-navy'
                            }`}
                        >
                            {status}
                        </button>
                    ))}
                </div>
            </div>

            {/* Contracts Table / Cards */}
            {filteredContracts.length === 0 ? (
                <div className="flex-1 bg-white rounded-xl border border-slate-200/80 flex flex-col items-center justify-center py-16 px-4 text-center">
                    <div className="size-11 rounded-xl bg-slate-50 border border-slate-100 flex items-center justify-center text-slate-400 mb-3">
                        <span className="material-symbols-outlined text-[22px]">description</span>
                    </div>
                    <p className="text-[14px] font-semibold text-navy">Nenhum contrato encontrado</p>
                    <p className="text-[12.5px] text-slate-400 mt-1">
                        Ajuste os filtros ou crie um novo contrato.
                    </p>
                </div>
            ) : (
                <>
                    {/* Desktop Table */}
                    <div className="hidden md:flex flex-col flex-1 bg-white rounded-xl border border-slate-200/80 overflow-hidden min-h-0">
                        <div className="flex-1 overflow-auto">
                            <table className="w-full text-left border-collapse">
                                <thead className="sticky top-0 z-10 bg-slate-50/95 backdrop-blur-sm border-b border-slate-200/80">
                                    <tr>
                                        <th className="py-2.5 px-4 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                                            Contrato / Cliente
                                        </th>
                                        <th className="py-2.5 px-4 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                                            Itens
                                        </th>
                                        <th className="py-2.5 px-4 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                                            Período
                                        </th>
                                        <th className="py-2.5 px-4 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                                            Assinatura
                                        </th>
                                        <th className="py-2.5 px-4 text-[11px] font-semibold uppercase tracking-wider text-slate-400 text-right">
                                            Valor total
                                        </th>
                                        <th className="py-2.5 px-4 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                                            Status
                                        </th>
                                        <th className="py-2.5 px-4 text-[11px] font-semibold uppercase tracking-wider text-slate-400 text-right">
                                            Abrir
                                        </th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100">
                                    {filteredContracts.map((contract) => {
                                        const st = getStatusStyle(contract.status);
                                        const progress = getProgress(contract.startDate, contract.endDate);
                                        const clientName = getClientName(contract);
                                        const isSigned = (contract.lesseeSignature && contract.attendantSignature) || contract.isPhysicallySigned;
                                        const needsSig = !isSigned && (contract.status === 'Agendado' || contract.status === 'Ativo');

                                        return (
                                            <tr
                                                key={contract.id}
                                                onClick={() => setSelectedContract(contract)}
                                                className={`hover:bg-slate-50/80 transition-colors cursor-pointer group ${
                                                    selectedContract?.id === contract.id ? 'bg-primary/[0.04]' : ''
                                                }`}
                                            >
                                                <td className="py-3 px-4">
                                                    <div className="flex items-center gap-3">
                                                        <div className="size-9 rounded-lg bg-slate-100 text-navy flex items-center justify-center text-[11px] font-bold shrink-0">
                                                            {getInitials(clientName)}
                                                        </div>
                                                        <div className="min-w-0">
                                                            <p className="text-[13px] font-semibold text-navy truncate group-hover:text-primary transition-colors">
                                                                {clientName}
                                                            </p>
                                                            <p className="text-[11px] text-slate-400 tabular-nums">
                                                                #{getContractCode(contract)} · {contract.contractType || 'Aluguel'}
                                                            </p>
                                                        </div>
                                                    </div>
                                                </td>

                                                <td className="py-3 px-4 text-[12.5px] text-slate-600 tabular-nums">
                                                    {getContractItemCount(contract)} {getContractItemCount(contract) === 1 ? 'item' : 'itens'}
                                                </td>

                                                <td className="py-3 px-4 min-w-[180px]">
                                                    <div className="flex items-center justify-between text-[11.5px] text-slate-600 tabular-nums mb-1">
                                                        <span>
                                                            {(parseCalendarDate(contract.startDate) || new Date(0)).toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' })}
                                                        </span>
                                                        <span className="text-slate-300">→</span>
                                                        <span>
                                                            {(parseCalendarDate(contract.endDate) || new Date(0)).toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' })}
                                                        </span>
                                                    </div>
                                                    <div className="h-1 w-full bg-slate-100 rounded-full overflow-hidden">
                                                        <div className={`h-full ${st.bar}`} style={{ width: `${progress}%` }} />
                                                    </div>
                                                </td>

                                                <td className="py-3 px-4">
                                                    {isSigned ? (
                                                        <span className="inline-flex items-center gap-1 text-[11.5px] font-medium text-emerald-700">
                                                            <span className="material-symbols-outlined text-[14px]">check_circle</span>
                                                            Assinado
                                                        </span>
                                                    ) : needsSig ? (
                                                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-50 text-amber-700 text-[11px] font-medium">
                                                            <span className="material-symbols-outlined text-[13px]">pending</span>
                                                            Pendente
                                                        </span>
                                                    ) : (
                                                        <span className="text-[11.5px] text-slate-400">—</span>
                                                    )}
                                                </td>

                                                <td className="py-3 px-4 text-[13px] font-semibold text-navy text-right tabular-nums">
                                                    {formatBRL(contract.totalValue)}
                                                </td>

                                                <td className="py-3 px-4">
                                                    <span className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[11px] font-medium ${st.pill}`}>
                                                        <span className={`size-1.5 rounded-full ${st.dot}`} />
                                                        {contract.status}
                                                    </span>
                                                </td>

                                                <td className="py-3 px-4 text-right">
                                                    <span className="material-symbols-outlined text-[18px] text-slate-400 group-hover:text-navy transition-colors">
                                                        chevron_right
                                                    </span>
                                                </td>
                                            </tr>
                                        );
                                    })}
                                </tbody>
                            </table>
                        </div>
                    </div>

                    {/* Mobile Cards */}
                    <div className="grid md:hidden grid-cols-1 gap-3">
                        {filteredContracts.map((contract) => {
                            const st = getStatusStyle(contract.status);
                            const clientName = getClientName(contract);
                            const isSigned = (contract.lesseeSignature && contract.attendantSignature) || contract.isPhysicallySigned;
                            const needsSig = !isSigned && (contract.status === 'Agendado' || contract.status === 'Ativo');

                            return (
                                <div
                                    key={contract.id}
                                    onClick={() => setSelectedContract(contract)}
                                    className="bg-white rounded-xl border border-slate-200/80 p-4 space-y-3 cursor-pointer active:scale-[0.99] transition-transform"
                                >
                                    <div className="flex items-start justify-between gap-2">
                                        <div className="min-w-0">
                                            <p className="text-[13.5px] font-semibold text-navy truncate">{clientName}</p>
                                            <p className="text-[11px] text-slate-400 tabular-nums">
                                                #{getContractCode(contract)} · {getContractItemCount(contract)} {getContractItemCount(contract) === 1 ? 'item' : 'itens'}
                                            </p>
                                        </div>
                                        <span className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[11px] font-medium shrink-0 ${st.pill}`}>
                                            <span className={`size-1.5 rounded-full ${st.dot}`} />
                                            {contract.status}
                                        </span>
                                    </div>

                                    <div className="flex items-center justify-between text-[12px] text-slate-500 pt-2 border-t border-slate-100">
                                        <span className="tabular-nums">
                                            {formatDateBR(contract.startDate)} → {formatDateBR(contract.endDate)}
                                        </span>
                                        <span className="font-bold text-navy tabular-nums">{formatBRL(contract.totalValue)}</span>
                                    </div>

                                    {needsSig && (
                                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-50 text-amber-700 text-[11px] font-medium">
                                            <span className="material-symbols-outlined text-[13px]">pending</span>
                                            Assinatura pendente
                                        </span>
                                    )}
                                </div>
                            );
                        })}
                    </div>
                </>
            )}

            {/* Contract Views (Details or Print) */}
            {selectedContract && (
                viewMode === 'details' ? (
                    <ContractDetails
                        contract={selectedContract}
                        client={
                            clients.find(c => c.id === selectedContract.clientId) ||
                            ({ id: selectedContract.clientId, name: selectedContract.clientName || 'Cliente Removido', phone: 'N/A', email: 'N/A' } as any)
                        }
                        items={getResolvedContractItems(selectedContract)}
                        onClose={() => setSelectedContract(null)}
                        onPrint={() => setViewMode('print')}
                    />
                ) : (
                    <PrintableContract
                        contract={selectedContract}
                        client={
                            clients.find(c => c.id === selectedContract.clientId) ||
                            ({ id: selectedContract.clientId, name: selectedContract.clientName || 'Cliente Removido', phone: 'N/A', email: 'N/A' } as any)
                        }
                        items={getResolvedContractItems(selectedContract)}
                        onClose={() => setViewMode('details')}
                    />
                )
            )}
        </div>
    );
}
