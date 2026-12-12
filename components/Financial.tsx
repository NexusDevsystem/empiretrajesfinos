import React, { useMemo, useState } from 'react';
import {
    AreaChart, Area, ResponsiveContainer, Tooltip, XAxis, YAxis,
    CartesianGrid, PieChart, Pie, Cell, BarChart, Bar, Legend
} from 'recharts';
import { useApp } from '../contexts/AppContext';
import { useToast } from '../contexts/ToastContext';
import { usePrivacy } from '../contexts/PrivacyContext';
import NewTransactionModal from './NewTransactionModal';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { parseCalendarDate, formatContractCode, formatDateBR } from '../utils/dateUtils';

const COLORS = ['#0d121b', '#10b981', '#D4AF37', '#3b82f6', '#ef4444', '#8b5cf6'];

export default function Financial() {
    const { contracts, transactions, clients, storeSettings, updateStoreSettings, navigateTo, setSelectedContractId } = useApp();
    const { showToast } = useToast();
    const { hideValues, maskBRL } = usePrivacy();
    const [isTransactionModalOpen, setIsTransactionModalOpen] = useState(false);
    const [isEditingGoal, setIsEditingGoal] = useState(false);
    const [tempGoal, setTempGoal] = useState(storeSettings?.monthly_goal || 15000);

    const handleSaveGoal = async () => {
        try {
            await updateStoreSettings({ monthly_goal: tempGoal || 15000 });
            setIsEditingGoal(false);
            showToast('success', 'Meta mensal atualizada!');
        } catch {
            showToast('error', 'Erro ao salvar meta mensal.');
        }
    };

    const financialStats = useMemo(() => {
        const contractRevenue = contracts
            .filter(c => c.status !== 'Cancelado' && c.status !== 'Rascunho')
            .reduce((acc, c) => acc + (c.paidAmount || 0), 0);

        const manualRevenue = transactions
            .filter(t => t.type === 'income' && t.status !== 'pendente' && !t.contractId)
            .reduce((acc, t) => acc + t.amount, 0);

        const totalRevenue = contractRevenue + manualRevenue;

        const pendingRevenue = contracts
            .filter(c => c.status !== 'Cancelado' && c.status !== 'Finalizado' && c.status !== 'Rascunho')
            .reduce((acc, c) => acc + Math.max(0, c.totalValue - (c.paidAmount || 0)), 0);

        const totalExpenses = transactions
            .filter(t => t.type === 'expense' && t.status !== 'pendente')
            .reduce((acc, t) => acc + t.amount, 0);

        const netProfit = totalRevenue - totalExpenses;
        const margin = totalRevenue > 0 ? (netProfit / totalRevenue) * 100 : 0;

        const successfulContracts = contracts.filter(c => c.status !== 'Cancelado' && c.status !== 'Rascunho');
        const avgTicket = successfulContracts.length > 0 ? contractRevenue / successfulContracts.length : 0;
        const revenueProjection = totalRevenue + pendingRevenue;

        return { totalRevenue, pendingRevenue, totalExpenses, netProfit, margin, avgTicket, revenueProjection };
    }, [contracts, transactions]);

    const chartData = useMemo(() => {
        const data = [];
        const today = new Date();
        for (let i = 5; i >= 0; i--) {
            const d = new Date(today.getFullYear(), today.getMonth() - i, 1);
            const monthKey = d.getMonth();
            const yearKey = d.getFullYear();

            const monthlyContractRevenue = contracts
                .filter(c => {
                    const cDate = parseCalendarDate(c.startDate || c.eventDate);
                    return cDate && cDate.getMonth() === monthKey && cDate.getFullYear() === yearKey && c.status !== 'Cancelado' && c.status !== 'Rascunho';
                })
                .reduce((acc, c) => acc + (c.paidAmount || 0), 0);

            const monthlyManualRevenue = transactions
                .filter(t => {
                    const tDate = parseCalendarDate(t.date);
                    return tDate && tDate.getMonth() === monthKey && tDate.getFullYear() === yearKey && t.type === 'income' && t.status !== 'pendente' && !t.contractId;
                })
                .reduce((acc, t) => acc + t.amount, 0);

            const monthlyExpenses = transactions
                .filter(t => {
                    const tDate = parseCalendarDate(t.date);
                    return tDate && tDate.getMonth() === monthKey && tDate.getFullYear() === yearKey && t.type === 'expense' && t.status !== 'pendente';
                })
                .reduce((acc, t) => acc + t.amount, 0);

            const totalMonthRevenue = monthlyContractRevenue + monthlyManualRevenue;

            data.push({
                name: d.toLocaleString('pt-BR', { month: 'short' }).replace('.', '').toUpperCase(),
                Receita: totalMonthRevenue,
                Despesas: monthlyExpenses,
                Lucro: totalMonthRevenue - monthlyExpenses
            });
        }
        return data;
    }, [contracts, transactions]);

    const revenueByType = useMemo(() => {
        const rental = contracts
            .filter(c => c.contractType === 'Aluguel' && c.status !== 'Cancelado' && c.status !== 'Rascunho')
            .reduce((acc, c) => acc + (c.paidAmount || 0), 0);
        const sale = contracts
            .filter(c => c.contractType === 'Venda' && c.status !== 'Cancelado' && c.status !== 'Rascunho')
            .reduce((acc, c) => acc + (c.paidAmount || 0), 0);
        const manual = transactions
            .filter(t => t.type === 'income' && t.status !== 'pendente' && !t.contractId)
            .reduce((acc, t) => acc + t.amount, 0);

        return [
            { name: 'Aluguel', value: rental },
            { name: 'Venda Geral', value: sale + manual }
        ];
    }, [contracts, transactions]);

    const expenseCategories = useMemo(() => {
        const cats: Record<string, number> = {};
        transactions
            .filter(t => t.type === 'expense' && t.status !== 'pendente')
            .forEach(t => {
                cats[t.category] = (cats[t.category] || 0) + t.amount;
            });
        return Object.entries(cats)
            .map(([name, value]) => ({ name, value }))
            .sort((a, b) => b.value - a.value)
            .slice(0, 5);
    }, [transactions]);

    const eventDistribution = useMemo(() => {
        const events: Record<string, number> = {};
        contracts
            .filter(c => c.status !== 'Cancelado' && c.status !== 'Rascunho' && c.eventType)
            .forEach(c => {
                events[c.eventType!] = (events[c.eventType!] || 0) + 1;
            });
        return Object.entries(events)
            .map(([name, value]) => ({ name, value }))
            .sort((a, b) => b.value - a.value)
            .slice(0, 5);
    }, [contracts]);

    const paymentMethods = useMemo(() => {
        const methods: Record<string, number> = {};
        contracts
            .filter(c => c.status !== 'Cancelado' && c.status !== 'Rascunho' && c.paymentMethod)
            .forEach(c => {
                methods[c.paymentMethod!] = (methods[c.paymentMethod!] || 0) + 1;
            });
        return Object.entries(methods)
            .map(([name, value]) => ({ name, value }))
            .sort((a, b) => b.value - a.value);
    }, [contracts]);

    const recentActivity = useMemo(() => {
        const contractEntries = contracts
            .filter(c => c.status !== 'Cancelado' && c.status !== 'Rascunho' && (c.paidAmount || 0) > 0)
            .map(c => {
                const parsed = parseCalendarDate(c.startDate || c.eventDate) || new Date(0);
                return {
                    id: c.id,
                    title: `Contrato #${formatContractCode(c)}`,
                    subtitle: `${formatDateBR(c.startDate || c.eventDate)} · Entrada`,
                    amount: c.paidAmount || 0,
                    type: 'income',
                    date: parsed,
                    icon: 'receipt_long'
                };
            });

        const manualEntries = transactions
            .filter(t => t.status !== 'pendente' && !(t.type === 'income' && t.contractId))
            .map(t => ({
                id: t.id,
                title: t.description,
                subtitle: formatDateBR(t.date),
                amount: t.amount,
                type: t.type,
                date: parseCalendarDate(t.date) || new Date(0),
                icon: t.type === 'income' ? 'attach_money' : 'payments'
            }));

        return [...contractEntries, ...manualEntries]
            .sort((a, b) => b.date.getTime() - a.date.getTime())
            .slice(0, 10);
    }, [contracts, transactions]);

    const accountsReceivableList = useMemo(() => {
        return contracts
            .filter(c => c.status !== 'Cancelado' && c.status !== 'Finalizado' && c.status !== 'Rascunho' && (c.totalValue - (c.paidAmount || 0)) > 0)
            .map(c => ({
                id: c.id,
                code: `#${formatContractCode(c)}`,
                client: clients.find(cl => cl.id === c.clientId)?.name || c.clientName || 'Cliente',
                balance: c.totalValue - (c.paidAmount || 0),
                deadline: formatDateBR(c.startDate || c.eventDate)
            }))
            .sort((a, b) => b.balance - a.balance)
            .slice(0, 10);
    }, [contracts, clients]);

    const handleGenerateReport = () => {
        const doc = new jsPDF();
        const now = new Date();
        const dateStr = now.toLocaleDateString('pt-BR');
        const timeStr = now.toLocaleTimeString('pt-BR');

        doc.setFillColor(15, 23, 42);
        doc.rect(0, 0, 210, 40, 'F');

        doc.setTextColor(255, 255, 255);
        doc.setFontSize(22);
        doc.setFont('helvetica', 'bold');
        doc.text('EMPIRE TRAJES FINOS', 15, 20);

        doc.setFontSize(10);
        doc.setFont('helvetica', 'normal');
        doc.text('RELATÓRIO FINANCEIRO EXECUTIVO', 15, 28);
        doc.text(`Gerado em: ${dateStr} às ${timeStr}`, 145, 28);

        doc.setTextColor(15, 23, 42);
        doc.setFontSize(14);
        doc.setFont('helvetica', 'bold');
        doc.text('Sumário Executivo', 15, 55);

        autoTable(doc, {
            startY: 60,
            head: [['Descrição', 'Valor (BRL)']],
            body: [
                ['Faturamento Real (Entradas)', `R$ ${financialStats.totalRevenue.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}`],
                ['Despesas Totais', `R$ ${financialStats.totalExpenses.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}`],
                ['Lucro Líquido Real', `R$ ${financialStats.netProfit.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}`],
                ['Contas a Receber (Pendente)', `R$ ${financialStats.pendingRevenue.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}`],
                ['Margem de Lucro', `${financialStats.margin.toFixed(1)}%`],
            ],
            theme: 'striped',
            headStyles: { fillColor: [15, 23, 42] },
            styles: { fontSize: 10 }
        });

        doc.text('Fluxo de Caixa Recente', 15, (doc as any).lastAutoTable.finalY + 15);

        const activityBody = recentActivity.map(t => [
            t.title,
            t.subtitle,
            t.type === 'income' ? 'Entrada' : 'Saída',
            `R$ ${t.amount.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}`
        ]);

        autoTable(doc, {
            startY: (doc as any).lastAutoTable.finalY + 20,
            head: [['Título', 'Referência', 'Tipo', 'Valor']],
            body: activityBody,
            headStyles: { fillColor: [16, 185, 129] },
            styles: { fontSize: 9 }
        });

        doc.text('Pendências (Contas a Receber)', 15, (doc as any).lastAutoTable.finalY + 15);

        const receivableBody = accountsReceivableList.map(r => [
            r.client,
            r.code,
            r.deadline,
            `R$ ${r.balance.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}`
        ]);

        autoTable(doc, {
            startY: (doc as any).lastAutoTable.finalY + 20,
            head: [['Cliente', 'Contrato', 'Vencimento', 'Saldo devedor']],
            body: receivableBody,
            headStyles: { fillColor: [234, 88, 12] },
            styles: { fontSize: 9 }
        });

        const pageCount = (doc as any).internal.getNumberOfPages();
        for (let i = 1; i <= pageCount; i++) {
            doc.setPage(i);
            doc.setFontSize(8);
            doc.setTextColor(150);
            doc.text(`Página ${i} de ${pageCount} - Empire ERP Financial Suite`, 15, 285);
        }

        doc.save(`Relatorio_Financeiro_${dateStr.replace(/\//g, '-')}.pdf`);
    };

    const formatBRL = (val: number) => maskBRL(val);

    const monthlyGoal = storeSettings?.monthly_goal || 15000;
    const currentMonthRevenue = chartData[chartData.length - 1]?.Receita || 0;
    const goalPercent = Math.min(100, Math.round((currentMonthRevenue / monthlyGoal) * 100));

    return (
        <div className="w-full pb-12 space-y-5 animate-in fade-in duration-500">
            {/* Header */}
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
                <div>
                    <h1 className="text-xl font-bold tracking-tight text-navy">Financeiro</h1>
                    <p className="text-[13px] text-slate-500 mt-0.5">
                        Fluxo de caixa, rentabilidade e indicadores executivos
                    </p>
                </div>
                <div className="flex gap-2 w-full sm:w-auto">
                    <button
                        onClick={handleGenerateReport}
                        className="flex-1 sm:flex-none h-9 px-3 rounded-lg bg-white border border-slate-200/90 text-slate-700 text-[12.5px] font-medium hover:text-navy hover:border-slate-300 transition-colors inline-flex items-center justify-center gap-1.5"
                    >
                        <span className="material-symbols-outlined text-[16px] text-slate-400">download</span>
                        Exportar PDF
                    </button>
                    <button
                        onClick={() => setIsTransactionModalOpen(true)}
                        className="flex-1 sm:flex-none h-9 px-3.5 rounded-lg bg-navy text-white text-[12.5px] font-semibold hover:bg-slate-800 transition-colors inline-flex items-center justify-center gap-1.5"
                    >
                        <span className="material-symbols-outlined text-[17px]">add</span>
                        Novo lançamento
                    </button>
                </div>
            </div>

            {/* Top 4 KPI Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3.5">
                <div className="bg-white rounded-xl border border-slate-200/80 p-4">
                    <div className="flex items-center justify-between">
                        <span className="text-[12px] font-medium text-slate-500">Lucro líquido real</span>
                        <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 text-[10.5px] font-semibold tabular-nums">
                            {hideValues ? '•••%' : `${financialStats.margin.toFixed(1)}%`} margem
                        </span>
                    </div>
                    <p className="mt-2 text-2xl font-bold tracking-tight text-navy tabular-nums">
                        {formatBRL(financialStats.netProfit)}
                    </p>
                    <p className="mt-1 text-[11.5px] text-slate-400">Entradas menos despesas</p>
                </div>

                <div className="bg-white rounded-xl border border-slate-200/80 p-4">
                    <div className="flex items-center justify-between">
                        <span className="text-[12px] font-medium text-slate-500">Faturamento real</span>
                        <span className="material-symbols-outlined text-[18px] text-emerald-600">trending_up</span>
                    </div>
                    <p className="mt-2 text-2xl font-bold tracking-tight text-navy tabular-nums">
                        {formatBRL(financialStats.totalRevenue)}
                    </p>
                    <p className="mt-1 text-[11.5px] text-slate-400 tabular-nums">
                        Ticket médio: <span className="text-slate-600 font-medium">{formatBRL(financialStats.avgTicket)}</span>
                    </p>
                </div>

                <div className="bg-white rounded-xl border border-slate-200/80 p-4">
                    <div className="flex items-center justify-between">
                        <span className="text-[12px] font-medium text-slate-500">Despesas totais</span>
                        <span className="material-symbols-outlined text-[18px] text-red-500">trending_down</span>
                    </div>
                    <p className="mt-2 text-2xl font-bold tracking-tight text-navy tabular-nums">
                        {formatBRL(financialStats.totalExpenses)}
                    </p>
                    <p className="mt-1 text-[11.5px] text-slate-400">Saídas registradas</p>
                </div>

                <div className="bg-white rounded-xl border border-slate-200/80 p-4">
                    <div className="flex items-center justify-between">
                        <span className="text-[12px] font-medium text-slate-500">Contas a receber</span>
                        <span className="material-symbols-outlined text-[18px] text-amber-500">schedule</span>
                    </div>
                    <p className="mt-2 text-2xl font-bold tracking-tight text-navy tabular-nums">
                        {formatBRL(financialStats.pendingRevenue)}
                    </p>
                    <p className="mt-1 text-[11.5px] text-slate-400 tabular-nums">
                        Projeção total: <span className="text-slate-600 font-medium">{formatBRL(financialStats.revenueProjection)}</span>
                    </p>
                </div>
            </div>

            {/* Monthly Goal + Main Chart */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
                <div className="lg:col-span-8 bg-white rounded-xl border border-slate-200/80 p-5">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-5">
                        <div>
                            <h2 className="text-[14px] font-semibold text-navy">Fluxo de caixa (6 meses)</h2>
                            <p className="text-[12px] text-slate-400">Comparativo mensal entre receitas e despesas</p>
                        </div>
                        <div className="flex items-center gap-4 text-[11.5px] font-medium text-slate-600">
                            <span className="inline-flex items-center gap-1.5">
                                <span className="size-2 rounded-full bg-emerald-500" />
                                Receitas
                            </span>
                            <span className="inline-flex items-center gap-1.5">
                                <span className="size-2 rounded-full bg-red-500" />
                                Despesas
                            </span>
                        </div>
                    </div>

                    <div className={`h-[260px] w-full transition-all duration-200 ${hideValues ? 'blur-md select-none pointer-events-none opacity-60' : ''}`}>
                        <ResponsiveContainer width="100%" height="100%">
                            <AreaChart data={chartData}>
                                <defs>
                                    <linearGradient id="colorRev" x1="0" y1="0" x2="0" y2="1">
                                        <stop offset="5%" stopColor="#10b981" stopOpacity={0.18} />
                                        <stop offset="95%" stopColor="#10b981" stopOpacity={0} />
                                    </linearGradient>
                                    <linearGradient id="colorExp" x1="0" y1="0" x2="0" y2="1">
                                        <stop offset="5%" stopColor="#ef4444" stopOpacity={0.15} />
                                        <stop offset="95%" stopColor="#ef4444" stopOpacity={0} />
                                    </linearGradient>
                                </defs>
                                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                                <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fill: '#94a3b8', fontSize: 11, fontWeight: 600 }} dy={8} />
                                <YAxis axisLine={false} tickLine={false} tick={{ fill: '#94a3b8', fontSize: 11 }} tickFormatter={(val) => `R$${val / 1000}k`} />
                                <Tooltip
                                    contentStyle={{ backgroundColor: '#fff', borderRadius: '10px', border: '1px solid #e2e8f0', boxShadow: '0 8px 24px rgba(15,23,42,0.08)', padding: '10px 12px' }}
                                    itemStyle={{ fontSize: '12px', fontWeight: 600 }}
                                    formatter={(value: number) => [formatBRL(value), '']}
                                />
                                <Area type="monotone" dataKey="Receita" stroke="#10b981" strokeWidth={2.5} fillOpacity={1} fill="url(#colorRev)" />
                                <Area type="monotone" dataKey="Despesas" stroke="#ef4444" strokeWidth={2.5} fillOpacity={1} fill="url(#colorExp)" />
                            </AreaChart>
                        </ResponsiveContainer>
                    </div>
                </div>

                {/* Meta Mensal + Performance */}
                <div className="lg:col-span-4 flex flex-col gap-4">
                    <div className="bg-white rounded-xl border border-slate-200/80 p-5 flex-1 flex flex-col justify-between">
                        <div className="flex items-center justify-between">
                            <div>
                                <h2 className="text-[14px] font-semibold text-navy">Meta mensal</h2>
                                <p className="text-[12px] text-slate-400">Sobre faturamento realizado</p>
                            </div>
                            <button
                                onClick={() => {
                                    if (isEditingGoal) {
                                        handleSaveGoal();
                                    } else {
                                        setTempGoal(monthlyGoal);
                                        setIsEditingGoal(true);
                                    }
                                }}
                                className="size-8 rounded-lg border border-slate-200 text-slate-500 hover:text-navy hover:bg-slate-50 flex items-center justify-center transition-colors"
                                title={isEditingGoal ? 'Salvar meta' : 'Editar meta'}
                            >
                                <span className="material-symbols-outlined text-[16px]">
                                    {isEditingGoal ? 'check' : 'edit'}
                                </span>
                            </button>
                        </div>

                        <div className="my-4">
                            <div className="flex items-baseline justify-between mb-2">
                                <span className="text-3xl font-bold text-navy tabular-nums">
                                    {hideValues ? '••%' : `${goalPercent}%`}
                                </span>
                                {isEditingGoal ? (
                                    <div className="flex items-center gap-1.5">
                                        <span className="text-[11px] text-slate-400">R$</span>
                                        <input
                                            type="number"
                                            value={tempGoal}
                                            onChange={(e) => setTempGoal(Number(e.target.value))}
                                            className="w-24 h-7 px-2 text-right rounded border border-slate-300 text-[12.5px] font-semibold text-navy outline-none tabular-nums"
                                            autoFocus
                                        />
                                    </div>
                                ) : (
                                    <span className="text-[12px] text-slate-500 tabular-nums">
                                        Alvo: <strong className="text-navy">{formatBRL(monthlyGoal)}</strong>
                                    </span>
                                )}
                            </div>
                            <div className="h-2.5 bg-slate-100 rounded-full overflow-hidden">
                                <div
                                    className="h-full bg-navy rounded-full transition-all duration-700"
                                    style={{ width: `${goalPercent}%` }}
                                />
                            </div>
                        </div>

                        <div className="grid grid-cols-2 gap-2.5 pt-3 border-t border-slate-100">
                            <div className="p-2.5 rounded-lg bg-slate-50/80 border border-slate-100">
                                <p className="text-[10.5px] font-medium text-slate-400">Ticket médio</p>
                                <p className="text-[13px] font-bold text-navy tabular-nums mt-0.5">
                                    {formatBRL(financialStats.avgTicket)}
                                </p>
                            </div>
                            <div className="p-2.5 rounded-lg bg-slate-50/80 border border-slate-100">
                                <p className="text-[10.5px] font-medium text-slate-400">Projeção</p>
                                <p className="text-[13px] font-bold text-navy tabular-nums mt-0.5">
                                    {formatBRL(financialStats.revenueProjection)}
                                </p>
                            </div>
                        </div>
                    </div>
                </div>
            </div>

            {/* Breakdown Charts */}
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
                <div className="bg-white rounded-xl border border-slate-200/80 p-5">
                    <h3 className="text-[13px] font-semibold text-navy mb-3">Mix de faturamento</h3>
                    <div className={`h-[190px] w-full transition-all duration-200 ${hideValues ? 'blur-md select-none pointer-events-none opacity-60' : ''}`}>
                        <ResponsiveContainer width="100%" height="100%">
                            <PieChart>
                                <Pie data={revenueByType} innerRadius={52} outerRadius={72} paddingAngle={4} dataKey="value">
                                    {revenueByType.map((_, index) => (
                                        <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                                    ))}
                                </Pie>
                                <Tooltip
                                    formatter={(value: number) => formatBRL(value)}
                                    contentStyle={{ borderRadius: '8px', border: '1px solid #e2e8f0', fontSize: '12px' }}
                                />
                                <Legend verticalAlign="bottom" height={32} iconType="circle" wrapperStyle={{ fontSize: '11px' }} />
                            </PieChart>
                        </ResponsiveContainer>
                    </div>
                </div>

                <div className="bg-white rounded-xl border border-slate-200/80 p-5">
                    <h3 className="text-[13px] font-semibold text-navy mb-3">Top gastos</h3>
                    <div className={`h-[190px] w-full transition-all duration-200 ${hideValues ? 'blur-md select-none pointer-events-none opacity-60' : ''}`}>
                        <ResponsiveContainer width="100%" height="100%">
                            <BarChart data={expenseCategories} layout="vertical" margin={{ left: 10 }}>
                                <XAxis type="number" hide />
                                <YAxis dataKey="name" type="category" axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: '#475569' }} width={75} />
                                <Tooltip
                                    formatter={(value: number) => formatBRL(value)}
                                    cursor={{ fill: '#f8fafc' }}
                                    contentStyle={{ borderRadius: '8px', border: '1px solid #e2e8f0', fontSize: '12px' }}
                                />
                                <Bar dataKey="value" fill="#ef4444" radius={[0, 4, 4, 0]} barSize={16} />
                            </BarChart>
                        </ResponsiveContainer>
                    </div>
                </div>

                <div className="bg-white rounded-xl border border-slate-200/80 p-5">
                    <h3 className="text-[13px] font-semibold text-navy mb-3">Tipos de evento</h3>
                    <div className={`h-[190px] w-full transition-all duration-200 ${hideValues ? 'blur-md select-none pointer-events-none opacity-60' : ''}`}>
                        <ResponsiveContainer width="100%" height="100%">
                            <BarChart data={eventDistribution}>
                                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                                <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fontSize: 10, fill: '#64748b' }} />
                                <Tooltip
                                    cursor={{ fill: '#f8fafc' }}
                                    contentStyle={{ borderRadius: '8px', border: '1px solid #e2e8f0', fontSize: '12px' }}
                                />
                                <Bar dataKey="value" fill="#0d121b" radius={[4, 4, 0, 0]} barSize={22} />
                            </BarChart>
                        </ResponsiveContainer>
                    </div>
                </div>

                <div className="bg-white rounded-xl border border-slate-200/80 p-5">
                    <h3 className="text-[13px] font-semibold text-navy mb-3">Métodos de pagamento</h3>
                    <div className={`h-[190px] w-full transition-all duration-200 ${hideValues ? 'blur-md select-none pointer-events-none opacity-60' : ''}`}>
                        <ResponsiveContainer width="100%" height="100%">
                            <PieChart>
                                <Pie data={paymentMethods} innerRadius={50} outerRadius={68} paddingAngle={2} dataKey="value">
                                    {paymentMethods.map((_, index) => (
                                        <Cell key={`cell-${index}`} fill={COLORS[(index + 1) % COLORS.length]} />
                                    ))}
                                </Pie>
                                <Tooltip contentStyle={{ borderRadius: '8px', border: '1px solid #e2e8f0', fontSize: '12px' }} />
                                <Legend verticalAlign="bottom" height={32} iconType="circle" wrapperStyle={{ fontSize: '11px' }} />
                            </PieChart>
                        </ResponsiveContainer>
                    </div>
                </div>
            </div>

            {/* Bottom Split: Cash Flow + Accounts Receivable */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
                <div className="lg:col-span-8 bg-white rounded-xl border border-slate-200/80 overflow-hidden">
                    <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between">
                        <h3 className="text-[14px] font-semibold text-navy">Fluxo de caixa recente</h3>
                        <span className="text-[11px] font-medium text-slate-400">Últimos 10 lançamentos</span>
                    </div>
                    <div className="divide-y divide-slate-100">
                        {recentActivity.length === 0 ? (
                            <p className="p-6 text-center text-[12.5px] text-slate-400">Nenhuma movimentação registrada.</p>
                        ) : (
                            recentActivity.map((t, i) => (
                                <div key={`${t.id}-${i}`} className="flex items-center gap-3 px-5 py-3 hover:bg-slate-50/70 transition-colors">
                                    <div
                                        className={`size-8 rounded-lg flex items-center justify-center shrink-0 ${
                                            t.type === 'income' ? 'bg-emerald-50 text-emerald-600' : 'bg-red-50 text-red-600'
                                        }`}
                                    >
                                        <span className="material-symbols-outlined text-[17px]">{t.icon}</span>
                                    </div>
                                    <div className="flex-1 min-w-0">
                                        <p className="text-[13px] font-medium text-navy truncate">{t.title}</p>
                                        <p className="text-[11px] text-slate-400 tabular-nums">{t.subtitle}</p>
                                    </div>
                                    <p
                                        className={`text-[13px] font-semibold tabular-nums shrink-0 ${
                                            t.type === 'income' ? 'text-emerald-700' : 'text-red-600'
                                        }`}
                                    >
                                        {t.type === 'income' ? '+' : '-'} {formatBRL(t.amount)}
                                    </p>
                                </div>
                            ))
                        )}
                    </div>
                </div>

                <div className="lg:col-span-4 bg-white rounded-xl border border-slate-200/80 overflow-hidden flex flex-col">
                    <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between">
                        <h3 className="text-[14px] font-semibold text-navy">Contas a receber</h3>
                        <span className="text-[11px] font-semibold text-amber-600 tabular-nums">
                            {accountsReceivableList.length}
                        </span>
                    </div>
                    <div className="divide-y divide-slate-100 flex-1 overflow-y-auto max-h-[380px]">
                        {accountsReceivableList.length === 0 ? (
                            <p className="p-8 text-center text-[12.5px] text-slate-400">Tudo recebido.</p>
                        ) : (
                            accountsReceivableList.map((item) => (
                                <button
                                    type="button"
                                    key={item.id}
                                    onClick={() => {
                                        setSelectedContractId(item.id);
                                        navigateTo('contracts');
                                    }}
                                    className="w-full text-left flex items-center justify-between px-5 py-3 hover:bg-slate-50 transition-colors gap-2 cursor-pointer"
                                >
                                    <div className="min-w-0">
                                        <p className="text-[13px] font-medium text-navy truncate">{item.client}</p>
                                        <p className="text-[11px] text-slate-400 tabular-nums">
                                            {item.code} · Retirada: {item.deadline}
                                        </p>
                                    </div>
                                    <span className="text-[13px] font-semibold text-navy tabular-nums shrink-0">
                                        {formatBRL(item.balance)}
                                    </span>
                                </button>
                            ))
                        )}
                    </div>
                </div>
            </div>

            <NewTransactionModal
                isOpen={isTransactionModalOpen}
                onClose={() => setIsTransactionModalOpen(false)}
            />
        </div>
    );
}
