import React, { useState, useMemo } from 'react';
import { useApp } from '../contexts/AppContext';
import { useToast } from '../contexts/ToastContext';
import { Contract, Item } from '../types';
import { parseCalendarDate, addDaysLocal } from '../utils/dateUtils';

interface ContractItemsEditorProps {
    contract: Contract;
    isOpen: boolean;
    onClose: () => void;
}

export default function ContractItemsEditor({ contract, isOpen, onClose }: ContractItemsEditorProps) {
    const { items, updateContract, contracts } = useApp();
    const { showToast } = useToast();
    const initialIds =
        contract.contractType === 'Venda' ? contract.saleItems || [] : contract.items || [];
    const [selectedItemIds, setSelectedItemIds] = useState<string[]>(initialIds);

    React.useEffect(() => {
        if (isOpen) {
            setSelectedItemIds(
                contract.contractType === 'Venda' ? contract.saleItems || [] : contract.items || []
            );
        }
    }, [isOpen, contract.id, contract.contractType, contract.items, contract.saleItems]);
    const [searchTerm, setSearchTerm] = useState('');
    const [catFilter, setCatFilter] = useState('Todos');
    const [isSaving, setIsSaving] = useState(false);

    const availableCategories = useMemo(() => {
        const cats = Array.from(new Set(items.map(i => i.type).filter(Boolean)));
        return ['Todos', ...cats.sort()];
    }, [items]);

    // Capacity per item ID during this contract's period (excluding this contract)
    const getRemainingForItem = (item: Item) => {
        const totalQty = item.totalQuantity ?? 1;
        if (totalQty <= 0 || item.status === 'Vendido') return 0;

        const operational = ['Devolução', 'No Atelier', 'Na Lavanderia', 'Quarentena'];
        const blocked = operational.includes(item.status) ? 1 : 0;

        const rStart = parseCalendarDate(contract.startDate || contract.eventDate);
        const rEnd = parseCalendarDate(contract.endDate || contract.eventDate);
        if (!rStart || !rEnd) return Math.max(0, totalQty - blocked);

        const rEndBuffer = addDaysLocal(rEnd, 2);

        const rentedInOtherContracts = contracts.reduce((count, c) => {
            if (c.id === contract.id) return count;
            if (c.status === 'Cancelado' || c.status === 'Finalizado' || c.status === 'Rascunho') return count;

            const cStart = parseCalendarDate(c.startDate || c.eventDate);
            const cEnd = parseCalendarDate(c.endDate || c.eventDate);
            if (!cStart || !cEnd) return count;

            const cEndBuffer = c.contractType === 'Venda' ? new Date(2100, 0, 1) : addDaysLocal(cEnd, 2);
            const overlaps = !(rEndBuffer < cStart || rStart > cEndBuffer);
            if (!overlaps) return count;

            const occ = [...(c.items || []), ...(c.saleItems || [])].filter(id => id === item.id).length;
            return count + occ;
        }, 0);

        return Math.max(0, totalQty - blocked - rentedInOtherContracts);
    };

    const productGroups = useMemo(() => {
        if (!isOpen) return [];

        const groups: Record<
            string,
            {
                key: string;
                name: string;
                size: string;
                color: string;
                img: string;
                price: number;
                type: string;
                allItems: Item[];
                availableQty: number;
            }
        > = {};

        items.forEach(item => {
            const matchesSearch =
                (item.name || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
                (item.code && item.code.toLowerCase().includes(searchTerm.toLowerCase()));
            const matchesCat = catFilter === 'Todos' || item.type === catFilter;
            if (!matchesSearch || !matchesCat) return;

            const key = `${item.name}-${item.type}-${item.size}-${item.color || ''}`;
            if (!groups[key]) {
                groups[key] = {
                    key,
                    name: item.name,
                    size: item.size,
                    color: item.color || '',
                    img: item.img,
                    price: contract.contractType === 'Venda' ? (item.salePrice || item.price) : item.price,
                    type: item.type,
                    allItems: [],
                    availableQty: 0
                };
            }
            groups[key].allItems.push(item);
            groups[key].availableQty += getRemainingForItem(item);
        });

        return Object.values(groups);
    }, [items, contracts, searchTerm, catFilter, isOpen, contract]);

    const adjustQuantity = (group: any, delta: number) => {
        const groupItemIds = group.allItems.map((i: Item) => i.id);
        const selectedFromGroup = selectedItemIds.filter(id => groupItemIds.includes(id)).length;

        if (delta > 0) {
            if (selectedFromGroup < group.availableQty) {
                const candidate = group.allItems.find((item: Item) => {
                    const alreadySelected = selectedItemIds.filter(id => id === item.id).length;
                    return alreadySelected < getRemainingForItem(item);
                });
                if (candidate) {
                    setSelectedItemIds(prev => [...prev, candidate.id]);
                } else {
                    showToast('error', 'Quantidade máxima disponível atingida para este período.');
                }
            } else {
                showToast('error', 'Quantidade máxima disponível atingida para este período.');
            }
        } else {
            let indexToRemove = -1;
            for (let i = selectedItemIds.length - 1; i >= 0; i--) {
                if (groupItemIds.includes(selectedItemIds[i])) {
                    indexToRemove = i;
                    break;
                }
            }

            if (indexToRemove !== -1) {
                setSelectedItemIds(prev => {
                    const next = [...prev];
                    next.splice(indexToRemove, 1);
                    return next;
                });
            }
        }
    };

    const handleSave = async () => {
        setIsSaving(true);
        try {
            const discount = contract.discountAmount || 0;
            const packageSlotIds: string[] = contract.packageDetails?.slots
                ? Object.values(contract.packageDetails.slots).map(String)
                : [];
            const hasPackage = Boolean(contract.packageId || contract.packageDetails?.original_price);

            let newTotal = 0;
            if (hasPackage) {
                const packageBase = contract.packageDetails?.original_price ?? contract.totalValue ?? 0;
                // Count extra items beyond package slots
                const remainingSlotCounts: Record<string, number> = {};
                packageSlotIds.forEach(id => {
                    remainingSlotCounts[id] = (remainingSlotCounts[id] || 0) + 1;
                });
                let extrasTotal = 0;
                selectedItemIds.forEach(id => {
                    if (remainingSlotCounts[id] && remainingSlotCounts[id] > 0) {
                        remainingSlotCounts[id]--;
                    } else {
                        const item = items.find(i => i.id === id);
                        const unitPrice = contract.saleItems?.includes(id)
                            ? (item?.salePrice || item?.price || 0)
                            : (item?.price || 0);
                        extrasTotal += unitPrice;
                    }
                });
                newTotal = Math.max(0, packageBase + extrasTotal - discount);
            } else {
                const itemsSum = selectedItemIds.reduce((acc, id) => {
                    const item = items.find(i => i.id === id);
                    const isSale = contract.contractType === 'Venda' || contract.saleItems?.includes(id);
                    return acc + (isSale ? (item?.salePrice || item?.price || 0) : (item?.price || 0));
                }, 0);
                newTotal = Math.max(0, itemsSum - discount);
            }

            const payload: Partial<Contract> =
                contract.contractType === 'Venda'
                    ? {
                          items: [],
                          saleItems: selectedItemIds,
                          totalValue: newTotal,
                          balance: Math.max(0, newTotal - (contract.paidAmount || 0))
                      }
                    : {
                          items: selectedItemIds,
                          totalValue: newTotal,
                          balance: Math.max(0, newTotal - (contract.paidAmount || 0))
                      };

            await updateContract(contract.id, payload);
            showToast('success', 'Itens do contrato atualizados com sucesso!');
            onClose();
        } catch (error) {
            console.error(error);
            showToast('error', 'Erro ao atualizar itens.');
        } finally {
            setIsSaving(false);
        }
    };

    if (!isOpen) return null;

    return (
        <div className="fixed inset-0 z-[60] flex items-end md:items-center justify-center bg-slate-950/40 backdrop-blur-[2px] p-0 md:p-4 animate-in fade-in duration-200">
            <div className="bg-white w-full h-[90vh] md:max-w-4xl md:rounded-xl border border-slate-200 shadow-2xl flex flex-col overflow-hidden animate-in slide-in-from-bottom-4 duration-200">
                {/* Header */}
                <div className="px-6 py-4 border-b border-slate-100 flex justify-between items-center bg-white shrink-0">
                    <div>
                        <h2 className="text-base font-bold text-navy tracking-tight">Editar Itens do Contrato</h2>
                        <p className="text-[12px] text-slate-400">Adicione ou remova peças deste contrato</p>
                    </div>
                    <button
                        type="button"
                        onClick={onClose}
                        className="size-8 rounded-lg hover:bg-slate-100 flex items-center justify-center text-slate-400 hover:text-navy transition-colors"
                    >
                        <span className="material-symbols-outlined text-[18px]">close</span>
                    </button>
                </div>

                {/* Filters */}
                <div className="px-6 py-3 border-b border-slate-100 flex flex-col md:flex-row gap-3 bg-white shrink-0">
                    <div className="relative flex-1">
                        <span className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 text-[18px]">search</span>
                        <input
                            value={searchTerm}
                            onChange={e => setSearchTerm(e.target.value)}
                            placeholder="Buscar itens por nome ou código..."
                            className="w-full h-9 pl-9 pr-3 rounded-lg border border-slate-200 bg-slate-50/70 focus:bg-white focus:border-slate-400 outline-none text-[13px] text-navy transition-colors"
                        />
                    </div>
                    <div className="flex gap-1.5 overflow-x-auto pb-1 md:pb-0 no-scrollbar">
                        {availableCategories.map(cat => (
                            <button
                                key={cat}
                                type="button"
                                onClick={() => setCatFilter(cat)}
                                className={`h-9 px-3 rounded-lg text-[12px] font-medium whitespace-nowrap transition-colors border ${
                                    catFilter === cat
                                        ? 'bg-navy text-white border-navy'
                                        : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                                }`}
                            >
                                {cat}
                            </button>
                        ))}
                    </div>
                </div>

                {/* Catalog Grid */}
                <div className="flex-1 overflow-y-auto p-5 md:p-6 bg-slate-50/60">
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                        {productGroups.map(group => {
                            const groupItemIds = group.allItems.map(i => i.id);
                            const selectedCount = selectedItemIds.filter(id => groupItemIds.includes(id)).length;
                            const isSelected = selectedCount > 0;

                            return (
                                <div
                                    key={group.key}
                                    className={`bg-white rounded-xl border overflow-hidden flex flex-col transition-all ${
                                        isSelected ? 'border-navy ring-1 ring-navy' : 'border-slate-200/80 hover:border-slate-300'
                                    }`}
                                >
                                    <div className="aspect-[4/3] bg-slate-100 relative group overflow-hidden">
                                        <div
                                            className="absolute inset-0 bg-cover bg-center transition-transform duration-500 group-hover:scale-105"
                                            style={{ backgroundImage: `url('${group.img}')` }}
                                        />
                                        {isSelected && (
                                            <span className="absolute top-2.5 right-2.5 px-2 py-0.5 rounded-md bg-navy text-white text-[10px] font-semibold tabular-nums">
                                                {selectedCount}x
                                            </span>
                                        )}
                                    </div>

                                    <div className="p-3.5 flex-1 flex flex-col">
                                        <div className="flex justify-between items-start gap-2 mb-2">
                                            <div className="min-w-0">
                                                <h4 className="font-semibold text-navy text-[13px] truncate">{group.name}</h4>
                                                <p className="text-[11px] text-slate-400">
                                                    Tam {group.size}{group.color ? ` · ${group.color}` : ''} · {group.type}
                                                </p>
                                            </div>
                                            <p className="font-bold text-navy text-[13px] tabular-nums shrink-0">
                                                R$ {group.price.toLocaleString('pt-BR')}
                                            </p>
                                        </div>

                                        <div className="mt-auto pt-2.5 flex items-center justify-between border-t border-slate-100">
                                            <div className="text-[11px] font-medium text-slate-400 tabular-nums">
                                                Disp:{' '}
                                                <span className={`font-semibold ${group.availableQty > 0 ? 'text-emerald-600' : 'text-red-600'}`}>
                                                    {group.availableQty}
                                                </span>
                                            </div>

                                            <div className="flex items-center gap-1.5 bg-slate-50 border border-slate-200/80 rounded-lg p-0.5">
                                                <button
                                                    type="button"
                                                    onClick={() => adjustQuantity(group, -1)}
                                                    disabled={selectedCount === 0}
                                                    className="size-7 flex items-center justify-center rounded-md bg-white border border-slate-200/60 disabled:opacity-40 text-navy hover:bg-slate-50 transition-colors"
                                                >
                                                    <span className="material-symbols-outlined text-[15px]">remove</span>
                                                </button>
                                                <span className="w-5 text-center text-[12.5px] font-semibold text-navy tabular-nums">
                                                    {selectedCount}
                                                </span>
                                                <button
                                                    type="button"
                                                    onClick={() => adjustQuantity(group, 1)}
                                                    disabled={selectedCount >= group.availableQty}
                                                    className="size-7 flex items-center justify-center rounded-md bg-white border border-slate-200/60 disabled:opacity-40 text-navy hover:bg-slate-50 transition-colors"
                                                >
                                                    <span className="material-symbols-outlined text-[15px]">add</span>
                                                </button>
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                </div>

                {/* Footer */}
                <div className="px-6 py-3.5 border-t border-slate-100 bg-slate-50/60 flex justify-between items-center shrink-0">
                    <div>
                        <p className="text-[11px] font-medium text-slate-400 uppercase tracking-wider">Itens selecionados</p>
                        <p className="text-base font-bold text-navy tabular-nums">
                            {selectedItemIds.length} <span className="text-xs font-normal text-slate-500">peças</span>
                        </p>
                    </div>
                    <div className="flex gap-2">
                        <button
                            type="button"
                            onClick={onClose}
                            className="h-9 px-4 rounded-lg border border-slate-200 bg-white text-[12.5px] font-medium text-slate-600 hover:bg-slate-50 transition-colors"
                        >
                            Cancelar
                        </button>
                        <button
                            type="button"
                            onClick={handleSave}
                            disabled={isSaving}
                            className="h-9 px-4 rounded-lg bg-navy text-white text-[12.5px] font-semibold hover:bg-slate-800 disabled:opacity-60 transition-colors flex items-center gap-1.5"
                        >
                            {isSaving ? 'Salvando...' : 'Salvar Alterações'}
                            <span className="material-symbols-outlined text-[16px]">check</span>
                        </button>
                    </div>
                </div>
            </div>
        </div>
    );
}
