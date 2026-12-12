import React, { useState, useMemo } from 'react';
import { usePackages, Package, PackageItemConfig } from '../contexts/PackageContext';
import { useApp } from '../contexts/AppContext';
import { useToast } from '../contexts/ToastContext';
import { usePrivacy } from '../contexts/PrivacyContext';

export default function Packages() {
    const { items } = useApp();
    const { packages, addPackage, updatePackage, deletePackage, loading } = usePackages();
    const { showToast } = useToast();
    const { maskBRL } = usePrivacy();

    const [packageSearch, setPackageSearch] = useState('');
    const [detailPackage, setDetailPackage] = useState<Package | null>(null);
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [selectionMode, setSelectionMode] = useState(false);
    const [selectedItemsForConfig, setSelectedItemsForConfig] = useState<any[]>([]);
    const [searchTerm, setSearchTerm] = useState('');
    const [catFilter, setCatFilter] = useState('Todos');
    const [editingPackage, setEditingPackage] = useState<Package | null>(null);

    const [name, setName] = useState('');
    const [price, setPrice] = useState('');
    const [description, setDescription] = useState('');
    const [itemsConfig, setItemsConfig] = useState<PackageItemConfig[]>([]);

    const availableCategories = useMemo(() => {
        const cats = Array.from(new Set(items.map(i => i.type).filter(Boolean)));
        return ['Todos', ...cats.sort()];
    }, [items]);

    // Map average/reference unit price per category from live inventory
    const categoryStats = useMemo(() => {
        const map = new Map<string, { avgPrice: number; count: number; minPrice: number; maxPrice: number }>();
        const grouped = new Map<string, number[]>();

        items.forEach(item => {
            const cat = (item.type || '').trim();
            if (!cat) return;
            const list = grouped.get(cat) || [];
            if (typeof item.price === 'number' && item.price > 0) {
                list.push(item.price);
            }
            grouped.set(cat, list);
        });

        grouped.forEach((prices, cat) => {
            const sum = prices.reduce((acc, p) => acc + p, 0);
            const avg = prices.length > 0 ? sum / prices.length : 0;
            map.set(cat.toLowerCase(), {
                avgPrice: Math.round(avg * 100) / 100,
                count: prices.length,
                minPrice: prices.length > 0 ? Math.min(...prices) : 0,
                maxPrice: prices.length > 0 ? Math.max(...prices) : 0,
            });
        });

        return map;
    }, [items]);

    const resolveUnitPrice = (cfg: PackageItemConfig): { unitPrice: number; isEstimated: boolean; refName?: string } => {
        if (typeof cfg.unitPrice === 'number' && cfg.unitPrice >= 0) {
            return { unitPrice: cfg.unitPrice, isEstimated: false, refName: cfg.itemName };
        }
        if (cfg.itemId) {
            const matched = items.find(i => i.id === cfg.itemId);
            if (matched && typeof matched.price === 'number') {
                return { unitPrice: matched.price, isEstimated: false, refName: matched.name };
            }
        }
        const catInfo = categoryStats.get((cfg.category || '').trim().toLowerCase());
        return {
            unitPrice: catInfo?.avgPrice || 0,
            isEstimated: true,
            refName: cfg.itemName,
        };
    };

    const getPackageFinancials = (pkg: Package) => {
        const lines = (pkg.items_config || []).map(cfg => {
            const resolved = resolveUnitPrice(cfg);
            const qty = Math.max(1, Number(cfg.quantity) || 1);
            const subtotal = resolved.unitPrice * qty;
            return {
                ...cfg,
                quantity: qty,
                unitPrice: resolved.unitPrice,
                isEstimated: resolved.isEstimated,
                refName: resolved.refName,
                subtotal,
            };
        });
        const totalPieces = lines.reduce((sum, l) => sum + l.quantity, 0);
        const individualSum = lines.reduce((sum, l) => sum + l.subtotal, 0);
        const savings = individualSum - pkg.price;
        const savingsPct = individualSum > 0 && savings > 0 ? Math.round((savings / individualSum) * 100) : 0;

        return { lines, totalPieces, individualSum, savings, savingsPct };
    };

    const filteredPackages = useMemo(() => {
        const q = packageSearch.trim().toLowerCase();
        if (!q) return packages;
        return packages.filter(pkg => {
            const inName = pkg.name.toLowerCase().includes(q);
            const inDesc = (pkg.description || '').toLowerCase().includes(q);
            const inItems = (pkg.items_config || []).some(
                c => c.category.toLowerCase().includes(q) || (c.itemName || '').toLowerCase().includes(q)
            );
            return inName || inDesc || inItems;
        });
    }, [packages, packageSearch]);

    const modalIndividualSum = useMemo(() => {
        return itemsConfig.reduce((sum, cfg) => {
            const resolved = resolveUnitPrice(cfg);
            return sum + resolved.unitPrice * (Number(cfg.quantity) || 1);
        }, 0);
    }, [itemsConfig, categoryStats, items]);

    const formatBRL = (val: number) => maskBRL(val);

    const handleOpenModal = (pkg?: Package) => {
        if (pkg) {
            setEditingPackage(pkg);
            setName(pkg.name);
            setPrice(pkg.price.toString());
            setDescription(pkg.description || '');
            setItemsConfig(
                (pkg.items_config || []).map(c => {
                    const resolved = resolveUnitPrice(c);
                    return {
                        ...c,
                        unitPrice: typeof c.unitPrice === 'number' ? c.unitPrice : resolved.unitPrice,
                    };
                })
            );
        } else {
            setEditingPackage(null);
            setName('');
            setPrice('');
            setDescription('');
            setItemsConfig([]);
        }
        setIsModalOpen(true);
    };

    const handleRemoveItemConfig = (index: number) => {
        setItemsConfig(itemsConfig.filter((_, i) => i !== index));
    };

    const handleConfigChange = (
        index: number,
        field: 'category' | 'quantity' | 'unitPrice',
        value: string | number
    ) => {
        const newConfig = itemsConfig.map((item, i) => {
            if (i !== index) return item;
            if (field === 'quantity') {
                return { ...item, quantity: Math.max(1, parseInt(value as string) || 1) };
            }
            if (field === 'unitPrice') {
                const parsed = parseFloat(value as string);
                return { ...item, unitPrice: isNaN(parsed) ? 0 : Math.max(0, parsed) };
            }
            return { ...item, category: value as string };
        });
        setItemsConfig(newConfig);
    };

    const handleSave = async () => {
        if (!name.trim() || !price || isNaN(parseFloat(price))) {
            showToast('error', 'Preencha o nome e um preço válido para o pacote.');
            return;
        }

        try {
            const pkgData = {
                name: name.trim(),
                description: description.trim(),
                price: parseFloat(price),
                items_config: itemsConfig.map(c => ({
                    category: c.category,
                    quantity: Math.max(1, Number(c.quantity) || 1),
                    unitPrice: typeof c.unitPrice === 'number' ? c.unitPrice : resolveUnitPrice(c).unitPrice,
                    ...(c.itemName ? { itemName: c.itemName } : {}),
                    ...(c.itemId ? { itemId: c.itemId } : {}),
                })),
            };

            if (editingPackage) {
                await updatePackage(editingPackage._id, pkgData);
                if (detailPackage?._id === editingPackage._id) {
                    setDetailPackage({ ...editingPackage, ...pkgData });
                }
            } else {
                await addPackage(pkgData);
            }
            setIsModalOpen(false);
        } catch {
            // Toast handled in context
        }
    };

    const detailFinancials = useMemo(
        () => (detailPackage ? getPackageFinancials(detailPackage) : null),
        [detailPackage, items, categoryStats]
    );

    return (
        <div className="w-full flex flex-col gap-4 pb-10 animate-in fade-in duration-500">
            {/* Header */}
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
                <div>
                    <h1 className="text-xl font-bold tracking-tight text-navy">Pacotes</h1>
                    <p className="text-[13px] text-slate-500 mt-0.5">
                        Combos promocionais fechados com preço unitário de cada peça visível · toque para detalhes
                    </p>
                </div>
                <button
                    onClick={() => handleOpenModal()}
                    className="w-full sm:w-auto h-10 sm:h-9 inline-flex items-center justify-center gap-1.5 px-4 rounded-xl sm:rounded-lg bg-navy text-white text-[13px] sm:text-[12.5px] font-semibold hover:bg-slate-800 active:scale-95 transition-all shrink-0"
                >
                    <span className="material-symbols-outlined text-[18px]">add</span>
                    Novo pacote
                </button>
            </div>

            {/* Search Toolbar */}
            {packages.length > 0 && (
                <div className="bg-white rounded-xl border border-slate-200/80 p-2.5 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5">
                    <div className="relative flex-1 max-w-md">
                        <span className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 text-[18px]">
                            search
                        </span>
                        <input
                            value={packageSearch}
                            onChange={e => setPackageSearch(e.target.value)}
                            className="w-full h-10 sm:h-9 pl-9 pr-8 rounded-lg bg-slate-50/80 border border-slate-200/70 text-[13px] text-navy placeholder-slate-400 focus:outline-none focus:bg-white focus:border-slate-300 transition-colors"
                            placeholder="Buscar pacote por nome ou peça..."
                        />
                        {packageSearch && (
                            <button
                                type="button"
                                onClick={() => setPackageSearch('')}
                                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-navy"
                            >
                                <span className="material-symbols-outlined text-[16px]">close</span>
                            </button>
                        )}
                    </div>
                    <span className="text-[12px] text-slate-400 px-1 tabular-nums">
                        {filteredPackages.length} {filteredPackages.length === 1 ? 'pacote' : 'pacotes'}
                    </span>
                </div>
            )}

            {/* Packages Grid */}
            {loading ? (
                <div className="bg-white rounded-xl border border-slate-200/80 p-12 flex justify-center">
                    <div className="animate-spin rounded-full h-7 w-7 border-2 border-slate-200 border-t-navy" />
                </div>
            ) : filteredPackages.length === 0 ? (
                <div className="bg-white rounded-xl border border-slate-200/80 py-14 px-4 text-center">
                    <div className="size-12 rounded-xl bg-slate-50 border border-slate-100 flex items-center justify-center text-slate-400 mx-auto mb-3">
                        <span className="material-symbols-outlined text-[24px]">inventory_2</span>
                    </div>
                    <p className="text-[14px] font-semibold text-navy">
                        {packages.length === 0 ? 'Nenhum pacote cadastrado' : 'Nenhum pacote encontrado'}
                    </p>
                    <p className="text-[12.5px] text-slate-400 mt-1">
                        {packages.length === 0
                            ? 'Crie combos para agilizar a montagem de contratos com preço único.'
                            : 'Ajuste o termo de busca ou cadastre um novo pacote.'}
                    </p>
                </div>
            ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                    {filteredPackages.map(pkg => {
                        const fin = getPackageFinancials(pkg);

                        return (
                            <article
                                key={pkg._id}
                                onClick={() => setDetailPackage(pkg)}
                                className="bg-white rounded-2xl border border-[#e5e7eb] hover:border-slate-300 hover:shadow-[0_4px_16px_rgba(15,23,42,0.05)] active:scale-[0.99] transition-all cursor-pointer flex flex-col justify-between overflow-hidden group"
                            >
                                {/* Card Top Header */}
                                <div className="p-5 pb-4 space-y-3">
                                    <div className="flex items-start justify-between gap-3">
                                        <div className="flex items-start gap-3 min-w-0">
                                            <div className="size-10 rounded-xl bg-[#f2f3f5] text-[#111827] flex items-center justify-center shrink-0">
                                                <span className="material-symbols-outlined text-[20px]">inventory_2</span>
                                            </div>
                                            <div className="min-w-0">
                                                <h3 className="text-[15px] font-bold text-[#111827] leading-snug group-hover:text-navy truncate">
                                                    {pkg.name}
                                                </h3>
                                                <div className="flex items-center gap-2 mt-1">
                                                    <span className="text-[11px] font-medium text-slate-500 tabular-nums">
                                                        {fin.totalPieces} {fin.totalPieces === 1 ? 'peça' : 'peças'}
                                                    </span>
                                                    {fin.savings > 0 && (
                                                        <span className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 text-[10.5px] font-semibold tabular-nums">
                                                            -{fin.savingsPct}% no combo
                                                        </span>
                                                    )}
                                                </div>
                                            </div>
                                        </div>

                                        <div className="text-right shrink-0">
                                            <p className="text-[17px] font-extrabold text-[#111827] tabular-nums leading-tight">
                                                {formatBRL(pkg.price)}
                                            </p>
                                            <p className="text-[10px] font-medium text-slate-400 uppercase tracking-wider mt-0.5">
                                                pacote único
                                            </p>
                                        </div>
                                    </div>

                                    {pkg.description && (
                                        <p className="text-[12px] text-slate-500 line-clamp-2 leading-relaxed">
                                            {pkg.description}
                                        </p>
                                    )}

                                    {/* Per-Garment Unit Prices List */}
                                    <div className="rounded-xl bg-[#fafafa] border border-[#f1f5f9] divide-y divide-[#f1f5f9]">
                                        {fin.lines.map((line, idx) => (
                                            <div
                                                key={idx}
                                                className="px-3 py-2 flex items-center justify-between gap-2 text-[12px]"
                                            >
                                                <div className="flex items-center gap-2 min-w-0">
                                                    <span className="inline-flex items-center justify-center min-w-[24px] h-5 px-1.5 rounded bg-white border border-slate-200/80 text-[11px] font-bold text-[#111827] tabular-nums shrink-0">
                                                        {line.quantity}×
                                                    </span>
                                                    <span className="font-medium text-slate-700 truncate">
                                                        {line.itemName || line.category}
                                                    </span>
                                                </div>
                                                <div className="text-right shrink-0 tabular-nums">
                                                    <span className="font-semibold text-[#111827]">
                                                        {line.unitPrice > 0 ? formatBRL(line.unitPrice) : '—'}
                                                    </span>
                                                    {line.unitPrice > 0 && (
                                                        <span className="text-[10.5px] text-slate-400 ml-1">/un</span>
                                                    )}
                                                </div>
                                            </div>
                                        ))}
                                    </div>

                                    {/* Individual vs Combo Comparison */}
                                    {fin.individualSum > 0 && (
                                        <div className="flex items-center justify-between text-[11.5px] px-1 pt-0.5">
                                            <span className="text-slate-400">
                                                Soma avulsa:{' '}
                                                <span className="font-semibold text-slate-600 tabular-nums">
                                                    {formatBRL(fin.individualSum)}
                                                </span>
                                            </span>
                                            {fin.savings > 0 ? (
                                                <span className="font-semibold text-emerald-700 tabular-nums">
                                                    Economia de {formatBRL(fin.savings)}
                                                </span>
                                            ) : (
                                                <span className="text-slate-400">Valor fechado</span>
                                            )}
                                        </div>
                                    )}
                                </div>

                                {/* Card Footer */}
                                <div className="px-5 py-3 border-t border-slate-100 bg-slate-50/40 flex items-center justify-between gap-2">
                                    <span className="inline-flex items-center gap-1 text-[12px] font-semibold text-[#111827] group-hover:translate-x-0.5 transition-transform">
                                        <span>Ver detalhes</span>
                                        <span className="material-symbols-outlined text-[16px]">arrow_forward</span>
                                    </span>

                                    <div
                                        className="flex items-center gap-1.5"
                                        onClick={e => e.stopPropagation()}
                                    >
                                        <button
                                            type="button"
                                            onClick={() => handleOpenModal(pkg)}
                                            className="size-10 md:size-8 flex items-center justify-center rounded-xl md:rounded-lg border border-slate-200 bg-white text-slate-600 hover:text-navy hover:bg-slate-50 active:scale-95 transition-all"
                                            title="Editar pacote"
                                        >
                                            <span className="material-symbols-outlined text-[17px]">edit</span>
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => {
                                                if (confirm('Excluir este pacote?')) deletePackage(pkg._id);
                                            }}
                                            className="size-10 md:size-8 flex items-center justify-center rounded-xl md:rounded-lg border border-slate-200 bg-white text-slate-400 hover:text-red-600 hover:border-red-200 hover:bg-red-50 active:scale-95 transition-all"
                                            title="Excluir pacote"
                                        >
                                            <span className="material-symbols-outlined text-[17px]">delete</span>
                                        </button>
                                    </div>
                                </div>
                            </article>
                        );
                    })}
                </div>
            )}

            {/* PACKAGE DETAILS MODAL */}
            {detailPackage && detailFinancials && (
                <div
                    className="fixed inset-0 z-50 flex items-end md:items-center justify-center bg-slate-950/45 backdrop-blur-[2px] p-0 md:p-4 animate-in fade-in duration-200"
                    onClick={() => setDetailPackage(null)}
                >
                    <div
                        className="bg-white w-full md:max-w-2xl max-h-[92vh] rounded-t-2xl md:rounded-2xl border border-slate-200 shadow-2xl overflow-hidden flex flex-col animate-in slide-in-from-bottom-4 md:zoom-in-95 duration-200"
                        onClick={e => e.stopPropagation()}
                    >
                        {/* Modal Header */}
                        <div className="px-5 md:px-6 py-4 border-b border-slate-100 flex items-start justify-between gap-3">
                            <div className="flex items-start gap-3 min-w-0">
                                <div className="size-10 rounded-xl bg-[#111827] text-white flex items-center justify-center shrink-0">
                                    <span className="material-symbols-outlined text-[20px]">inventory_2</span>
                                </div>
                                <div className="min-w-0">
                                    <span className="text-[10.5px] font-semibold uppercase tracking-wider text-slate-400">
                                        Detalhes do Pacote
                                    </span>
                                    <h3 className="text-[17px] font-bold text-[#111827] leading-snug">
                                        {detailPackage.name}
                                    </h3>
                                    {detailPackage.description && (
                                        <p className="text-[12.5px] text-slate-500 mt-1">
                                            {detailPackage.description}
                                        </p>
                                    )}
                                </div>
                            </div>
                            <button
                                type="button"
                                onClick={() => setDetailPackage(null)}
                                className="size-9 rounded-lg flex items-center justify-center text-slate-400 hover:text-[#111827] hover:bg-slate-100 transition-colors shrink-0"
                            >
                                <span className="material-symbols-outlined text-[20px]">close</span>
                            </button>
                        </div>

                        {/* Modal Scrollable Body */}
                        <div className="p-5 md:p-6 space-y-5 overflow-y-auto flex-1">
                            {/* Summary Strip */}
                            <div className="grid grid-cols-3 gap-2.5 sm:gap-3">
                                <div className="rounded-xl border border-slate-200/80 bg-[#fafafa] p-3">
                                    <p className="text-[10.5px] font-semibold uppercase tracking-wider text-slate-400">
                                        Valor do Pacote
                                    </p>
                                    <p className="text-[16px] sm:text-[18px] font-extrabold text-[#111827] tabular-nums mt-1">
                                        {formatBRL(detailPackage.price)}
                                    </p>
                                </div>
                                <div className="rounded-xl border border-slate-200/80 bg-white p-3">
                                    <p className="text-[10.5px] font-semibold uppercase tracking-wider text-slate-400">
                                        Soma Avulsa
                                    </p>
                                    <p className="text-[16px] sm:text-[18px] font-bold text-slate-700 tabular-nums mt-1">
                                        {formatBRL(detailFinancials.individualSum)}
                                    </p>
                                </div>
                                <div className="rounded-xl border border-slate-200/80 bg-white p-3">
                                    <p className="text-[10.5px] font-semibold uppercase tracking-wider text-slate-400">
                                        Economia
                                    </p>
                                    <p
                                        className={`text-[16px] sm:text-[18px] font-bold tabular-nums mt-1 ${
                                            detailFinancials.savings > 0 ? 'text-emerald-700' : 'text-slate-500'
                                        }`}
                                    >
                                        {detailFinancials.savings > 0
                                            ? formatBRL(detailFinancials.savings)
                                            : '—'}
                                    </p>
                                </div>
                            </div>

                            {/* Detailed Itemized Breakdown */}
                            <div>
                                <div className="flex items-center justify-between mb-2.5">
                                    <h4 className="text-[11.5px] font-bold uppercase tracking-wider text-slate-500">
                                        Peças inclusas & preço unitário ({detailFinancials.totalPieces}{' '}
                                        {detailFinancials.totalPieces === 1 ? 'peça' : 'peças'})
                                    </h4>
                                    <span className="text-[11px] text-slate-400">
                                        Cobrado como pacote único
                                    </span>
                                </div>

                                <div className="rounded-xl border border-slate-200/80 overflow-hidden divide-y divide-slate-100">
                                    {detailFinancials.lines.map((line, idx) => {
                                        const matchingStock = items.filter(
                                            i => (i.type || '').toLowerCase() === (line.category || '').toLowerCase()
                                        );

                                        return (
                                            <div key={idx} className="p-3.5 bg-white space-y-2.5">
                                                <div className="flex items-start justify-between gap-3">
                                                    <div className="flex items-start gap-3 min-w-0">
                                                        <span className="size-8 rounded-lg bg-[#f2f3f5] text-[#111827] text-[12px] font-bold flex items-center justify-center shrink-0 tabular-nums">
                                                            {line.quantity}×
                                                        </span>
                                                        <div className="min-w-0">
                                                            <p className="text-[13.5px] font-bold text-[#111827]">
                                                                {line.itemName || line.category}
                                                            </p>
                                                            <div className="flex flex-wrap items-center gap-2 mt-0.5 text-[11.5px] text-slate-500">
                                                                <span>Categoria: {line.category}</span>
                                                                <span>·</span>
                                                                <span>
                                                                    {matchingStock.length}{' '}
                                                                    {matchingStock.length === 1
                                                                        ? 'opção no acervo'
                                                                        : 'opções no acervo'}
                                                                </span>
                                                                {line.isEstimated && line.unitPrice > 0 && (
                                                                    <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 text-[10px] font-medium">
                                                                        média do acervo
                                                                    </span>
                                                                )}
                                                            </div>
                                                        </div>
                                                    </div>

                                                    <div className="text-right shrink-0 tabular-nums">
                                                        <p className="text-[13.5px] font-bold text-[#111827]">
                                                            {line.unitPrice > 0 ? `${formatBRL(line.unitPrice)} /un` : '—'}
                                                        </p>
                                                        {line.quantity > 1 && line.subtotal > 0 && (
                                                            <p className="text-[11px] text-slate-400">
                                                                Subtotal: {formatBRL(line.subtotal)}
                                                            </p>
                                                        )}
                                                    </div>
                                                </div>

                                                {/* Matching Catalog Garments Preview */}
                                                {matchingStock.length > 0 && (
                                                    <div className="flex gap-2 overflow-x-auto no-scrollbar pt-1">
                                                        {matchingStock.slice(0, 8).map(stockItem => (
                                                            <div
                                                                key={stockItem.id}
                                                                className="shrink-0 w-40 rounded-lg border border-slate-200/80 bg-[#fafafa] p-2 flex items-center gap-2"
                                                            >
                                                                {stockItem.img ? (
                                                                    <div
                                                                        className="size-9 rounded-md bg-slate-200 bg-cover bg-center shrink-0"
                                                                        style={{ backgroundImage: `url('${stockItem.img}')` }}
                                                                    />
                                                                ) : (
                                                                    <div className="size-9 rounded-md bg-slate-200/70 flex items-center justify-center text-slate-400 shrink-0">
                                                                        <span className="material-symbols-outlined text-[16px]">
                                                                            checkroom
                                                                        </span>
                                                                    </div>
                                                                )}
                                                                <div className="min-w-0">
                                                                    <p className="text-[11px] font-semibold text-[#111827] truncate">
                                                                        {stockItem.name}
                                                                    </p>
                                                                    <p className="text-[10.5px] text-slate-500 tabular-nums">
                                                                        Tam {stockItem.size} · {formatBRL(stockItem.price || 0)}
                                                                    </p>
                                                                </div>
                                                            </div>
                                                        ))}
                                                    </div>
                                                )}
                                            </div>
                                        );
                                    })}
                                </div>
                            </div>
                        </div>

                        {/* Modal Footer */}
                        <div className="px-5 md:px-6 py-3.5 border-t border-slate-100 bg-slate-50/70 pb-safe md:pb-3.5 flex items-center justify-between gap-2">
                            <button
                                type="button"
                                onClick={() => {
                                    const target = detailPackage;
                                    if (confirm('Excluir este pacote?')) {
                                        deletePackage(target._id);
                                        setDetailPackage(null);
                                    }
                                }}
                                className="h-10 md:h-9 px-3.5 rounded-xl md:rounded-lg border border-red-200 bg-white text-red-600 text-[12.5px] font-semibold hover:bg-red-50 active:scale-95 transition-all inline-flex items-center gap-1.5"
                            >
                                <span className="material-symbols-outlined text-[16px]">delete</span>
                                Excluir
                            </button>

                            <div className="flex items-center gap-2">
                                <button
                                    type="button"
                                    onClick={() => setDetailPackage(null)}
                                    className="h-10 md:h-9 px-4 rounded-xl md:rounded-lg border border-slate-200 bg-white text-[12.5px] font-medium text-slate-600 hover:bg-slate-50 active:scale-95 transition-all"
                                >
                                    Fechar
                                </button>
                                <button
                                    type="button"
                                    onClick={() => {
                                        const target = detailPackage;
                                        setDetailPackage(null);
                                        handleOpenModal(target);
                                    }}
                                    className="h-10 md:h-9 px-4 rounded-xl md:rounded-lg bg-[#111827] text-white text-[12.5px] font-semibold hover:bg-slate-800 active:scale-95 transition-all inline-flex items-center gap-1.5"
                                >
                                    <span className="material-symbols-outlined text-[16px]">edit</span>
                                    Editar pacote
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            )}

            {/* CREATE / EDIT PACKAGE MODAL */}
            {isModalOpen && (
                <div
                    className="fixed inset-0 z-50 flex items-end md:items-center justify-center bg-slate-950/40 backdrop-blur-[2px] p-0 md:p-4"
                    onClick={() => setIsModalOpen(false)}
                >
                    <div
                        className="bg-white w-full md:max-w-xl max-h-[92vh] rounded-t-2xl md:rounded-2xl border border-slate-200 shadow-2xl overflow-hidden flex flex-col animate-in slide-in-from-bottom-4 md:zoom-in-95 duration-200"
                        onClick={e => e.stopPropagation()}
                    >
                        <div className="px-6 py-4 border-b border-slate-100 flex justify-between items-center">
                            <h3 className="text-base font-bold text-navy">
                                {editingPackage ? 'Editar pacote' : 'Novo pacote'}
                            </h3>
                            <button
                                onClick={() => setIsModalOpen(false)}
                                className="size-8 rounded-lg flex items-center justify-center text-slate-400 hover:text-navy hover:bg-slate-100 transition-colors"
                            >
                                <span className="material-symbols-outlined text-[18px]">close</span>
                            </button>
                        </div>

                        <div className="p-6 space-y-4 overflow-y-auto flex-1">
                            <div>
                                <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">
                                    Nome do pacote *
                                </label>
                                <input
                                    value={name}
                                    onChange={e => setName(e.target.value)}
                                    className="w-full h-10 md:h-9 px-3 rounded-lg border border-slate-200 focus:border-slate-400 outline-none text-[13px] text-navy"
                                    placeholder="Ex: Kit Noivo Completo"
                                />
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                <div>
                                    <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">
                                        Preço único do pacote (R$) *
                                    </label>
                                    <input
                                        type="number"
                                        step="0.01"
                                        value={price}
                                        onChange={e => setPrice(e.target.value)}
                                        className="w-full h-10 md:h-9 px-3 rounded-lg border border-slate-200 focus:border-slate-400 outline-none text-[13px] text-navy tabular-nums font-semibold"
                                        placeholder="0.00"
                                    />
                                </div>
                                <div className="rounded-lg bg-slate-50 border border-slate-200/70 px-3 py-2 flex items-center justify-between">
                                    <div>
                                        <p className="text-[10.5px] font-semibold uppercase tracking-wider text-slate-400">
                                            Soma avulsa
                                        </p>
                                        <p className="text-[14px] font-bold text-navy tabular-nums">
                                            {formatBRL(modalIndividualSum)}
                                        </p>
                                    </div>
                                    {modalIndividualSum > 0 && (
                                        <button
                                            type="button"
                                            onClick={() => setPrice(modalIndividualSum.toFixed(2))}
                                            className="h-7 px-2.5 rounded-md bg-white border border-slate-200 text-[11px] font-semibold text-navy hover:bg-slate-100 transition-colors"
                                        >
                                            Copiar
                                        </button>
                                    )}
                                </div>
                            </div>

                            <div>
                                <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">
                                    Descrição
                                </label>
                                <textarea
                                    value={description}
                                    onChange={e => setDescription(e.target.value)}
                                    className="w-full p-3 rounded-lg border border-slate-200 focus:border-slate-400 outline-none text-[13px] text-navy resize-none"
                                    rows={2}
                                    placeholder="Detalhes opcionais..."
                                />
                            </div>

                            <div className="pt-1">
                                <div className="flex justify-between items-center mb-2">
                                    <label className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                                        Peças & preço unitário
                                    </label>
                                    <button
                                        type="button"
                                        onClick={() => {
                                            setSelectionMode(true);
                                            setCatFilter('Todos');
                                            setSearchTerm('');
                                        }}
                                        className="h-8 px-2.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-[12px] font-semibold text-navy flex items-center gap-1 transition-colors"
                                    >
                                        <span className="material-symbols-outlined text-[16px]">add_circle</span>
                                        Adicionar do estoque
                                    </button>
                                </div>
                                <div className="space-y-2">
                                    {itemsConfig.length === 0 ? (
                                        <div className="text-center py-5 bg-slate-50 rounded-lg border border-slate-100 text-slate-400 text-[12px]">
                                            Nenhum item adicionado.
                                        </div>
                                    ) : (
                                        itemsConfig.map((item, index) => (
                                            <div
                                                key={index}
                                                className="flex flex-wrap sm:flex-nowrap gap-2 items-center bg-slate-50/70 p-2.5 border border-slate-200/70 rounded-xl"
                                            >
                                                <div className="size-8 bg-white border border-slate-200 rounded-md flex items-center justify-center text-navy font-bold text-[11px] uppercase shrink-0">
                                                    {item.category.substring(0, 2)}
                                                </div>
                                                <div className="flex-1 min-w-[120px]">
                                                    <p className="font-semibold text-navy text-[12.5px] truncate">
                                                        {item.itemName || item.category}
                                                    </p>
                                                    <p className="text-[10.5px] text-slate-400">
                                                        {item.category}
                                                    </p>
                                                </div>
                                                <div className="flex items-center gap-1.5">
                                                    <div className="w-24">
                                                        <label className="block text-[9.5px] text-slate-400 uppercase font-semibold">
                                                            Unitário (R$)
                                                        </label>
                                                        <input
                                                            type="number"
                                                            step="0.01"
                                                            min="0"
                                                            value={item.unitPrice ?? resolveUnitPrice(item).unitPrice}
                                                            onChange={e =>
                                                                handleConfigChange(index, 'unitPrice', e.target.value)
                                                            }
                                                            className="w-full h-8 px-2 rounded-md border border-slate-200 bg-white text-[12px] font-semibold text-navy tabular-nums"
                                                        />
                                                    </div>
                                                    <div className="w-14">
                                                        <label className="block text-[9.5px] text-slate-400 uppercase font-semibold text-center">
                                                            Qtd
                                                        </label>
                                                        <input
                                                            type="number"
                                                            value={item.quantity}
                                                            onChange={e =>
                                                                handleConfigChange(index, 'quantity', e.target.value)
                                                            }
                                                            className="w-full h-8 rounded-md border border-slate-200 bg-white text-[12.5px] text-center font-semibold text-navy tabular-nums"
                                                            min="1"
                                                        />
                                                    </div>
                                                    <button
                                                        type="button"
                                                        onClick={() => handleRemoveItemConfig(index)}
                                                        className="size-8 mt-3.5 flex items-center justify-center text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-md transition-colors"
                                                    >
                                                        <span className="material-symbols-outlined text-[18px]">delete</span>
                                                    </button>
                                                </div>
                                            </div>
                                        ))
                                    )}
                                </div>
                            </div>
                        </div>

                        <div className="px-6 py-3.5 border-t border-slate-100 bg-slate-50/60 pb-safe md:pb-3.5 flex justify-end gap-2">
                            <button
                                type="button"
                                onClick={() => setIsModalOpen(false)}
                                className="h-10 md:h-9 px-4 rounded-xl md:rounded-lg border border-slate-200 bg-white text-[12.5px] font-medium text-slate-600 hover:bg-slate-50"
                            >
                                Cancelar
                            </button>
                            <button
                                type="button"
                                onClick={handleSave}
                                className="h-10 md:h-9 px-4 bg-navy text-white rounded-xl md:rounded-lg text-[12.5px] font-semibold hover:bg-slate-800 active:scale-95 transition-all"
                            >
                                Salvar pacote
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* STOCK ITEM SELECTION MODAL */}
            {selectionMode && (
                <div
                    className="fixed inset-0 z-[60] flex items-end md:items-center justify-center bg-slate-950/45 backdrop-blur-[2px] p-0 md:p-4 animate-in fade-in duration-200"
                    onClick={() => {
                        setSelectionMode(false);
                        setSelectedItemsForConfig([]);
                    }}
                >
                    <div
                        className="bg-white w-full md:max-w-5xl h-[90vh] md:h-[80vh] rounded-t-2xl md:rounded-2xl border border-slate-200 shadow-2xl flex flex-col overflow-hidden animate-in slide-in-from-bottom-4 md:zoom-in-95 duration-200"
                        onClick={e => e.stopPropagation()}
                    >
                        <div className="px-4 md:px-5 py-3.5 border-b border-slate-100 flex flex-col md:flex-row justify-between items-center bg-white gap-3">
                            <div className="flex items-center gap-2.5 w-full md:w-auto">
                                <button
                                    onClick={() => {
                                        setSelectionMode(false);
                                        setSelectedItemsForConfig([]);
                                    }}
                                    className="size-9 md:size-8 flex items-center justify-center hover:bg-slate-100 rounded-lg transition-colors text-slate-500"
                                >
                                    <span className="material-symbols-outlined text-[18px]">arrow_back</span>
                                </button>
                                <div>
                                    <h3 className="font-bold text-navy text-[15px] leading-tight">
                                        Adicionar peças ao pacote
                                    </h3>
                                    <p className="text-[11px] text-slate-400">
                                        O preço unitário da peça selecionada será exibido na composição
                                    </p>
                                </div>
                            </div>

                            <div className="flex flex-col sm:flex-row items-center gap-2.5 w-full md:w-auto">
                                <select
                                    value={catFilter}
                                    onChange={e => setCatFilter(e.target.value)}
                                    className="w-full sm:w-44 h-10 md:h-9 px-2.5 rounded-lg border border-slate-200 text-[12.5px] bg-white text-navy outline-none focus:border-slate-300"
                                >
                                    {availableCategories.map(cat => (
                                        <option key={cat} value={cat}>{cat}</option>
                                    ))}
                                </select>
                                <div className="relative w-full sm:w-56">
                                    <span className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 text-[16px]">
                                        search
                                    </span>
                                    <input
                                        value={searchTerm}
                                        onChange={e => setSearchTerm(e.target.value)}
                                        className="w-full h-10 md:h-9 pl-9 pr-3 rounded-lg border border-slate-200 text-[13px] bg-slate-50/70 focus:bg-white outline-none focus:border-slate-300"
                                        placeholder="Buscar..."
                                        autoFocus
                                    />
                                </div>
                                <button
                                    onClick={() => {
                                        const newConfig = [...itemsConfig];
                                        selectedItemsForConfig.forEach(item => {
                                            const existingIndex = newConfig.findIndex(c => c.category === item.type);
                                            if (existingIndex >= 0) {
                                                newConfig[existingIndex].quantity += 1;
                                            } else {
                                                newConfig.push({
                                                    category: item.type,
                                                    quantity: 1,
                                                    unitPrice: Number(item.price) || 0,
                                                    itemName: item.name,
                                                    itemId: item.id,
                                                });
                                            }
                                        });
                                        setItemsConfig(newConfig);
                                        setSelectionMode(false);
                                        setSelectedItemsForConfig([]);
                                        setSearchTerm('');
                                    }}
                                    disabled={selectedItemsForConfig.length === 0}
                                    className="w-full sm:w-auto h-10 md:h-9 bg-navy hover:bg-slate-800 disabled:opacity-50 disabled:cursor-not-allowed text-white px-4 rounded-xl md:rounded-lg font-semibold text-[12.5px] transition-colors flex items-center justify-center gap-1.5"
                                >
                                    <span className="material-symbols-outlined text-[16px]">check</span>
                                    Confirmar ({selectedItemsForConfig.length})
                                </button>
                            </div>
                        </div>

                        <div className="flex-1 overflow-y-auto p-4 md:p-5 bg-slate-50/40 pb-safe">
                            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
                                {items
                                    .filter(i => {
                                        const q = searchTerm.toLowerCase();
                                        const matchesSearch =
                                            !q ||
                                            (i.name || '').toLowerCase().includes(q) ||
                                            (i.code || '').toLowerCase().includes(q);
                                        const matchesCat = catFilter === 'Todos' || i.type === catFilter;
                                        return matchesSearch && matchesCat;
                                    })
                                    .map(item => {
                                        const isSelected = selectedItemsForConfig.some(i => i.id === item.id);
                                        return (
                                            <div
                                                key={item.id}
                                                onClick={() => {
                                                    if (isSelected) {
                                                        setSelectedItemsForConfig(prev =>
                                                            prev.filter(i => i.id !== item.id)
                                                        );
                                                    } else {
                                                        setSelectedItemsForConfig(prev => [...prev, item]);
                                                    }
                                                }}
                                                className={`bg-white rounded-xl overflow-hidden cursor-pointer border transition-all flex flex-col ${
                                                    isSelected
                                                        ? 'border-primary ring-1 ring-primary'
                                                        : 'border-slate-200/80 hover:border-slate-300'
                                                }`}
                                            >
                                                <div
                                                    className="aspect-[4/5] bg-slate-100 bg-cover bg-center relative"
                                                    style={{ backgroundImage: `url('${item.img || ''}')` }}
                                                >
                                                    <span className="absolute top-2 left-2 bg-white/90 text-navy px-2 py-0.5 rounded text-[10px] font-semibold">
                                                        {item.type}
                                                    </span>
                                                    {isSelected && (
                                                        <span className="absolute top-2 right-2 bg-primary text-white size-6 flex items-center justify-center rounded-full shadow">
                                                            <span className="material-symbols-outlined text-[14px]">
                                                                check
                                                            </span>
                                                        </span>
                                                    )}
                                                </div>
                                                <div className="p-3 flex-1 flex flex-col justify-between gap-1">
                                                    <div>
                                                        <h4 className="font-semibold text-navy text-[12.5px] leading-snug line-clamp-1">
                                                            {item.name}
                                                        </h4>
                                                        <p className="text-[11px] text-slate-400 mt-0.5">
                                                            Tam: {item.size}
                                                        </p>
                                                    </div>
                                                    <p className="text-[12.5px] font-bold text-[#111827] tabular-nums pt-1">
                                                        {formatBRL(item.price || 0)}
                                                    </p>
                                                </div>
                                            </div>
                                        );
                                    })}
                            </div>

                            {items.length === 0 && (
                                <div className="h-full flex flex-col items-center justify-center text-slate-400 py-12">
                                    <span className="material-symbols-outlined text-4xl mb-2">checkroom</span>
                                    <p className="text-[13px]">Nenhum item disponível.</p>
                                </div>
                            )}
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
