import React, { useState, useMemo, useEffect } from 'react';
import { Item, ItemStatus } from '../types';
import { useApp } from '../contexts/AppContext';
import { useToast } from '../contexts/ToastContext';
import { parseCalendarDate, formatDateKey, addDaysLocal } from '../utils/dateUtils';

interface StockDetailsModalProps {
    isOpen: boolean;
    onClose: () => void;
    representativeItem: Item | null;
}

const ITEM_STATUSES: ItemStatus[] = [
    'Disponível',
    'Reservado',
    'Alugado',
    'Devolução',
    'No Atelier',
    'Na Lavanderia',
    'Quarentena',
    'Vendido'
];

export default function StockDetailsModal({ isOpen, onClose, representativeItem }: StockDetailsModalProps) {
    const { items: globalItems, deleteItem, addItem, updateItem, contracts, updateContractStatus, profile, openWizard, navigateTo, setSelectedContractId } = useApp();
    const { showToast } = useToast();
    const [editingId, setEditingId] = useState<string | null>(null);
    const [editForm, setEditForm] = useState<Partial<Item>>({});
    const [deleteConfirmId, setDeleteConfirmId] = useState<string | null>(null);
    const [checkInItem, setCheckInItem] = useState<Item | null>(null);
    const [isEditingProduct, setIsEditingProduct] = useState(false);
    const [bulkEditForm, setBulkEditForm] = useState<Partial<Item>>({});
    const [activeProduct, setActiveProduct] = useState<Item | null>(representativeItem);

    useEffect(() => {
        setActiveProduct(representativeItem);
        setEditingId(null);
        setDeleteConfirmId(null);
        setCheckInItem(null);
        setIsEditingProduct(false);
        setIsSelectionMode(false);
        setSelectedIds([]);
    }, [representativeItem, isOpen]);

    const isSeller = profile?.role === 'vendedor';

    const [isSelectionMode, setIsSelectionMode] = useState(false);
    const [selectedIds, setSelectedIds] = useState<string[]>([]);

    const product = activeProduct;

    const currentItems = useMemo(() => {
        if (!product) return [];
        return globalItems.filter(i =>
            i.name === product.name &&
            i.type === product.type &&
            i.size === product.size &&
            (i.color || '') === (product.color || '')
        );
    }, [globalItems, product]);

    const handleCheckIn = async (item: Item, needsLaundry: boolean) => {
        try {
            const newStatus: ItemStatus = needsLaundry ? 'Na Lavanderia' : 'Disponível';
            const newColor = needsLaundry ? 'cyan' : 'primary';

            const activeContract = contracts.find(c =>
                [...(c.items || []), ...(c.saleItems || [])].includes(item.id) &&
                (c.status === 'Ativo' || c.status === 'Agendado')
            );

            if (activeContract) {
                await updateContractStatus(activeContract.id, 'Finalizado');
            }

            await updateItem(item.id, {
                status: newStatus,
                statusColor: newColor,
                loc: needsLaundry ? 'Lavanderia' : 'Estoque'
            });

            showToast('success', needsLaundry ? 'Item encaminhado para a lavanderia.' : 'Item devolvido ao estoque.');
            setCheckInItem(null);
        } catch (error) {
            showToast('error', 'Erro ao registrar devolução da unidade.');
        }
    };

    const [viewMode, setViewMode] = useState<'list' | 'calendar'>('list');
    const [currentDate, setCurrentDate] = useState(new Date());

    const calendarDays = useMemo(() => {
        const year = currentDate.getFullYear();
        const month = currentDate.getMonth();
        const firstDay = new Date(year, month, 1);
        const lastDay = new Date(year, month + 1, 0);

        const days: (Date | null)[] = [];

        for (let i = 0; i < firstDay.getDay(); i++) {
            days.push(null);
        }

        for (let i = 1; i <= lastDay.getDate(); i++) {
            days.push(new Date(year, month, i));
        }

        return days;
    }, [currentDate]);

    const changeMonth = (delta: number) => {
        const newDate = new Date(currentDate);
        newDate.setMonth(newDate.getMonth() + delta);
        setCurrentDate(newDate);
    };

    const handleAddUnit = async () => {
        if (!product) return;
        try {
            const newItem: Item = {
                ...product,
                id: Math.random().toString(36).substring(2, 9) + Date.now().toString(36),
                status: 'Disponível',
                statusColor: 'primary',
                loc: 'Estoque',
                note: '',
                totalQuantity: 1,
                availableQuantity: 1,
                rentedUnits: 0
            };
            await addItem(newItem);
            showToast('success', 'Nova unidade adicionada com sucesso!');
        } catch (error) {
            showToast('error', 'Erro ao adicionar nova unidade.');
        }
    };

    const handleDelete = async (id: string) => {
        try {
            await deleteItem(id);
            setDeleteConfirmId(null);
            showToast('success', 'Item removido do acervo com sucesso.');
            if (currentItems.length === 1 && currentItems[0].id === id) onClose();
        } catch (error) {
            console.error('Erro ao deletar item:', error);
            showToast('error', 'Erro ao remover item. Verifique suas permissões.');
            setDeleteConfirmId(null);
        }
    };

    const virtualUnits = useMemo(() => {
        const units: { item: Item; unitIndex: number; virtualId: string }[] = [];
        currentItems.forEach(item => {
            const qty = item.totalQuantity ?? 1;
            for (let i = 0; i < qty; i++) {
                units.push({
                    item,
                    unitIndex: i + 1,
                    virtualId: `${item.id}::${i}`
                });
            }
        });
        return units;
    }, [currentItems]);

    const handleBulkDelete = async () => {
        try {
            const deletionsByItemId: Record<string, number> = {};
            selectedIds.forEach(vid => {
                const unit = virtualUnits.find(u => u.virtualId === vid);
                if (unit) {
                    deletionsByItemId[unit.item.id] = (deletionsByItemId[unit.item.id] || 0) + 1;
                }
            });

            for (const [itemId, count] of Object.entries(deletionsByItemId)) {
                const item = globalItems.find(i => i.id === itemId);
                if (!item) continue;

                const currentQty = item.totalQuantity ?? 1;

                if (count >= currentQty) {
                    await deleteItem(itemId);
                } else {
                    await updateItem(itemId, {
                        totalQuantity: currentQty - count,
                        availableQuantity: Math.max(0, (item.availableQuantity ?? currentQty) - count)
                    });
                }
            }

            showToast('success', `${selectedIds.length} unidade(s) processada(s) com sucesso.`);
            const remainingUnits = virtualUnits.length - selectedIds.length;
            setSelectedIds([]);
            setIsSelectionMode(false);
            if (remainingUnits <= 0) onClose();
        } catch (error) {
            showToast('error', 'Erro ao processar exclusão em massa.');
        }
    };

    const handleBulkStatusChange = async (newStatus: ItemStatus, color: string, locName: string) => {
        try {
            const uniqueItemIds = Array.from(
                new Set(
                    selectedIds
                        .map(vid => virtualUnits.find(u => u.virtualId === vid)?.item.id)
                        .filter(Boolean) as string[]
                )
            );
            await Promise.all(
                uniqueItemIds.map(id =>
                    updateItem(id, { status: newStatus, statusColor: color, loc: locName })
                )
            );
            showToast('success', `${uniqueItemIds.length} peça(s) movida(s) para ${newStatus}.`);
            setSelectedIds([]);
            setIsSelectionMode(false);
        } catch {
            showToast('error', 'Erro ao atualizar status em lote.');
        }
    };

    const toggleSelect = (id: string) => {
        setSelectedIds(prev =>
            prev.includes(id) ? prev.filter(sid => sid !== id) : [...prev, id]
        );
    };

    const startEdit = (item: Item) => {
        setEditingId(item.id);
        setEditForm({
            code: item.code || '',
            loc: item.loc || '',
            status: item.status,
            note: item.note || ''
        });
    };

    const saveEdit = async () => {
        if (!editingId) return;
        try {
            await updateItem(editingId, editForm);
            setEditingId(null);
            showToast('success', 'Unidade atualizada com sucesso.');
        } catch (error) {
            showToast('error', 'Erro ao atualizar unidade.');
        }
    };

    const startProductEdit = () => {
        if (product) {
            setBulkEditForm({
                name: product.name,
                type: product.type,
                size: product.size,
                color: product.color,
                price: product.price,
                salePrice: product.salePrice,
                img: product.img,
                loc: product.loc
            });
            setIsEditingProduct(true);
        }
    };

    const handleSaveProductEdit = async () => {
        if (!product) return;
        try {
            const updatePromises = currentItems.map(item =>
                updateItem(item.id, bulkEditForm)
            );
            await Promise.all(updatePromises);
            setActiveProduct({ ...product, ...bulkEditForm } as Item);
            setIsEditingProduct(false);
            showToast('success', 'Todas as unidades do produto foram atualizadas.');
        } catch (error) {
            showToast('error', 'Erro ao atualizar unidades em massa.');
        }
    };

    const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (file) {
            const reader = new FileReader();
            reader.onload = (event) => {
                const img = new Image();
                img.onload = () => {
                    const canvas = document.createElement('canvas');
                    const ctx = canvas.getContext('2d');
                    const MAX_SIZE = 800;
                    let width = img.width;
                    let height = img.height;

                    if (width > height) {
                        if (width > MAX_SIZE) {
                            height *= MAX_SIZE / width;
                            width = MAX_SIZE;
                        }
                    } else {
                        if (height > MAX_SIZE) {
                            width *= MAX_SIZE / height;
                            height = MAX_SIZE;
                        }
                    }

                    canvas.width = width;
                    canvas.height = height;
                    ctx?.drawImage(img, 0, 0, width, height);
                    const compressedDataUrl = canvas.toDataURL('image/jpeg', 0.7);
                    setBulkEditForm(prev => ({ ...prev, img: compressedDataUrl }));
                };
                img.src = event.target?.result as string;
            };
            reader.readAsDataURL(file);
        }
    };

    const unitSchedules = useMemo(() => {
        const schedules: Record<string, { contract: any; start: Date; end: Date }[]> = {};

        const itemIds = currentItems.map(i => i.id);
        const relatedContracts = contracts.filter(c => {
            const cIds = [...(c.items || []), ...(c.saleItems || [])];
            return cIds.some(id => itemIds.includes(id)) && c.status !== 'Cancelado' && c.status !== 'Rascunho';
        });

        relatedContracts.forEach(contract => {
            const cIds = [...(contract.items || []), ...(contract.saleItems || [])];
            const instances = cIds.filter(id => itemIds.includes(id));

            instances.forEach((itemId) => {
                const possibleUnits = virtualUnits.filter(u => u.item.id === itemId);

                const cStart = parseCalendarDate(contract.startDate || contract.eventDate);
                let cEnd = parseCalendarDate(contract.endDate || contract.eventDate);
                if (!cStart || !cEnd) return;

                if (contract.contractType === 'Venda' || contract.saleItems?.includes(itemId)) {
                    cEnd = new Date(2100, 0, 1);
                }

                const assignedUnit = possibleUnits.find(unit => {
                    const unitEvents = schedules[unit.virtualId] || [];
                    return !unitEvents.some(event => cStart <= event.end && cEnd >= event.start);
                });

                if (assignedUnit) {
                    if (!schedules[assignedUnit.virtualId]) schedules[assignedUnit.virtualId] = [];
                    schedules[assignedUnit.virtualId].push({
                        contract,
                        start: cStart,
                        end: cEnd
                    });
                }
            });
        });

        return schedules;
    }, [contracts, virtualUnits, currentItems]);

    const getItemDayStatus = (unit: any, date: Date) => {
        const { item, virtualId } = unit;
        const target = parseCalendarDate(date);
        const today = parseCalendarDate(new Date());
        const isToday = Boolean(target && today && target.getTime() === today.getTime());

        const isPhysicalStatus = item.status !== 'Disponível' && item.status !== 'Reservado' && item.status !== 'Alugado';
        if (isToday && isPhysicalStatus && unit.unitIndex === 1) {
            let color = 'gray';
            if (item.status === 'No Atelier') color = 'purple';
            else if (item.status === 'Na Lavanderia') color = 'cyan';
            else if (item.status === 'Devolução' || item.status === 'Quarentena') color = 'orange';

            return {
                status: 'blocked',
                label: item.status,
                color
            };
        }

        const schedule = unitSchedules[virtualId] || [];
        const event = target
            ? schedule.find(e => target >= e.start && target <= e.end)
            : undefined;

        if (event && target) {
            const isSale = event.contract.contractType === 'Venda' || event.contract.saleItems?.includes(item.id);

            if (event.contract.status === 'Finalizado' && !isSale) {
                return { status: 'free', label: 'Livre', color: 'green' };
            }

            if (isSale) {
                if (target >= event.start) {
                    return {
                        status: 'sold',
                        label: 'Vendido',
                        color: 'gray',
                        contractId: event.contract.id
                    };
                }
            } else {
                return {
                    status: 'booked',
                    label: `Alugado para: ${event.contract.clientName || 'Cliente'}`,
                    color: 'red',
                    contractId: event.contract.id,
                    isStart: target.getTime() === event.start.getTime(),
                    isEnd: target.getTime() === event.end.getTime()
                };
            }
        }

        // Check 2-day post-rental sanitation buffer
        const bufferEvent = target
            ? schedule.find(e => {
                  if (e.contract.status === 'Finalizado' || e.contract.contractType === 'Venda') return false;
                  const bufEnd = addDaysLocal(e.end, 2);
                  return target > e.end && target <= bufEnd;
              })
            : undefined;

        if (bufferEvent) {
            return {
                status: 'blocked',
                label: 'Higienização (+2d)',
                color: 'orange',
                contractId: bufferEvent.contract.id
            };
        }

        return { status: 'free', label: 'Livre', color: 'green' };
    };

    const getDailyStats = (date: Date) => {
        const busyUnits: { virtualId: string; label: string; color: string; contractId?: string }[] = [];
        let availableCount = 0;

        virtualUnits.forEach(unit => {
            const dayStatus = getItemDayStatus(unit, date);
            if (dayStatus.status !== 'free') {
                busyUnits.push({
                    virtualId: unit.virtualId,
                    label: dayStatus.label,
                    color: dayStatus.color,
                    contractId: dayStatus.contractId
                });
            } else {
                availableCount++;
            }
        });

        return { busyUnits, availableCount };
    };

    if (!isOpen || !product) return null;

    const todayStats = getDailyStats(new Date());
    const rentedTodayCount = todayStats.busyUnits.filter(u => u.contractId && u.label.includes('Alugado')).length;

    return (
        <div className="fixed inset-0 z-50 flex items-end md:items-center justify-center bg-slate-950/40 backdrop-blur-[2px] p-0 md:p-4 animate-in fade-in duration-200">
            <div className="bg-white w-full h-full md:w-full md:max-w-6xl md:h-[90vh] md:rounded-xl rounded-none shadow-2xl flex flex-col border border-slate-200 overflow-hidden relative">
                {/* Header */}
                <div className="px-6 py-4 border-b border-slate-100 bg-white shrink-0 flex items-center justify-between gap-4">
                    <div className="flex items-center gap-4 min-w-0">
                        <div className="size-14 rounded-xl bg-slate-100 border border-slate-200 overflow-hidden shrink-0">
                            <img src={product.img} alt={product.name} className="w-full h-full object-cover" />
                        </div>
                        <div className="min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                                <span className="px-2 py-0.5 rounded-md bg-slate-100 border border-slate-200/80 text-slate-600 text-[10px] font-semibold uppercase tracking-wider">
                                    {product.type}
                                </span>
                                <span className="text-[11px] text-slate-400 font-medium">Tam. {product.size}</span>
                                {product.color && <span className="text-[11px] text-slate-400">· {product.color}</span>}
                                {product.code && <span className="text-[11px] font-mono text-slate-400">#{product.code}</span>}
                            </div>
                            <h2 className="text-base md:text-lg font-bold text-navy tracking-tight truncate mt-0.5">
                                {product.name}
                            </h2>
                        </div>
                    </div>

                    <div className="flex items-center gap-4 shrink-0">
                        <div className="hidden md:flex items-center gap-4 pr-4 border-r border-slate-100">
                            <div className="text-right">
                                <p className="text-base font-bold text-emerald-600 tabular-nums leading-none">{todayStats.availableCount}</p>
                                <p className="text-[10px] text-slate-400 font-medium mt-0.5">Disponíveis</p>
                            </div>
                            <div className="text-right">
                                <p className="text-base font-bold text-navy tabular-nums leading-none">{rentedTodayCount}</p>
                                <p className="text-[10px] text-slate-400 font-medium mt-0.5">Alugados</p>
                            </div>
                            <div className="text-right">
                                <p className="text-base font-bold text-slate-500 tabular-nums leading-none">{virtualUnits.length}</p>
                                <p className="text-[10px] text-slate-400 font-medium mt-0.5">Total</p>
                            </div>
                        </div>

                        <button
                            type="button"
                            onClick={onClose}
                            className="size-8 rounded-lg hover:bg-slate-100 flex items-center justify-center text-slate-400 hover:text-navy transition-colors"
                        >
                            <span className="material-symbols-outlined text-[18px]">close</span>
                        </button>
                    </div>
                </div>

                {/* Toolbar */}
                <div className="px-6 py-3 border-b border-slate-100 flex flex-col sm:flex-row justify-between items-start sm:items-center bg-white shrink-0 gap-3">
                    <div className="flex items-center gap-3 w-full sm:w-auto">
                        <div className="flex bg-slate-100 p-0.5 rounded-lg border border-slate-200/80 w-full sm:w-auto">
                            <button
                                type="button"
                                onClick={() => setViewMode('list')}
                                className={`flex-1 sm:flex-none h-8 px-3 rounded-md text-[12px] font-medium transition-colors flex items-center justify-center gap-1.5 ${
                                    viewMode === 'list' ? 'bg-white text-navy shadow-sm' : 'text-slate-500 hover:text-navy'
                                }`}
                            >
                                <span className="material-symbols-outlined text-[16px]">list</span>
                                Lista
                            </button>
                            <button
                                type="button"
                                onClick={() => setViewMode('calendar')}
                                className={`flex-1 sm:flex-none h-8 px-3 rounded-md text-[12px] font-medium transition-colors flex items-center justify-center gap-1.5 ${
                                    viewMode === 'calendar' ? 'bg-white text-navy shadow-sm' : 'text-slate-500 hover:text-navy'
                                }`}
                            >
                                <span className="material-symbols-outlined text-[16px]">calendar_month</span>
                                Calendário
                            </button>
                        </div>

                        {viewMode === 'calendar' && (
                            <div className="flex items-center gap-1 bg-slate-50 px-1.5 py-0.5 rounded-lg border border-slate-200">
                                <button
                                    type="button"
                                    onClick={() => changeMonth(-1)}
                                    className="size-7 flex items-center justify-center hover:bg-white rounded text-slate-500 hover:text-navy transition-colors"
                                >
                                    <span className="material-symbols-outlined text-[16px]">chevron_left</span>
                                </button>
                                <span className="text-[12px] font-semibold text-navy px-2 capitalize">
                                    {currentDate.toLocaleDateString('pt-BR', { month: 'short', year: 'numeric' })}
                                </span>
                                <button
                                    type="button"
                                    onClick={() => changeMonth(1)}
                                    className="size-7 flex items-center justify-center hover:bg-white rounded text-slate-500 hover:text-navy transition-colors"
                                >
                                    <span className="material-symbols-outlined text-[16px]">chevron_right</span>
                                </button>
                            </div>
                        )}
                    </div>

                    <div className="flex items-center gap-2 w-full sm:w-auto justify-end flex-wrap">
                        <button
                            type="button"
                            onClick={() => {
                                onClose();
                                openWizard({ itemIds: [product.id] });
                            }}
                            className="h-9 px-3.5 bg-emerald-600 text-white rounded-lg text-[12.5px] font-semibold hover:bg-emerald-700 transition-colors flex items-center gap-1.5 whitespace-nowrap"
                        >
                            <span className="material-symbols-outlined text-[16px]">event_available</span>
                            Reservar
                        </button>
                        {!isSeller && (
                        <>
                            <button
                                type="button"
                                onClick={startProductEdit}
                                className="h-9 px-3 rounded-lg border border-slate-200 bg-white text-slate-600 hover:text-navy hover:bg-slate-50 transition-colors flex items-center gap-1.5 text-[12px] font-medium"
                                title="Editar Informações do Produto"
                            >
                                <span className="material-symbols-outlined text-[16px]">edit_note</span>
                                <span className="hidden md:inline">Editar Produto</span>
                            </button>
                            <button
                                type="button"
                                onClick={() => {
                                    setIsSelectionMode(!isSelectionMode);
                                    setSelectedIds([]);
                                }}
                                className={`h-9 px-3 rounded-lg border transition-colors flex items-center gap-1.5 text-[12px] font-medium ${
                                    isSelectionMode
                                        ? 'bg-red-50 text-red-600 border-red-200'
                                        : 'bg-white text-slate-600 border-slate-200 hover:text-navy hover:bg-slate-50'
                                }`}
                                title={isSelectionMode ? 'Cancelar Seleção' : 'Selecionar Vários'}
                            >
                                <span className="material-symbols-outlined text-[16px]">{isSelectionMode ? 'close' : 'checklist'}</span>
                                <span className="hidden md:inline">{isSelectionMode ? 'Cancelar' : 'Selecionar'}</span>
                            </button>
                            <button
                                type="button"
                                onClick={handleAddUnit}
                                className="h-9 px-3.5 bg-navy text-white rounded-lg text-[12.5px] font-semibold hover:bg-slate-800 transition-colors flex items-center gap-1.5 whitespace-nowrap"
                            >
                                <span className="material-symbols-outlined text-[16px]">add</span>
                                Adicionar Unidade
                            </button>
                        </>
                        )}
                    </div>
                </div>

                {/* Main Content */}
                <div className="flex-1 bg-slate-50/60 flex flex-col overflow-hidden">
                    {viewMode === 'list' && (
                        <div className="flex-1 overflow-auto p-5 md:p-6">
                            {isSelectionMode && selectedIds.length > 0 && (
                                <div className="mb-4 bg-navy rounded-xl px-4 py-3 flex flex-col sm:flex-row items-center justify-between gap-3">
                                    <div className="flex items-center gap-2.5">
                                        <span className="material-symbols-outlined text-white text-[18px]">checklist</span>
                                        <span className="text-white font-semibold text-sm tabular-nums">
                                            {selectedIds.length} unidade(s) selecionada(s)
                                        </span>
                                    </div>
                                    <div className="flex flex-wrap gap-2 w-full sm:w-auto">
                                        <button
                                            type="button"
                                            onClick={() => handleBulkStatusChange('Na Lavanderia', 'cyan', 'Lavanderia')}
                                            className="h-8 px-2.5 bg-white/10 text-white rounded-lg text-[11.5px] font-medium hover:bg-white/20 transition-colors"
                                        >
                                            Lavanderia
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => handleBulkStatusChange('No Atelier', 'purple', 'Atelier')}
                                            className="h-8 px-2.5 bg-white/10 text-white rounded-lg text-[11.5px] font-medium hover:bg-white/20 transition-colors"
                                        >
                                            Atelier
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => handleBulkStatusChange('Disponível', 'primary', 'Estoque')}
                                            className="h-8 px-2.5 bg-emerald-600 text-white rounded-lg text-[11.5px] font-semibold hover:bg-emerald-700 transition-colors"
                                        >
                                            Disponibilizar
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => {
                                                setIsSelectionMode(false);
                                                setSelectedIds([]);
                                            }}
                                            className="flex-1 sm:flex-none h-8 px-3 rounded-lg text-[12px] font-medium text-slate-300 hover:text-white border border-white/15 transition-colors"
                                        >
                                            Cancelar
                                        </button>
                                        <button
                                            type="button"
                                            onClick={handleBulkDelete}
                                            className="flex-1 sm:flex-none h-8 px-3.5 bg-red-600 text-white rounded-lg text-[12px] font-semibold hover:bg-red-700 flex items-center justify-center gap-1.5 transition-colors"
                                        >
                                            <span className="material-symbols-outlined text-[15px]">delete</span>
                                            Excluir Selecionadas
                                        </button>
                                    </div>
                                </div>
                            )}

                            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3.5">
                                {virtualUnits.map((unit, unitIdx) => {
                                    const todayStatus = getItemDayStatus(unit, new Date());
                                    const isSelected = selectedIds.includes(unit.virtualId);
                                    const dotColorMap: Record<string, string> = {
                                        green: 'bg-emerald-500',
                                        red: 'bg-red-500',
                                        purple: 'bg-purple-600',
                                        cyan: 'bg-cyan-500',
                                        orange: 'bg-orange-500',
                                        gray: 'bg-slate-400'
                                    };

                                    return (
                                        <div
                                            key={unit.virtualId}
                                            onClick={() => isSelectionMode && toggleSelect(unit.virtualId)}
                                            className={`group relative bg-white rounded-xl border p-4 transition-all flex flex-col gap-3 ${
                                                isSelectionMode ? 'cursor-pointer' : ''
                                            } ${
                                                isSelected
                                                    ? 'border-navy ring-1 ring-navy'
                                                    : 'border-slate-200/80 hover:border-slate-300'
                                            }`}
                                        >
                                            <div className="flex justify-between items-start gap-2">
                                                <div>
                                                    <div className="flex items-center gap-2">
                                                        <h4 className="text-sm font-bold text-navy">Unidade {unitIdx + 1}</h4>
                                                        {unit.item.code && (
                                                            <span className="text-[10px] font-mono text-slate-400 bg-slate-100 px-1.5 py-0.5 rounded">
                                                                #{unit.item.code}
                                                            </span>
                                                        )}
                                                    </div>
                                                    <p className="text-[11px] text-slate-400 mt-0.5">Local: {unit.item.loc || 'Estoque'}</p>
                                                </div>

                                                <div>
                                                    {isSelectionMode ? (
                                                        <div
                                                            className={`size-5 rounded-md border flex items-center justify-center transition-colors ${
                                                                isSelected
                                                                    ? 'bg-navy border-navy text-white'
                                                                    : 'border-slate-300 bg-white'
                                                            }`}
                                                        >
                                                            {isSelected && <span className="material-symbols-outlined text-[14px]">check</span>}
                                                        </div>
                                                    ) : (
                                                        !isSeller && (
                                                            <div className="opacity-0 group-hover:opacity-100 transition-opacity flex gap-1">
                                                                <button
                                                                    type="button"
                                                                    onClick={(e) => {
                                                                        e.stopPropagation();
                                                                        setCheckInItem(unit.item);
                                                                    }}
                                                                    className="size-7 flex items-center justify-center text-slate-400 hover:text-emerald-600 hover:bg-emerald-50 rounded-md transition-colors"
                                                                    title="Check-in / Devolução"
                                                                >
                                                                    <span className="material-symbols-outlined text-[16px]">assignment_return</span>
                                                                </button>
                                                                <button
                                                                    type="button"
                                                                    onClick={(e) => {
                                                                        e.stopPropagation();
                                                                        startEdit(unit.item);
                                                                    }}
                                                                    className="size-7 flex items-center justify-center text-slate-400 hover:text-navy hover:bg-slate-100 rounded-md transition-colors"
                                                                    title="Editar unidade"
                                                                >
                                                                    <span className="material-symbols-outlined text-[16px]">edit</span>
                                                                </button>
                                                                <button
                                                                    type="button"
                                                                    onClick={(e) => {
                                                                        e.stopPropagation();
                                                                        setDeleteConfirmId(unit.item.id);
                                                                    }}
                                                                    className="size-7 flex items-center justify-center text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-md transition-colors"
                                                                    title="Excluir unidade"
                                                                >
                                                                    <span className="material-symbols-outlined text-[16px]">delete</span>
                                                                </button>
                                                            </div>
                                                        )
                                                    )}
                                                </div>
                                            </div>

                                            <div
                                                className={`mt-auto flex items-center gap-2.5 px-3 py-2 rounded-lg border text-xs ${
                                                    todayStatus.status === 'free'
                                                        ? 'bg-emerald-50/70 border-emerald-200/70 text-emerald-700'
                                                        : todayStatus.status === 'sold'
                                                        ? 'bg-slate-100 border-slate-200 text-slate-500'
                                                        : 'bg-slate-50 border-slate-200 text-slate-700'
                                                }`}
                                            >
                                                <span className={`size-2 rounded-full shrink-0 ${dotColorMap[todayStatus.color] || 'bg-slate-400'}`} />
                                                <div className="min-w-0">
                                                    <p className="font-semibold truncate text-[12px]">
                                                        {todayStatus.status === 'free' && (unit.item.totalQuantity ?? 1) === 1
                                                            ? unit.item.status
                                                            : todayStatus.label}
                                                    </p>
                                                    {todayStatus.contractId && (
                                                        <p className="text-[10px] opacity-75">
                                                            {todayStatus.status === 'sold'
                                                                ? 'Baixado por venda'
                                                                : 'Consulte o calendário'}
                                                        </p>
                                                    )}
                                                </div>
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>

                            {virtualUnits.length === 0 && (
                                <div className="h-full min-h-[240px] flex flex-col items-center justify-center text-slate-400 gap-2">
                                    <span className="material-symbols-outlined text-4xl text-slate-300">inventory_2</span>
                                    <p className="font-medium text-sm">Nenhuma unidade cadastrada</p>
                                </div>
                            )}
                        </div>
                    )}

                    {/* Calendar View */}
                    {viewMode === 'calendar' && (
                        <div className="flex-1 overflow-auto bg-white p-4 lg:p-6">
                            {/* Mobile Agenda View */}
                            <div className="block lg:hidden space-y-3">
                                {calendarDays.filter(d => d).map((date, i) => {
                                    if (!date) return null;
                                    const { busyUnits } = getDailyStats(date);
                                    if (busyUnits.length === 0) return null;

                                    const isToday = date.toDateString() === new Date().toDateString();

                                    return (
                                        <div
                                            key={i}
                                            className={`rounded-xl border p-4 ${
                                                isToday ? 'border-navy/30 bg-slate-50' : 'border-slate-200 bg-white'
                                            }`}
                                        >
                                            <div className="flex items-center gap-3 mb-3">
                                                <div className={`text-center leading-none ${isToday ? 'text-navy' : 'text-slate-400'}`}>
                                                    <span className="block text-lg font-bold tabular-nums">{date.getDate()}</span>
                                                    <span className="block text-[10px] uppercase font-semibold">
                                                        {date.toLocaleString('pt-BR', { month: 'short' }).replace('.', '')}
                                                    </span>
                                                </div>
                                                <div className="h-7 w-px bg-slate-200"></div>
                                                <p className="text-xs font-semibold text-slate-600 capitalize">
                                                    {date.toLocaleDateString('pt-BR', { weekday: 'long' })}
                                                </p>
                                            </div>

                                            <div className="space-y-2">
                                                {busyUnits.map((status, idx) => {
                                                    const unit = virtualUnits.find(u => u.virtualId === status.virtualId);
                                                    const unitIndex = unit?.unitIndex || '?';

                                                    const colorMap: Record<string, string> = {
                                                        purple: 'bg-purple-50 text-purple-700 border-purple-200',
                                                        cyan: 'bg-cyan-50 text-cyan-700 border-cyan-200',
                                                        orange: 'bg-orange-50 text-orange-700 border-orange-200',
                                                        gray: 'bg-slate-100 text-slate-600 border-slate-200',
                                                        red: 'bg-red-50 text-red-700 border-red-200',
                                                        green: 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                                    };

                                                    let bgClass = colorMap[status.color] || 'bg-slate-100 text-slate-700 border-slate-200';
                                                    if (status.contractId) {
                                                        if (status.label.includes('Retirada')) {
                                                            bgClass = 'bg-emerald-50 text-emerald-700 border-emerald-200';
                                                        } else if (status.label.includes('Devolução')) {
                                                            bgClass = 'bg-orange-50 text-orange-700 border-orange-200';
                                                        } else if (status.label.includes('Alugado')) {
                                                            bgClass = 'bg-blue-50 text-blue-700 border-blue-200';
                                                        }
                                                    }

                                                    return (
                                                        <div key={idx} className={`p-2.5 rounded-lg border ${bgClass}`}>
                                                            <span className="block text-[10px] font-semibold uppercase opacity-75">
                                                                Unidade {unitIndex}
                                                            </span>
                                                            <span className="text-xs font-semibold">{status.label}</span>
                                                        </div>
                                                    );
                                                })}
                                            </div>
                                        </div>
                                    );
                                })}
                                {calendarDays.every(d => !d || getDailyStats(d).busyUnits.length === 0) && (
                                    <div className="py-12 flex flex-col items-center justify-center text-slate-400 text-center">
                                        <span className="material-symbols-outlined text-4xl text-slate-300 mb-2">event_busy</span>
                                        <p className="text-xs font-semibold uppercase tracking-wider">Nenhum evento neste mês</p>
                                    </div>
                                )}
                            </div>

                            {/* Desktop Grid View */}
                            <div className="hidden lg:block overflow-x-auto pb-2 h-full">
                                <div className="grid grid-cols-7 gap-0 auto-rows-auto border-t border-l border-slate-200 rounded-xl overflow-hidden lg:min-w-[800px]">
                                    {['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'].map((day, idx) => (
                                        <div
                                            key={idx}
                                            className="text-center font-semibold text-slate-400 text-[11px] uppercase py-2 border-b border-r border-slate-200 bg-slate-50 sticky top-0 z-20"
                                        >
                                            {day}
                                        </div>
                                    ))}
                                    {calendarDays.map((date, i) => {
                                        if (!date) {
                                            return <div key={i} className="bg-slate-50/40 border-r border-b border-slate-200 min-h-[110px]" />;
                                        }

                                        const isToday = date.toDateString() === new Date().toDateString();

                                        return (
                                            <div
                                                key={i}
                                                className={`border-r border-b border-slate-200 relative flex flex-col transition-colors hover:bg-slate-50/60 min-h-[110px] ${
                                                    isToday ? 'bg-amber-50/30' : 'bg-white'
                                                }`}
                                            >
                                                <div className="flex justify-between items-center p-1.5">
                                                    <span
                                                        className={`text-[11px] font-semibold tabular-nums ${
                                                            isToday
                                                                ? 'size-5 rounded-full bg-navy text-white flex items-center justify-center'
                                                                : 'text-slate-500'
                                                        }`}
                                                    >
                                                        {date.getDate()}
                                                    </span>
                                                    {date.getDate() === 1 && (
                                                        <span className="uppercase text-[10px] font-semibold text-slate-400">
                                                            {date.toLocaleString('pt-BR', { month: 'short' }).replace('.', '')}
                                                        </span>
                                                    )}
                                                </div>

                                                <div className="flex flex-col gap-1 w-full relative px-1 pb-1">
                                                    {virtualUnits.map((unit) => {
                                                        const dayStatus: any = getItemDayStatus(unit, date);

                                                        let content = null;
                                                        let bgClass = '';

                                                        if (dayStatus.status === 'blocked') {
                                                            const colorMap: Record<string, string> = {
                                                                purple: 'bg-purple-50 text-purple-700 border-purple-200',
                                                                cyan: 'bg-cyan-50 text-cyan-700 border-cyan-200',
                                                                orange: 'bg-orange-50 text-orange-700 border-orange-200',
                                                                gray: 'bg-slate-100 text-slate-600 border-slate-200'
                                                            };
                                                            bgClass = `${colorMap[dayStatus.color] || 'bg-slate-100 text-slate-700 border-slate-200'} border rounded-md`;
                                                            content = (
                                                                <span className="text-[10px] font-medium truncate px-1.5">
                                                                    {dayStatus.label}
                                                                </span>
                                                            );
                                                        } else if (dayStatus.status === 'booked' && dayStatus.contractId) {
                                                            if (dayStatus.isStart && dayStatus.isEnd) {
                                                                bgClass = 'bg-blue-50 text-blue-700 border border-blue-200 rounded-md';
                                                                content = (
                                                                    <div className="flex items-center gap-1 px-1.5 w-full">
                                                                        <span className="material-symbols-outlined text-[11px]">event</span>
                                                                        <span className="text-[10px] font-medium truncate">
                                                                            Unid. {unit.unitIndex} · Evento
                                                                        </span>
                                                                    </div>
                                                                );
                                                            } else if (dayStatus.isStart) {
                                                                bgClass = 'bg-emerald-50 text-emerald-700 border border-emerald-200 rounded-md';
                                                                content = (
                                                                    <div className="flex items-center gap-1 px-1.5 w-full">
                                                                        <span className="material-symbols-outlined text-[11px]">output</span>
                                                                        <span className="text-[10px] font-medium truncate">
                                                                            Unid. {unit.unitIndex} · Retirada
                                                                        </span>
                                                                    </div>
                                                                );
                                                            } else if (dayStatus.isEnd) {
                                                                bgClass = 'bg-orange-50 text-orange-700 border border-orange-200 rounded-md';
                                                                content = (
                                                                    <div className="flex items-center gap-1 px-1.5 w-full">
                                                                        <span className="material-symbols-outlined text-[11px]">input</span>
                                                                        <span className="text-[10px] font-medium truncate">
                                                                            Unid. {unit.unitIndex} · Devolução
                                                                        </span>
                                                                    </div>
                                                                );
                                                            } else {
                                                                return <div key={unit.virtualId} className="h-5" />;
                                                            }
                                                        } else if (dayStatus.status === 'sold' && dayStatus.contractId) {
                                                            bgClass = 'bg-slate-100 text-slate-500 border border-slate-200 rounded-md';
                                                            content = (
                                                                <span className="text-[10px] font-medium truncate px-1.5 line-through">
                                                                    Vendido
                                                                </span>
                                                            );
                                                        } else {
                                                            return <div key={unit.virtualId} className="h-5" />;
                                                        }

                                                        return (
                                                            <button
                                                                type="button"
                                                                key={unit.virtualId}
                                                                onClick={(e) => {
                                                                    e.stopPropagation();
                                                                    if (dayStatus.contractId) {
                                                                        setSelectedContractId(dayStatus.contractId);
                                                                        onClose();
                                                                        navigateTo('contracts');
                                                                    }
                                                                }}
                                                                className={`w-full h-5 flex items-center whitespace-nowrap leading-none text-left ${bgClass} ${
                                                                    dayStatus.contractId ? 'cursor-pointer hover:opacity-80' : ''
                                                                }`}
                                                                title={`#${unit.virtualId}: ${dayStatus.label}${dayStatus.contractId ? ' (Clique para abrir contrato)' : ''}`}
                                                            >
                                                                {content}
                                                            </button>
                                                        );
                                                    })}
                                                </div>
                                            </div>
                                        );
                                    })}
                                </div>
                            </div>
                        </div>
                    )}

                    {/* Bulk Edit Product Overlay */}
                    {isEditingProduct && (
                        <div className="absolute inset-0 z-50 bg-white flex flex-col animate-in fade-in duration-200">
                            <div className="px-6 py-4 border-b border-slate-100 flex justify-between items-center bg-white shrink-0">
                                <div>
                                    <h3 className="text-base font-bold text-navy tracking-tight">Editar Produto</h3>
                                    <p className="text-[12px] text-slate-400">Alterações aplicadas a todas as unidades deste item</p>
                                </div>
                                <button
                                    type="button"
                                    onClick={() => setIsEditingProduct(false)}
                                    className="size-8 flex items-center justify-center rounded-lg hover:bg-slate-100 text-slate-400 hover:text-navy transition-colors"
                                >
                                    <span className="material-symbols-outlined text-[18px]">close</span>
                                </button>
                            </div>

                            <div className="flex-1 overflow-auto p-6">
                                <div className="max-w-3xl mx-auto flex flex-col md:flex-row gap-6">
                                    <div className="w-full md:w-1/3">
                                        <div className="aspect-[3/4] rounded-xl bg-slate-50 border border-dashed border-slate-300 flex flex-col items-center justify-center relative overflow-hidden group hover:border-slate-400 transition-colors cursor-pointer">
                                            {bulkEditForm.img ? (
                                                <>
                                                    <img src={bulkEditForm.img} className="w-full h-full object-cover" alt="Preview" />
                                                    <div className="absolute inset-0 bg-slate-950/40 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity">
                                                        <span className="text-white text-xs font-semibold">Alterar foto</span>
                                                    </div>
                                                </>
                                            ) : (
                                                <span className="material-symbols-outlined text-3xl text-slate-300">add_a_photo</span>
                                            )}
                                            <input type="file" accept="image/*" className="absolute inset-0 opacity-0 cursor-pointer" onChange={handleFileChange} />
                                        </div>
                                    </div>

                                    <div className="flex-1 grid grid-cols-1 md:grid-cols-2 gap-4 content-start">
                                        <div className="md:col-span-2">
                                            <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">
                                                Nome do Produto
                                            </label>
                                            <input
                                                value={bulkEditForm.name || ''}
                                                onChange={e => setBulkEditForm(prev => ({ ...prev, name: e.target.value }))}
                                                className="w-full h-9 px-3 rounded-lg border border-slate-200 bg-slate-50/70 focus:bg-white focus:border-slate-400 outline-none text-[13px] font-medium text-navy"
                                            />
                                        </div>

                                        <div>
                                            <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">
                                                Categoria
                                            </label>
                                            <input
                                                value={bulkEditForm.type || ''}
                                                onChange={e => setBulkEditForm(prev => ({ ...prev, type: e.target.value }))}
                                                className="w-full h-9 px-3 rounded-lg border border-slate-200 bg-slate-50/70 focus:bg-white focus:border-slate-400 outline-none text-[13px] text-navy"
                                            />
                                        </div>

                                        <div>
                                            <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">
                                                Tamanho
                                            </label>
                                            <input
                                                value={bulkEditForm.size || ''}
                                                onChange={e => setBulkEditForm(prev => ({ ...prev, size: e.target.value }))}
                                                className="w-full h-9 px-3 rounded-lg border border-slate-200 bg-slate-50/70 focus:bg-white focus:border-slate-400 outline-none text-[13px] text-navy"
                                            />
                                        </div>

                                        <div>
                                            <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">
                                                Cor
                                            </label>
                                            <input
                                                value={bulkEditForm.color || ''}
                                                onChange={e => setBulkEditForm(prev => ({ ...prev, color: e.target.value }))}
                                                className="w-full h-9 px-3 rounded-lg border border-slate-200 bg-slate-50/70 focus:bg-white focus:border-slate-400 outline-none text-[13px] text-navy"
                                            />
                                        </div>

                                        <div>
                                            <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">
                                                Localização de Estoque
                                            </label>
                                            <input
                                                value={bulkEditForm.loc || ''}
                                                onChange={e => setBulkEditForm(prev => ({ ...prev, loc: e.target.value }))}
                                                className="w-full h-9 px-3 rounded-lg border border-slate-200 bg-slate-50/70 focus:bg-white focus:border-slate-400 outline-none text-[13px] text-navy"
                                                placeholder="Ex: Prateleira A-12"
                                            />
                                        </div>

                                        <div>
                                            <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">
                                                Valor de Locação (R$)
                                            </label>
                                            <input
                                                type="number"
                                                value={bulkEditForm.price || 0}
                                                onChange={e => setBulkEditForm(prev => ({ ...prev, price: parseFloat(e.target.value) || 0 }))}
                                                className="w-full h-9 px-3 rounded-lg border border-slate-200 bg-slate-50/70 focus:bg-white focus:border-slate-400 outline-none text-[13px] font-semibold text-navy tabular-nums"
                                            />
                                        </div>

                                        <div>
                                            <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">
                                                Valor de Venda (R$)
                                            </label>
                                            <input
                                                type="number"
                                                value={bulkEditForm.salePrice || 0}
                                                onChange={e => setBulkEditForm(prev => ({ ...prev, salePrice: parseFloat(e.target.value) || 0 }))}
                                                className="w-full h-9 px-3 rounded-lg border border-slate-200 bg-slate-50/70 focus:bg-white focus:border-slate-400 outline-none text-[13px] font-semibold text-navy tabular-nums"
                                            />
                                        </div>
                                    </div>
                                </div>
                            </div>

                            <div className="px-6 py-3.5 border-t border-slate-100 bg-slate-50/60 flex justify-end gap-2 shrink-0">
                                <button
                                    type="button"
                                    onClick={() => setIsEditingProduct(false)}
                                    className="h-9 px-4 rounded-lg border border-slate-200 bg-white text-[12.5px] font-medium text-slate-600 hover:bg-slate-50 transition-colors"
                                >
                                    Cancelar
                                </button>
                                <button
                                    type="button"
                                    onClick={handleSaveProductEdit}
                                    className="h-9 px-4 bg-navy text-white rounded-lg text-[12.5px] font-semibold hover:bg-slate-800 transition-colors flex items-center gap-1.5"
                                >
                                    <span className="material-symbols-outlined text-[16px]">save</span>
                                    Atualizar Todas as Unidades
                                </button>
                            </div>
                        </div>
                    )}
                </div>

                {/* Footer Legend */}
                <div className="px-6 py-3 border-t border-slate-100 bg-white text-[11px] flex flex-wrap gap-x-5 gap-y-1.5 text-slate-500 justify-center shrink-0">
                    <div className="flex items-center gap-1.5">
                        <span className="size-2.5 rounded-full bg-emerald-500"></span>
                        <span>Disponíveis ({todayStats.availableCount})</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                        <span className="size-2.5 rounded-full bg-purple-600"></span>
                        <span>No Atelier</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                        <span className="size-2.5 rounded-full bg-cyan-500"></span>
                        <span>Lavanderia</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                        <span className="size-2.5 rounded-full bg-orange-500"></span>
                        <span>Devolução</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                        <span className="size-2.5 rounded-full bg-slate-400"></span>
                        <span>Vendido</span>
                    </div>
                </div>

                {/* Edit Unit Modal */}
                {editingId && (
                    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/40 backdrop-blur-[2px] p-4">
                        <div className="bg-white rounded-xl border border-slate-200 p-6 max-w-md w-full shadow-2xl animate-in zoom-in-95 duration-200">
                            <div className="flex justify-between items-center mb-4">
                                <h3 className="text-base font-bold text-navy">Editar Unidade</h3>
                                <button
                                    type="button"
                                    onClick={() => setEditingId(null)}
                                    className="size-8 rounded-lg hover:bg-slate-100 flex items-center justify-center text-slate-400 hover:text-navy"
                                >
                                    <span className="material-symbols-outlined text-[18px]">close</span>
                                </button>
                            </div>
                            <div className="space-y-3 mb-5">
                                <div>
                                    <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">
                                        Status
                                    </label>
                                    <select
                                        value={editForm.status || 'Disponível'}
                                        onChange={e => setEditForm(prev => ({ ...prev, status: e.target.value as ItemStatus }))}
                                        className="w-full h-9 px-3 rounded-lg border border-slate-200 bg-slate-50/70 focus:bg-white focus:border-slate-400 outline-none text-[13px] font-medium text-navy"
                                    >
                                        {ITEM_STATUSES.map(st => (
                                            <option key={st} value={st}>{st}</option>
                                        ))}
                                    </select>
                                </div>
                                <div>
                                    <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">
                                        Código da Peça
                                    </label>
                                    <input
                                        value={editForm.code || ''}
                                        onChange={e => setEditForm(prev => ({ ...prev, code: e.target.value }))}
                                        className="w-full h-9 px-3 rounded-lg border border-slate-200 bg-slate-50/70 focus:bg-white focus:border-slate-400 outline-none text-[13px] text-navy"
                                        placeholder="Ex: TRJ-01"
                                    />
                                </div>
                                <div>
                                    <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">
                                        Localização
                                    </label>
                                    <input
                                        value={editForm.loc || ''}
                                        onChange={e => setEditForm(prev => ({ ...prev, loc: e.target.value }))}
                                        className="w-full h-9 px-3 rounded-lg border border-slate-200 bg-slate-50/70 focus:bg-white focus:border-slate-400 outline-none text-[13px] text-navy"
                                        placeholder="Ex: Estoque, Arara B..."
                                    />
                                </div>
                                <div>
                                    <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">
                                        Observações
                                    </label>
                                    <textarea
                                        value={editForm.note || ''}
                                        onChange={e => setEditForm(prev => ({ ...prev, note: e.target.value }))}
                                        rows={2}
                                        className="w-full p-2.5 rounded-lg border border-slate-200 bg-slate-50/70 focus:bg-white focus:border-slate-400 outline-none text-[13px] text-navy resize-none"
                                    />
                                </div>
                            </div>
                            <div className="flex justify-end gap-2">
                                <button
                                    type="button"
                                    onClick={() => setEditingId(null)}
                                    className="h-9 px-4 rounded-lg border border-slate-200 bg-white text-slate-600 text-[12.5px] font-medium hover:bg-slate-50"
                                >
                                    Cancelar
                                </button>
                                <button
                                    type="button"
                                    onClick={saveEdit}
                                    className="h-9 px-4 rounded-lg bg-navy text-white text-[12.5px] font-semibold hover:bg-slate-800"
                                >
                                    Salvar Alterações
                                </button>
                            </div>
                        </div>
                    </div>
                )}

                {/* Check-In / Devolução Modal */}
                {checkInItem && (
                    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/40 backdrop-blur-[2px] p-4">
                        <div className="bg-white rounded-xl border border-slate-200 p-6 max-w-sm w-full shadow-2xl animate-in zoom-in-95 duration-200">
                            <div className="size-10 rounded-xl bg-slate-100 border border-slate-200 text-navy flex items-center justify-center mb-4">
                                <span className="material-symbols-outlined text-[20px]">assignment_return</span>
                            </div>
                            <h3 className="text-base font-bold text-navy mb-1">Registrar Devolução</h3>
                            <p className="text-[13px] text-slate-500 mb-5 leading-relaxed">
                                A peça retornou sem necessidade de lavagem ou deve seguir para a lavanderia?
                            </p>
                            <div className="flex flex-col gap-2">
                                <button
                                    type="button"
                                    onClick={() => handleCheckIn(checkInItem, true)}
                                    className="w-full h-9 rounded-lg bg-navy text-white text-[12.5px] font-semibold hover:bg-slate-800 transition-colors"
                                >
                                    Enviar para Lavanderia
                                </button>
                                <button
                                    type="button"
                                    onClick={() => handleCheckIn(checkInItem, false)}
                                    className="w-full h-9 rounded-lg border border-emerald-200 bg-emerald-50 text-emerald-700 text-[12.5px] font-semibold hover:bg-emerald-100 transition-colors"
                                >
                                    Disponibilizar no Estoque
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setCheckInItem(null)}
                                    className="w-full h-9 rounded-lg border border-slate-200 bg-white text-slate-600 text-[12.5px] font-medium hover:bg-slate-50 transition-colors"
                                >
                                    Cancelar
                                </button>
                            </div>
                        </div>
                    </div>
                )}

                {/* Delete Unit Confirmation */}
                {deleteConfirmId && (
                    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/40 backdrop-blur-[2px] p-4">
                        <div className="bg-white rounded-xl border border-slate-200 p-6 max-w-sm w-full shadow-2xl animate-in zoom-in-95 duration-200">
                            <div className="size-10 rounded-xl bg-red-50 border border-red-100 text-red-600 flex items-center justify-center mb-4">
                                <span className="material-symbols-outlined text-[20px]">delete_forever</span>
                            </div>
                            <h3 className="text-base font-bold text-navy mb-1">Excluir Unidade?</h3>
                            <p className="text-[13px] text-slate-500 mb-5 leading-relaxed">
                                Esta ação não pode ser desfeita. A unidade será removida permanentemente do acervo.
                            </p>
                            <div className="flex justify-end gap-2">
                                <button
                                    type="button"
                                    onClick={() => setDeleteConfirmId(null)}
                                    className="h-9 px-4 rounded-lg border border-slate-200 bg-white text-slate-600 text-[12.5px] font-medium hover:bg-slate-50 transition-colors"
                                >
                                    Cancelar
                                </button>
                                <button
                                    type="button"
                                    onClick={() => handleDelete(deleteConfirmId)}
                                    className="h-9 px-4 rounded-lg bg-red-600 text-white text-[12.5px] font-semibold hover:bg-red-700 transition-colors"
                                >
                                    Sim, Excluir
                                </button>
                            </div>
                        </div>
                    </div>
                )}
            </div>
        </div>
    );
}
