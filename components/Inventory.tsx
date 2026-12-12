import React, { useState, useMemo } from 'react';
import { useApp } from '../contexts/AppContext';
import { useToast } from '../contexts/ToastContext';
import { usePrivacy } from '../contexts/PrivacyContext';
import { Item } from '../types';
import NewItemModal from './NewItemModal';
import StockDetailsModal from './StockDetailsModal';
import { getTodayLocalKey, formatDateKey } from '../utils/dateUtils';

export default function Inventory() {
    const { items, contracts, addItem, profile } = useApp();
    const { showToast } = useToast();
    const { maskBRL } = usePrivacy();
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [selectedGroup, setSelectedGroup] = useState<Item[] | null>(null);
    const [searchTerm, setSearchTerm] = useState('');
    const [typeFilter, setTypeFilter] = useState('Todos');
    const [viewMode, setViewMode] = useState<'grid' | 'table'>('grid');

    const isSeller = profile?.role === 'vendedor';

    const groupedItems = useMemo(() => {
        const groups: Record<string, Item[]> = {};
        items.forEach(item => {
            const key = `${item.name}|${item.type}|${item.size}|${item.color || ''}`;
            if (!groups[key]) {
                groups[key] = [];
            }
            groups[key].push(item);
        });
        return groups;
    }, [items]);

    const itemTypes = useMemo(() => {
        const set = new Set(items.map(i => i.type).filter(Boolean));
        return ['Todos', ...Array.from(set).sort()];
    }, [items]);

    const today = getTodayLocalKey();

    const computedGroups = useMemo(() => {
        return Object.values(groupedItems).map(group => {
            const product = group[0];
            const groupKey = `${product.name}|${product.type}|${product.size}|${product.color || ''}`;
            const totalQty = group.reduce((sum, item) => sum + (item.totalQuantity ?? 1), 0);

            let availableQty = 0;
            let rentedQty = 0;

            group.forEach(item => {
                const operationalStatuses = ['Disponível', 'Alugado', 'Reservado'];
                const isPhysicallyBlocked = !operationalStatuses.includes(item.status);

                const bookedUnits = contracts.reduce((count, c) => {
                    if (c.status === 'Cancelado' || c.status === 'Finalizado' || c.status === 'Rascunho') return count;
                    const start = formatDateKey(c.startDate || c.eventDate);
                    const end = c.contractType === 'Venda' ? '2100-01-01' : formatDateKey(c.endDate || c.eventDate);
                    if (!start || !end) return count;
                    // Contabiliza como ocupado se hoje está no período OR contrato Ativo atrasado (ainda não devolvido)
                    const isOverdueActive = c.status === 'Ativo' && c.contractType !== 'Venda' && today > end;
                    if (!isOverdueActive && (today < start || today > end)) return count;
                    return count + [...(c.items || []), ...(c.saleItems || [])].filter(id => id === item.id).length;
                }, 0);

                rentedQty += bookedUnits;

                const total = item.totalQuantity ?? 1;
                const maintenanceUnits = isPhysicallyBlocked ? 1 : 0;
                const available = Math.max(0, total - bookedUnits - maintenanceUnits);
                availableQty += available;
            });

            return { group, product, groupKey, totalQty, availableQty, rentedQty };
        });
    }, [groupedItems, contracts, today]);

    const filteredGroups = useMemo(() => {
        const q = searchTerm.toLowerCase();
        return computedGroups.filter(({ group, product }) => {
            const matchesType = typeFilter === 'Todos' || product.type === typeFilter;
            if (!matchesType) return false;
            return (
                !q ||
                (product.name || '').toLowerCase().includes(q) ||
                (product.type || '').toLowerCase().includes(q) ||
                (product.color || '').toLowerCase().includes(q) ||
                group.some(item => item.code && item.code.toLowerCase().includes(q))
            );
        });
    }, [computedGroups, searchTerm, typeFilter]);

    const summary = useMemo(() => {
        return computedGroups.reduce(
            (acc, g) => {
                acc.total += g.totalQty;
                acc.available += g.availableQty;
                acc.rented += g.rentedQty;
                return acc;
            },
            { total: 0, available: 0, rented: 0 }
        );
    }, [computedGroups]);

    const handleSave = async (newItemData: Partial<Item> & { quantity?: number }) => {
        if (newItemData.name) {
            try {
                const qty = newItemData.quantity || 1;
                await addItem({
                    id: Math.random().toString(36).substring(2, 9) + Date.now().toString(36),
                    name: newItemData.name,
                    type: newItemData.type || 'Traje',
                    size: newItemData.size || '-',
                    status: (newItemData.status as Item['status']) || 'Disponível',
                    statusColor: 'primary',
                    color: newItemData.color || '',
                    img: newItemData.img || 'https://placehold.co/400x600?text=Sem+Imagem',
                    loc: newItemData.loc || 'Estoque',
                    code: newItemData.code || '',
                    note: '',
                    price: newItemData.price || 0,
                    salePrice: newItemData.salePrice || undefined,
                    totalQuantity: qty,
                    availableQuantity: qty,
                    rentedUnits: 0
                });

                showToast('success', `Item adicionado com ${qty} unidade(s)!`);
                setIsModalOpen(false);
            } catch (error) {
                console.error('Erro ao salvar item:', error);
                showToast('error', 'Erro ao salvar item. Verifique as informações ou reduza o tamanho da imagem.');
            }
        } else {
            showToast('error', 'Preencha o campo obrigatório (Nome).');
        }
    };

    const formatBRL = (val: number) => maskBRL(val);

    return (
        <div className="w-full flex flex-col gap-4 pb-10 animate-in fade-in duration-500">
            {/* Header */}
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
                <div>
                    <h1 className="text-xl font-bold tracking-tight text-navy">Vestuário</h1>
                    <p className="text-[13px] text-slate-500 mt-0.5">
                        Acervo, grade de disponibilidade e controle de unidades
                    </p>
                </div>
                {!isSeller && (
                    <button
                        onClick={() => setIsModalOpen(true)}
                        className="w-full sm:w-auto h-9 inline-flex items-center justify-center gap-1.5 px-3.5 rounded-lg bg-navy text-white text-[12.5px] font-semibold hover:bg-slate-800 transition-colors shrink-0"
                    >
                        <span className="material-symbols-outlined text-[17px]">add</span>
                        <span>Novo item</span>
                    </button>
                )}
            </div>

            {/* Summary Strip */}
            <div className="grid grid-cols-3 gap-3">
                <div className="bg-white rounded-xl border border-slate-200/80 px-4 py-3 flex items-center justify-between">
                    <div>
                        <p className="text-[11.5px] font-medium text-slate-500">Total de peças</p>
                        <p className="text-lg font-bold text-navy tabular-nums mt-0.5">{summary.total}</p>
                    </div>
                    <span className="material-symbols-outlined text-[20px] text-slate-400">checkroom</span>
                </div>
                <div className="bg-white rounded-xl border border-slate-200/80 px-4 py-3 flex items-center justify-between">
                    <div>
                        <p className="text-[11.5px] font-medium text-slate-500">Disponíveis hoje</p>
                        <p className="text-lg font-bold text-navy tabular-nums mt-0.5">{summary.available}</p>
                    </div>
                    <span className="material-symbols-outlined text-[20px] text-emerald-600">check_circle</span>
                </div>
                <div className="bg-white rounded-xl border border-slate-200/80 px-4 py-3 flex items-center justify-between">
                    <div>
                        <p className="text-[11.5px] font-medium text-slate-500">Alugados hoje</p>
                        <p className="text-lg font-bold text-navy tabular-nums mt-0.5">{summary.rented}</p>
                    </div>
                    <span className="material-symbols-outlined text-[20px] text-primary">outbox</span>
                </div>
            </div>

            {/* Filter Toolbar */}
            <div className="bg-white rounded-xl border border-slate-200/80 p-2.5 flex flex-col md:flex-row items-stretch md:items-center justify-between gap-2.5">
                <div className="relative flex-1 max-w-md">
                    <span className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 text-[18px]">
                        search
                    </span>
                    <input
                        value={searchTerm}
                        onChange={(e) => setSearchTerm(e.target.value)}
                        className="w-full h-9 pl-9 pr-3 rounded-lg bg-slate-50/80 border border-slate-200/70 text-[13px] text-navy placeholder-slate-400 focus:outline-none focus:bg-white focus:border-slate-300 transition-colors"
                        placeholder="Buscar por nome, tipo ou código..."
                    />
                </div>

                <div className="flex items-center justify-between md:justify-end gap-2">
                    <div className="relative">
                        <select
                            value={typeFilter}
                            onChange={(e) => setTypeFilter(e.target.value)}
                            className="h-9 pl-3 pr-8 rounded-lg border border-slate-200 bg-white text-[12.5px] font-medium text-slate-700 outline-none appearance-none cursor-pointer"
                        >
                            {itemTypes.map(t => (
                                <option key={t} value={t}>{t === 'Todos' ? 'Todas categorias' : t}</option>
                            ))}
                        </select>
                        <span className="material-symbols-outlined absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 text-[16px] pointer-events-none">
                            expand_more
                        </span>
                    </div>

                    <div className="hidden md:inline-flex items-center bg-slate-100/80 p-0.5 rounded-lg border border-slate-200/60">
                        <button
                            onClick={() => setViewMode('grid')}
                            title="Grade visual"
                            className={`size-7 flex items-center justify-center rounded-md transition-all ${
                                viewMode === 'grid' ? 'bg-white text-navy shadow-sm' : 'text-slate-400 hover:text-navy'
                            }`}
                        >
                            <span className="material-symbols-outlined text-[17px]">grid_view</span>
                        </button>
                        <button
                            onClick={() => setViewMode('table')}
                            title="Tabela"
                            className={`size-7 flex items-center justify-center rounded-md transition-all ${
                                viewMode === 'table' ? 'bg-white text-navy shadow-sm' : 'text-slate-400 hover:text-navy'
                            }`}
                        >
                            <span className="material-symbols-outlined text-[17px]">table_rows</span>
                        </button>
                    </div>
                </div>
            </div>

            {/* Content */}
            {filteredGroups.length === 0 ? (
                <div className="bg-white rounded-xl border border-slate-200/80 py-16 text-center">
                    <span className="material-symbols-outlined text-[28px] text-slate-300 mb-2 block">checkroom</span>
                    <p className="text-[14px] font-semibold text-navy">Nenhum traje encontrado</p>
                    <p className="text-[12.5px] text-slate-400 mt-1">Tente ajustar a busca ou categoria selecionada.</p>
                </div>
            ) : viewMode === 'table' ? (
                <div className="bg-white rounded-xl border border-slate-200/80 overflow-hidden">
                    <div className="overflow-x-auto">
                        <table className="w-full text-left border-collapse">
                            <thead className="bg-slate-50/90 border-b border-slate-200/80">
                                <tr>
                                    <th className="py-2.5 px-4 text-[11px] font-semibold uppercase tracking-wider text-slate-400">Peça</th>
                                    <th className="py-2.5 px-4 text-[11px] font-semibold uppercase tracking-wider text-slate-400">Categoria</th>
                                    <th className="py-2.5 px-4 text-[11px] font-semibold uppercase tracking-wider text-slate-400">Tam.</th>
                                    <th className="py-2.5 px-4 text-[11px] font-semibold uppercase tracking-wider text-slate-400 text-right">Diária</th>
                                    <th className="py-2.5 px-4 text-[11px] font-semibold uppercase tracking-wider text-slate-400 text-right">Disponível</th>
                                    <th className="py-2.5 px-4 text-[11px] font-semibold uppercase tracking-wider text-slate-400 text-right">Total</th>
                                    <th className="py-2.5 px-4 text-[11px] font-semibold uppercase tracking-wider text-slate-400">Status</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                                {filteredGroups.map(({ group, product, groupKey, totalQty, availableQty }) => (
                                    <tr
                                        key={groupKey}
                                        onClick={() => setSelectedGroup(group)}
                                        className="hover:bg-slate-50/80 transition-colors cursor-pointer"
                                    >
                                        <td className="py-3 px-4">
                                            <div className="flex items-center gap-3">
                                                <div
                                                    className="size-9 rounded-lg bg-slate-100 bg-cover bg-center border border-slate-200 shrink-0"
                                                    style={{ backgroundImage: `url('${product.img}')` }}
                                                />
                                                <div className="min-w-0">
                                                    <p className="text-[13px] font-semibold text-navy truncate">{product.name}</p>
                                                    {product.code && <p className="text-[11px] text-slate-400 tabular-nums">#{product.code}</p>}
                                                </div>
                                            </div>
                                        </td>
                                        <td className="py-3 px-4 text-[12.5px] text-slate-600">{product.type}</td>
                                        <td className="py-3 px-4 text-[12.5px] font-semibold text-navy">{product.size}</td>
                                        <td className="py-3 px-4 text-[13px] font-semibold text-navy text-right tabular-nums">
                                            {formatBRL(product.price || 0)}
                                        </td>
                                        <td className="py-3 px-4 text-[13px] font-semibold text-navy text-right tabular-nums">{availableQty}</td>
                                        <td className="py-3 px-4 text-[12.5px] text-slate-500 text-right tabular-nums">{totalQty}</td>
                                        <td className="py-3 px-4">
                                            <span
                                                className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[11px] font-medium ${
                                                    availableQty > 0 ? 'bg-emerald-50 text-emerald-700' : 'bg-red-50 text-red-600'
                                                }`}
                                            >
                                                <span className={`size-1.5 rounded-full ${availableQty > 0 ? 'bg-emerald-500' : 'bg-red-500'}`} />
                                                {availableQty > 0 ? 'Disponível' : 'Esgotado'}
                                            </span>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                </div>
            ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5 gap-4">
                    {filteredGroups.map(({ group, product, groupKey, totalQty, availableQty, rentedQty }) => (
                        <div
                            key={groupKey}
                            onClick={() => setSelectedGroup(group)}
                            className="group bg-white rounded-xl border border-slate-200/80 overflow-hidden hover:border-slate-300 transition-colors cursor-pointer flex flex-col"
                        >
                            <div className="relative aspect-[4/5] bg-slate-100 overflow-hidden">
                                <div
                                    className="w-full h-full bg-cover bg-center transition-transform duration-500 group-hover:scale-105"
                                    style={{ backgroundImage: `url('${product.img}')` }}
                                />
                                <div className="absolute top-2.5 left-2.5">
                                    <span className="px-2 py-0.5 rounded-md bg-white/90 backdrop-blur-sm text-navy text-[10.5px] font-semibold">
                                        {product.type}
                                    </span>
                                </div>
                                <div className="absolute top-2.5 right-2.5">
                                    <span
                                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10.5px] font-semibold backdrop-blur-sm ${
                                            availableQty > 0
                                                ? 'bg-emerald-50/95 text-emerald-700'
                                                : 'bg-red-50/95 text-red-700'
                                        }`}
                                    >
                                        <span className={`size-1.5 rounded-full ${availableQty > 0 ? 'bg-emerald-500' : 'bg-red-500'}`} />
                                        {availableQty > 0 ? 'Disponível' : 'Esgotado'}
                                    </span>
                                </div>
                            </div>

                            <div className="p-3.5 flex flex-col flex-1 justify-between gap-3">
                                <div>
                                    <div className="flex items-start justify-between gap-2">
                                        <h3 className="text-[13.5px] font-semibold text-navy leading-snug line-clamp-2 group-hover:text-primary transition-colors">
                                            {product.name}
                                        </h3>
                                        <span className="px-1.5 py-0.5 rounded bg-slate-100 text-navy text-[10.5px] font-bold shrink-0">
                                            {product.size}
                                        </span>
                                    </div>
                                    {product.code && (
                                        <p className="text-[11px] text-slate-400 mt-0.5 tabular-nums">#{product.code}</p>
                                    )}
                                </div>

                                <div className="pt-2.5 border-t border-slate-100 flex items-center justify-between text-[11.5px]">
                                    <span className="font-bold text-navy tabular-nums">
                                        {formatBRL(product.price || 0)}
                                    </span>
                                    <span className="text-slate-500 tabular-nums">
                                        <strong className="text-navy">{availableQty}</strong>/{totalQty} disp.
                                        {rentedQty > 0 ? ` · ${rentedQty} alug.` : ''}
                                    </span>
                                </div>
                            </div>
                        </div>
                    ))}
                </div>
            )}

            <NewItemModal
                isOpen={isModalOpen}
                onClose={() => setIsModalOpen(false)}
                onSave={handleSave}
            />

            <StockDetailsModal
                isOpen={selectedGroup !== null}
                onClose={() => setSelectedGroup(null)}
                representativeItem={selectedGroup ? selectedGroup[0] : null}
            />
        </div>
    );
}
