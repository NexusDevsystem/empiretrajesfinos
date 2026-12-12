import React, { useState, useMemo } from 'react';
import { useApp } from '../contexts/AppContext';
import { useToast } from '../contexts/ToastContext';
import { usePrivacy } from '../contexts/PrivacyContext';
import { Contract, Item } from '../types';
import {
    addDaysLocal,
    formatContractCode,
    formatDateBR,
    formatDateKey,
    getTodayLocalKey,
    parseCalendarDate,
} from '../utils/dateUtils';

const SANITATION_BUFFER_DAYS = 2;
const OPERATIONAL_BLOCKED_STATUSES: string[] = [
    'Devolução',
    'No Atelier',
    'Na Lavanderia',
    'Quarentena',
];

type AvailabilityKind =
    | 'available'
    | 'rented'
    | 'sanitation'
    | 'operational'
    | 'sold';

type ConflictReason = 'rental' | 'post_sanitation' | 'pre_sanitation' | 'sale';

interface ContractConflict {
    contract: Contract;
    clientLabel: string;
    code: string;
    startDate: Date;
    endDate: Date;
    bufferEndDate: Date;
    units: number;
    reason: ConflictReason;
}

interface ItemDiagnostic {
    item: Item;
    totalQty: number;
    freeUnits: number;
    physicallyBlocked: number;
    available: boolean;
    kind: AvailabilityKind;
    badgeLabel: string;
    summaryText: string;
    nextFreeLabel: string | null;
    conflicts: ContractConflict[];
}

function getWeekdayLabel(d: Date): string {
    return d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
}

function matchesSizeFilter(itemSize: string | undefined, selectedSize: string): boolean {
    if (!selectedSize) return true;
    if (!itemSize) return false;
    return itemSize.trim().toUpperCase() === selectedSize.trim().toUpperCase();
}

function formatBRL(value: number): string {
    return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(value || 0);
}

export default function AvailabilitySearch() {
    const { items, contracts, clients, openWizard } = useApp();
    const { showToast } = useToast();
    const { maskBRL } = usePrivacy();
    const formatPrice = (value: number) => maskBRL(value);

    // Filters
    const [searchText, setSearchText] = useState('');
    const [startDate, setStartDate] = useState('');
    const [endDate, setEndDate] = useState('');
    const [selectedType, setSelectedType] = useState('');
    const [selectedSize, setSelectedSize] = useState('');
    const [selectedColor, setSelectedColor] = useState('');
    const [statusTab, setStatusTab] = useState<'all' | 'available' | 'unavailable'>('all');
    const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');

    // Multi-selection for creating a contract with multiple items
    const [selectedItemIds, setSelectedItemIds] = useState<string[]>([]);

    // Item Schedule Modal
    const [timelineItem, setTimelineItem] = useState<Item | null>(null);
    const [calendarMonth, setCalendarMonth] = useState<Date>(() => {
        const now = new Date();
        return new Date(now.getFullYear(), now.getMonth(), 1);
    });

    const todayKey = getTodayLocalKey();
    const hasCustomRange = Boolean(startDate && endDate);
    const isRangeInvalid = Boolean(startDate && endDate && startDate > endDate);

    // Effective window evaluated (chosen period, or today when no full range is set)
    const evalStartKey = hasCustomRange && !isRangeInvalid ? startDate : startDate || todayKey;
    const evalEndKey = hasCustomRange && !isRangeInvalid ? endDate : startDate || todayKey;

    const types = useMemo(
        () => Array.from(new Set(items.map((i) => i.type).filter(Boolean))).sort(),
        [items]
    );
    const sizes = useMemo(
        () => Array.from(new Set(items.map((i) => i.size).filter(Boolean))).sort(),
        [items]
    );
    const colors = useMemo(
        () => Array.from(new Set(items.map((i) => i.color).filter(Boolean))).sort(),
        [items]
    );

    const clientNameMap = useMemo(() => {
        const map = new Map<string, string>();
        clients.forEach((c) => map.set(c.id, c.name));
        return map;
    }, [clients]);

    const activeContracts = useMemo(
        () =>
            contracts.filter(
                (c) =>
                    c.status !== 'Cancelado' &&
                    c.status !== 'Finalizado' &&
                    c.status !== 'Rascunho'
            ),
        [contracts]
    );

    const diagnoseItem = useMemo(() => {
        const reqStart = parseCalendarDate(evalStartKey);
        const reqEnd = parseCalendarDate(evalEndKey);
        const reqEndWithBuffer = reqEnd ? addDaysLocal(reqEnd, SANITATION_BUFFER_DAYS) : null;

        return (item: Item): ItemDiagnostic => {
            const totalQty = item.totalQuantity ?? 1;
            const physicallyBlocked = OPERATIONAL_BLOCKED_STATUSES.includes(item.status) ? 1 : 0;

            if (item.status === 'Vendido' || totalQty <= 0) {
                return {
                    item,
                    totalQty,
                    freeUnits: 0,
                    physicallyBlocked: 0,
                    available: false,
                    kind: 'sold',
                    badgeLabel: 'Vendido',
                    summaryText: 'Peça baixada do acervo para locação.',
                    nextFreeLabel: null,
                    conflicts: [],
                };
            }

            const conflicts: ContractConflict[] = [];
            let rentedUnits = 0;

            if (reqStart && reqEnd && reqEndWithBuffer) {
                for (const c of activeContracts) {
                    const occurrences = [...(c.items || []), ...(c.saleItems || [])].filter(
                        (id) => id === item.id
                    ).length;
                    if (occurrences === 0) continue;

                    const cStart = parseCalendarDate(c.startDate || c.eventDate);
                    const cEnd = parseCalendarDate(c.endDate || c.eventDate);
                    if (!cStart || !cEnd) continue;

                    const isSale = c.contractType === 'Venda';
                    const cBufferEnd = isSale
                        ? new Date(2100, 0, 1)
                        : addDaysLocal(cEnd, SANITATION_BUFFER_DAYS);

                    const overlaps = !(reqEndWithBuffer < cStart || reqStart > cBufferEnd);
                    if (!overlaps) continue;

                    let reason: ConflictReason = 'rental';
                    if (isSale) {
                        reason = 'sale';
                    } else if (!(reqEnd < cStart || reqStart > cEnd)) {
                        reason = 'rental';
                    } else if (reqStart > cEnd && reqStart <= cBufferEnd) {
                        reason = 'post_sanitation';
                    } else {
                        reason = 'pre_sanitation';
                    }

                    const clientLabel =
                        c.clientName || clientNameMap.get(c.clientId) || 'Cliente não informado';

                    conflicts.push({
                        contract: c,
                        clientLabel,
                        code: formatContractCode(c),
                        startDate: cStart,
                        endDate: cEnd,
                        bufferEndDate: cBufferEnd,
                        units: occurrences,
                        reason,
                    });
                    rentedUnits += occurrences;
                }
            }

            const usedUnits = rentedUnits + physicallyBlocked;
            const freeUnits = Math.max(0, totalQty - usedUnits);
            const available = freeUnits > 0;

            if (available) {
                const isPartial = usedUnits > 0 && totalQty > 1;
                return {
                    item,
                    totalQty,
                    freeUnits,
                    physicallyBlocked,
                    available: true,
                    kind: 'available',
                    badgeLabel:
                        totalQty > 1
                            ? `${freeUnits}/${totalQty} livres`
                            : hasCustomRange
                            ? 'Livre no período'
                            : 'Disponível hoje',
                    summaryText: isPartial
                        ? `${usedUnits} unidade(s) ocupada(s), mas há ${freeUnits} disponível(is).`
                        : hasCustomRange
                        ? `Sem conflitos entre ${getWeekdayLabel(reqStart!)} e ${getWeekdayLabel(reqEnd!)}.`
                        : 'Pronta para locação ou reserva imediata.',
                    nextFreeLabel: null,
                    conflicts,
                };
            }

            // Unavailable — explain clearly why
            const saleConflict = conflicts.find((c) => c.reason === 'sale');
            if (saleConflict) {
                return {
                    item,
                    totalQty,
                    freeUnits: 0,
                    physicallyBlocked,
                    available: false,
                    kind: 'sold',
                    badgeLabel: 'Em venda',
                    summaryText: `Reservado em contrato de venda (${saleConflict.code} · ${saleConflict.clientLabel}).`,
                    nextFreeLabel: null,
                    conflicts,
                };
            }

            const directRental = conflicts.find((c) => c.reason === 'rental');
            if (directRental) {
                const nextFree = addDaysLocal(directRental.bufferEndDate, 1);
                return {
                    item,
                    totalQty,
                    freeUnits: 0,
                    physicallyBlocked,
                    available: false,
                    kind: 'rented',
                    badgeLabel: 'Alugado',
                    summaryText: `${directRental.code} · ${directRental.clientLabel} (${getWeekdayLabel(
                        directRental.startDate
                    )} a ${getWeekdayLabel(directRental.endDate)})`,
                    nextFreeLabel: `Livre em ${formatDateBR(nextFree)}`,
                    conflicts,
                };
            }

            const sanitationConflict = conflicts[0];
            if (sanitationConflict) {
                if (sanitationConflict.reason === 'post_sanitation') {
                    const nextFree = addDaysLocal(sanitationConflict.bufferEndDate, 1);
                    return {
                        item,
                        totalQty,
                        freeUnits: 0,
                        physicallyBlocked,
                        available: false,
                        kind: 'sanitation',
                        badgeLabel: 'Higienização',
                        summaryText: `Em higienização pós-locação (${sanitationConflict.code}, retorno ${getWeekdayLabel(
                            sanitationConflict.endDate
                        )}).`,
                        nextFreeLabel: `Libera em ${formatDateBR(nextFree)}`,
                        conflicts,
                    };
                }

                return {
                    item,
                    totalQty,
                    freeUnits: 0,
                    physicallyBlocked,
                    available: false,
                    kind: 'sanitation',
                    badgeLabel: 'Conflito de preparo',
                    summaryText: `Conflita com preparo de 2 dias antes do contrato ${sanitationConflict.code} (${getWeekdayLabel(
                        sanitationConflict.startDate
                    )}).`,
                    nextFreeLabel: `Retornar até ${formatDateBR(
                        addDaysLocal(sanitationConflict.startDate, -(SANITATION_BUFFER_DAYS + 1))
                    )}`,
                    conflicts,
                };
            }

            // Operational status block (Devolução / No Atelier / Na Lavanderia / Quarentena)
            return {
                item,
                totalQty,
                freeUnits: 0,
                physicallyBlocked,
                available: false,
                kind: 'operational',
                badgeLabel: item.status,
                summaryText: `Bloqueio operacional atual: peça marcada como "${item.status}".`,
                nextFreeLabel: 'Liberar em Vestuário / Logística',
                conflicts,
            };
        };
    }, [activeContracts, clientNameMap, evalEndKey, evalStartKey, hasCustomRange]);

    // First filter by attribute/search (keeps KPI counts aligned with current search)
    const attributeFilteredDiagnostics = useMemo(() => {
        const q = searchText.trim().toLowerCase();

        return items
            .filter((item) => {
                if (selectedType && item.type !== selectedType) return false;
                if (!matchesSizeFilter(item.size, selectedSize)) return false;
                if (selectedColor && item.color !== selectedColor) return false;

                if (q) {
                    const code = (item.code || item.id.slice(-6)).toLowerCase();
                    const haystack = `${item.name} ${code} ${item.type} ${item.color || ''} ${item.size}`.toLowerCase();
                    if (!haystack.includes(q)) return false;
                }
                return true;
            })
            .map(diagnoseItem)
            .sort((a, b) => {
                if (a.available !== b.available) return a.available ? -1 : 1;
                return a.item.name.localeCompare(b.item.name, 'pt-BR');
            });
    }, [items, selectedType, selectedSize, selectedColor, searchText, diagnoseItem]);

    const counts = useMemo(() => {
        let available = 0;
        let rented = 0;
        let sanitationOrOp = 0;
        let unavailable = 0;

        for (const d of attributeFilteredDiagnostics) {
            if (d.available) {
                available++;
            } else {
                unavailable++;
                if (d.kind === 'rented') rented++;
                else if (d.kind === 'sanitation' || d.kind === 'operational') sanitationOrOp++;
            }
        }

        return {
            total: attributeFilteredDiagnostics.length,
            available,
            unavailable,
            rented,
            sanitationOrOp,
        };
    }, [attributeFilteredDiagnostics]);

    const visibleDiagnostics = useMemo(() => {
        if (statusTab === 'available') {
            return attributeFilteredDiagnostics.filter((d) => d.available);
        }
        if (statusTab === 'unavailable') {
            return attributeFilteredDiagnostics.filter((d) => !d.available);
        }
        return attributeFilteredDiagnostics;
    }, [attributeFilteredDiagnostics, statusTab]);

    const applyQuickPreset = (preset: 'today' | 'weekend' | 'next_weekend' | 'clear') => {
        if (preset === 'clear') {
            setStartDate('');
            setEndDate('');
            return;
        }
        const now = new Date();
        const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());

        if (preset === 'today') {
            const key = formatDateKey(today);
            setStartDate(key);
            setEndDate(key);
            return;
        }

        // Find upcoming Friday (day 5) -> Monday (day 1, +3 days)
        const day = today.getDay();
        const daysUntilFriday = (5 - day + 7) % 7;
        const thisFriday = addDaysLocal(today, daysUntilFriday);
        const targetFriday = preset === 'weekend' ? thisFriday : addDaysLocal(thisFriday, 7);
        const targetMonday = addDaysLocal(targetFriday, 3);

        setStartDate(formatDateKey(targetFriday));
        setEndDate(formatDateKey(targetMonday));
    };

    const handleClearAllFilters = () => {
        setSearchText('');
        setStartDate('');
        setEndDate('');
        setSelectedType('');
        setSelectedSize('');
        setSelectedColor('');
        setStatusTab('all');
        setSelectedItemIds([]);
    };

    const toggleSelectItem = (itemId: string) => {
        setSelectedItemIds((prev) =>
            prev.includes(itemId) ? prev.filter((id) => id !== itemId) : [...prev, itemId]
        );
    };

    const handleReserveItems = (itemIds: string[]) => {
        if (isRangeInvalid) {
            showToast('warning', 'A data de devolução não pode ser anterior à retirada.');
            return;
        }
        setTimelineItem(null);
        openWizard({
            startDate: startDate || undefined,
            endDate: endDate || undefined,
            itemIds,
        });
    };

    const openTimelineModal = (item: Item) => {
        const ref = parseCalendarDate(startDate) || new Date();
        setCalendarMonth(new Date(ref.getFullYear(), ref.getMonth(), 1));
        setTimelineItem(item);
    };

    const timelineDiagnostic = useMemo(() => {
        if (!timelineItem) return null;
        return diagnoseItem(timelineItem);
    }, [timelineItem, diagnoseItem]);

    const timelineContracts = useMemo(() => {
        if (!timelineItem) return [];
        return activeContracts
            .filter((c) => [...(c.items || []), ...(c.saleItems || [])].includes(timelineItem.id))
            .sort((a, b) => {
                const da = formatDateKey(a.startDate || a.eventDate);
                const db = formatDateKey(b.startDate || b.eventDate);
                return da.localeCompare(db);
            });
    }, [timelineItem, activeContracts]);

    const hasActiveFilters = Boolean(
        searchText || startDate || endDate || selectedType || selectedSize || selectedColor || statusTab !== 'all'
    );

    const periodSubtitle = hasCustomRange && !isRangeInvalid
        ? `Avaliando disponibilidade de ${formatDateBR(startDate)} até ${formatDateBR(endDate)} (inclui margem automática de 2 dias de higienização)`
        : startDate && !endDate
        ? `Avaliando disponibilidade para ${formatDateBR(startDate)} — informe a devolução para validar o período completo`
        : 'Visualizando situação atual do acervo hoje — selecione Retirada e Devolução para simular reservas';

    const getBadgeStyles = (kind: AvailabilityKind) => {
        switch (kind) {
            case 'available':
                return 'bg-emerald-50 text-emerald-700 border-emerald-200';
            case 'rented':
                return 'bg-red-50 text-red-700 border-red-200';
            case 'sanitation':
                return 'bg-amber-50 text-amber-700 border-amber-200';
            case 'operational':
                return 'bg-slate-100 text-slate-700 border-slate-200';
            case 'sold':
                return 'bg-slate-200/80 text-slate-600 border-slate-300';
        }
    };

    return (
        <div className="w-full h-full flex flex-col gap-4 pb-6 animate-in fade-in duration-300">
            {/* Page Header */}
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 shrink-0">
                <div>
                    <h1 className="text-xl font-bold tracking-tight text-navy">Disponibilidade</h1>
                    <p className="text-[12.5px] text-slate-500 mt-0.5">{periodSubtitle}</p>
                </div>

                <div className="flex items-center gap-2 self-end sm:self-auto">
                    {selectedItemIds.length > 0 && (
                        <button
                            onClick={() => handleReserveItems(selectedItemIds)}
                            className="h-9 px-3.5 rounded-lg bg-navy text-white text-[12.5px] font-semibold hover:bg-slate-800 transition-colors inline-flex items-center gap-1.5"
                        >
                            <span className="material-symbols-outlined text-[16px]">add_circle</span>
                            Reservar selecionadas ({selectedItemIds.length})
                        </button>
                    )}

                    {hasActiveFilters && (
                        <button
                            onClick={handleClearAllFilters}
                            className="h-9 px-3 rounded-lg bg-white border border-slate-200 text-[12.5px] font-medium text-slate-600 hover:text-navy hover:bg-slate-50 transition-colors inline-flex items-center gap-1.5"
                        >
                            <span className="material-symbols-outlined text-[16px]">filter_alt_off</span>
                            Limpar
                        </button>
                    )}

                    {/* View Toggle */}
                    <div className="inline-flex p-0.5 rounded-lg bg-slate-100 border border-slate-200/80">
                        <button
                            type="button"
                            onClick={() => setViewMode('grid')}
                            title="Visualização em grade"
                            className={`size-8 rounded-md flex items-center justify-center transition-colors ${
                                viewMode === 'grid'
                                    ? 'bg-white text-navy shadow-sm'
                                    : 'text-slate-500 hover:text-navy'
                            }`}
                        >
                            <span className="material-symbols-outlined text-[18px]">grid_view</span>
                        </button>
                        <button
                            type="button"
                            onClick={() => setViewMode('list')}
                            title="Visualização em lista"
                            className={`size-8 rounded-md flex items-center justify-center transition-colors ${
                                viewMode === 'list'
                                    ? 'bg-white text-navy shadow-sm'
                                    : 'text-slate-500 hover:text-navy'
                            }`}
                        >
                            <span className="material-symbols-outlined text-[18px]">view_list</span>
                        </button>
                    </div>
                </div>
            </div>

            {/* KPI Summary Row */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 shrink-0">
                <div className="bg-white border border-slate-200/80 rounded-xl px-4 py-3 flex items-center justify-between">
                    <div>
                        <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                            No filtro atual
                        </span>
                        <p className="text-xl font-bold text-navy tabular-nums mt-0.5">{counts.total}</p>
                    </div>
                    <div className="size-9 rounded-lg bg-slate-50 border border-slate-100 flex items-center justify-center text-slate-500">
                        <span className="material-symbols-outlined text-[19px]">checkroom</span>
                    </div>
                </div>

                <button
                    type="button"
                    onClick={() => setStatusTab(statusTab === 'available' ? 'all' : 'available')}
                    className={`bg-white border rounded-xl px-4 py-3 flex items-center justify-between text-left transition-colors ${
                        statusTab === 'available'
                            ? 'border-emerald-400 ring-2 ring-emerald-500/10'
                            : 'border-slate-200/80 hover:border-slate-300'
                    }`}
                >
                    <div>
                        <span className="text-[11px] font-semibold uppercase tracking-wider text-emerald-600">
                            Disponíveis
                        </span>
                        <p className="text-xl font-bold text-navy tabular-nums mt-0.5">{counts.available}</p>
                    </div>
                    <div className="size-9 rounded-lg bg-emerald-50 border border-emerald-100 flex items-center justify-center text-emerald-600">
                        <span className="material-symbols-outlined text-[19px]">event_available</span>
                    </div>
                </button>

                <button
                    type="button"
                    onClick={() => setStatusTab(statusTab === 'unavailable' ? 'all' : 'unavailable')}
                    className={`bg-white border rounded-xl px-4 py-3 flex items-center justify-between text-left transition-colors ${
                        statusTab === 'unavailable'
                            ? 'border-red-300 ring-2 ring-red-500/10'
                            : 'border-slate-200/80 hover:border-slate-300'
                    }`}
                >
                    <div>
                        <span className="text-[11px] font-semibold uppercase tracking-wider text-red-600">
                            Em locação
                        </span>
                        <p className="text-xl font-bold text-navy tabular-nums mt-0.5">{counts.rented}</p>
                    </div>
                    <div className="size-9 rounded-lg bg-red-50 border border-red-100 flex items-center justify-center text-red-600">
                        <span className="material-symbols-outlined text-[19px]">event_busy</span>
                    </div>
                </button>

                <button
                    type="button"
                    onClick={() => setStatusTab(statusTab === 'unavailable' ? 'all' : 'unavailable')}
                    className="bg-white border border-slate-200/80 hover:border-slate-300 rounded-xl px-4 py-3 flex items-center justify-between text-left transition-colors"
                >
                    <div>
                        <span className="text-[11px] font-semibold uppercase tracking-wider text-amber-600">
                            Higienização / Oper.
                        </span>
                        <p className="text-xl font-bold text-navy tabular-nums mt-0.5">{counts.sanitationOrOp}</p>
                    </div>
                    <div className="size-9 rounded-lg bg-amber-50 border border-amber-100 flex items-center justify-center text-amber-600">
                        <span className="material-symbols-outlined text-[19px]">local_laundry_service</span>
                    </div>
                </button>
            </div>

            {/* Unified Filter & Period Bar */}
            <div className="bg-white border border-slate-200/80 rounded-xl p-4 space-y-3 shrink-0">
                <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
                    {/* Text Search */}
                    <div className="md:col-span-4 relative">
                        <span className="material-symbols-outlined text-[18px] text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none">
                            search
                        </span>
                        <input
                            type="text"
                            value={searchText}
                            onChange={(e) => setSearchText(e.target.value)}
                            placeholder="Buscar por nome, código ou cor..."
                            className="w-full h-9 pl-9 pr-3 rounded-lg border border-slate-200 bg-slate-50/70 focus:bg-white focus:border-slate-400 outline-none text-[13px] text-navy placeholder:text-slate-400 transition-colors"
                        />
                    </div>

                    {/* Retirada */}
                    <div className="md:col-span-2">
                        <div className="relative">
                            <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 absolute left-2.5 top-1 pointer-events-none">
                                Retirada
                            </span>
                            <input
                                type="date"
                                value={startDate}
                                onChange={(e) => {
                                    const nextStart = e.target.value;
                                    setStartDate(nextStart);
                                    if (nextStart && (!endDate || endDate < nextStart)) {
                                        const parsed = parseCalendarDate(nextStart);
                                        if (parsed) {
                                            setEndDate(formatDateKey(addDaysLocal(parsed, 2)));
                                        }
                                    }
                                }}
                                className="w-full h-9 pt-3.5 pb-0.5 px-2.5 rounded-lg border border-slate-200 bg-slate-50/70 focus:bg-white focus:border-slate-400 outline-none text-[12px] font-medium text-navy tabular-nums transition-colors"
                            />
                        </div>
                    </div>

                    {/* Devolução */}
                    <div className="md:col-span-2">
                        <div className="relative">
                            <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 absolute left-2.5 top-1 pointer-events-none">
                                Devolução
                            </span>
                            <input
                                type="date"
                                value={endDate}
                                min={startDate || undefined}
                                onChange={(e) => setEndDate(e.target.value)}
                                className={`w-full h-9 pt-3.5 pb-0.5 px-2.5 rounded-lg border bg-slate-50/70 focus:bg-white outline-none text-[12px] font-medium text-navy tabular-nums transition-colors ${
                                    isRangeInvalid
                                        ? 'border-red-400 focus:border-red-500'
                                        : 'border-slate-200 focus:border-slate-400'
                                }`}
                            />
                        </div>
                    </div>

                    {/* Category */}
                    <div className="md:col-span-2 relative">
                        <select
                            value={selectedType}
                            onChange={(e) => setSelectedType(e.target.value)}
                            className="w-full h-9 pl-3 pr-8 rounded-lg border border-slate-200 bg-slate-50/70 focus:bg-white focus:border-slate-400 outline-none text-[12.5px] font-medium text-navy appearance-none cursor-pointer"
                        >
                            <option value="">Todas categorias</option>
                            {types.map((t) => (
                                <option key={t} value={t}>
                                    {t}
                                </option>
                            ))}
                        </select>
                        <span className="material-symbols-outlined absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none text-slate-400 text-[16px]">
                            expand_more
                        </span>
                    </div>

                    {/* Size & Color */}
                    <div className="md:col-span-2 grid grid-cols-2 gap-2">
                        <div className="relative">
                            <select
                                value={selectedSize}
                                onChange={(e) => setSelectedSize(e.target.value)}
                                className="w-full h-9 pl-2.5 pr-6 rounded-lg border border-slate-200 bg-slate-50/70 focus:bg-white focus:border-slate-400 outline-none text-[12.5px] font-medium text-navy appearance-none cursor-pointer"
                            >
                                <option value="">Tam.</option>
                                {sizes.map((s) => (
                                    <option key={s} value={s}>
                                        {s}
                                    </option>
                                ))}
                            </select>
                            <span className="material-symbols-outlined absolute right-1.5 top-1/2 -translate-y-1/2 pointer-events-none text-slate-400 text-[15px]">
                                expand_more
                            </span>
                        </div>

                        <div className="relative">
                            <select
                                value={selectedColor}
                                onChange={(e) => setSelectedColor(e.target.value)}
                                className="w-full h-9 pl-2.5 pr-6 rounded-lg border border-slate-200 bg-slate-50/70 focus:bg-white focus:border-slate-400 outline-none text-[12.5px] font-medium text-navy appearance-none cursor-pointer"
                            >
                                <option value="">Cor</option>
                                {colors.map((c) => (
                                    <option key={c} value={c}>
                                        {c}
                                    </option>
                                ))}
                            </select>
                            <span className="material-symbols-outlined absolute right-1.5 top-1/2 -translate-y-1/2 pointer-events-none text-slate-400 text-[15px]">
                                expand_more
                            </span>
                        </div>
                    </div>
                </div>

                {/* Second Row: Quick Date Presets + Status Tabs */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pt-2 border-t border-slate-100">
                    {/* Quick Date Presets */}
                    <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-[11px] font-medium text-slate-400 mr-1">Atalhos de data:</span>
                        <button
                            type="button"
                            onClick={() => applyQuickPreset('today')}
                            className="h-9 md:h-7 px-3 md:px-2.5 rounded-lg md:rounded-md border border-slate-200 bg-white hover:bg-slate-50 active:scale-95 text-[12px] md:text-[11.5px] font-medium text-slate-600 hover:text-navy transition-all"
                        >
                            Hoje
                        </button>
                        <button
                            type="button"
                            onClick={() => applyQuickPreset('weekend')}
                            className="h-9 md:h-7 px-3 md:px-2.5 rounded-lg md:rounded-md border border-slate-200 bg-white hover:bg-slate-50 active:scale-95 text-[12px] md:text-[11.5px] font-medium text-slate-600 hover:text-navy transition-all"
                        >
                            Este fim de semana
                        </button>
                        <button
                            type="button"
                            onClick={() => applyQuickPreset('next_weekend')}
                            className="h-9 md:h-7 px-3 md:px-2.5 rounded-lg md:rounded-md border border-slate-200 bg-white hover:bg-slate-50 active:scale-95 text-[12px] md:text-[11.5px] font-medium text-slate-600 hover:text-navy transition-all"
                        >
                            Próx. fim de semana
                        </button>
                        {(startDate || endDate) && (
                            <button
                                type="button"
                                onClick={() => applyQuickPreset('clear')}
                                className="h-9 md:h-7 px-2.5 rounded-lg md:rounded-md text-[12px] md:text-[11.5px] font-medium text-slate-400 hover:text-navy transition-colors"
                            >
                                Limpar datas
                            </button>
                        )}
                    </div>

                    {/* Status Segmented Tabs */}
                    <div className="inline-flex p-0.5 rounded-xl md:rounded-lg bg-slate-100 border border-slate-200/80 self-start sm:self-auto max-w-full overflow-x-auto no-scrollbar">
                        <button
                            type="button"
                            onClick={() => setStatusTab('all')}
                            className={`whitespace-nowrap h-9 md:h-7 px-3 rounded-lg md:rounded-md text-[12px] md:text-[11.5px] font-semibold transition-colors ${
                                statusTab === 'all'
                                    ? 'bg-white text-navy shadow-sm'
                                    : 'text-slate-500 hover:text-navy'
                            }`}
                        >
                            Todos ({counts.total})
                        </button>
                        <button
                            type="button"
                            onClick={() => setStatusTab('available')}
                            className={`whitespace-nowrap h-9 md:h-7 px-3 rounded-lg md:rounded-md text-[12px] md:text-[11.5px] font-semibold transition-colors ${
                                statusTab === 'available'
                                    ? 'bg-white text-emerald-700 shadow-sm'
                                    : 'text-slate-500 hover:text-navy'
                            }`}
                        >
                            Disponíveis ({counts.available})
                        </button>
                        <button
                            type="button"
                            onClick={() => setStatusTab('unavailable')}
                            className={`whitespace-nowrap h-9 md:h-7 px-3 rounded-lg md:rounded-md text-[12px] md:text-[11.5px] font-semibold transition-colors ${
                                statusTab === 'unavailable'
                                    ? 'bg-white text-red-700 shadow-sm'
                                    : 'text-slate-500 hover:text-navy'
                            }`}
                        >
                            Indisponíveis ({counts.unavailable})
                        </button>
                    </div>
                </div>

                {isRangeInvalid && (
                    <div className="flex items-center gap-2 px-3 py-2 rounded-lg bg-red-50 border border-red-200 text-red-700 text-[12px] font-medium">
                        <span className="material-symbols-outlined text-[16px]">warning</span>
                        A data de devolução deve ser igual ou posterior à data de retirada.
                    </div>
                )}
            </div>

            {/* Results Section */}
            <div className="flex-1 min-h-0">
                {visibleDiagnostics.length === 0 ? (
                    <div className="bg-white border border-slate-200/80 rounded-xl min-h-[280px] flex flex-col items-center justify-center text-center p-8">
                        <div className="size-12 rounded-xl bg-slate-50 border border-slate-200/80 text-slate-400 flex items-center justify-center mb-3">
                            <span className="material-symbols-outlined text-[24px]">search_off</span>
                        </div>
                        <h3 className="text-[15px] font-semibold text-navy">Nenhuma peça encontrada</h3>
                        <p className="text-slate-400 text-[12.5px] mt-1 max-w-sm">
                            Ajuste os filtros ou selecione a aba "Todos" para visualizar também as peças ocupadas no período.
                        </p>
                        {hasActiveFilters && (
                            <button
                                onClick={handleClearAllFilters}
                                className="mt-4 h-8 px-3.5 rounded-lg border border-slate-200 text-[12px] font-semibold text-navy hover:bg-slate-50 transition-colors"
                            >
                                Redefinir filtros
                            </button>
                        )}
                    </div>
                ) : viewMode === 'grid' ? (
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5 gap-4">
                        {visibleDiagnostics.map((diag) => {
                            const { item } = diag;
                            const isSelected = selectedItemIds.includes(item.id);
                            const code = item.code || item.id.slice(-6).toUpperCase();

                            return (
                                <div
                                    key={item.id}
                                    className={`group bg-white rounded-xl border overflow-hidden transition-all flex flex-col ${
                                        isSelected
                                            ? 'border-navy ring-2 ring-navy/10'
                                            : 'border-slate-200/80 hover:border-slate-300'
                                    }`}
                                >
                                    {/* Image + Clear Badges */}
                                    <div className="relative aspect-[4/3] bg-slate-100 overflow-hidden">
                                        {item.img ? (
                                            <img
                                                src={item.img}
                                                alt={item.name}
                                                className={`w-full h-full object-cover transition-transform duration-500 group-hover:scale-105 ${
                                                    !diag.available ? 'opacity-75 grayscale-[20%]' : ''
                                                }`}
                                            />
                                        ) : (
                                            <div className="w-full h-full flex items-center justify-center text-slate-300">
                                                <span className="material-symbols-outlined text-4xl">checkroom</span>
                                            </div>
                                        )}

                                        {/* Top Left: Status */}
                                        <div className="absolute top-2.5 left-2.5 flex items-center gap-1.5">
                                            <span
                                                className={`px-2 py-0.5 rounded-md border text-[10.5px] font-semibold shadow-sm ${getBadgeStyles(
                                                    diag.kind
                                                )}`}
                                            >
                                                {diag.badgeLabel}
                                            </span>
                                        </div>

                                        {/* Top Right: Size + Multi-select */}
                                        <div className="absolute top-2.5 right-2.5 flex items-center gap-1.5">
                                            <span className="px-2 py-0.5 rounded-md bg-white/95 text-navy text-[10.5px] font-semibold border border-slate-200/70">
                                                {item.size}
                                            </span>
                                            {diag.available && (
                                                <button
                                                    type="button"
                                                    onClick={() => toggleSelectItem(item.id)}
                                                    title={
                                                        isSelected
                                                            ? 'Remover da seleção'
                                                            : 'Selecionar para contrato'
                                                    }
                                                    className={`size-8 md:size-6 rounded-lg md:rounded-md border flex items-center justify-center active:scale-95 transition-all ${
                                                        isSelected
                                                            ? 'bg-navy border-navy text-white'
                                                            : 'bg-white/95 border-slate-200 text-slate-500 hover:text-navy'
                                                    }`}
                                                >
                                                    <span className="material-symbols-outlined text-[15px]">
                                                        {isSelected ? 'check' : 'add'}
                                                    </span>
                                                </button>
                                            )}
                                        </div>
                                    </div>

                                    {/* Card Details & Plain Explanation */}
                                    <div className="p-3.5 flex flex-col flex-1 justify-between gap-3">
                                        <div className="space-y-1.5">
                                            <div className="flex items-start justify-between gap-2">
                                                <h4 className="font-semibold text-navy text-[13px] leading-snug line-clamp-2">
                                                    {item.name}
                                                </h4>
                                            </div>

                                            <p className="text-[11px] text-slate-400 truncate">
                                                Cód. {code} · {item.type}
                                                {item.color ? ` · ${item.color}` : ''}
                                            </p>

                                            {/* Clear Reason Box */}
                                            <div
                                                className={`rounded-lg px-2.5 py-2 text-[11.5px] leading-snug border ${
                                                    diag.available
                                                        ? 'bg-emerald-50/40 border-emerald-100 text-emerald-800'
                                                        : 'bg-slate-50 border-slate-100 text-slate-600'
                                                }`}
                                            >
                                                <p className="font-medium line-clamp-2">{diag.summaryText}</p>
                                                {diag.nextFreeLabel && (
                                                    <p className="text-[11px] font-semibold text-navy mt-1">
                                                        {diag.nextFreeLabel}
                                                    </p>
                                                )}
                                            </div>
                                        </div>

                                        {/* Card Footer Actions */}
                                        <div className="pt-2.5 border-t border-slate-100 flex items-center justify-between gap-2">
                                            <span className="text-[13.5px] font-bold text-navy tabular-nums">
                                                {formatPrice(item.price)}
                                            </span>

                                            <div className="flex items-center gap-1.5">
                                                <button
                                                    type="button"
                                                    onClick={() => openTimelineModal(item)}
                                                    className="h-10 md:h-8 px-3 md:px-2.5 rounded-xl md:rounded-lg border border-slate-200 text-slate-600 hover:text-navy hover:bg-slate-50 active:scale-95 flex items-center gap-1.5 text-[12px] md:text-[11.5px] font-medium transition-all"
                                                    title="Ver agenda mensal da peça"
                                                >
                                                    <span className="material-symbols-outlined text-[15px]">
                                                        calendar_month
                                                    </span>
                                                    Agenda
                                                </button>

                                                {diag.available && (
                                                    <button
                                                        type="button"
                                                        onClick={() => handleReserveItems([item.id])}
                                                        className="h-10 md:h-8 px-3.5 md:px-3 rounded-xl md:rounded-lg bg-navy text-white text-[12.5px] md:text-[11.5px] font-semibold hover:bg-slate-800 active:scale-95 transition-all"
                                                    >
                                                        Reservar
                                                    </button>
                                                )}
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                ) : (
                    /* Executive List View */
                    <div className="bg-white border border-slate-200/80 rounded-xl overflow-hidden">
                        <div className="overflow-x-auto">
                            <table className="w-full text-left border-collapse">
                                <thead>
                                    <tr className="bg-slate-50/70 border-b border-slate-200/80 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                                        <th className="py-3 px-4 w-10"></th>
                                        <th className="py-3 px-3">Peça</th>
                                        <th className="py-3 px-3">Tam. / Cor</th>
                                        <th className="py-3 px-3">Situação</th>
                                        <th className="py-3 px-3">Motivo / Próxima liberação</th>
                                        <th className="py-3 px-3 text-right">Diária / Locação</th>
                                        <th className="py-3 px-4 text-right">Ações</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100 text-[13px]">
                                    {visibleDiagnostics.map((diag) => {
                                        const { item } = diag;
                                        const isSelected = selectedItemIds.includes(item.id);
                                        const code = item.code || item.id.slice(-6).toUpperCase();

                                        return (
                                            <tr
                                                key={item.id}
                                                className={`hover:bg-slate-50/70 transition-colors ${
                                                    isSelected ? 'bg-slate-50' : ''
                                                }`}
                                            >
                                                <td className="py-2.5 px-4">
                                                    {diag.available ? (
                                                        <input
                                                            type="checkbox"
                                                            checked={isSelected}
                                                            onChange={() => toggleSelectItem(item.id)}
                                                            className="size-4 rounded border-slate-300 text-navy focus:ring-navy cursor-pointer"
                                                        />
                                                    ) : (
                                                        <span className="size-4 block" />
                                                    )}
                                                </td>
                                                <td className="py-2.5 px-3">
                                                    <div className="flex items-center gap-3">
                                                        <div className="size-10 rounded-lg bg-slate-100 border border-slate-200/70 overflow-hidden shrink-0">
                                                            {item.img ? (
                                                                <img
                                                                    src={item.img}
                                                                    alt={item.name}
                                                                    className="w-full h-full object-cover"
                                                                />
                                                            ) : (
                                                                <div className="w-full h-full flex items-center justify-center text-slate-300">
                                                                    <span className="material-symbols-outlined text-[18px]">
                                                                        checkroom
                                                                    </span>
                                                                </div>
                                                            )}
                                                        </div>
                                                        <div className="min-w-0">
                                                            <p className="font-semibold text-navy truncate max-w-[240px]">
                                                                {item.name}
                                                            </p>
                                                            <p className="text-[11px] text-slate-400">
                                                                Cód. {code} · {item.type}
                                                            </p>
                                                        </div>
                                                    </div>
                                                </td>
                                                <td className="py-2.5 px-3 text-[12px] text-slate-600">
                                                    <span className="font-semibold text-navy">{item.size}</span>
                                                    {item.color ? ` · ${item.color}` : ''}
                                                </td>
                                                <td className="py-2.5 px-3">
                                                    <span
                                                        className={`inline-flex px-2 py-0.5 rounded-md border text-[11px] font-semibold whitespace-nowrap ${getBadgeStyles(
                                                            diag.kind
                                                        )}`}
                                                    >
                                                        {diag.badgeLabel}
                                                    </span>
                                                </td>
                                                <td className="py-2.5 px-3 max-w-[300px]">
                                                    <p className="text-[12px] text-slate-600 leading-snug">
                                                        {diag.summaryText}
                                                    </p>
                                                    {diag.nextFreeLabel && (
                                                        <p className="text-[11px] font-semibold text-navy mt-0.5">
                                                            {diag.nextFreeLabel}
                                                        </p>
                                                    )}
                                                </td>
                                                <td className="py-2.5 px-3 text-right font-bold text-navy tabular-nums whitespace-nowrap">
                                                    {formatPrice(item.price)}
                                                </td>
                                                <td className="py-2.5 px-4 text-right whitespace-nowrap">
                                                    <div className="inline-flex items-center gap-1.5">
                                                        <button
                                                            type="button"
                                                            onClick={() => openTimelineModal(item)}
                                                            className="h-7 px-2.5 rounded-lg border border-slate-200 text-slate-600 hover:text-navy hover:bg-slate-50 text-[11.5px] font-medium transition-colors"
                                                        >
                                                            Agenda
                                                        </button>
                                                        {diag.available && (
                                                            <button
                                                                type="button"
                                                                onClick={() => handleReserveItems([item.id])}
                                                                className="h-7 px-2.5 rounded-lg bg-navy text-white text-[11.5px] font-semibold hover:bg-slate-800 transition-colors"
                                                            >
                                                                Reservar
                                                            </button>
                                                        )}
                                                    </div>
                                                </td>
                                            </tr>
                                        );
                                    })}
                                </tbody>
                            </table>
                        </div>
                    </div>
                )}
            </div>

            {/* Interactive Piece Schedule Modal */}
            {timelineItem && timelineDiagnostic && (
                <div
                    className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/40 backdrop-blur-[2px] p-4 animate-in fade-in duration-200"
                    onClick={() => setTimelineItem(null)}
                >
                    <div
                        className="bg-white w-full max-w-4xl max-h-[90vh] rounded-xl border border-slate-200 shadow-2xl overflow-y-auto animate-in zoom-in-95 duration-200"
                        onClick={(e) => e.stopPropagation()}
                    >
                        {/* Modal Header */}
                        <div className="px-6 py-4 border-b border-slate-100 flex justify-between items-center bg-white sticky top-0 z-10">
                            <div className="flex items-center gap-3 min-w-0">
                                <div className="size-11 rounded-lg bg-slate-100 border border-slate-200 overflow-hidden shrink-0">
                                    {timelineItem.img ? (
                                        <img
                                            src={timelineItem.img}
                                            alt={timelineItem.name}
                                            className="w-full h-full object-cover"
                                        />
                                    ) : (
                                        <div className="w-full h-full flex items-center justify-center text-slate-300">
                                            <span className="material-symbols-outlined">checkroom</span>
                                        </div>
                                    )}
                                </div>
                                <div className="min-w-0">
                                    <div className="flex items-center gap-2 flex-wrap">
                                        <h3 className="text-[15px] font-bold text-navy truncate">
                                            {timelineItem.name}
                                        </h3>
                                        <span
                                            className={`px-2 py-0.5 rounded-md border text-[10.5px] font-semibold ${getBadgeStyles(
                                                timelineDiagnostic.kind
                                            )}`}
                                        >
                                            {timelineDiagnostic.badgeLabel}
                                        </span>
                                    </div>
                                    <p className="text-[11.5px] text-slate-400">
                                        Cód. {timelineItem.code || timelineItem.id.slice(-6).toUpperCase()} · Tam.{' '}
                                        {timelineItem.size} · {timelineDiagnostic.totalQty} unidade(s)
                                    </p>
                                </div>
                            </div>
                            <button
                                onClick={() => setTimelineItem(null)}
                                className="size-8 rounded-lg flex items-center justify-center hover:bg-slate-100 text-slate-400 hover:text-navy transition-colors shrink-0"
                            >
                                <span className="material-symbols-outlined text-[18px]">close</span>
                            </button>
                        </div>

                        {/* Modal Body: Calendar + Plain Contract Breakdown */}
                        <div className="p-6 grid grid-cols-1 lg:grid-cols-12 gap-6">
                            {/* Left: Navigable Calendar */}
                            <div className="lg:col-span-7 space-y-4">
                                <div className="flex items-center justify-between">
                                    <h4 className="text-[14px] font-bold text-navy capitalize">
                                        {calendarMonth.toLocaleDateString('pt-BR', {
                                            month: 'long',
                                            year: 'numeric',
                                        })}
                                    </h4>
                                    <div className="flex items-center gap-1">
                                        <button
                                            type="button"
                                            onClick={() =>
                                                setCalendarMonth(
                                                    new Date(
                                                        calendarMonth.getFullYear(),
                                                        calendarMonth.getMonth() - 1,
                                                        1
                                                    )
                                                )
                                            }
                                            className="size-8 rounded-lg border border-slate-200 flex items-center justify-center text-slate-600 hover:bg-slate-50 hover:text-navy transition-colors"
                                        >
                                            <span className="material-symbols-outlined text-[18px]">
                                                chevron_left
                                            </span>
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => {
                                                const now = new Date();
                                                setCalendarMonth(new Date(now.getFullYear(), now.getMonth(), 1));
                                            }}
                                            className="h-8 px-2.5 rounded-lg border border-slate-200 text-[11.5px] font-medium text-slate-600 hover:bg-slate-50 hover:text-navy transition-colors"
                                        >
                                            Hoje
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() =>
                                                setCalendarMonth(
                                                    new Date(
                                                        calendarMonth.getFullYear(),
                                                        calendarMonth.getMonth() + 1,
                                                        1
                                                    )
                                                )
                                            }
                                            className="size-8 rounded-lg border border-slate-200 flex items-center justify-center text-slate-600 hover:bg-slate-50 hover:text-navy transition-colors"
                                        >
                                            <span className="material-symbols-outlined text-[18px]">
                                                chevron_right
                                            </span>
                                        </button>
                                    </div>
                                </div>

                                {(() => {
                                    const year = calendarMonth.getFullYear();
                                    const month = calendarMonth.getMonth();
                                    const firstDay = new Date(year, month, 1).getDay();
                                    const lastDate = new Date(year, month + 1, 0).getDate();
                                    const cells = [];

                                    for (let i = 0; i < firstDay; i++) {
                                        cells.push(
                                            <div
                                                key={`pad-${i}`}
                                                className="h-16 bg-slate-50/50 border-b border-r border-slate-100"
                                            />
                                        );
                                    }

                                    for (let d = 1; d <= lastDate; d++) {
                                        const current = new Date(year, month, d);
                                        const dateStr = formatDateKey(current);
                                        const isToday = dateStr === todayKey;
                                        const isQueryRange =
                                            hasCustomRange &&
                                            !isRangeInvalid &&
                                            dateStr >= startDate &&
                                            dateStr <= endDate;

                                        const rentalOnDay = timelineContracts.filter((c) => {
                                            const cs = formatDateKey(c.startDate || c.eventDate);
                                            const ce =
                                                c.contractType === 'Venda'
                                                    ? '2100-01-01'
                                                    : formatDateKey(c.endDate || c.eventDate);
                                            return Boolean(cs && ce) && dateStr >= cs && dateStr <= ce;
                                        });

                                        const bufferOnDay =
                                            rentalOnDay.length === 0 &&
                                            timelineContracts.some((c) => {
                                                if (c.contractType === 'Venda') return false;
                                                const cEnd = parseCalendarDate(c.endDate || c.eventDate);
                                                if (!cEnd) return false;
                                                const cEndKey = formatDateKey(cEnd);
                                                const bufKey = formatDateKey(
                                                    addDaysLocal(cEnd, SANITATION_BUFFER_DAYS)
                                                );
                                                return dateStr > cEndKey && dateStr <= bufKey;
                                            });

                                        cells.push(
                                            <div
                                                key={d}
                                                className={`h-16 border-b border-r border-slate-100 p-1.5 flex flex-col justify-between transition-colors ${
                                                    isQueryRange
                                                        ? 'bg-primary/10 ring-1 ring-inset ring-primary/50'
                                                        : rentalOnDay.length > 0
                                                        ? 'bg-red-50/60'
                                                        : bufferOnDay
                                                        ? 'bg-amber-50/60'
                                                        : 'bg-white'
                                                }`}
                                            >
                                                <div className="flex items-center justify-between">
                                                    <span
                                                        className={`text-[11px] font-semibold tabular-nums ${
                                                            isToday
                                                                ? 'size-5 rounded-full bg-navy text-white flex items-center justify-center'
                                                                : 'text-slate-600'
                                                        }`}
                                                    >
                                                        {d}
                                                    </span>
                                                    {isQueryRange && (
                                                        <span
                                                            className="size-1.5 rounded-full bg-primary"
                                                            title="Período consultado"
                                                        />
                                                    )}
                                                </div>

                                                {rentalOnDay.length > 0 ? (
                                                    <span className="px-1 py-0.5 rounded bg-red-100 text-red-700 text-[9.5px] font-semibold truncate">
                                                        Alugado
                                                    </span>
                                                ) : bufferOnDay ? (
                                                    <span className="px-1 py-0.5 rounded bg-amber-100 text-amber-800 text-[9.5px] font-semibold truncate">
                                                        Higieniz.
                                                    </span>
                                                ) : (
                                                    <span className="text-[9.5px] text-emerald-600/80 font-medium">
                                                        Livre
                                                    </span>
                                                )}
                                            </div>
                                        );
                                    }

                                    return (
                                        <div className="grid grid-cols-7 border-t border-l border-slate-200/80 rounded-lg overflow-hidden">
                                            {['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'].map((w) => (
                                                <div
                                                    key={w}
                                                    className="h-8 flex items-center justify-center bg-slate-50 border-b border-r border-slate-200/80 text-[10.5px] font-semibold text-slate-400 uppercase"
                                                >
                                                    {w}
                                                </div>
                                            ))}
                                            {cells}
                                        </div>
                                    );
                                })()}

                                {/* Clear Legend */}
                                <div className="flex flex-wrap gap-4 text-[11.5px] text-slate-600 pt-1">
                                    <span className="inline-flex items-center gap-1.5">
                                        <span className="size-2.5 rounded-sm bg-emerald-100 border border-emerald-300" />
                                        Livre
                                    </span>
                                    <span className="inline-flex items-center gap-1.5">
                                        <span className="size-2.5 rounded-sm bg-red-100 border border-red-300" />
                                        Alugado
                                    </span>
                                    <span className="inline-flex items-center gap-1.5">
                                        <span className="size-2.5 rounded-sm bg-amber-100 border border-amber-300" />
                                        Higienização (+2 dias)
                                    </span>
                                    {hasCustomRange && !isRangeInvalid && (
                                        <span className="inline-flex items-center gap-1.5">
                                            <span className="size-2.5 rounded-sm bg-primary/30 border border-primary" />
                                            Sua consulta
                                        </span>
                                    )}
                                </div>
                            </div>

                            {/* Right: Plain-Language Diagnosis + Contracts List */}
                            <div className="lg:col-span-5 flex flex-col gap-4">
                                {/* Diagnostic Summary Card */}
                                <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-4 space-y-1.5">
                                    <span className="text-[10.5px] font-semibold uppercase tracking-wider text-slate-400">
                                        Resultado da consulta
                                    </span>
                                    <p className="text-[13px] font-semibold text-navy">
                                        {timelineDiagnostic.badgeLabel}
                                    </p>
                                    <p className="text-[12px] text-slate-600 leading-relaxed">
                                        {timelineDiagnostic.summaryText}
                                    </p>
                                    {timelineDiagnostic.nextFreeLabel && (
                                        <p className="text-[12px] font-semibold text-navy pt-1">
                                            {timelineDiagnostic.nextFreeLabel}
                                        </p>
                                    )}
                                </div>

                                {/* Reservations List */}
                                <div className="flex-1 flex flex-col min-h-0">
                                    <h4 className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-2.5">
                                        Contratos ativos desta peça ({timelineContracts.length})
                                    </h4>

                                    {timelineContracts.length === 0 ? (
                                        <div className="rounded-xl border border-dashed border-slate-200 p-5 text-center text-[12px] text-slate-400">
                                            Nenhuma reserva ativa vinculada a esta peça.
                                        </div>
                                    ) : (
                                        <div className="space-y-2 max-h-[270px] overflow-y-auto pr-1">
                                            {timelineContracts.map((c) => {
                                                const clientLabel =
                                                    c.clientName ||
                                                    clientNameMap.get(c.clientId) ||
                                                    'Cliente';
                                                const cEndParsed = parseCalendarDate(c.endDate || c.eventDate);
                                                const bufferEnd =
                                                    c.contractType === 'Venda' || !cEndParsed
                                                        ? null
                                                        : addDaysLocal(cEndParsed, SANITATION_BUFFER_DAYS);

                                                return (
                                                    <div
                                                        key={c.id}
                                                        className="rounded-lg border border-slate-200/80 bg-white p-3 space-y-1"
                                                    >
                                                        <div className="flex items-center justify-between gap-2">
                                                            <span className="text-[12px] font-bold text-navy">
                                                                {formatContractCode(c)} · {clientLabel}
                                                            </span>
                                                            <span className="text-[10.5px] font-semibold px-1.5 py-0.5 rounded bg-slate-100 text-slate-600">
                                                                {c.status}
                                                            </span>
                                                        </div>
                                                        <p className="text-[11.5px] text-slate-600 tabular-nums">
                                                            Locação:{' '}
                                                            <strong>
                                                                {formatDateBR(c.startDate || c.eventDate)}
                                                            </strong>{' '}
                                                            até{' '}
                                                            <strong>
                                                                {c.contractType === 'Venda'
                                                                    ? 'Venda definitiva'
                                                                    : formatDateBR(c.endDate || c.eventDate)}
                                                            </strong>
                                                        </p>
                                                        {bufferEnd && (
                                                            <p className="text-[11px] text-amber-700">
                                                                Higienização até {formatDateBR(bufferEnd)} (livre em{' '}
                                                                {formatDateBR(addDaysLocal(bufferEnd, 1))})
                                                            </p>
                                                        )}
                                                    </div>
                                                );
                                            })}
                                        </div>
                                    )}
                                </div>
                            </div>
                        </div>

                        {/* Modal Footer */}
                        <div className="px-6 py-3.5 bg-slate-50/70 border-t border-slate-100 flex justify-end gap-2">
                            <button
                                onClick={() => setTimelineItem(null)}
                                className="h-9 px-4 rounded-lg border border-slate-200 bg-white text-[12.5px] font-medium text-slate-600 hover:bg-slate-50 transition-colors"
                            >
                                Fechar
                            </button>
                            <button
                                onClick={() => handleReserveItems([timelineItem.id])}
                                disabled={!timelineDiagnostic.available}
                                className="h-9 px-4 bg-navy text-white rounded-lg text-[12.5px] font-semibold hover:bg-slate-800 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
                            >
                                Reservar peça
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
