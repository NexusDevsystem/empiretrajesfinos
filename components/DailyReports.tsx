import React, { useMemo, useState } from 'react';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { useApp } from '../contexts/AppContext';
import { usePrivacy } from '../contexts/PrivacyContext';
import {
    addDaysLocal,
    formatContractCode,
    formatDateBR,
    formatDateKey,
    getTodayLocalKey,
    parseCalendarDate,
} from '../utils/dateUtils';
import { Contract, Item } from '../types';

const SANITATION_BUFFER_DAYS = 2;
const OPERATIONAL_BLOCKED_STATUSES = ['Devolução', 'No Atelier', 'Na Lavanderia', 'Quarentena'];

interface CategoryStockSummary {
    category: string;
    totalUnits: number;
    rentedUnits: number;
    bufferOrBlockedUnits: number;
    residualAvailable: number;
    pickupsToday: number;
    returnsToday: number;
    dayRevenue: number;
    occupancyPct: number;
    occupiedDetails: { item: Item; reason: string; contract?: Contract; clientName?: string }[];
    availableItems: { item: Item; freeUnits: number }[];
}

export default function DailyReports() {
    const { items, contracts, clients, transactions, navigateTo, setSelectedContractId, openWizard } = useApp();
    const { hideValues, maskBRL } = usePrivacy();

    const todayKey = getTodayLocalKey();
    const [selectedDate, setSelectedDate] = useState<string>(todayKey);
    const [categorySearch, setCategorySearch] = useState('');
    const [inspectedCategory, setInspectedCategory] = useState<CategoryStockSummary | null>(null);

    const shiftDate = (delta: number) => {
        const parsed = parseCalendarDate(selectedDate) || new Date();
        const shifted = addDaysLocal(parsed, delta);
        setSelectedDate(formatDateKey(shifted));
    };

    const yesterdayKey = useMemo(() => {
        const parsed = parseCalendarDate(todayKey) || new Date();
        return formatDateKey(addDaysLocal(parsed, -1));
    }, [todayKey]);

    const clientNameMap = useMemo(() => {
        const map = new Map<string, string>();
        clients.forEach(c => map.set(c.id, c.name));
        return map;
    }, [clients]);

    // Contracts valid for financial & operational analysis (non-cancelled, non-draft)
    const validContracts = useMemo(
        () => contracts.filter(c => c.status !== 'Cancelado' && c.status !== 'Rascunho'),
        [contracts]
    );

    // Contracts initiated / delivered / sold on selectedDate (gross daily revenue attribution)
    const dayOriginatedContracts = useMemo(() => {
        return validContracts.filter(c => {
            const startKey = formatDateKey(c.startDate || c.eventDate);
            const eventKey = formatDateKey(c.eventDate);
            if (c.contractType === 'Venda') {
                return (eventKey || startKey) === selectedDate;
            }
            return startKey === selectedDate;
        });
    }, [validContracts, selectedDate]);

    // Contracts active across selectedDate (covering rental period start <= selectedDate <= end)
    const dayCoveringContracts = useMemo(() => {
        return validContracts.filter(c => {
            if (c.status === 'Finalizado') return false;
            const startKey = formatDateKey(c.startDate || c.eventDate);
            const endKey = c.contractType === 'Venda' ? startKey : formatDateKey(c.endDate || c.eventDate);
            if (!startKey || !endKey) return false;
            if (c.status === 'Ativo' && c.contractType !== 'Venda' && selectedDate === todayKey && todayKey > endKey) {
                return true;
            }
            return startKey <= selectedDate && endKey >= selectedDate;
        });
    }, [validContracts, selectedDate, todayKey]);

    // Manual transactions on selectedDate (excluding auto contract-linked income so no double count)
    const dayTransactions = useMemo(() => {
        return transactions.filter(t => formatDateKey(t.date) === selectedDate);
    }, [transactions, selectedDate]);

    // Daily Gross Revenue & Cash Aggregation
    const dailyFinance = useMemo(() => {
        const contractsGross = dayOriginatedContracts.reduce((sum, c) => sum + Number(c.totalValue || 0), 0);
        const contractsReceived = dayOriginatedContracts.reduce((sum, c) => sum + Number(c.paidAmount || 0), 0);
        const contractsPending = dayOriginatedContracts.reduce(
            (sum, c) => sum + Math.max(0, Number(c.totalValue || 0) - Number(c.paidAmount || 0)),
            0
        );

        const manualIncome = dayTransactions
            .filter(t => t.type === 'income' && !t.contractId && t.status !== 'pendente')
            .reduce((sum, t) => sum + Number(t.amount || 0), 0);

        const dayExpenses = dayTransactions
            .filter(t => t.type === 'expense' && t.status !== 'pendente')
            .reduce((sum, t) => sum + Number(t.amount || 0), 0);

        const grossRevenue = contractsGross + manualIncome;
        const totalReceived = contractsReceived + manualIncome;

        // Segregate by Event Type (Ternos/Social, Casamento, Formatura, Debutante, etc.)
        const eventMap = new Map<string, { label: string; count: number; gross: number; pieces: number }>();
        dayOriginatedContracts.forEach(c => {
            const label = (c.eventType || (c.contractType === 'Venda' ? 'Venda Avulsa' : 'Locação Geral')).trim();
            const current = eventMap.get(label) || { label, count: 0, gross: 0, pieces: 0 };
            current.count += 1;
            current.gross += Number(c.totalValue || 0);
            current.pieces += (c.items?.length || 0) + (c.saleItems?.length || 0);
            eventMap.set(label, current);
        });

        const byEventType = Array.from(eventMap.values()).sort((a, b) => b.gross - a.gross);

        return {
            grossRevenue,
            totalReceived,
            contractsPending,
            dayExpenses,
            ordersCount: dayOriginatedContracts.length,
            activeOnDateCount: dayCoveringContracts.length,
            byEventType,
        };
    }, [dayOriginatedContracts, dayCoveringContracts, dayTransactions]);

    // Category-Level Volume & Real-Time Residual Inventory Balance for selectedDate
    const categoryAnalysis = useMemo(() => {
        const evalDate = parseCalendarDate(selectedDate) || new Date();
        const isToday = selectedDate === todayKey;

        const map = new Map<string, CategoryStockSummary>();

        const ensureCategory = (catName: string): CategoryStockSummary => {
            const key = catName.trim() || 'Sem categoria';
            let entry = map.get(key);
            if (!entry) {
                entry = {
                    category: key,
                    totalUnits: 0,
                    rentedUnits: 0,
                    bufferOrBlockedUnits: 0,
                    residualAvailable: 0,
                    pickupsToday: 0,
                    returnsToday: 0,
                    dayRevenue: 0,
                    occupancyPct: 0,
                    occupiedDetails: [],
                    availableItems: [],
                };
                map.set(key, entry);
            }
            return entry;
        };

        items.forEach(item => {
            const totalQty = item.totalQuantity ?? 1;
            if (item.status === 'Vendido' || totalQty <= 0) return;

            const summary = ensureCategory(item.type || 'Outros');
            summary.totalUnits += totalQty;

            const physicallyBlocked = isToday && OPERATIONAL_BLOCKED_STATUSES.includes(item.status) ? 1 : 0;
            let rentedOnDate = 0;
            let bufferOnDate = 0;

            validContracts.forEach(c => {
                if (c.status === 'Finalizado') return;
                const allIds = [...(c.items || []), ...(c.saleItems || [])];
                const unitsInContract = allIds.filter(id => id === item.id).length;
                if (unitsInContract === 0) return;

                const startStr = formatDateKey(c.startDate || c.eventDate);
                const endStr = formatDateKey(c.endDate || c.eventDate);
                const startDateObj = parseCalendarDate(startStr);
                const endDateObj = parseCalendarDate(endStr);
                if (!startDateObj || !endDateObj) return;

                const clientName = clientNameMap.get(c.clientId) || c.clientName || 'Cliente';

                if (c.contractType === 'Venda') {
                    if (selectedDate >= startStr) {
                        rentedOnDate += unitsInContract;
                        summary.occupiedDetails.push({
                            item,
                            reason: `Venda (#${formatContractCode(c)})`,
                            contract: c,
                            clientName,
                        });
                    }
                    if (startStr === selectedDate) {
                        summary.pickupsToday += unitsInContract;
                        summary.dayRevenue += Number(item.salePrice || item.price || 0) * unitsInContract;
                    }
                    return;
                }

                const bufferEnd = addDaysLocal(endDateObj, SANITATION_BUFFER_DAYS);
                const isOverdueActive = c.status === 'Ativo' && isToday && evalDate > endDateObj;

                if ((evalDate >= startDateObj && evalDate <= endDateObj) || isOverdueActive) {
                    rentedOnDate += unitsInContract;
                    summary.occupiedDetails.push({
                        item,
                        reason: isOverdueActive
                            ? `Atrasado (#${formatContractCode(c)})`
                            : `Locação ${formatDateBR(startStr)}–${formatDateBR(endStr)}`,
                        contract: c,
                        clientName,
                    });
                } else if (evalDate > endDateObj && evalDate <= bufferEnd) {
                    bufferOnDate += unitsInContract;
                    summary.occupiedDetails.push({
                        item,
                        reason: `Higienização (+2d · #${formatContractCode(c)})`,
                        contract: c,
                        clientName,
                    });
                }

                if (startStr === selectedDate) {
                    summary.pickupsToday += unitsInContract;
                    summary.dayRevenue += Number(item.price || 0) * unitsInContract;
                }
                if (endStr === selectedDate) {
                    summary.returnsToday += unitsInContract;
                }
            });

            if (physicallyBlocked > 0) {
                summary.occupiedDetails.push({
                    item,
                    reason: item.status,
                });
            }

            const totalOccupiedForItem = Math.min(totalQty, rentedOnDate + bufferOnDate + physicallyBlocked);
            const freeUnits = Math.max(0, totalQty - totalOccupiedForItem);

            summary.rentedUnits += rentedOnDate;
            summary.bufferOrBlockedUnits += bufferOnDate + physicallyBlocked;
            summary.residualAvailable += freeUnits;

            if (freeUnits > 0) {
                summary.availableItems.push({ item, freeUnits });
            }
        });

        const list = Array.from(map.values()).map(cat => ({
            ...cat,
            occupancyPct:
                cat.totalUnits > 0
                    ? Math.min(100, Math.round(((cat.totalUnits - cat.residualAvailable) / cat.totalUnits) * 100))
                    : 0,
        }));

        list.sort((a, b) => b.rentedUnits - a.rentedUnits || b.totalUnits - a.totalUnits);

        const totals = list.reduce(
            (acc, c) => {
                acc.totalUnits += c.totalUnits;
                acc.rentedUnits += c.rentedUnits;
                acc.bufferOrBlockedUnits += c.bufferOrBlockedUnits;
                acc.residualAvailable += c.residualAvailable;
                acc.pickupsToday += c.pickupsToday;
                acc.returnsToday += c.returnsToday;
                return acc;
            },
            {
                totalUnits: 0,
                rentedUnits: 0,
                bufferOrBlockedUnits: 0,
                residualAvailable: 0,
                pickupsToday: 0,
                returnsToday: 0,
            }
        );

        const globalOccupancyPct =
            totals.totalUnits > 0
                ? Math.min(100, Math.round(((totals.totalUnits - totals.residualAvailable) / totals.totalUnits) * 100))
                : 0;

        return { list, totals, globalOccupancyPct };
    }, [items, validContracts, selectedDate, todayKey, clientNameMap]);

    const filteredCategories = useMemo(() => {
        const q = categorySearch.trim().toLowerCase();
        if (!q) return categoryAnalysis.list;
        return categoryAnalysis.list.filter(c => c.category.toLowerCase().includes(q));
    }, [categoryAnalysis.list, categorySearch]);

    const handleExportPDF = () => {
        const doc = new jsPDF();
        const dateLabel = formatDateBR(selectedDate);

        doc.setFillColor(15, 23, 42);
        doc.rect(0, 0, 210, 36, 'F');
        doc.setTextColor(255, 255, 255);
        doc.setFontSize(18);
        doc.setFont('helvetica', 'bold');
        doc.text('EMPIRE TRAJES FINOS', 14, 17);
        doc.setFontSize(10);
        doc.setFont('helvetica', 'normal');
        doc.text(`RELATÓRIO DIÁRIO E FLUXO DE ESTOQUE · DATA: ${dateLabel}`, 14, 26);

        autoTable(doc, {
            startY: 44,
            head: [['Indicador do Dia', 'Consolidado']],
            body: [
                ['Faturamento Bruto do Dia', `R$ ${dailyFinance.grossRevenue.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}`],
                ['Total Recebido (Entradas)', `R$ ${dailyFinance.totalReceived.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}`],
                ['Saldo Pendente (Pedidos do Dia)', `R$ ${dailyFinance.contractsPending.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}`],
                ['Pedidos Iniciados / Vendas no Dia', String(dailyFinance.ordersCount)],
                ['Acervo Total / Saldo Residual Disponível', `${categoryAnalysis.totals.totalUnits} / ${categoryAnalysis.totals.residualAvailable} peças (${categoryAnalysis.globalOccupancyPct}% ocupado)`],
            ],
            theme: 'striped',
            headStyles: { fillColor: [15, 23, 42] },
            styles: { fontSize: 9.5 },
        });

        doc.setTextColor(15, 23, 42);
        doc.setFontSize(12);
        doc.setFont('helvetica', 'bold');
        doc.text('Volumetria e Saldo Residual por Categoria', 14, (doc as any).lastAutoTable.finalY + 12);

        autoTable(doc, {
            startY: (doc as any).lastAutoTable.finalY + 16,
            head: [['Categoria', 'Acervo', 'Alugadas', 'Hig./Manut.', 'Saldo Residual', 'Ocupação', 'Fat. Categoria']],
            body: categoryAnalysis.list.map(c => [
                c.category,
                String(c.totalUnits),
                String(c.rentedUnits),
                String(c.bufferOrBlockedUnits),
                String(c.residualAvailable),
                `${c.occupancyPct}%`,
                `R$ ${c.dayRevenue.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}`,
            ]),
            headStyles: { fillColor: [15, 23, 42] },
            styles: { fontSize: 8.5 },
        });

        doc.save(`Relatorio_Diario_${selectedDate}.pdf`);
    };

    const handleExportCSV = () => {
        const header = ['Categoria', 'Total Acervo', 'Alugadas na Data', 'Higienizacao/Operacional', 'Saldo Residual Disponivel', 'Ocupacao (%)', 'Retiradas Dia', 'Devolucoes Dia', 'Faturamento Dia (BRL)'];
        const rows = categoryAnalysis.list.map(c => [
            `"${c.category.replace(/"/g, '""')}"`,
            c.totalUnits,
            c.rentedUnits,
            c.bufferOrBlockedUnits,
            c.residualAvailable,
            c.occupancyPct,
            c.pickupsToday,
            c.returnsToday,
            c.dayRevenue.toFixed(2),
        ]);
        const csv = '\uFEFF' + [header.join(';'), ...rows.map(r => r.join(';'))].join('\n');
        const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.setAttribute('download', `Relatorio_Diario_${selectedDate}.csv`);
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        URL.revokeObjectURL(url);
    };

    return (
        <div className="w-full flex flex-col gap-4 pb-10 animate-in fade-in duration-500">
            {/* Page Header */}
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                <div>
                    <h1 className="text-xl font-bold tracking-tight text-navy">
                        Relatórios Diários & Fluxo de Estoque
                    </h1>
                    <p className="text-[13px] text-slate-500 mt-0.5">
                        Consolidação de faturamento bruto diário, locações por categoria e saldo residual em tempo real
                    </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                    <button
                        type="button"
                        onClick={handleExportCSV}
                        className="h-10 sm:h-9 px-3 rounded-xl sm:rounded-lg bg-white border border-slate-200 text-slate-700 hover:text-navy hover:bg-slate-50 active:scale-95 text-[12.5px] font-medium inline-flex items-center gap-1.5 transition-all"
                    >
                        <span className="material-symbols-outlined text-[16px] text-slate-500">table_view</span>
                        Excel / CSV
                    </button>
                    <button
                        type="button"
                        onClick={handleExportPDF}
                        className="h-10 sm:h-9 px-3.5 rounded-xl sm:rounded-lg bg-[#111827] text-white hover:bg-[#1f2937] active:scale-95 text-[12.5px] font-semibold inline-flex items-center gap-1.5 transition-all"
                    >
                        <span className="material-symbols-outlined text-[16px]">download</span>
                        Exportar PDF
                    </button>
                </div>
            </div>

            {/* Date Consultation Toolbar */}
            <div className="bg-white rounded-xl border border-slate-200/80 p-3 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5">
                <div className="flex flex-wrap items-center gap-2">
                    <div className="flex items-center bg-slate-50/80 border border-slate-200/80 rounded-lg h-10 sm:h-9 px-1">
                        <button
                            type="button"
                            onClick={() => shiftDate(-1)}
                            className="size-8 sm:size-7 rounded-md hover:bg-white text-slate-500 hover:text-navy flex items-center justify-center transition-colors"
                            title="Dia anterior"
                        >
                            <span className="material-symbols-outlined text-[18px]">chevron_left</span>
                        </button>
                        <input
                            type="date"
                            value={selectedDate}
                            onChange={e => e.target.value && setSelectedDate(e.target.value)}
                            className="bg-transparent px-2 text-[13px] font-semibold text-navy outline-none tabular-nums cursor-pointer"
                        />
                        <button
                            type="button"
                            onClick={() => shiftDate(1)}
                            className="size-8 sm:size-7 rounded-md hover:bg-white text-slate-500 hover:text-navy flex items-center justify-center transition-colors"
                            title="Próximo dia"
                        >
                            <span className="material-symbols-outlined text-[18px]">chevron_right</span>
                        </button>
                    </div>

                    <button
                        type="button"
                        onClick={() => setSelectedDate(todayKey)}
                        className={`h-10 sm:h-9 px-3 rounded-lg text-[12px] font-semibold border transition-colors ${
                            selectedDate === todayKey
                                ? 'bg-[#111827] text-white border-[#111827]'
                                : 'bg-white text-slate-600 border-slate-200 hover:text-navy'
                        }`}
                    >
                        Hoje
                    </button>
                    <button
                        type="button"
                        onClick={() => setSelectedDate(yesterdayKey)}
                        className={`h-10 sm:h-9 px-3 rounded-lg text-[12px] font-semibold border transition-colors ${
                            selectedDate === yesterdayKey
                                ? 'bg-[#111827] text-white border-[#111827]'
                                : 'bg-white text-slate-600 border-slate-200 hover:text-navy'
                        }`}
                    >
                        Ontem
                    </button>
                </div>

                <div className="text-[12px] text-slate-500 flex items-center gap-2 px-1">
                    <span className="size-2 rounded-full bg-emerald-500" />
                    <span>
                        Data consultada: <strong className="text-navy tabular-nums">{formatDateBR(selectedDate)}</strong>
                    </span>
                </div>
            </div>

            {/* 4 Consolidated Daily KPIs */}
            <div className="grid grid-cols-2 xl:grid-cols-4 gap-3 sm:gap-4">
                <div className="bg-white rounded-xl border border-slate-200/80 p-4">
                    <div className="flex items-center justify-between gap-2">
                        <span className="text-[11.5px] sm:text-[12px] font-medium text-slate-500">
                            Faturamento bruto (dia)
                        </span>
                        <span className="material-symbols-outlined text-[18px] text-emerald-600">payments</span>
                    </div>
                    <p className="mt-2 text-lg sm:text-2xl font-bold text-navy tabular-nums truncate">
                        {maskBRL(dailyFinance.grossRevenue)}
                    </p>
                    <p className="mt-1 text-[11px] text-slate-400 tabular-nums">
                        {dailyFinance.ordersCount} {dailyFinance.ordersCount === 1 ? 'pedido no dia' : 'pedidos no dia'}
                    </p>
                </div>

                <div className="bg-white rounded-xl border border-slate-200/80 p-4">
                    <div className="flex items-center justify-between gap-2">
                        <span className="text-[11.5px] sm:text-[12px] font-medium text-slate-500">
                            Recebido / Entradas
                        </span>
                        <span className="material-symbols-outlined text-[18px] text-navy">account_balance_wallet</span>
                    </div>
                    <p className="mt-2 text-lg sm:text-2xl font-bold text-navy tabular-nums truncate">
                        {maskBRL(dailyFinance.totalReceived)}
                    </p>
                    <p className="mt-1 text-[11px] text-slate-400 tabular-nums truncate">
                        Pendente: <span className="font-semibold text-slate-600">{maskBRL(dailyFinance.contractsPending)}</span>
                    </p>
                </div>

                <div className="bg-white rounded-xl border border-slate-200/80 p-4">
                    <div className="flex items-center justify-between gap-2">
                        <span className="text-[11.5px] sm:text-[12px] font-medium text-slate-500">
                            Peças locadas na data
                        </span>
                        <span className="material-symbols-outlined text-[18px] text-amber-600">checkroom</span>
                    </div>
                    <p className="mt-2 text-lg sm:text-2xl font-bold text-navy tabular-nums">
                        {categoryAnalysis.totals.rentedUnits}
                        <span className="text-[13px] font-medium text-slate-400 ml-1.5">
                            / {categoryAnalysis.totals.totalUnits}
                        </span>
                    </p>
                    <p className="mt-1 text-[11px] text-slate-400 tabular-nums">
                        {categoryAnalysis.totals.pickupsToday} saída(s) · {categoryAnalysis.totals.returnsToday} retorno(s)
                    </p>
                </div>

                <div className="bg-white rounded-xl border border-slate-200/80 p-4">
                    <div className="flex items-center justify-between gap-2">
                        <span className="text-[11.5px] sm:text-[12px] font-medium text-slate-500">
                            Saldo residual livre
                        </span>
                        <span className="material-symbols-outlined text-[18px] text-emerald-600">inventory_2</span>
                    </div>
                    <p className="mt-2 text-lg sm:text-2xl font-bold text-emerald-700 tabular-nums">
                        {categoryAnalysis.totals.residualAvailable} peças
                    </p>
                    <div className="mt-2 flex items-center gap-2">
                        <div className="flex-1 h-1.5 rounded-full bg-slate-100 overflow-hidden">
                            <div
                                className="h-full bg-[#111827] rounded-full transition-all duration-300"
                                style={{ width: `${categoryAnalysis.globalOccupancyPct}%` }}
                            />
                        </div>
                        <span className="text-[10.5px] font-semibold text-slate-500 tabular-nums">
                            {hideValues ? '••%' : `${categoryAnalysis.globalOccupancyPct}%`} ocup.
                        </span>
                    </div>
                </div>
            </div>

            {/* Category Volume & Real-Time Residual Inventory */}
            <div className="bg-white rounded-xl border border-slate-200/80 overflow-hidden">
                <div className="px-4 sm:px-5 py-3.5 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                        <h2 className="text-[14.5px] font-bold text-navy">
                            Volumetria por Categoria & Saldo Residual Disponível
                        </h2>
                        <p className="text-[12px] text-slate-400">
                            Toque em uma categoria para visualizar peças locadas e o saldo livre restante
                        </p>
                    </div>
                    <div className="relative w-full sm:w-64">
                        <span className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 text-[17px]">
                            search
                        </span>
                        <input
                            value={categorySearch}
                            onChange={e => setCategorySearch(e.target.value)}
                            placeholder="Filtrar categoria (Terno, Vestido...)"
                            className="w-full h-9 pl-9 pr-3 rounded-lg bg-slate-50/80 border border-slate-200/80 text-[12.5px] text-navy placeholder-slate-400 outline-none focus:bg-white focus:border-slate-300"
                        />
                    </div>
                </div>

                {/* Mobile Cards View */}
                <div className="md:hidden divide-y divide-slate-100">
                    {filteredCategories.length === 0 ? (
                        <p className="p-8 text-center text-[13px] text-slate-400">
                            Nenhuma categoria encontrada.
                        </p>
                    ) : (
                        filteredCategories.map(cat => (
                            <div
                                key={cat.category}
                                onClick={() => setInspectedCategory(cat)}
                                className="p-4 space-y-2.5 active:bg-slate-50 transition-colors cursor-pointer"
                            >
                                <div className="flex items-center justify-between gap-2">
                                    <div>
                                        <p className="text-[14px] font-bold text-navy">{cat.category}</p>
                                        <p className="text-[11px] text-slate-400 tabular-nums">
                                            Acervo: {cat.totalUnits} · Fat. dia: {maskBRL(cat.dayRevenue)}
                                        </p>
                                    </div>
                                    <span
                                        className={`px-2.5 py-1 rounded-full text-[11.5px] font-bold tabular-nums ${
                                            cat.residualAvailable > 0
                                                ? 'bg-emerald-50 text-emerald-700'
                                                : 'bg-red-50 text-red-700'
                                        }`}
                                    >
                                        {cat.residualAvailable} livre(s)
                                    </span>
                                </div>

                                <div className="grid grid-cols-3 gap-2 text-center bg-slate-50/80 rounded-lg p-2 border border-slate-100">
                                    <div>
                                        <p className="text-[10px] text-slate-400 uppercase font-semibold">Locadas</p>
                                        <p className="text-[13px] font-bold text-navy tabular-nums">{cat.rentedUnits}</p>
                                    </div>
                                    <div>
                                        <p className="text-[10px] text-slate-400 uppercase font-semibold">Hig./Oper.</p>
                                        <p className="text-[13px] font-bold text-amber-700 tabular-nums">
                                            {cat.bufferOrBlockedUnits}
                                        </p>
                                    </div>
                                    <div>
                                        <p className="text-[10px] text-slate-400 uppercase font-semibold">Ocupação</p>
                                        <p className="text-[13px] font-bold text-navy tabular-nums">
                                            {cat.occupancyPct}%
                                        </p>
                                    </div>
                                </div>
                            </div>
                        ))
                    )}
                </div>

                {/* Desktop Table View */}
                <div className="hidden md:block overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                        <thead className="bg-slate-50/90 border-b border-slate-200/80">
                            <tr>
                                <th className="py-2.5 px-4 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                                    Categoria
                                </th>
                                <th className="py-2.5 px-4 text-[11px] font-semibold uppercase tracking-wider text-slate-400 text-right">
                                    Total Acervo
                                </th>
                                <th className="py-2.5 px-4 text-[11px] font-semibold uppercase tracking-wider text-slate-400 text-right">
                                    Locadas na Data
                                </th>
                                <th className="py-2.5 px-4 text-[11px] font-semibold uppercase tracking-wider text-slate-400 text-right">
                                    Hig. / Oper.
                                </th>
                                <th className="py-2.5 px-4 text-[11px] font-semibold uppercase tracking-wider text-slate-400 text-right">
                                    Saldo Residual
                                </th>
                                <th className="py-2.5 px-4 text-[11px] font-semibold uppercase tracking-wider text-slate-400 w-40">
                                    Ocupação
                                </th>
                                <th className="py-2.5 px-4 text-[11px] font-semibold uppercase tracking-wider text-slate-400 text-right">
                                    Fat. Categoria (Dia)
                                </th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                            {filteredCategories.length === 0 ? (
                                <tr>
                                    <td colSpan={7} className="py-10 text-center text-[13px] text-slate-400">
                                        Nenhuma categoria encontrada.
                                    </td>
                                </tr>
                            ) : (
                                filteredCategories.map(cat => (
                                    <tr
                                        key={cat.category}
                                        onClick={() => setInspectedCategory(cat)}
                                        className="hover:bg-slate-50/80 transition-colors cursor-pointer group"
                                    >
                                        <td className="py-3 px-4">
                                            <div className="flex items-center gap-2">
                                                <span className="text-[13px] font-semibold text-navy group-hover:text-primary transition-colors">
                                                    {cat.category}
                                                </span>
                                                {(cat.pickupsToday > 0 || cat.returnsToday > 0) && (
                                                    <span className="text-[10.5px] px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 tabular-nums">
                                                        {cat.pickupsToday > 0 ? `+${cat.pickupsToday} saídas` : ''}
                                                        {cat.pickupsToday > 0 && cat.returnsToday > 0 ? ' · ' : ''}
                                                        {cat.returnsToday > 0 ? `${cat.returnsToday} ret.` : ''}
                                                    </span>
                                                )}
                                            </div>
                                        </td>
                                        <td className="py-3 px-4 text-[13px] font-medium text-slate-600 text-right tabular-nums">
                                            {cat.totalUnits}
                                        </td>
                                        <td className="py-3 px-4 text-[13px] font-semibold text-navy text-right tabular-nums">
                                            {cat.rentedUnits}
                                        </td>
                                        <td className="py-3 px-4 text-[13px] text-amber-700 font-medium text-right tabular-nums">
                                            {cat.bufferOrBlockedUnits}
                                        </td>
                                        <td className="py-3 px-4 text-right">
                                            <span
                                                className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[12px] font-bold tabular-nums ${
                                                    cat.residualAvailable > 0
                                                        ? 'bg-emerald-50 text-emerald-700'
                                                        : 'bg-red-50 text-red-700'
                                                }`}
                                            >
                                                {cat.residualAvailable} livre(s)
                                            </span>
                                        </td>
                                        <td className="py-3 px-4">
                                            <div className="flex items-center gap-2">
                                                <div className="flex-1 h-1.5 rounded-full bg-slate-100 overflow-hidden">
                                                    <div
                                                        className="h-full bg-[#111827] rounded-full"
                                                        style={{ width: `${cat.occupancyPct}%` }}
                                                    />
                                                </div>
                                                <span className="text-[11.5px] font-semibold text-slate-500 tabular-nums w-8 text-right">
                                                    {cat.occupancyPct}%
                                                </span>
                                            </div>
                                        </td>
                                        <td className="py-3 px-4 text-[13px] font-semibold text-navy text-right tabular-nums">
                                            {maskBRL(cat.dayRevenue)}
                                        </td>
                                    </tr>
                                ))
                            )}
                        </tbody>
                    </table>
                </div>
            </div>

            {/* Bottom Split: Breakdown by Event Segment + Day Contracts */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
                <div className="lg:col-span-5 bg-white rounded-xl border border-slate-200/80 overflow-hidden flex flex-col">
                    <div className="px-5 py-3.5 border-b border-slate-100">
                        <h3 className="text-[14px] font-bold text-navy">Faturamento por Segmento / Evento</h3>
                        <p className="text-[11.5px] text-slate-400">
                            Distribuição dos pedidos iniciados em {formatDateBR(selectedDate)}
                        </p>
                    </div>
                    <div className="divide-y divide-slate-100 flex-1">
                        {dailyFinance.byEventType.length === 0 ? (
                            <p className="p-8 text-center text-[12.5px] text-slate-400">
                                Nenhum pedido iniciado nesta data.
                            </p>
                        ) : (
                            dailyFinance.byEventType.map(seg => (
                                <div key={seg.label} className="px-5 py-3 flex items-center justify-between gap-3">
                                    <div>
                                        <p className="text-[13px] font-semibold text-navy">{seg.label}</p>
                                        <p className="text-[11px] text-slate-400 tabular-nums">
                                            {seg.count} {seg.count === 1 ? 'contrato' : 'contratos'} · {seg.pieces}{' '}
                                            {seg.pieces === 1 ? 'peça' : 'peças'}
                                        </p>
                                    </div>
                                    <span className="text-[13.5px] font-bold text-navy tabular-nums">
                                        {maskBRL(seg.gross)}
                                    </span>
                                </div>
                            ))
                        )}
                    </div>
                </div>

                <div className="lg:col-span-7 bg-white rounded-xl border border-slate-200/80 overflow-hidden flex flex-col">
                    <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between">
                        <div>
                            <h3 className="text-[14px] font-bold text-navy">Pedidos & Locações do Dia</h3>
                            <p className="text-[11.5px] text-slate-400">
                                Contratos com saída, venda ou atendimento ativo em {formatDateBR(selectedDate)}
                            </p>
                        </div>
                        <span className="text-[11.5px] font-semibold text-slate-500 tabular-nums">
                            {dayOriginatedContracts.length} no dia
                        </span>
                    </div>
                    <div className="divide-y divide-slate-100 max-h-80 overflow-y-auto">
                        {dayOriginatedContracts.length === 0 ? (
                            <p className="p-8 text-center text-[12.5px] text-slate-400">
                                Nenhum contrato registrado para esta data.
                            </p>
                        ) : (
                            dayOriginatedContracts.map(c => {
                                const cName = clientNameMap.get(c.clientId) || c.clientName || 'Cliente';
                                const itemCount = (c.items?.length || 0) + (c.saleItems?.length || 0);
                                return (
                                    <button
                                        key={c.id}
                                        type="button"
                                        onClick={() => {
                                            setSelectedContractId(c.id);
                                            navigateTo('contracts');
                                        }}
                                        className="w-full text-left px-5 py-3 hover:bg-slate-50 transition-colors flex items-center justify-between gap-3"
                                    >
                                        <div className="min-w-0">
                                            <div className="flex items-center gap-2">
                                                <p className="text-[13px] font-semibold text-navy truncate">{cName}</p>
                                                <span className="px-1.5 py-0.5 rounded bg-slate-100 text-[10px] font-semibold text-slate-600 shrink-0">
                                                    {c.eventType || c.contractType}
                                                </span>
                                            </div>
                                            <p className="text-[11px] text-slate-400 tabular-nums mt-0.5">
                                                #{formatContractCode(c)} · {itemCount}{' '}
                                                {itemCount === 1 ? 'peça' : 'peças'} · {c.status}
                                            </p>
                                        </div>
                                        <div className="text-right shrink-0">
                                            <p className="text-[13px] font-bold text-navy tabular-nums">
                                                {maskBRL(c.totalValue)}
                                            </p>
                                            <p className="text-[10.5px] text-emerald-700 tabular-nums">
                                                Rec.: {maskBRL(c.paidAmount || 0)}
                                            </p>
                                        </div>
                                    </button>
                                );
                            })
                        )}
                    </div>
                </div>
            </div>

            {/* Category Drill-Down Modal */}
            {inspectedCategory && (
                <div
                    className="fixed inset-0 z-50 flex items-end md:items-center justify-center bg-slate-950/45 backdrop-blur-[2px] p-0 md:p-4 animate-in fade-in duration-200"
                    onClick={() => setInspectedCategory(null)}
                >
                    <div
                        className="bg-white w-full md:max-w-3xl max-h-[90vh] rounded-t-2xl md:rounded-2xl border border-slate-200 shadow-2xl overflow-hidden flex flex-col animate-in slide-in-from-bottom-4 md:zoom-in-95 duration-200"
                        onClick={e => e.stopPropagation()}
                    >
                        <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between gap-3">
                            <div>
                                <span className="text-[10.5px] font-semibold uppercase tracking-wider text-slate-400">
                                    Fluxo de Estoque · {formatDateBR(selectedDate)}
                                </span>
                                <h3 className="text-[17px] font-bold text-navy">{inspectedCategory.category}</h3>
                            </div>
                            <button
                                type="button"
                                onClick={() => setInspectedCategory(null)}
                                className="size-9 rounded-lg flex items-center justify-center text-slate-400 hover:text-navy hover:bg-slate-100 transition-colors"
                            >
                                <span className="material-symbols-outlined text-[20px]">close</span>
                            </button>
                        </div>

                        <div className="p-5 space-y-5 overflow-y-auto flex-1">
                            <div className="grid grid-cols-3 gap-2.5">
                                <div className="rounded-xl border border-slate-200/80 p-3 bg-slate-50/70">
                                    <p className="text-[10.5px] text-slate-400 uppercase font-semibold">Total Acervo</p>
                                    <p className="text-lg font-bold text-navy tabular-nums mt-0.5">
                                        {inspectedCategory.totalUnits}
                                    </p>
                                </div>
                                <div className="rounded-xl border border-slate-200/80 p-3 bg-white">
                                    <p className="text-[10.5px] text-slate-400 uppercase font-semibold">Ocupadas</p>
                                    <p className="text-lg font-bold text-amber-700 tabular-nums mt-0.5">
                                        {inspectedCategory.rentedUnits + inspectedCategory.bufferOrBlockedUnits}
                                    </p>
                                </div>
                                <div className="rounded-xl border border-emerald-200 p-3 bg-emerald-50/50">
                                    <p className="text-[10.5px] text-emerald-700 uppercase font-semibold">Saldo Residual</p>
                                    <p className="text-lg font-bold text-emerald-700 tabular-nums mt-0.5">
                                        {inspectedCategory.residualAvailable} livre(s)
                                    </p>
                                </div>
                            </div>

                            {/* Occupied Pieces */}
                            <div>
                                <h4 className="text-[11.5px] font-bold uppercase tracking-wider text-slate-500 mb-2">
                                    Peças ocupadas / em higienização ({inspectedCategory.occupiedDetails.length})
                                </h4>
                                {inspectedCategory.occupiedDetails.length === 0 ? (
                                    <p className="p-4 rounded-xl bg-slate-50 border border-slate-100 text-[12.5px] text-slate-400 text-center">
                                        Nenhuma peça desta categoria está ocupada nesta data.
                                    </p>
                                ) : (
                                    <div className="rounded-xl border border-slate-200/80 divide-y divide-slate-100">
                                        {inspectedCategory.occupiedDetails.map((occ, idx) => (
                                            <div key={idx} className="p-3 flex items-center justify-between gap-3">
                                                <div className="min-w-0">
                                                    <p className="text-[13px] font-semibold text-navy truncate">
                                                        {occ.item.name} · Tam {occ.item.size}
                                                    </p>
                                                    <p className="text-[11.5px] text-slate-500 truncate">
                                                        {occ.clientName ? `${occ.clientName} · ` : ''}
                                                        {occ.reason}
                                                    </p>
                                                </div>
                                                {occ.contract && (
                                                    <button
                                                        type="button"
                                                        onClick={() => {
                                                            setInspectedCategory(null);
                                                            setSelectedContractId(occ.contract!.id);
                                                            navigateTo('contracts');
                                                        }}
                                                        className="h-8 px-2.5 rounded-lg border border-slate-200 text-[11.5px] font-semibold text-navy hover:bg-slate-50 shrink-0"
                                                    >
                                                        Ver contrato
                                                    </button>
                                                )}
                                            </div>
                                        ))}
                                    </div>
                                )}
                            </div>

                            {/* Residual Available Stock */}
                            <div>
                                <h4 className="text-[11.5px] font-bold uppercase tracking-wider text-emerald-700 mb-2">
                                    Saldo residual disponível para locação ({inspectedCategory.residualAvailable} un.)
                                </h4>
                                {inspectedCategory.availableItems.length === 0 ? (
                                    <p className="p-4 rounded-xl bg-red-50/60 border border-red-100 text-[12.5px] text-red-700 text-center">
                                        Categoria esgotada para a data consultada.
                                    </p>
                                ) : (
                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                                        {inspectedCategory.availableItems.map(({ item, freeUnits }) => (
                                            <div
                                                key={item.id}
                                                className="rounded-xl border border-slate-200/80 p-2.5 flex items-center justify-between gap-2.5"
                                            >
                                                <div className="flex items-center gap-2.5 min-w-0">
                                                    <div
                                                        className="size-10 rounded-lg bg-slate-100 bg-cover bg-center border border-slate-200 shrink-0"
                                                        style={{ backgroundImage: `url('${item.img}')` }}
                                                    />
                                                    <div className="min-w-0">
                                                        <p className="text-[12.5px] font-semibold text-navy truncate">
                                                            {item.name}
                                                        </p>
                                                        <p className="text-[11px] text-slate-500 tabular-nums">
                                                            Tam {item.size} · {freeUnits} livre(s) · {maskBRL(item.price)}
                                                        </p>
                                                    </div>
                                                </div>
                                                <button
                                                    type="button"
                                                    onClick={() => {
                                                        setInspectedCategory(null);
                                                        openWizard({
                                                            itemIds: [item.id],
                                                            startDate: selectedDate,
                                                            endDate: formatDateKey(
                                                                addDaysLocal(parseCalendarDate(selectedDate) || new Date(), 2)
                                                            ),
                                                        });
                                                    }}
                                                    className="h-8 px-2.5 rounded-lg bg-[#111827] text-white text-[11.5px] font-semibold hover:bg-slate-800 shrink-0"
                                                >
                                                    Reservar
                                                </button>
                                            </div>
                                        ))}
                                    </div>
                                )}
                            </div>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
