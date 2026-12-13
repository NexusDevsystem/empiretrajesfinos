import React, { useMemo, useState } from 'react';
import { useApp } from '../contexts/AppContext';
import { usePrivacy } from '../contexts/PrivacyContext';
import { getTodayLocalKey, formatDateKey, addDaysLocal, parseCalendarDate } from '../utils/dateUtils';
import { Contract } from '../types';

const MATRIX_ROWS = 12;

function valueToMatrixRows(value: number, scaleMax = 5000): number {
  if (!value || value <= 0) return 0;
  const factor = scaleMax / 5000;
  const t1 = 250 * factor;
  const t2 = 500 * factor;
  const t3 = 1000 * factor;
  const t4 = 2000 * factor;
  const t5 = 5000 * factor;

  if (value <= t1) return Math.max(1, Math.round((value / t1) * 2));
  if (value <= t2) return Math.round(2 + ((value - t1) / (t2 - t1)) * 2);
  if (value <= t3) return Math.round(4 + ((value - t2) / (t3 - t2)) * 2.5);
  if (value <= t4) return Math.round(6.5 + ((value - t3) / (t4 - t3)) * 2.5);
  return Math.min(MATRIX_ROWS, Math.round(9 + ((value - t4) / (t5 - t4)) * 3));
}

function TicketMatrixCard({
  contracts,
  maskBRL,
  hideValues,
}: {
  contracts: Contract[];
  maskBRL: (v: number) => string;
  hideValues: boolean;
}) {
  const [typeFilter, setTypeFilter] = useState<'all' | 'Aluguel' | 'Venda'>('all');
  const [rangeFilter, setRangeFilter] = useState<'6m' | '3m' | '1m'>('6m');
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const matrixData = useMemo(() => {
    const now = new Date();
    const todayEnd = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59);
    const monthsCount = rangeFilter === '6m' ? 6 : rangeFilter === '3m' ? 3 : 1;
    const startWindow =
      rangeFilter === '1m'
        ? addDaysLocal(new Date(now.getFullYear(), now.getMonth(), now.getDate()), -29)
        : new Date(now.getFullYear(), now.getMonth() - (monthsCount - 1), 1);

    const bucketCount = rangeFilter === '6m' ? 42 : rangeFilter === '3m' ? 30 : 30;
    const totalMs = Math.max(1, todayEnd.getTime() - startWindow.getTime());
    const stepMs = totalMs / bucketCount;

    const validContracts = contracts.filter((c) => {
      if (c.status === 'Cancelado' || c.status === 'Rascunho') return false;
      if (typeFilter !== 'all' && (c.contractType || 'Aluguel') !== typeFilter) return false;
      return true;
    });

    const buckets = Array.from({ length: bucketCount }, (_, idx) => {
      const bStart = new Date(startWindow.getTime() + idx * stepMs);
      const bEnd = new Date(startWindow.getTime() + (idx + 1) * stepMs);
      const label =
        bStart.toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' }).replace('.', '') +
        (rangeFilter === '1m'
          ? ''
          : ` – ${bEnd.toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' }).replace('.', '')}`);
      return {
        start: bStart,
        end: bEnd,
        label,
        totalValue: 0,
        maxTicket: 0,
        count: 0,
      };
    });

    let overallSum = 0;
    let overallCount = 0;
    let peakVal = 0;

    validContracts.forEach((c) => {
      const refDate = parseCalendarDate(c.startDate || c.eventDate);
      if (!refDate) return;
      if (refDate < startWindow || refDate > todayEnd) return;
      const val = Number(c.totalValue || 0);
      if (val <= 0) return;

      const idx = Math.min(
        bucketCount - 1,
        Math.max(0, Math.floor((refDate.getTime() - startWindow.getTime()) / stepMs))
      );
      const b = buckets[idx];
      b.totalValue += val;
      b.count += 1;
      if (val > b.maxTicket) b.maxTicket = val;

      overallSum += val;
      overallCount += 1;
      if (val > peakVal) peakVal = val;
    });

    const scaleMax = peakVal > 5000 ? Math.ceil(peakVal / 5000) * 5000 : 5000;
    const scaleFactor = scaleMax / 5000;
    const yLabels = [
      Math.round(5000 * scaleFactor),
      Math.round(2000 * scaleFactor),
      Math.round(1000 * scaleFactor),
      Math.round(500 * scaleFactor),
      Math.round(250 * scaleFactor),
    ];

    const columns = buckets.map((b) => {
      const avg = b.count > 0 ? b.totalValue / b.count : 0;
      const avgRows = valueToMatrixRows(avg, scaleMax);
      const maxRows = Math.max(avgRows, valueToMatrixRows(b.maxTicket, scaleMax));
      return {
        ...b,
        avg,
        avgRows,
        maxRows,
      };
    });

    // Month labels across X axis
    const xLabels: { label: string; isCurrent: boolean }[] = [];
    if (rangeFilter === '1m') {
      for (let i = 0; i < 6; i++) {
        const d = addDaysLocal(startWindow, i * 5);
        xLabels.push({
          label: d.toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' }).replace('.', ''),
          isCurrent: i === 5,
        });
      }
    } else {
      for (let i = monthsCount - 1; i >= 0; i--) {
        const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
        const raw = d.toLocaleDateString('pt-BR', { month: 'short' }).replace('.', '');
        xLabels.push({
          label: raw.charAt(0).toUpperCase() + raw.slice(1),
          isCurrent: i === 0,
        });
      }
    }

    return {
      columns,
      yLabels,
      xLabels,
      overallAvg: overallCount > 0 ? overallSum / overallCount : 0,
      overallCount,
    };
  }, [contracts, typeFilter, rangeFilter]);

  const activeCol = hoveredIdx !== null ? matrixData.columns[hoveredIdx] : null;

  return (
    <div className="bg-white rounded-xl border border-slate-200/80 p-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-5">
        <div className="flex items-baseline gap-3 flex-wrap">
          <h2 className="text-[14px] font-semibold text-navy">Ticket Médio</h2>
          <span className="text-[13px] font-bold text-navy tabular-nums">
            {maskBRL(matrixData.overallAvg)}
          </span>
          <span className="text-[11.5px] text-slate-400 tabular-nums">
            ({matrixData.overallCount} {matrixData.overallCount === 1 ? 'pedido' : 'pedidos'})
          </span>
          {activeCol && activeCol.count > 0 && (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-amber-50 border border-amber-200/70 text-[11px] font-semibold text-amber-900 tabular-nums">
              <span>{activeCol.label}:</span>
              <span>{maskBRL(activeCol.avg)}</span>
              <span className="text-amber-700/80 font-medium">
                ({activeCol.count} · máx {maskBRL(activeCol.maxTicket)})
              </span>
            </span>
          )}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <div className="relative">
            <select
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value as 'all' | 'Aluguel' | 'Venda')}
              className="h-8 pl-3 pr-7 rounded-lg border border-slate-200/90 bg-white text-[12px] font-medium text-slate-700 hover:border-slate-300 outline-none appearance-none cursor-pointer transition-colors"
            >
              <option value="all">Todos</option>
              <option value="Aluguel">Aluguel</option>
              <option value="Venda">Venda</option>
            </select>
            <span className="material-symbols-outlined absolute right-2 top-1/2 -translate-y-1/2 text-[15px] text-slate-400 pointer-events-none">
              expand_more
            </span>
          </div>

          <div className="relative">
            <select
              value={rangeFilter}
              onChange={(e) => setRangeFilter(e.target.value as '6m' | '3m' | '1m')}
              className="h-8 pl-3 pr-7 rounded-lg border border-slate-200/90 bg-white text-[12px] font-medium text-slate-700 hover:border-slate-300 outline-none appearance-none cursor-pointer transition-colors"
            >
              <option value="6m">Últimos 6 meses</option>
              <option value="3m">Últimos 3 meses</option>
              <option value="1m">Último mês</option>
            </select>
            <span className="material-symbols-outlined absolute right-2 top-1/2 -translate-y-1/2 text-[15px] text-slate-400 pointer-events-none">
              expand_more
            </span>
          </div>
        </div>
      </div>

      {/* Dot-Matrix Body */}
      <div className={`transition-all duration-200 ${hideValues ? 'blur-[5px] opacity-60 select-none' : ''}`}>
        <div className="flex gap-3 items-stretch">
          {/* Y-Axis Ticks */}
          <div className="flex flex-col justify-between text-right py-0.5 shrink-0 select-none">
            {matrixData.yLabels.map((val) => (
              <span key={val} className="text-[11px] font-medium text-slate-400 tabular-nums leading-none">
                {hideValues ? '•••' : val.toLocaleString('pt-BR')}
              </span>
            ))}
          </div>

          {/* Matrix Columns */}
          <div className="flex-1 overflow-x-auto no-scrollbar">
            <div
              className="grid gap-[3px] min-w-[440px]"
              style={{
                gridTemplateColumns: `repeat(${matrixData.columns.length}, minmax(0, 1fr))`,
              }}
              onMouseLeave={() => setHoveredIdx(null)}
            >
              {matrixData.columns.map((col, colIdx) => {
                const isHovered = hoveredIdx === colIdx;
                return (
                  <div
                    key={colIdx}
                    onMouseEnter={() => setHoveredIdx(colIdx)}
                    onClick={() => setHoveredIdx(isHovered ? null : colIdx)}
                    className={`flex flex-col-reverse gap-[3px] cursor-pointer transition-opacity ${
                      hoveredIdx !== null && !isHovered ? 'opacity-70' : 'opacity-100'
                    }`}
                    title={`${col.label} — ${col.count} pedido(s)`}
                  >
                    {Array.from({ length: MATRIX_ROWS }, (_, rowIdx) => {
                      const level = rowIdx + 1;
                      const isAmber = level <= col.avgRows;
                      const isGreyHighlight = !isAmber && level <= col.maxRows;

                      return (
                        <div
                          key={rowIdx}
                          className={`w-full h-[8px] sm:h-[9px] rounded-[2px] transition-colors ${
                            isAmber
                              ? 'bg-amber-400'
                              : isGreyHighlight
                              ? 'bg-slate-200'
                              : 'bg-slate-100/75'
                          }`}
                        />
                      );
                    })}
                  </div>
                );
              })}
            </div>

            {/* X-Axis Month Labels */}
            <div
              className="grid mt-2.5 min-w-[440px]"
              style={{
                gridTemplateColumns: `repeat(${matrixData.xLabels.length}, minmax(0, 1fr))`,
              }}
            >
              {matrixData.xLabels.map((m, idx) => (
                <span
                  key={idx}
                  className={`text-center text-[11px] tabular-nums ${
                    m.isCurrent ? 'font-bold text-navy' : 'font-medium text-slate-400'
                  }`}
                >
                  {m.label}
                </span>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function Dashboard() {
  const { contracts, appointments, transactions, user, profile, navigateTo, openWizard, setSelectedContractId, updateAppointment } = useApp();
  const { hideValues, maskBRL } = usePrivacy();
  const role = profile?.role || user?.role;
  const isVendedor = role === 'vendedor';

  const normalizeDate = (dateStr?: string) => formatDateKey(dateStr);
  const todayStr = getTodayLocalKey();

  const formattedToday = useMemo(() => {
    const label = new Date().toLocaleDateString('pt-BR', {
      weekday: 'long',
      day: '2-digit',
      month: 'long',
    });
    return label.charAt(0).toUpperCase() + label.slice(1);
  }, []);

  const stats = useMemo(() => {
    const today = new Date();

    const isOverdue = (dateStr?: string) => {
      const d = normalizeDate(dateStr);
      return Boolean(d) && d < todayStr;
    };
    const isToday = (dateStr?: string) => normalizeDate(dateStr) === todayStr;
    const isNext10Days = (dateStr?: string) => {
      const target = parseCalendarDate(dateStr);
      const todayDate = parseCalendarDate(todayStr);
      if (!target || !todayDate) return false;
      const end = addDaysLocal(todayDate, 10);
      return target > todayDate && target <= end;
    };

    const overdue = {
      fittings: appointments.filter(
        (a) => isOverdue(a.date) && a.type === 'Prova de Traje' && a.status === 'Agendado'
      ).length,
      pickups: contracts.filter(
        (c) => isOverdue(c.startDate) && c.status === 'Agendado'
      ).length,
      returns: contracts.filter(
        (c) => isOverdue(c.endDate) && c.status === 'Ativo' && c.contractType !== 'Venda'
      ).length,
    };

    const dailyops = {
      fittings: appointments.filter(
        (a) => isToday(a.date) && a.type === 'Prova de Traje' && a.status === 'Agendado'
      ).length,
      pickups: contracts.filter(
        (c) => isToday(c.startDate) && c.status === 'Agendado'
      ).length,
      returns: contracts.filter(
        (c) => isToday(c.endDate) && c.status === 'Ativo' && c.contractType !== 'Venda'
      ).length,
    };

    const next10 = {
      fittings: appointments.filter(
        (a) => isNext10Days(a.date) && a.type === 'Prova de Traje' && a.status === 'Agendado'
      ).length,
      pickups: contracts.filter(
        (c) => isNext10Days(c.startDate) && c.status === 'Agendado'
      ).length,
      returns: contracts.filter(
        (c) => isNext10Days(c.endDate) && c.status === 'Ativo' && c.contractType !== 'Venda'
      ).length,
    };

    const calculateFinancials = (startStr: string, endStr: string) => {
      let totalOrders = 0;
      let totalReceived = 0;
      let numOrders = 0;

      contracts.forEach((c) => {
        const dStr = normalizeDate(c.startDate);
        if (!dStr) return;
        if (dStr >= startStr && dStr <= endStr && c.status !== 'Cancelado' && c.status !== 'Rascunho') {
          totalOrders += c.totalValue;
          totalReceived += c.paidAmount || 0;
          numOrders++;
        }
      });

      transactions.forEach((t) => {
        if (t.contractId) return; // Contract payments are already accounted via contracts.paidAmount
        const dStr = normalizeDate(t.date);
        if (!dStr) return;
        if (t.type === 'income' && t.status !== 'pendente' && dStr >= startStr && dStr <= endStr) {
          totalReceived += t.amount;
        }
      });

      return { totalOrders, totalReceived, numOrders };
    };

    const dayStats = calculateFinancials(todayStr, todayStr);

    const weekStart = new Date(today);
    weekStart.setDate(today.getDate() - today.getDay());
    const weekStartStr = formatDateKey(weekStart);
    const weekEnd = new Date(weekStart);
    weekEnd.setDate(weekEnd.getDate() + 6);
    const weekStats = calculateFinancials(weekStartStr, formatDateKey(weekEnd));

    const monthStartStr = formatDateKey(new Date(today.getFullYear(), today.getMonth(), 1));
    const monthEndStr = formatDateKey(new Date(today.getFullYear(), today.getMonth() + 1, 0));
    const monthStats = calculateFinancials(monthStartStr, monthEndStr);

    return { overdue, dailyops, next10, dayStats, weekStats, monthStats };
  }, [contracts, appointments, transactions, todayStr]);

  const receivables = useMemo(() => {
    const activeContracts = contracts.filter((c) => {
      if (c.status === 'Cancelado' || c.status === 'Rascunho' || c.status === 'Finalizado') return false;
      const balance = c.balance !== undefined ? c.balance : c.totalValue - (c.paidAmount || 0);
      return balance > 0;
    });
    const total = activeContracts.reduce((acc, c) => {
      const balance = c.balance !== undefined ? c.balance : c.totalValue - (c.paidAmount || 0);
      return acc + balance;
    }, 0);
    return { total, count: activeContracts.length };
  }, [contracts]);

  const payables = useMemo(() => {
    const pendingExpenses = transactions.filter(
      (t) => t.type === 'expense' && t.status === 'pendente'
    );
    const total = pendingExpenses.reduce((acc, t) => acc + t.amount, 0);
    return { total, count: pendingExpenses.length };
  }, [transactions]);

  const agendaToday = useMemo(() => {
    return appointments
      .filter((a) => normalizeDate(a.date) === todayStr && a.status !== 'Cancelado')
      .sort((a, b) => (a.time || '').localeCompare(b.time || ''));
  }, [appointments, todayStr]);

  const totalOverdue =
    stats.overdue.fittings + stats.overdue.pickups + stats.overdue.returns;

  const formatBRL = (value: number) => maskBRL(value);

  const operationsColumns = [
    {
      title: 'Em atraso',
      badge: totalOverdue > 0 ? `${totalOverdue} pendente${totalOverdue > 1 ? 's' : ''}` : null,
      tone: 'danger' as const,
      rows: [
        { label: 'Provas', value: stats.overdue.fittings, icon: 'checkroom', onClick: () => navigateTo('agenda') },
        { label: 'Retiradas', value: stats.overdue.pickups, icon: 'output', onClick: () => navigateTo('logistics') },
        { label: 'Devoluções', value: stats.overdue.returns, icon: 'input', onClick: () => navigateTo('logistics') },
      ],
    },
    {
      title: 'Hoje',
      badge: null,
      tone: 'today' as const,
      rows: [
        { label: 'Provas', value: stats.dailyops.fittings, icon: 'checkroom', onClick: () => navigateTo('agenda') },
        { label: 'Retiradas', value: stats.dailyops.pickups, icon: 'output', onClick: () => navigateTo('logistics') },
        { label: 'Devoluções', value: stats.dailyops.returns, icon: 'input', onClick: () => navigateTo('logistics') },
      ],
    },
    {
      title: 'Próximos 10 dias',
      badge: null,
      tone: 'upcoming' as const,
      rows: [
        { label: 'Provas', value: stats.next10.fittings, icon: 'checkroom', onClick: () => navigateTo('agenda') },
        { label: 'Retiradas', value: stats.next10.pickups, icon: 'output', onClick: () => navigateTo('contracts') },
        { label: 'Devoluções', value: stats.next10.returns, icon: 'input', onClick: () => navigateTo('contracts') },
      ],
    },
  ];

  const periodRows = [
    { label: 'Hoje', data: stats.dayStats },
    { label: 'Esta semana', data: stats.weekStats },
    { label: 'Este mês', data: stats.monthStats },
  ];

  return (
    <div className="max-w-7xl mx-auto pb-12 space-y-6 animate-in fade-in duration-500">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-navy">
            Visão Geral
          </h1>
          <p className="text-[13px] text-slate-500 mt-0.5">
            {formattedToday} · Acompanhamento operacional{!isVendedor ? ' e financeiro' : ''}
          </p>
        </div>

        <div className="grid grid-cols-3 sm:flex sm:flex-wrap items-center gap-2">
          <button
            onClick={() => openWizard()}
            className="inline-flex items-center justify-center gap-1.5 h-10 sm:h-auto px-3 sm:px-3.5 sm:py-1.5 rounded-xl sm:rounded-lg bg-navy text-white text-[12px] sm:text-[12.5px] font-semibold hover:bg-slate-800 active:scale-95 transition-all"
          >
            <span className="material-symbols-outlined text-[16px]">add</span>
            <span>Contrato</span>
          </button>
          <button
            onClick={() => navigateTo('logistics')}
            className="inline-flex items-center justify-center gap-1.5 h-10 sm:h-auto px-3 sm:py-1.5 rounded-xl sm:rounded-lg bg-white border border-slate-200/90 text-[12px] sm:text-[12.5px] font-medium text-slate-700 hover:text-navy hover:border-slate-300 active:scale-95 transition-all"
          >
            <span className="material-symbols-outlined text-[16px] text-slate-400">
              local_laundry_service
            </span>
            <span>Logística</span>
          </button>
          <button
            onClick={() => navigateTo('agenda')}
            className="inline-flex items-center justify-center gap-1.5 h-10 sm:h-auto px-3 sm:py-1.5 rounded-xl sm:rounded-lg bg-white border border-slate-200/90 text-[12px] sm:text-[12.5px] font-medium text-slate-700 hover:text-navy hover:border-slate-300 active:scale-95 transition-all"
          >
            <span className="material-symbols-outlined text-[16px] text-slate-400">
              calendar_month
            </span>
            <span>Agenda</span>
          </button>
        </div>
      </div>

      {/* Executive KPI Strip (Admin / Gerente) */}
      {!isVendedor && (
        <div className="grid grid-cols-2 xl:grid-cols-4 gap-3 sm:gap-4">
          {/* Recebido no mês */}
          <div
            onClick={() => navigateTo('financial')}
            className="bg-white rounded-xl border border-slate-200/80 p-3.5 sm:p-4 hover:border-slate-300 active:scale-[0.99] transition-all cursor-pointer"
          >
            <div className="flex items-center justify-between gap-1">
              <span className="text-[11.5px] sm:text-[12px] font-medium text-slate-500 truncate">
                Recebido no mês
              </span>
              <span className="material-symbols-outlined text-[18px] text-emerald-600 shrink-0">
                trending_up
              </span>
            </div>
            <p className="mt-2 text-lg sm:text-2xl font-bold tracking-tight text-navy tabular-nums truncate">
              {formatBRL(stats.monthStats.totalReceived)}
            </p>
            <p className="mt-1.5 text-[11px] sm:text-[11.5px] text-slate-400 tabular-nums truncate">
              Hoje: <span className="text-slate-600 font-medium">{formatBRL(stats.dayStats.totalReceived)}</span>
            </p>
          </div>

          {/* Pedidos no mês */}
          <div
            onClick={() => navigateTo('contracts')}
            className="bg-white rounded-xl border border-slate-200/80 p-3.5 sm:p-4 hover:border-slate-300 active:scale-[0.99] transition-all cursor-pointer"
          >
            <div className="flex items-center justify-between gap-1">
              <span className="text-[11.5px] sm:text-[12px] font-medium text-slate-500 truncate">
                Pedidos (mês)
              </span>
              <span className="material-symbols-outlined text-[18px] text-primary shrink-0">
                description
              </span>
            </div>
            <p className="mt-2 text-lg sm:text-2xl font-bold tracking-tight text-navy tabular-nums truncate">
              {formatBRL(stats.monthStats.totalOrders)}
            </p>
            <p className="mt-1.5 text-[11px] sm:text-[11.5px] text-slate-400 tabular-nums truncate">
              <span className="text-slate-600 font-medium">{stats.monthStats.numOrders}</span>{' '}
              {stats.monthStats.numOrders === 1 ? 'contrato no mês' : 'contratos no mês'}
            </p>
          </div>

          {/* Contas a receber */}
          <div
            onClick={() => navigateTo('financial')}
            className="bg-white rounded-xl border border-slate-200/80 p-3.5 sm:p-4 hover:border-slate-300 active:scale-[0.99] transition-all cursor-pointer"
          >
            <div className="flex items-center justify-between gap-1">
              <span className="text-[11.5px] sm:text-[12px] font-medium text-slate-500 truncate">
                Contas a receber
              </span>
              <span className="material-symbols-outlined text-[18px] text-slate-400 shrink-0">
                arrow_downward
              </span>
            </div>
            <p className="mt-2 text-lg sm:text-2xl font-bold tracking-tight text-navy tabular-nums truncate">
              {formatBRL(receivables.total)}
            </p>
            <p className="mt-1.5 text-[11px] sm:text-[11.5px] text-slate-400 tabular-nums truncate">
              <span className="text-slate-600 font-medium">{receivables.count}</span>{' '}
              {receivables.count === 1 ? 'contrato em aberto' : 'contratos em aberto'}
            </p>
          </div>

          {/* Contas a pagar */}
          <div
            onClick={() => navigateTo('payables')}
            className="bg-white rounded-xl border border-slate-200/80 p-3.5 sm:p-4 hover:border-slate-300 active:scale-[0.99] transition-all cursor-pointer"
          >
            <div className="flex items-center justify-between gap-1">
              <span className="text-[11.5px] sm:text-[12px] font-medium text-slate-500 truncate">
                Contas a pagar
              </span>
              <span
                className={`material-symbols-outlined text-[18px] shrink-0 ${
                  payables.count > 0 ? 'text-red-500' : 'text-slate-400'
                }`}
              >
                arrow_upward
              </span>
            </div>
            <p className="mt-2 text-2xl font-bold tracking-tight text-navy tabular-nums">
              {formatBRL(payables.total)}
            </p>
            <p className="mt-1.5 text-[11.5px] text-slate-400 tabular-nums">
              <span className={`font-medium ${payables.count > 0 ? 'text-red-600' : 'text-slate-600'}`}>
                {payables.count}
              </span>{' '}
              {payables.count === 1 ? 'pendência em aberto' : 'pendências em aberto'}
            </p>
          </div>
        </div>
      )}

      {/* Main Grid: Operations + Today's Agenda */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Operação & Logística */}
        <div className="lg:col-span-8 bg-white rounded-xl border border-slate-200/80 overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
            <div>
              <h2 className="text-[14px] font-semibold text-navy">
                Operação & Logística
              </h2>
              <p className="text-[12px] text-slate-400 mt-0.5">
                Provas, retiradas e devoluções por janela de prazo
              </p>
            </div>
            {totalOverdue > 0 ? (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-red-50 text-red-600 text-[11.5px] font-semibold tabular-nums">
                <span className="size-1.5 rounded-full bg-red-500" />
                {totalOverdue} em atraso
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 text-[11.5px] font-medium">
                <span className="size-1.5 rounded-full bg-emerald-500" />
                Em dia
              </span>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-slate-100">
            {operationsColumns.map((col) => (
              <div key={col.title} className="p-5">
                <div className="flex items-center justify-between mb-3.5">
                  <span className="text-[12px] font-semibold uppercase tracking-wider text-slate-500">
                    {col.title}
                  </span>
                  {col.tone === 'today' && (
                    <span className="size-2 rounded-full bg-primary" />
                  )}
                </div>

                <div className="space-y-1.5">
                  {col.rows.map((row) => {
                    const hasItems = row.value > 0;
                    const isAlert = col.tone === 'danger' && hasItems;

                    return (
                      <button
                        type="button"
                        key={row.label}
                        onClick={row.onClick}
                        className={`w-full text-left flex items-center justify-between px-3 py-2 rounded-lg transition-colors cursor-pointer ${
                          isAlert
                            ? 'bg-red-50/80 text-red-700 hover:bg-red-100/70'
                            : hasItems && col.tone === 'today'
                            ? 'bg-slate-50 text-navy hover:bg-slate-100'
                            : 'text-slate-600 hover:bg-slate-50'
                        }`}
                      >
                        <div className="flex items-center gap-2.5">
                          <span
                            className={`material-symbols-outlined text-[18px] ${
                              isAlert
                                ? 'text-red-500'
                                : hasItems
                                ? 'text-slate-600'
                                : 'text-slate-400'
                            }`}
                          >
                            {row.icon}
                          </span>
                          <span className="text-[13px] font-medium">{row.label}</span>
                        </div>

                        <span
                          className={`text-[13px] font-semibold tabular-nums px-2 py-0.5 rounded-md ${
                            isAlert
                              ? 'bg-red-100/80 text-red-700'
                              : hasItems
                              ? 'bg-slate-100 text-navy'
                              : 'text-slate-400'
                          }`}
                        >
                          {row.value}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Agenda do Dia */}
        <div className="lg:col-span-4 bg-white rounded-xl border border-slate-200/80 flex flex-col overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
            <div>
              <h2 className="text-[14px] font-semibold text-navy">Agenda de hoje</h2>
              <p className="text-[12px] text-slate-400 mt-0.5 tabular-nums">
                {agendaToday.length}{' '}
                {agendaToday.length === 1 ? 'compromisso' : 'compromissos'}
              </p>
            </div>
            <button
              onClick={() => navigateTo('agenda')}
              className="text-[12px] font-medium text-slate-500 hover:text-navy transition-colors"
            >
              Abrir →
            </button>
          </div>

          <div className="flex-1 p-4 max-h-[240px] overflow-y-auto">
            {agendaToday.length === 0 ? (
              <div className="h-full min-h-[150px] flex flex-col items-center justify-center text-center px-4">
                <div className="size-9 rounded-lg bg-slate-50 border border-slate-100 flex items-center justify-center text-slate-400 mb-2.5">
                  <span className="material-symbols-outlined text-[18px]">event_busy</span>
                </div>
                <p className="text-[13px] font-medium text-slate-600">
                  Sem compromissos hoje
                </p>
                <p className="text-[11.5px] text-slate-400 mt-0.5">
                  Provas e atendimentos do dia aparecerão aqui.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {agendaToday.map((apt) => (
                  <div
                    key={apt.id}
                    onClick={() => {
                      if (apt.contractId) {
                        setSelectedContractId(apt.contractId);
                        navigateTo('contracts');
                      } else {
                        navigateTo('agenda');
                      }
                    }}
                    className="flex items-center gap-3 py-2.5 px-1.5 -mx-1.5 rounded-lg first:pt-1.5 last:pb-1.5 hover:bg-slate-50 cursor-pointer transition-colors"
                  >
                    <span className="px-2 py-1 rounded-md bg-slate-100 text-navy text-[11.5px] font-semibold tabular-nums shrink-0">
                      {apt.time}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="text-[13px] font-medium text-navy truncate">
                        {apt.clientName || 'Cliente'}
                      </p>
                      <p className="text-[11.5px] text-slate-400 truncate">{apt.type}</p>
                    </div>
                    {apt.status === 'Agendado' && (
                      <button
                        type="button"
                        title="Concluir atendimento"
                        onClick={(e) => {
                          e.stopPropagation();
                          updateAppointment({ ...apt, status: 'Concluído' });
                        }}
                        className="size-7 rounded-md border border-slate-200 text-slate-400 hover:text-emerald-600 hover:border-emerald-200 hover:bg-emerald-50 flex items-center justify-center shrink-0 transition-colors"
                      >
                        <span className="material-symbols-outlined text-[16px]">check</span>
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Average Ticket Matrix (Admin / Gerente) */}
      {!isVendedor && (
        <TicketMatrixCard
          contracts={contracts}
          maskBRL={maskBRL}
          hideValues={hideValues}
        />
      )}

      {/* Period Breakdown Table (Admin / Gerente) */}
      {!isVendedor && (
        <div className="bg-white rounded-xl border border-slate-200/80 overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between">
            <h2 className="text-[14px] font-semibold text-navy">
              Resumo de resultados por período
            </h2>
            <span className="text-[11.5px] text-slate-400">
              Contratos ativos e entradas financeiras
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-100 bg-slate-50/50">
                  <th className="py-2.5 px-5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                    Período
                  </th>
                  <th className="py-2.5 px-5 text-[11px] font-semibold uppercase tracking-wider text-slate-400 text-right">
                    Nº de pedidos
                  </th>
                  <th className="py-2.5 px-5 text-[11px] font-semibold uppercase tracking-wider text-slate-400 text-right">
                    Total de pedidos
                  </th>
                  <th className="py-2.5 px-5 text-[11px] font-semibold uppercase tracking-wider text-slate-400 text-right">
                    Total recebido
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {periodRows.map((row) => (
                  <tr key={row.label} className="hover:bg-slate-50/60 transition-colors">
                    <td className="py-3 px-5 text-[13px] font-medium text-navy">
                      {row.label}
                    </td>
                    <td className="py-3 px-5 text-[13px] text-slate-600 text-right tabular-nums">
                      {row.data.numOrders}
                    </td>
                    <td className="py-3 px-5 text-[13px] text-slate-600 text-right tabular-nums">
                      {formatBRL(row.data.totalOrders)}
                    </td>
                    <td className="py-3 px-5 text-[13px] font-semibold text-navy text-right tabular-nums">
                      {formatBRL(row.data.totalReceived)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
