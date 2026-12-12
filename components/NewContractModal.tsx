import React, { useState, useMemo, useRef, useEffect } from 'react';
import { useApp } from '../contexts/AppContext';
import { usePackages, Package } from '../contexts/PackageContext';
import { Contract, Client, Item, EventType } from '../types';
import { viaCepAPI } from '../services/api';
import { CONTRACT_CLAUSES } from '../constants/clauses';
import { maskCPF, maskPhone, maskCEP } from '../utils/maskUtils';
import { useToast } from '../contexts/ToastContext';
import { parseCalendarDate, addDaysLocal, getTodayLocalKey, formatDateKey } from '../utils/dateUtils';

interface NewContractModalProps {
    isOpen: boolean;
    onClose: () => void;
}

const STEPS = [
    { num: 1, title: 'Data e Cliente', icon: 'calendar_month' },
    { num: 2, title: 'Seleção de Itens', icon: 'checkroom' },
    { num: 3, title: 'Revisão e Pagamento', icon: 'payments' }
];

const LEGACY_FIELDS = [
    { k: 'height', l: 'Altura' },
    { k: 'weight', l: 'Peso' },
    { k: 'shoeSize', l: 'Sapato' },
    { k: 'shirtSize', l: 'Camisa' },
    { k: 'pantsSize', l: 'Calça' },
    { k: 'jacketSize', l: 'Paletó' },
    { k: 'chest', l: 'Tórax' },
    { k: 'waist', l: 'Cintura' },
    { k: 'hips', l: 'Quadril' },
    { k: 'shoulder', l: 'Ombro' },
    { k: 'sleeve', l: 'Manga' },
    { k: 'inseam', l: 'Gancho' },
    { k: 'neck', l: 'Colarinho' }
];

const DEBUTANTE_FIELDS = [
    { k: 'busto', l: 'Busto' },
    { k: 'abBusto', l: 'AB. Busto' },
    { k: 'cintura', l: 'Cintura' },
    { k: 'quadril', l: 'Quadril' },
    { k: 'altQuadril', l: 'Alt. Quadril' },
    { k: 'ombro', l: 'Ombro' },
    { k: 'manga', l: 'Manga' },
    { k: 'cava', l: 'Cava' },
    { k: 'frente', l: 'Frente' },
    { k: 'costa', l: 'Costa' },
    { k: 'comprBlusa', l: 'Compr. Blusa' },
    { k: 'comprSaia', l: 'Compr. Saia' },
    { k: 'comprShort', l: 'Compr. Short' },
    { k: 'comprManga', l: 'Compr. Manga' },
    { k: 'colarinho', l: 'Colarinho' },
    { k: 'largBraco', l: 'Larg. Braço' },
    { k: 'punho', l: 'Punho' }
];

const COMMON_FIELDS = [
    { k: 'busto', l: 'Busto' },
    { k: 'abBusto', l: 'Abaix. Busto' },
    { k: 'cintura', l: 'Cintura' },
    { k: 'terno', l: 'Terno' },
    { k: 'cm', l: 'CM' },
    { k: 'calca', l: 'Calça' },
    { k: 'cc', l: 'CC' },
    { k: 'height', l: 'Altura' },
    { k: 'weight', l: 'Peso' },
    { k: 'shoeSize', l: 'Sapato' }
];

const UFS = [
    'AC', 'AL', 'AP', 'AM', 'BA', 'CE', 'DF', 'ES', 'GO',
    'MA', 'MT', 'MS', 'MG', 'PA', 'PB', 'PR', 'PE', 'PI',
    'RJ', 'RN', 'RS', 'RO', 'RR', 'SC', 'SP', 'SE', 'TO'
];

export default function NewContractModal({ isOpen, onClose }: NewContractModalProps) {
    const {
        clients,
        items,
        contracts,
        appointments,
        addContract,
        addClient,
        updateClient,
        updateAppointment,
        isItemAvailable,
        navigateTo,
        setSelectedContractId,
        wizardInitialData
    } = useApp();
    const { packages } = usePackages();
    const { showToast } = useToast();
    const [step, setStep] = useState(1);
    const [showReminder, setShowReminder] = useState(false);
    const [pendingContract, setPendingContract] = useState<Contract | null>(null);
    const [contractType, setContractType] = useState<'Aluguel' | 'Venda'>('Aluguel');

    const [clientSearch, setClientSearch] = useState('');
    const [isCreatingNewClient, setIsCreatingNewClient] = useState(false);
    const [showSuggestions, setShowSuggestions] = useState(false);

    const [clientId, setClientId] = useState('');
    const [startDate, setStartDate] = useState('');
    const [startTime, setStartTime] = useState('09:00');
    const [endDate, setEndDate] = useState('');
    const [endTime, setEndTime] = useState('18:00');
    const [eventDate, setEventDate] = useState('');
    const [eventType, setEventType] = useState<EventType>('');
    const [selectedItemIds, setSelectedItemIds] = useState<string[]>([]);
    const [saleItemIds, setSaleItemIds] = useState<string[]>([]);
    const [discount, setDiscount] = useState('0');
    const [notes, setNotes] = useState('');
    const [paidAmount, setPaidAmount] = useState<number>(0);
    const [paymentMethod, setPaymentMethod] = useState<string>('Pix');

    const [viewMode, setViewMode] = useState<'items' | 'packages' | 'slot_selection'>('items');
    const [activeSlotIndex, setActiveSlotIndex] = useState<number | null>(null);
    const [selectedPackage, setSelectedPackage] = useState<Package | null>(null);
    const [packageSlots, setPackageSlots] = useState<Record<number, string>>({});

    const [fittingDate, setFittingDate] = useState('');
    const [fittingTime, setFittingTime] = useState('09:00');
    const [contractMeasurements, setContractMeasurements] = useState<any>(null);

    const [eventLocation, setEventLocation] = useState('');
    const [contact, setContact] = useState('');
    const [guestRole, setGuestRole] = useState<'Anfitrião' | 'Convidado'>('Anfitrião');
    const [isFirstRental, setIsFirstRental] = useState(false);

    const [isEditingMissingClient, setIsEditingMissingClient] = useState(false);
    const [missingClientPatch, setMissingClientPatch] = useState<Partial<Client>>({});
    const [isSavingMissingClient, setIsSavingMissingClient] = useState(false);

    const searchRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        if (isOpen && wizardInitialData) {
            const hasItems = Boolean(wizardInitialData.itemIds && wizardInitialData.itemIds.length > 0);
            const todayStr = getTodayLocalKey();
            const parsedToday = parseCalendarDate(todayStr) || new Date();

            const resolvedStart = wizardInitialData.startDate || (hasItems ? todayStr : '');
            const parsedStart = parseCalendarDate(resolvedStart) || parsedToday;
            const resolvedEnd =
                wizardInitialData.endDate ||
                (hasItems ? formatDateKey(addDaysLocal(parsedStart, 2)) : '');
            const resolvedEvent =
                wizardInitialData.eventDate ||
                (wizardInitialData.startDate
                    ? formatDateKey(addDaysLocal(parsedStart, 1))
                    : hasItems
                    ? formatDateKey(addDaysLocal(parsedStart, 1))
                    : '');

            setContractType(wizardInitialData.contractType || 'Aluguel');
            setStartDate(resolvedStart);
            setEndDate(resolvedEnd);
            setEventDate(resolvedEvent);
            setEventType(wizardInitialData.eventType || '');
            setNotes(wizardInitialData.notes || '');
            setIsEditingMissingClient(false);

            if (wizardInitialData.clientId) {
                const matchedClient = clients.find(c => c.id === wizardInitialData.clientId);
                if (matchedClient) {
                    setClientId(matchedClient.id);
                    setSelectedClient(matchedClient);
                    setClientSearch(matchedClient.name);
                    setShowSuggestions(false);
                    setIsCreatingNewClient(false);
                    setNewClient(prev => ({ ...prev, profileType: matchedClient.profileType }));
                    if (matchedClient.measurements) {
                        setContractMeasurements(matchedClient.measurements);
                    }
                    if (!wizardInitialData.eventType && matchedClient.profileType === 'Debutante') {
                        setEventType('Debutante');
                    }
                }
            } else if (wizardInitialData.clientName) {
                setClientId('');
                setSelectedClient(null);
                setClientSearch(wizardInitialData.clientName);
                setIsCreatingNewClient(false);
            } else {
                setClientId('');
                setSelectedClient(null);
                setClientSearch('');
                setIsCreatingNewClient(false);
            }

            if (wizardInitialData.itemIds) {
                setSelectedItemIds(wizardInitialData.itemIds);
                setViewMode('items');
                setSearchTerm('');
                setCatFilter('Todos');
            } else {
                setSelectedItemIds([]);
            }
            setStep(1);
        } else if (isOpen && !wizardInitialData) {
            setContractType('Aluguel');
            setStartDate('');
            setEndDate('');
            setEventDate('');
            setEventType('');
            setNotes('');
            setClientId('');
            setSelectedClient(null);
            setClientSearch('');
            setIsCreatingNewClient(false);
            setIsEditingMissingClient(false);
            setSelectedItemIds([]);
            setSaleItemIds([]);
            setPaidAmount(0);
            setDiscount('0');
            setSearchTerm('');
            setCatFilter('Todos');
            setStep(1);
        }
    }, [isOpen, wizardInitialData]);

    useEffect(() => {
        function handleClickOutside(event: MouseEvent) {
            if (searchRef.current && !searchRef.current.contains(event.target as Node)) {
                setShowSuggestions(false);
            }
        }
        document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, []);

    const [searchTerm, setSearchTerm] = useState('');
    const [selectedClient, setSelectedClient] = useState<Client | null>(null);
    const [newClient, setNewClient] = useState<Partial<Client>>({
        name: '',
        phone: '',
        cpf: '',
        rg: '',
        email: '',
        birthDate: '',
        address: '',
        neighborhood: '',
        city: '',
        state: '',
        zip: '',
        profileType: 'Comum',
        measurements: {}
    });

    const handleCEPChange = async (cep: string) => {
        const formatted = maskCEP(cep);
        setNewClient(prev => ({ ...prev, zip: formatted }));

        const cleanCep = cep.replace(/\D/g, '');
        if (cleanCep.length === 8) {
            const addressData = await viaCepAPI.getAddress(cleanCep);
            if (addressData) {
                setNewClient(prev => ({
                    ...prev,
                    address: addressData.address,
                    neighborhood: addressData.neighborhood,
                    city: addressData.city,
                    state: addressData.state
                }));
            }
        }
    };

    const [debutanteDetails, setDebutanteDetails] = useState({
        name: '',
        birthDate: '',
        theme: '',
        preferredColor: '',
        instagram: '',
        preferredMusic: '',
        eventLocation: ''
    });
    const [packageDetails, setPackageDetails] = useState({
        reception: false,
        waltz: false,
        party: false,
        accessories: false,
        family: false,
        firstRental: false
    });

    const [catFilter, setCatFilter] = useState('Todos');

    const availableCategories = useMemo(() => {
        const cats = Array.from(new Set(items.map(i => i.type).filter(Boolean)));
        return ['Todos', ...cats.sort()];
    }, [items]);

    const getRemainingForItem = (item: Item, sDateInput?: string, eDateInput?: string) => {
        const totalQty = item.totalQuantity ?? 1;
        if (totalQty <= 0 || item.status === 'Vendido') return 0;

        const operational = ['Devolução', 'No Atelier', 'Na Lavanderia', 'Quarentena'];
        const blocked = operational.includes(item.status) ? 1 : 0;

        const targetStartStr = sDateInput ?? (contractType === 'Venda' ? eventDate || getTodayLocalKey() : startDate);
        const targetEndStr = eDateInput ?? (contractType === 'Venda' ? eventDate || getTodayLocalKey() : endDate);

        const rStart = parseCalendarDate(targetStartStr);
        const rEnd = parseCalendarDate(targetEndStr);
        if (!rStart || !rEnd) return Math.max(0, totalQty - blocked);

        const rEndBuffer = addDaysLocal(rEnd, 2);

        const rentedInPeriod = contracts.reduce((count, c) => {
            if (c.status === 'Cancelado' || c.status === 'Finalizado' || c.status === 'Rascunho') return count;

            const cStart = parseCalendarDate(c.startDate || c.eventDate);
            const cEnd = parseCalendarDate(c.endDate || c.eventDate);
            if (!cStart || !cEnd) return count;

            const cEndEffective = c.contractType === 'Venda' ? new Date(2100, 0, 1) : addDaysLocal(cEnd, 2);
            const overlaps = !(rEndBuffer < cStart || rStart > cEndEffective);
            if (!overlaps) return count;

            const occ = [...(c.items || []), ...(c.saleItems || [])].filter(id => id === item.id).length;
            return count + occ;
        }, 0);

        return Math.max(0, totalQty - blocked - rentedInPeriod);
    };

    const productGroups = useMemo(() => {
        const groups: Record<
            string,
            {
                key: string;
                name: string;
                code: string;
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
            const code = item.code || item.id.slice(-6).toUpperCase();
            const matchesSearch =
                (item.name || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
                code.toLowerCase().includes(searchTerm.toLowerCase());
            const matchesCat = catFilter === 'Todos' || item.type === catFilter;
            if (!matchesSearch || !matchesCat) return;

            const key = `${item.name}-${item.type}-${item.size}-${item.color || ''}`;
            if (!groups[key]) {
                groups[key] = {
                    key,
                    name: item.name,
                    code,
                    size: item.size,
                    color: item.color || '',
                    img: item.img,
                    price: item.price,
                    type: item.type,
                    allItems: [],
                    availableQty: 0
                };
            }
            groups[key].allItems.push(item);
            groups[key].availableQty += getRemainingForItem(item);
        });

        return Object.values(groups).sort((a, b) => {
            const aSelected = a.allItems.some(i => selectedItemIds.includes(i.id));
            const bSelected = b.allItems.some(i => selectedItemIds.includes(i.id));
            if (aSelected !== bSelected) return aSelected ? -1 : 1;
            return a.name.localeCompare(b.name, 'pt-BR');
        });
    }, [items, contracts, startDate, endDate, eventDate, contractType, searchTerm, catFilter, selectedItemIds]);

    const eventTypes = useMemo(() => {
        const defaultTypes = ['Casamento', 'Formatura', 'Debutante', '15 Anos', 'Noivado', 'Corporativo', 'Outro'];
        const existingTypes = contracts.map(c => c.eventType).filter(Boolean);
        return Array.from(new Set([...defaultTypes, ...existingTypes]));
    }, [contracts]);

    const filteredClients = useMemo(() => {
        if (!clientSearch) return clients.slice(0, 100);
        const search = clientSearch.toLowerCase();
        const searchDigits = clientSearch.replace(/\D/g, '');
        return clients.filter(
            c =>
                (c.name || '').toLowerCase().includes(search) ||
                (c.phone || '').toLowerCase().includes(search) ||
                (c.cpf && c.cpf.includes(search)) ||
                (searchDigits.length >= 3 && ((c.phone || '').replace(/\D/g, '').includes(searchDigits) || (c.cpf || '').replace(/\D/g, '').includes(searchDigits)))
        );
    }, [clients, clientSearch]);

    const cartItems = useMemo(() => {
        const uniqueIds = Array.from(new Set(selectedItemIds));
        return uniqueIds
            .map(id => {
                const item = items.find(i => i.id === id);
                if (!item) return null;
                return {
                    ...item,
                    quantity: selectedItemIds.filter(sid => sid === id).length
                };
            })
            .filter(Boolean) as (Item & { quantity: number })[];
    }, [selectedItemIds, items]);

    const subtotal = useMemo(() => {
        let baseValue = 0;

        baseValue += selectedItemIds.reduce((acc, id) => {
            const item = items.find(i => i.id === id);
            const isSale = saleItemIds.includes(id);
            return acc + (isSale ? item?.salePrice || item?.price || 0 : item?.price || 0);
        }, 0);

        if (selectedPackage) {
            baseValue += selectedPackage.price;
        }

        return baseValue;
    }, [selectedItemIds, saleItemIds, items, selectedPackage]);
    const total = subtotal - parseFloat(discount || '0');

    useEffect(() => {
        if (contractType === 'Venda') {
            setPaidAmount(Math.max(0, total));
        }
    }, [contractType, total]);

    useEffect(() => {
        if (isCreatingNewClient) {
            if (eventType === 'Debutante') {
                setNewClient(prev => ({ ...prev, profileType: 'Debutante' }));
            } else {
                setNewClient(prev => ({ ...prev, profileType: 'Comum' }));
            }
        }
    }, [eventType, isCreatingNewClient]);

    const REQUIRED_FIELDS = [
        { key: 'cpf', label: 'CPF' },
        { key: 'email', label: 'Email' },
        { key: 'address', label: 'Endereço' },
        { key: 'neighborhood', label: 'Bairro' },
        { key: 'city', label: 'Cidade' },
        { key: 'state', label: 'Estado' },
        { key: 'zip', label: 'CEP' },
        { key: 'birthDate', label: 'Data de Nascimento' }
    ];

    const missingFields = selectedClient
        ? REQUIRED_FIELDS.filter(f => !selectedClient[f.key as keyof Client])
        : [];
    const isClientValid = missingFields.length === 0;

    const handleSelectClient = (client: Client) => {
        setClientId(client.id);
        setSelectedClient(client);
        setClientSearch(client.name);
        setShowSuggestions(false);
        setIsCreatingNewClient(false);
        setNewClient(prev => ({ ...prev, profileType: client.profileType }));
        if (client.measurements) {
            setContractMeasurements(client.measurements);
        }
    };

    const handleCreateNewClick = () => {
        setIsCreatingNewClient(true);
        setNewClient(prev => ({ ...prev, name: clientSearch }));
        setShowSuggestions(false);
        setClientId('');
        setSelectedClient(null);
    };

    const handleNext = async (targetStep?: number) => {
        if (step === 1) {
            if (contractType === 'Aluguel' && (!startDate || !endDate || !eventDate)) {
                showToast('error', 'Selecione as datas de início, fim e do evento.');
                return;
            }

            if (contractType === 'Venda' && !eventDate) {
                showToast('error', 'Selecione a data do evento/entrega.');
                return;
            }

            if (isCreatingNewClient) {
                if (!newClient.name || !newClient.phone) {
                    showToast('error', 'Preencha nome e telefone para continuar.');
                    return;
                }

                try {
                    const newId = `TEMP_${Date.now()}`;
                    const clientData: Partial<Client> = {
                        ...newClient,
                        id: newId,
                        initials: (newClient.name || '').slice(0, 2).toUpperCase()
                    };

                    const savedClient = await addClient(clientData as Client);
                    setClientId(savedClient.id);
                    setSelectedClient(savedClient);
                    setContractMeasurements(newClient.measurements);
                    setIsCreatingNewClient(false);
                    showToast('success', 'Cliente cadastrado com sucesso!');
                    setStep(targetStep ?? 2);
                    return;
                } catch (error) {
                    showToast('error', 'Erro ao cadastrar cliente. Tente novamente.');
                    return;
                }
            } else if (!clientId) {
                showToast('error', 'Selecione um cliente ou cadastre um novo.');
                return;
            }

            setStep(targetStep ?? 2);
            return;
        }
        if (step === 2 && selectedItemIds.length === 0 && !selectedPackage) {
            showToast('error', 'Selecione pelo menos um item ou pacote.');
            return;
        }
        setStep(prev => prev + 1);
    };

    const handleBack = () => setStep(prev => prev - 1);

    const toggleSaleItem = (id: string) => {
        setSaleItemIds(prev => (prev.includes(id) ? prev.filter(sid => sid !== id) : [...prev, id]));
    };

    const adjustQuantity = (group: any, delta: number) => {
        const groupItemIds = group.allItems.map((i: Item) => i.id);
        const selectedFromGroup = selectedItemIds.filter(id => groupItemIds.includes(id)).length;
        const usedInSlots = Object.values(packageSlots);

        if (delta > 0) {
            if (selectedFromGroup < group.availableQty) {
                const candidate = group.allItems.find((item: Item) => {
                    const usedInThisContract =
                        selectedItemIds.filter(id => id === item.id).length +
                        usedInSlots.filter(id => id === item.id).length;
                    return usedInThisContract < getRemainingForItem(item);
                });

                if (candidate) {
                    setSelectedItemIds(prev => [...prev, candidate.id]);
                    if (contractType === 'Venda') {
                        setSaleItemIds(prev => [...prev, candidate.id]);
                    }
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
                const removedId = selectedItemIds[indexToRemove];
                setSelectedItemIds(prev => {
                    const next = [...prev];
                    next.splice(indexToRemove, 1);
                    return next;
                });
                setSaleItemIds(currentSales => {
                    const idx = currentSales.indexOf(removedId);
                    if (idx > -1) {
                        const updated = [...currentSales];
                        updated.splice(idx, 1);
                        return updated;
                    }
                    return currentSales;
                });
            }
        }
    };

    const autoFulfillPackageItems = (pkg: Package, silent = false) => {
        const slots: Record<number, string> = {};
        const usedIds: string[] = [];
        let allFulfilled = true;
        const missingCategories: string[] = [];

        const sDate =
            contractType === 'Venda' ? eventDate || getTodayLocalKey() : startDate;
        const eDate =
            contractType === 'Venda' ? eventDate || getTodayLocalKey() : endDate;

        if (!sDate || !eDate) {
            if (!silent) showToast('error', 'Selecione as datas antes de selecionar um pacote.');
            return false;
        }

        let currentSlot = 0;
        pkg.items_config.forEach(cfg => {
            for (let i = 0; i < cfg.quantity; i++) {
                const availableItem = items.find(item => {
                    if (item.type !== cfg.category) return false;
                    const countInThisPackage = usedIds.filter(id => id === item.id).length;
                    const countInAvulsos = selectedItemIds.filter(id => id === item.id).length;
                    const totalInThisContract = countInThisPackage + countInAvulsos;
                    return totalInThisContract < getRemainingForItem(item, sDate, eDate);
                });

                if (availableItem) {
                    slots[currentSlot] = availableItem.id;
                    usedIds.push(availableItem.id);
                } else {
                    allFulfilled = false;
                    if (!missingCategories.includes(cfg.category)) {
                        missingCategories.push(cfg.category);
                    }
                }
                currentSlot++;
            }
        });

        setPackageSlots(slots);

        if (!silent) {
            if (!allFulfilled) {
                showToast(
                    'warning',
                    `Alguns itens (${missingCategories.join(', ')}) não possuem unidades disponíveis para estas datas.`,
                    { title: 'Aviso de Estoque' }
                );
            } else {
                showToast('success', `Pacote "${pkg.name}" selecionado. Itens do acervo vinculados.`);
            }
        }

        return true;
    };

    useEffect(() => {
        if (selectedPackage && (startDate || endDate || eventDate)) {
            autoFulfillPackageItems(selectedPackage, true);
        }
    }, [startDate, endDate, eventDate, selectedPackage]);

    const handlePreFinish = () => {
        const timestamp = getTodayLocalKey().replace(/-/g, '');
        const random = Math.floor(1000 + Math.random() * 9000);

        const mergedPackageDetails =
            eventType === 'Debutante' || selectedPackage
                ? {
                      ...(eventType === 'Debutante' ? packageDetails : {}),
                      ...(selectedPackage
                          ? { original_price: selectedPackage.price, slots: packageSlots }
                          : {})
                  }
                : undefined;

        const contract: Contract = {
            id: `CN-${timestamp}-${random}`,
            contractType,
            clientId,
            clientName: selectedClient?.name || newClient.name || '',
            items: [
                ...selectedItemIds.filter(id => !saleItemIds.includes(id)),
                ...(selectedPackage ? Object.values(packageSlots) : [])
            ],
            saleItems: selectedItemIds.filter(id => saleItemIds.includes(id)),
            startDate: contractType === 'Venda' ? eventDate : startDate,
            startTime,
            endDate: contractType === 'Venda' ? eventDate : endDate,
            endTime,
            totalValue: total,
            discountAmount: parseFloat(discount || '0') || 0,
            status: 'Agendado',
            statusColor: 'blue',
            eventType,
            eventDate,
            terms: CONTRACT_CLAUSES[eventType] || '',
            paidAmount: paidAmount || 0,
            paymentMethod,
            balance: total - (paidAmount || 0),
            lesseeSignature: '',
            fittingDate,
            fittingTime,
            measurements: contractMeasurements || selectedClient?.measurements,
            observations: notes,
            ...(eventType === 'Debutante'
                ? { debutanteDetails }
                : {
                      eventLocation,
                      contact,
                      guestRole,
                      isFirstRental
                  }),
            ...(mergedPackageDetails ? { packageDetails: mergedPackageDetails } : {}),
            ...(selectedPackage
                ? {
                      packageId: selectedPackage._id as any,
                      packageName: selectedPackage.name
                  }
                : {})
        };
        setPendingContract(contract);
        setShowReminder(true);
    };

    const handleFinalize = async (shouldRedirect: boolean) => {
        if (!pendingContract) return;

        try {
            const saved = await addContract(pendingContract);

            if (wizardInitialData?.appointmentId) {
                const originApt = appointments.find(a => a.id === wizardInitialData.appointmentId);
                if (originApt && originApt.status !== 'Concluído') {
                    updateAppointment({ ...originApt, status: 'Concluído' }).catch(() => {});
                }
            }

            showToast('success', 'Reserva confirmada!', { title: 'Sucesso' });

            if (shouldRedirect) {
                setSelectedContractId(saved.id);
                navigateTo('contracts');
            }

            onClose();
        } catch (error: any) {
            console.error('Finalize error:', error);
            showToast('error', `Erro ao salvar contrato: ${error.message || 'Verifique os dados.'}`);
        }
    };

    if (!isOpen) return null;

    const labelClass = 'block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1';
    const inputClass =
        'w-full h-9 px-3 rounded-lg border border-slate-200 bg-slate-50/70 focus:bg-white focus:border-slate-400 outline-none text-[13px] text-navy transition-colors';

    return (
        <div className="fixed inset-0 z-50 flex items-end md:items-center justify-center bg-slate-950/40 backdrop-blur-[2px] p-0 md:p-4 animate-in fade-in duration-200">
            <div className="bg-white w-full h-full md:h-[90vh] md:w-full md:max-w-5xl md:rounded-xl border border-slate-200 shadow-2xl flex flex-col overflow-hidden animate-in slide-in-from-bottom-4 duration-200 rounded-none">
                {/* Header */}
                <div className="px-6 py-4 border-b border-slate-100 flex justify-between items-center bg-white shrink-0">
                    <div>
                        <h2 className="text-base font-bold text-navy tracking-tight">Nova Reserva</h2>
                        <p className="text-[12px] text-slate-400">Crie um novo contrato de locação ou venda em 3 passos</p>
                    </div>
                    <button
                        type="button"
                        onClick={onClose}
                        className="size-8 rounded-lg hover:bg-slate-100 flex items-center justify-center text-slate-400 hover:text-navy transition-colors"
                    >
                        <span className="material-symbols-outlined text-[18px]">close</span>
                    </button>
                </div>

                {/* Stepper */}
                <div className="bg-white px-6 py-3 border-b border-slate-100 flex justify-center shrink-0">
                    <div className="flex items-center gap-3 md:gap-6">
                        {STEPS.map((s, i) => {
                            const isActive = step === s.num;
                            const isDone = step > s.num;
                            return (
                                <React.Fragment key={s.num}>
                                    <div className="flex items-center gap-2">
                                        <div
                                            className={`size-6 rounded-md flex items-center justify-center text-[11px] font-bold transition-colors ${
                                                isDone
                                                    ? 'bg-emerald-600 text-white'
                                                    : isActive
                                                    ? 'bg-navy text-white'
                                                    : 'bg-slate-100 text-slate-400'
                                            }`}
                                        >
                                            {isDone ? (
                                                <span className="material-symbols-outlined text-[14px]">check</span>
                                            ) : (
                                                s.num
                                            )}
                                        </div>
                                        <span
                                            className={`text-[12.5px] font-medium hidden sm:block ${
                                                isActive || isDone ? 'text-navy font-semibold' : 'text-slate-400'
                                            }`}
                                        >
                                            {s.title}
                                        </span>
                                    </div>
                                    {i < STEPS.length - 1 && (
                                        <div className={`w-8 h-px ${isDone ? 'bg-emerald-500' : 'bg-slate-200'}`} />
                                    )}
                                </React.Fragment>
                            );
                        })}
                    </div>
                </div>

                {/* Content Area */}
                <div className="flex-1 overflow-y-auto bg-slate-50/50 p-5 md:p-6">
                    {/* Step 1: Info */}
                    {step === 1 && (
                        <div className="max-w-2xl mx-auto space-y-5 animate-in fade-in duration-200">
                            {/* Pre-selected Items Banner (when opened from Disponibilidade) */}
                            {cartItems.length > 0 && (
                                <div className="bg-white rounded-xl border border-emerald-200 bg-emerald-50/30 p-3.5 space-y-2.5">
                                    <div className="flex items-center justify-between gap-2">
                                        <span className="inline-flex items-center gap-1.5 text-[11.5px] font-semibold text-emerald-800">
                                            <span className="material-symbols-outlined text-[16px] text-emerald-600">
                                                check_circle
                                            </span>
                                            {cartItems.length === 1
                                                ? 'Peça já vinculada automaticamente à reserva'
                                                : `${cartItems.length} peças vinculadas automaticamente à reserva`}
                                        </span>
                                        <button
                                            type="button"
                                            onClick={() => setStep(2)}
                                            className="text-[11.5px] font-semibold text-navy hover:underline"
                                        >
                                            Alterar / incluir mais peças
                                        </button>
                                    </div>
                                    <div className="flex flex-wrap gap-2">
                                        {cartItems.map(item => {
                                            const code = item.code || item.id.slice(-6).toUpperCase();
                                            return (
                                                <div
                                                    key={item.id}
                                                    className="flex items-center gap-2.5 bg-white border border-slate-200/90 rounded-lg px-2.5 py-1.5"
                                                >
                                                    <div className="size-8 rounded-md bg-slate-100 overflow-hidden shrink-0">
                                                        {item.img ? (
                                                            <img
                                                                src={item.img}
                                                                alt={item.name}
                                                                className="w-full h-full object-cover"
                                                            />
                                                        ) : (
                                                            <div className="w-full h-full flex items-center justify-center text-slate-300">
                                                                <span className="material-symbols-outlined text-[15px]">
                                                                    checkroom
                                                                </span>
                                                            </div>
                                                        )}
                                                    </div>
                                                    <div className="min-w-0">
                                                        <p className="text-[12px] font-semibold text-navy truncate max-w-[200px]">
                                                            {item.name}
                                                        </p>
                                                        <p className="text-[10.5px] text-slate-500">
                                                            Cód. <span className="font-semibold text-navy">{code}</span> · Tam{' '}
                                                            {item.size} · {item.quantity}x
                                                        </p>
                                                    </div>
                                                    <button
                                                        type="button"
                                                        onClick={() =>
                                                            setSelectedItemIds(prev => prev.filter(id => id !== item.id))
                                                        }
                                                        title="Remover peça"
                                                        className="size-6 rounded-md text-slate-400 hover:text-red-600 hover:bg-red-50 flex items-center justify-center transition-colors"
                                                    >
                                                        <span className="material-symbols-outlined text-[15px]">close</span>
                                                    </button>
                                                </div>
                                            );
                                        })}
                                    </div>
                                </div>
                            )}
                            {/* Contract Type Segmented */}
                            <div className="grid grid-cols-2 gap-2 p-1 bg-slate-100 rounded-xl border border-slate-200/80">
                                <button
                                    type="button"
                                    onClick={() => setContractType('Aluguel')}
                                    className={`h-9 rounded-lg text-[12.5px] font-semibold flex items-center justify-center gap-2 transition-all ${
                                        contractType === 'Aluguel'
                                            ? 'bg-white text-navy shadow-sm'
                                            : 'text-slate-500 hover:text-navy'
                                    }`}
                                >
                                    <span className="material-symbols-outlined text-[17px]">calendar_month</span>
                                    Aluguel
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setContractType('Venda')}
                                    className={`h-9 rounded-lg text-[12.5px] font-semibold flex items-center justify-center gap-2 transition-all ${
                                        contractType === 'Venda'
                                            ? 'bg-white text-navy shadow-sm'
                                            : 'text-slate-500 hover:text-navy'
                                    }`}
                                >
                                    <span className="material-symbols-outlined text-[17px]">shopping_bag</span>
                                    Venda
                                </button>
                            </div>

                            <div className="bg-white rounded-xl border border-slate-200/80 p-5 space-y-4">
                                {contractType === 'Aluguel' && (
                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                        <div>
                                            <label className={labelClass}>
                                                Retirada <span className="text-red-500">*</span>
                                            </label>
                                            <div className="flex gap-2">
                                                <input
                                                    type="date"
                                                    value={startDate}
                                                    onChange={e => {
                                                        const nextStart = e.target.value;
                                                        setStartDate(nextStart);
                                                        const parsed = parseCalendarDate(nextStart);
                                                        if (parsed) {
                                                            if (!eventDate || eventDate < nextStart) {
                                                                setEventDate(formatDateKey(addDaysLocal(parsed, 1)));
                                                            }
                                                            if (!endDate || endDate < nextStart) {
                                                                setEndDate(formatDateKey(addDaysLocal(parsed, 2)));
                                                            }
                                                        }
                                                    }}
                                                    className={`${inputClass} flex-1 tabular-nums`}
                                                />
                                                <input
                                                    type="time"
                                                    value={startTime}
                                                    onChange={e => setStartTime(e.target.value)}
                                                    className={`${inputClass} w-28 tabular-nums`}
                                                />
                                            </div>
                                        </div>
                                        <div>
                                            <label className={labelClass}>
                                                Devolução Prevista <span className="text-red-500">*</span>
                                            </label>
                                            <div className="flex gap-2">
                                                <input
                                                    type="date"
                                                    value={endDate}
                                                    onChange={e => setEndDate(e.target.value)}
                                                    className={`${inputClass} flex-1 tabular-nums`}
                                                />
                                                <input
                                                    type="time"
                                                    value={endTime}
                                                    onChange={e => setEndTime(e.target.value)}
                                                    className={`${inputClass} w-28 tabular-nums`}
                                                />
                                            </div>
                                        </div>
                                    </div>
                                )}

                                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                    <div>
                                        <label className={labelClass}>
                                            {contractType === 'Aluguel' ? 'Data do Evento' : 'Data da Entrega/Venda'}{' '}
                                            <span className="text-red-500">*</span>
                                        </label>
                                        <input
                                            type="date"
                                            value={eventDate}
                                            onChange={e => setEventDate(e.target.value)}
                                            className={`${inputClass} tabular-nums`}
                                        />
                                    </div>

                                    {/* Event Type */}
                                    <div className="relative">
                                        <label className={labelClass}>
                                            Tipo de Evento <span className="text-red-500">*</span>
                                        </label>
                                        <div className="relative">
                                            <input
                                                type="text"
                                                className={`${inputClass} pr-8 font-medium peer`}
                                                placeholder="Selecione ou digite..."
                                                value={eventType}
                                                onChange={e => setEventType(e.target.value as EventType)}
                                            />
                                            <span className="material-symbols-outlined text-[18px] text-slate-400 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none">
                                                arrow_drop_down
                                            </span>
                                            <div className="absolute top-[110%] left-0 w-full bg-white rounded-xl shadow-xl border border-slate-200 overflow-hidden hidden peer-focus:block hover:block z-50">
                                                <div className="max-h-48 overflow-y-auto p-1">
                                                    {eventTypes.map(type => (
                                                        <button
                                                            key={type}
                                                            type="button"
                                                            onMouseDown={() => setEventType(type as EventType)}
                                                            className="w-full text-left px-3 py-2 rounded-lg text-[13px] font-medium text-navy hover:bg-slate-50 transition-colors"
                                                        >
                                                            {type}
                                                        </button>
                                                    ))}
                                                </div>
                                            </div>
                                        </div>
                                    </div>
                                </div>

                                {eventType !== 'Debutante' && (
                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t border-slate-100">
                                        <div>
                                            <label className={labelClass}>Local do Evento</label>
                                            <input
                                                value={eventLocation}
                                                onChange={e => setEventLocation(e.target.value)}
                                                placeholder="Salão, Chácara, etc."
                                                className={inputClass}
                                            />
                                        </div>
                                        <div>
                                            <label className={labelClass}>Contato do Evento</label>
                                            <input
                                                value={contact}
                                                onChange={e => setContact(e.target.value)}
                                                placeholder="Nome ou Telefone"
                                                className={inputClass}
                                            />
                                        </div>
                                        <div>
                                            <label className={labelClass}>Tipo de Locação</label>
                                            <div className="grid grid-cols-2 gap-2">
                                                <button
                                                    type="button"
                                                    onClick={() => setGuestRole('Anfitrião')}
                                                    className={`h-9 rounded-lg border text-[12px] font-medium transition-colors ${
                                                        guestRole === 'Anfitrião'
                                                            ? 'bg-navy text-white border-navy'
                                                            : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                                                    }`}
                                                >
                                                    Anfitrião
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={() => setGuestRole('Convidado')}
                                                    className={`h-9 rounded-lg border text-[12px] font-medium transition-colors ${
                                                        guestRole === 'Convidado'
                                                            ? 'bg-navy text-white border-navy'
                                                            : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                                                    }`}
                                                >
                                                    Convidado
                                                </button>
                                            </div>
                                        </div>
                                        <div className="flex items-end pb-1.5">
                                            <label className="flex items-center gap-2.5 cursor-pointer select-none">
                                                <button
                                                    type="button"
                                                    onClick={() => setIsFirstRental(!isFirstRental)}
                                                    className={`size-5 rounded-md border flex items-center justify-center transition-colors ${
                                                        isFirstRental
                                                            ? 'bg-navy border-navy text-white'
                                                            : 'border-slate-300 bg-white'
                                                    }`}
                                                >
                                                    {isFirstRental && (
                                                        <span className="material-symbols-outlined text-[14px]">check</span>
                                                    )}
                                                </button>
                                                <span className="text-[12.5px] font-medium text-navy">Confecção 1º Aluguel</span>
                                            </label>
                                        </div>
                                    </div>
                                )}
                            </div>

                            {/* Client Selection */}
                            <div className="bg-white rounded-xl border border-slate-200/80 p-5 relative" ref={searchRef}>
                                <label className={labelClass}>
                                    Cliente Responsável <span className="text-red-500">*</span>
                                </label>

                                {!isCreatingNewClient ? (
                                    <div className="relative">
                                        <span className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 text-[18px]">
                                            search
                                        </span>
                                        <input
                                            value={clientSearch}
                                            onChange={e => {
                                                setClientSearch(e.target.value);
                                                setShowSuggestions(true);
                                                if (!e.target.value) setClientId('');
                                            }}
                                            onFocus={() => setShowSuggestions(true)}
                                            placeholder="Digite o nome, telefone ou CPF do cliente..."
                                            className={`w-full h-10 pl-9 pr-36 rounded-lg border outline-none text-[13px] text-navy transition-colors ${
                                                clientId
                                                    ? 'border-emerald-500 bg-emerald-50/30'
                                                    : 'border-slate-200 bg-slate-50/70 focus:bg-white focus:border-slate-400'
                                            }`}
                                        />

                                        {showSuggestions && !clientId && (
                                            <div className="absolute top-full left-0 right-0 mt-1.5 bg-white rounded-xl shadow-xl border border-slate-200 z-50 overflow-hidden">
                                                {filteredClients.length > 0 ? (
                                                    <div className="flex flex-col">
                                                        <div className="max-h-56 overflow-y-auto divide-y divide-slate-100">
                                                            {filteredClients.map(client => (
                                                                <div
                                                                    key={client.id}
                                                                    onClick={() => handleSelectClient(client)}
                                                                    className="px-3.5 py-2.5 hover:bg-slate-50 cursor-pointer transition-colors flex items-center justify-between"
                                                                >
                                                                    <div>
                                                                        <p className="font-semibold text-navy text-[13px]">{client.name}</p>
                                                                        <p className="text-[11px] text-slate-400 tabular-nums">
                                                                            {client.phone} · {client.cpf || 'Sem CPF'}
                                                                        </p>
                                                                    </div>
                                                                    <span className="material-symbols-outlined text-slate-300 text-[16px]">
                                                                        chevron_right
                                                                    </span>
                                                                </div>
                                                            ))}
                                                        </div>

                                                        {clientSearch && (
                                                            <button
                                                                type="button"
                                                                onClick={handleCreateNewClick}
                                                                className="p-3 bg-slate-50 hover:bg-slate-100 text-navy border-t border-slate-200 transition-colors flex items-center justify-center gap-1.5 text-[12px] font-semibold"
                                                            >
                                                                <span className="material-symbols-outlined text-[16px]">person_add</span>
                                                                Cadastrar "{clientSearch}"
                                                            </button>
                                                        )}
                                                    </div>
                                                ) : (
                                                    <div className="p-5 text-center">
                                                        <p className="text-sm text-navy font-semibold mb-1">Cliente não encontrado</p>
                                                        <p className="text-xs text-slate-400 mb-3">Nenhum cadastro corresponde à sua busca.</p>
                                                        <button
                                                            type="button"
                                                            onClick={handleCreateNewClick}
                                                            className="h-9 px-4 bg-navy text-white rounded-lg font-semibold text-[12px] hover:bg-slate-800 transition-colors inline-flex items-center gap-1.5"
                                                        >
                                                            <span className="material-symbols-outlined text-[16px]">person_add</span>
                                                            Cadastrar Novo Cliente
                                                        </button>
                                                    </div>
                                                )}
                                            </div>
                                        )}

                                        {clientId && (
                                            <div className="absolute right-2.5 top-1/2 -translate-y-1/2 flex items-center gap-1.5">
                                                <span className="text-[11px] font-semibold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200 flex items-center gap-1">
                                                    <span className="material-symbols-outlined text-[13px]">check_circle</span>
                                                    Selecionado
                                                </span>
                                                <button
                                                    type="button"
                                                    onClick={() => {
                                                        setClientId('');
                                                        setSelectedClient(null);
                                                        setClientSearch('');
                                                    }}
                                                    className="size-6 rounded hover:bg-slate-100 text-slate-400 hover:text-red-500 flex items-center justify-center"
                                                >
                                                    <span className="material-symbols-outlined text-[16px]">close</span>
                                                </button>
                                            </div>
                                        )}
                                    </div>
                                ) : (
                                    <div className="bg-slate-50/70 rounded-xl p-4 border border-slate-200 space-y-4">
                                        <div className="flex justify-between items-center pb-2 border-b border-slate-200/80">
                                            <h4 className="text-[13px] font-bold text-navy flex items-center gap-1.5">
                                                <span className="material-symbols-outlined text-[16px]">person_add</span>
                                                Novo Cadastro de Cliente
                                            </h4>
                                            <button
                                                type="button"
                                                onClick={() => setIsCreatingNewClient(false)}
                                                className="text-xs font-medium text-slate-500 hover:text-red-600 flex items-center gap-1"
                                            >
                                                <span className="material-symbols-outlined text-[14px]">close</span>
                                                Cancelar
                                            </button>
                                        </div>

                                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                                            <div>
                                                <label className={labelClass}>Nome Completo *</label>
                                                <input
                                                    value={newClient.name || ''}
                                                    onChange={e => setNewClient({ ...newClient, name: e.target.value })}
                                                    className={`${inputClass} bg-white`}
                                                    placeholder="Nome do cliente"
                                                />
                                            </div>
                                            <div>
                                                <label className={labelClass}>Telefone *</label>
                                                <input
                                                    value={newClient.phone || ''}
                                                    onChange={e => setNewClient({ ...newClient, phone: maskPhone(e.target.value) })}
                                                    className={`${inputClass} bg-white tabular-nums`}
                                                    placeholder="(00) 00000-0000"
                                                />
                                            </div>
                                            <div>
                                                <label className={labelClass}>CPF *</label>
                                                <input
                                                    value={newClient.cpf || ''}
                                                    onChange={e => setNewClient({ ...newClient, cpf: maskCPF(e.target.value) })}
                                                    className={`${inputClass} bg-white tabular-nums`}
                                                    placeholder="000.000.000-00"
                                                />
                                            </div>
                                            <div>
                                                <label className={labelClass}>RG</label>
                                                <input
                                                    value={newClient.rg || ''}
                                                    onChange={e => setNewClient({ ...newClient, rg: e.target.value })}
                                                    className={`${inputClass} bg-white tabular-nums`}
                                                    placeholder="00.000.000-0"
                                                />
                                            </div>
                                            <div>
                                                <label className={labelClass}>Data Nascimento *</label>
                                                <input
                                                    type="date"
                                                    value={newClient.birthDate || ''}
                                                    onChange={e => setNewClient({ ...newClient, birthDate: e.target.value })}
                                                    className={`${inputClass} bg-white tabular-nums`}
                                                />
                                            </div>
                                            <div>
                                                <label className={labelClass}>Email *</label>
                                                <input
                                                    value={newClient.email || ''}
                                                    onChange={e => setNewClient({ ...newClient, email: e.target.value })}
                                                    className={`${inputClass} bg-white`}
                                                    placeholder="email@exemplo.com"
                                                />
                                            </div>
                                        </div>

                                        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                                            <div className="col-span-2 md:col-span-4">
                                                <label className={labelClass}>Endereço *</label>
                                                <input
                                                    value={newClient.address || ''}
                                                    onChange={e => setNewClient({ ...newClient, address: e.target.value })}
                                                    className={`${inputClass} bg-white`}
                                                    placeholder="Rua, Número, Complemento"
                                                />
                                            </div>
                                            <div>
                                                <label className={labelClass}>CEP *</label>
                                                <input
                                                    value={newClient.zip || ''}
                                                    onChange={e => handleCEPChange(e.target.value)}
                                                    className={`${inputClass} bg-white tabular-nums`}
                                                    placeholder="00000-000"
                                                />
                                            </div>
                                            <div>
                                                <label className={labelClass}>Bairro *</label>
                                                <input
                                                    value={newClient.neighborhood || ''}
                                                    onChange={e => setNewClient({ ...newClient, neighborhood: e.target.value })}
                                                    className={`${inputClass} bg-white`}
                                                />
                                            </div>
                                            <div>
                                                <label className={labelClass}>Cidade *</label>
                                                <input
                                                    value={newClient.city || ''}
                                                    onChange={e => setNewClient({ ...newClient, city: e.target.value })}
                                                    className={`${inputClass} bg-white`}
                                                />
                                            </div>
                                            <div>
                                                <label className={labelClass}>Estado *</label>
                                                <select
                                                    value={newClient.state || ''}
                                                    onChange={e => setNewClient({ ...newClient, state: e.target.value })}
                                                    className={`${inputClass} bg-white`}
                                                >
                                                    <option value="">UF</option>
                                                    {UFS.map(uf => (
                                                        <option key={uf} value={uf}>
                                                            {uf}
                                                        </option>
                                                    ))}
                                                </select>
                                            </div>
                                        </div>

                                        <div className="pt-3 border-t border-slate-200/80">
                                            <div className="flex justify-between items-center mb-2.5">
                                                <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                                                    Medidas (Opcional)
                                                </span>
                                                {isCreatingNewClient || newClient.profileType ? (
                                                    <div className="flex bg-white p-0.5 rounded-lg border border-slate-200">
                                                        <button
                                                            type="button"
                                                            onClick={() => setNewClient({ ...newClient, profileType: 'Comum' })}
                                                            className={`px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors ${
                                                                newClient.profileType !== 'Debutante'
                                                                    ? 'bg-navy text-white'
                                                                    : 'text-slate-500 hover:text-navy'
                                                            }`}
                                                        >
                                                            Comum
                                                        </button>
                                                        <button
                                                            type="button"
                                                            onClick={() => setNewClient({ ...newClient, profileType: 'Debutante' })}
                                                            className={`px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors ${
                                                                newClient.profileType === 'Debutante'
                                                                    ? 'bg-navy text-white'
                                                                    : 'text-slate-500 hover:text-navy'
                                                            }`}
                                                        >
                                                            Debutante
                                                        </button>
                                                    </div>
                                                ) : (
                                                    <span className="text-[11px] text-slate-400">Perfil Legado</span>
                                                )}
                                            </div>
                                            <div className="grid grid-cols-3 md:grid-cols-5 gap-2">
                                                {(!isCreatingNewClient && !newClient.profileType
                                                    ? LEGACY_FIELDS
                                                    : newClient.profileType === 'Debutante'
                                                    ? DEBUTANTE_FIELDS
                                                    : COMMON_FIELDS
                                                ).map(m => (
                                                    <div key={m.k}>
                                                        <label className="block text-[10px] font-medium text-slate-500 mb-0.5 truncate">
                                                            {m.l}
                                                        </label>
                                                        <input
                                                            value={(newClient.measurements as any)?.[m.k] || ''}
                                                            onChange={e =>
                                                                setNewClient({
                                                                    ...newClient,
                                                                    measurements: {
                                                                        ...newClient.measurements,
                                                                        [m.k]: e.target.value
                                                                    }
                                                                })
                                                            }
                                                            className="w-full h-8 px-2 text-center rounded-md border border-slate-200 bg-white focus:border-slate-400 outline-none text-xs font-medium text-navy tabular-nums"
                                                        />
                                                    </div>
                                                ))}
                                            </div>
                                        </div>
                                    </div>
                                )}
                            </div>

                            {/* Debutante Specific Fields */}
                            {eventType === 'Debutante' && (
                                <div className="bg-white rounded-xl border border-slate-200/80 p-5 space-y-4">
                                    <h3 className="text-sm font-bold text-navy flex items-center gap-2">
                                        <span className="material-symbols-outlined text-[18px] text-slate-500">celebration</span>
                                        Detalhes da Debutante
                                    </h3>

                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                                        <div>
                                            <label className={labelClass}>Nome Debutante</label>
                                            <input
                                                value={debutanteDetails.name}
                                                onChange={e => setDebutanteDetails({ ...debutanteDetails, name: e.target.value })}
                                                className={inputClass}
                                                placeholder="Ex: Maria Eduarda"
                                            />
                                        </div>
                                        <div>
                                            <label className={labelClass}>Data Nascimento</label>
                                            <input
                                                type="date"
                                                value={debutanteDetails.birthDate}
                                                onChange={e => setDebutanteDetails({ ...debutanteDetails, birthDate: e.target.value })}
                                                className={`${inputClass} tabular-nums`}
                                            />
                                        </div>
                                        <div>
                                            <label className={labelClass}>Tema da Festa</label>
                                            <input
                                                value={debutanteDetails.theme}
                                                onChange={e => setDebutanteDetails({ ...debutanteDetails, theme: e.target.value })}
                                                className={inputClass}
                                                placeholder="Ex: Paris, Realeza..."
                                            />
                                        </div>
                                        <div>
                                            <label className={labelClass}>Cor Preferida</label>
                                            <input
                                                value={debutanteDetails.preferredColor}
                                                onChange={e =>
                                                    setDebutanteDetails({ ...debutanteDetails, preferredColor: e.target.value })
                                                }
                                                className={inputClass}
                                                placeholder="Ex: Rosa Gold"
                                            />
                                        </div>
                                        <div>
                                            <label className={labelClass}>Instagram</label>
                                            <input
                                                value={debutanteDetails.instagram}
                                                onChange={e => setDebutanteDetails({ ...debutanteDetails, instagram: e.target.value })}
                                                className={inputClass}
                                                placeholder="@usuario"
                                            />
                                        </div>
                                        <div>
                                            <label className={labelClass}>Música Preferida</label>
                                            <input
                                                value={debutanteDetails.preferredMusic}
                                                onChange={e =>
                                                    setDebutanteDetails({ ...debutanteDetails, preferredMusic: e.target.value })
                                                }
                                                className={inputClass}
                                                placeholder="Ex: Valsa..."
                                            />
                                        </div>
                                        <div className="md:col-span-2">
                                            <label className={labelClass}>Local do Evento</label>
                                            <input
                                                value={debutanteDetails.eventLocation}
                                                onChange={e =>
                                                    setDebutanteDetails({ ...debutanteDetails, eventLocation: e.target.value })
                                                }
                                                className={inputClass}
                                                placeholder="Ex: Buffet Crystal..."
                                            />
                                        </div>
                                    </div>

                                    <div className="pt-2">
                                        <label className={labelClass}>Pacote (Trajes Inclusos)</label>
                                        <div className="grid grid-cols-2 md:grid-cols-3 gap-2">
                                            {[
                                                { k: 'reception', label: '1. Traje Recepção' },
                                                { k: 'waltz', label: '2. Traje Valsa' },
                                                { k: 'party', label: '3. Traje Balada' },
                                                { k: 'accessories', label: '4. Acessórios' },
                                                { k: 'family', label: '5. Traje Família' },
                                                { k: 'firstRental', label: 'Primeiro Aluguel?' }
                                            ].map(opt => (
                                                <label
                                                    key={opt.k}
                                                    className="flex items-center gap-2 cursor-pointer px-3 py-2 rounded-lg border border-slate-200 bg-slate-50/70 hover:bg-slate-50"
                                                >
                                                    <input
                                                        type="checkbox"
                                                        checked={(packageDetails as any)[opt.k]}
                                                        onChange={e =>
                                                            setPackageDetails({ ...packageDetails, [opt.k]: e.target.checked })
                                                        }
                                                        className="size-4 rounded border-slate-300 text-navy focus:ring-navy"
                                                    />
                                                    <span className="text-xs font-medium text-navy">{opt.label}</span>
                                                </label>
                                            ))}
                                        </div>
                                    </div>
                                </div>
                            )}

                            {/* Dates status banner */}
                            {contractType === 'Aluguel' && (!startDate || !endDate) ? (
                                <div className="px-4 py-3 bg-blue-50 text-blue-700 rounded-xl text-xs font-medium flex gap-2.5 items-center border border-blue-200">
                                    <span className="material-symbols-outlined text-[18px]">info</span>
                                    <p>Defina as datas de retirada e devolução para consultar a disponibilidade em tempo real.</p>
                                </div>
                            ) : (
                                <div className="px-4 py-3 bg-emerald-50 text-emerald-700 rounded-xl text-xs font-medium flex gap-2.5 items-center border border-emerald-200">
                                    <span className="material-symbols-outlined text-[18px]">check_circle</span>
                                    <p>Datas definidas. Disponibilidade pronta para consulta.</p>
                                </div>
                            )}
                        </div>
                    )}

                    {/* Step 2: Catalog or Packages */}
                    {step === 2 && (
                        <div className="flex flex-col h-full gap-4 animate-in fade-in duration-200">
                            {viewMode !== 'slot_selection' && (
                                <div className="flex justify-center">
                                    <div className="bg-slate-100 p-1 rounded-xl border border-slate-200/80 flex gap-1">
                                        <button
                                            type="button"
                                            onClick={() => setViewMode('items')}
                                            className={`h-8 px-4 rounded-lg text-[12.5px] font-semibold transition-all ${
                                                viewMode === 'items'
                                                    ? 'bg-white shadow-sm text-navy'
                                                    : 'text-slate-500 hover:text-navy'
                                            }`}
                                        >
                                            Itens Avulsos
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => setViewMode('packages')}
                                            className={`h-8 px-4 rounded-lg text-[12.5px] font-semibold transition-all ${
                                                viewMode === 'packages'
                                                    ? 'bg-white shadow-sm text-navy'
                                                    : 'text-slate-500 hover:text-navy'
                                            }`}
                                        >
                                            Pacotes & Combos
                                        </button>
                                    </div>
                                </div>
                            )}

                            {/* SLOT SELECTION VIEW */}
                            {viewMode === 'slot_selection' && (
                                <div className="flex flex-col h-full gap-4">
                                    <div className="flex items-center gap-2">
                                        <button
                                            type="button"
                                            onClick={() => {
                                                setViewMode('packages');
                                                setCatFilter('Todos');
                                            }}
                                            className="size-8 flex items-center justify-center hover:bg-slate-200/70 rounded-lg text-slate-500 hover:text-navy transition-colors"
                                        >
                                            <span className="material-symbols-outlined text-[18px]">arrow_back</span>
                                        </button>
                                        <div>
                                            <h3 className="font-bold text-navy text-sm">Selecione: {catFilter}</h3>
                                            <p className="text-[11px] text-slate-400">Escolha o traje para compor este slot do pacote</p>
                                        </div>
                                    </div>

                                    <div className="flex flex-col md:flex-row gap-3 bg-white p-3 rounded-xl border border-slate-200">
                                        <div className="relative flex-1">
                                            <span className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 text-[18px]">
                                                search
                                            </span>
                                            <input
                                                type="text"
                                                placeholder="Buscar item por nome ou código..."
                                                value={searchTerm}
                                                onChange={e => setSearchTerm(e.target.value)}
                                                className="w-full h-9 pl-9 pr-3 bg-slate-50/70 border border-slate-200 rounded-lg text-[13px] focus:bg-white focus:border-slate-400 outline-none"
                                            />
                                        </div>
                                        <div className="flex gap-1.5 overflow-x-auto no-scrollbar">
                                            {availableCategories.map(cat => (
                                                <button
                                                    key={cat}
                                                    type="button"
                                                    onClick={() => setCatFilter(cat)}
                                                    className={`h-9 px-3 rounded-lg text-[12px] font-medium transition-colors whitespace-nowrap border ${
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

                                    <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3.5 pb-10 overflow-y-auto">
                                        {productGroups.map(group => {
                                            const totalAvail = group.availableQty;
                                            const isOutOfStock = totalAvail === 0;

                                            return (
                                                <div
                                                    key={group.key}
                                                    onClick={() => {
                                                        if (isOutOfStock) return;
                                                        const usedSlotIds = Object.values(packageSlots);
                                                        const availableItem = group.allItems.find((item: Item) => {
                                                            const usedInContract =
                                                                usedSlotIds.filter(id => id === item.id).length +
                                                                selectedItemIds.filter(id => id === item.id).length;
                                                            return usedInContract < getRemainingForItem(item);
                                                        });

                                                        if (availableItem && activeSlotIndex !== null) {
                                                            setPackageSlots(prev => ({
                                                                ...prev,
                                                                [activeSlotIndex]: availableItem.id
                                                            }));
                                                            setViewMode('packages');
                                                            setCatFilter('Todos');
                                                        } else {
                                                            showToast('error', 'Item indisponível ou já utilizado em outro slot.');
                                                        }
                                                    }}
                                                    className={`bg-white rounded-xl border border-slate-200/80 overflow-hidden transition-all flex flex-col ${
                                                        isOutOfStock
                                                            ? 'opacity-50 grayscale cursor-not-allowed'
                                                            : 'cursor-pointer hover:border-navy hover:shadow-md'
                                                    }`}
                                                >
                                                    <div className="aspect-[4/3] bg-slate-100 relative overflow-hidden">
                                                        <div
                                                            className="absolute inset-0 bg-cover bg-center"
                                                            style={{ backgroundImage: `url('${group.img || ''}')` }}
                                                        />
                                                        <span className="absolute top-2 left-2 px-2 py-0.5 rounded-md bg-white/90 text-navy text-[10px] font-semibold">
                                                            {group.type}
                                                        </span>
                                                        <span
                                                            className={`absolute top-2 right-2 px-2 py-0.5 rounded-md text-[10px] font-semibold ${
                                                                isOutOfStock
                                                                    ? 'bg-red-600 text-white'
                                                                    : 'bg-emerald-600 text-white'
                                                            }`}
                                                        >
                                                            {isOutOfStock ? 'Esgotado' : `${totalAvail} disp.`}
                                                        </span>
                                                    </div>
                                                    <div className="p-3">
                                                        <h4 className="font-semibold text-navy text-[13px] truncate">{group.name}</h4>
                                                        <p className="text-[11px] text-slate-400 mt-0.5">Tam {group.size}</p>
                                                    </div>
                                                </div>
                                            );
                                        })}
                                        {productGroups.length === 0 && (
                                            <div className="col-span-full py-12 text-center text-slate-400 text-sm">
                                                Nenhum item encontrado nesta categoria.
                                            </div>
                                        )}
                                    </div>
                                </div>
                            )}

                            {/* ITEM VIEW */}
                            {viewMode === 'items' && (
                                <>
                                    <div className="flex flex-col gap-2.5 bg-white p-3 rounded-xl border border-slate-200 shrink-0">
                                        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
                                            <div className="relative flex-1">
                                                <span className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 text-[18px]">
                                                    search
                                                </span>
                                                <input
                                                    value={searchTerm}
                                                    onChange={e => setSearchTerm(e.target.value)}
                                                    type="text"
                                                    placeholder="Buscar peça por nome ou código..."
                                                    className="w-full h-9 pl-9 pr-3 rounded-lg border border-slate-200 bg-slate-50/70 focus:bg-white focus:border-slate-400 outline-none text-[13px]"
                                                />
                                            </div>
                                            <div className="h-9 px-3 rounded-lg bg-slate-100 border border-slate-200/70 flex items-center justify-center text-[12px] font-semibold text-navy tabular-nums whitespace-nowrap">
                                                {selectedItemIds.length} selecionado(s)
                                            </div>
                                        </div>
                                        <div className="flex gap-1.5 overflow-x-auto pb-0.5 no-scrollbar">
                                            {availableCategories.map(cat => (
                                                <button
                                                    key={cat}
                                                    type="button"
                                                    onClick={() => setCatFilter(cat)}
                                                    className={`h-8 px-3 rounded-lg text-[12px] font-medium transition-colors whitespace-nowrap border ${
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

                                    {/* Selected Items Strip (shows code + quick remove without hunting) */}
                                    {cartItems.length > 0 && (
                                        <div className="bg-white border border-slate-200 rounded-xl p-3 space-y-2 shrink-0">
                                            <div className="flex items-center justify-between">
                                                <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                                                    Peças incluídas neste contrato ({selectedItemIds.length})
                                                </span>
                                            </div>
                                            <div className="flex flex-wrap gap-2">
                                                {cartItems.map(item => {
                                                    const code = item.code || item.id.slice(-6).toUpperCase();
                                                    return (
                                                        <div
                                                            key={item.id}
                                                            className="inline-flex items-center gap-2 px-2.5 py-1.5 rounded-lg bg-slate-50 border border-slate-200 text-[12px]"
                                                        >
                                                            <span className="font-semibold text-navy">{item.name}</span>
                                                            <span className="text-[11px] text-slate-500 font-mono">
                                                                Cód. {code}
                                                            </span>
                                                            <span className="text-[11px] text-slate-500">
                                                                Tam {item.size} · {item.quantity}x
                                                            </span>
                                                            <button
                                                                type="button"
                                                                onClick={() =>
                                                                    setSelectedItemIds(prev =>
                                                                        prev.filter(id => id !== item.id)
                                                                    )
                                                                }
                                                                className="text-slate-400 hover:text-red-600 flex items-center"
                                                                title="Remover"
                                                            >
                                                                <span className="material-symbols-outlined text-[15px]">
                                                                    close
                                                                </span>
                                                            </button>
                                                        </div>
                                                    );
                                                })}
                                            </div>
                                        </div>
                                    )}

                                    <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3.5 pb-8">
                                        {productGroups.map(group => {
                                            const groupItemIds = group.allItems.map(i => i.id);
                                            const selectedInGroup = selectedItemIds.filter(id => groupItemIds.includes(id)).length;
                                            const totalAvail = group.availableQty;
                                            const isOutOfStock = totalAvail <= 0;

                                            return (
                                                <div
                                                    key={group.key}
                                                    className={`group relative bg-white rounded-xl border overflow-hidden transition-all flex flex-col ${
                                                        selectedInGroup > 0
                                                            ? 'border-navy ring-1 ring-navy'
                                                            : isOutOfStock
                                                            ? 'opacity-55 grayscale border-slate-200'
                                                            : 'border-slate-200/80 hover:border-slate-300'
                                                    }`}
                                                >
                                                    <div
                                                        className="aspect-[4/3] bg-slate-100 bg-cover bg-center relative"
                                                        style={{ backgroundImage: `url('${group.img}')` }}
                                                    >
                                                        {isOutOfStock && (
                                                            <div className="absolute inset-0 bg-white/60 flex items-center justify-center">
                                                                <span className="bg-red-600 text-white text-[10px] font-semibold px-2 py-0.5 rounded">
                                                                    Indisponível
                                                                </span>
                                                            </div>
                                                        )}

                                                        {!isOutOfStock && (
                                                            <div className="absolute inset-0 bg-slate-950/35 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-2.5 z-10">
                                                                <button
                                                                    type="button"
                                                                    onClick={e => {
                                                                        e.stopPropagation();
                                                                        adjustQuantity(group, -1);
                                                                    }}
                                                                    disabled={selectedInGroup === 0}
                                                                    className="size-8 rounded-lg bg-white text-navy flex items-center justify-center hover:bg-red-600 hover:text-white disabled:opacity-40 transition-colors"
                                                                >
                                                                    <span className="material-symbols-outlined text-[18px]">remove</span>
                                                                </button>
                                                                <span className="text-white font-bold text-lg tabular-nums min-w-[20px] text-center">
                                                                    {selectedInGroup}
                                                                </span>
                                                                <button
                                                                    type="button"
                                                                    onClick={e => {
                                                                        e.stopPropagation();
                                                                        adjustQuantity(group, 1);
                                                                    }}
                                                                    disabled={selectedInGroup >= totalAvail}
                                                                    className="size-8 rounded-lg bg-navy text-white flex items-center justify-center hover:bg-slate-800 disabled:opacity-40 transition-colors"
                                                                >
                                                                    <span className="material-symbols-outlined text-[18px]">add</span>
                                                                </button>
                                                            </div>
                                                        )}

                                                        {selectedInGroup > 0 && (
                                                            <div className="absolute top-2 right-2 px-2 py-0.5 rounded-md bg-navy text-white text-[10px] font-semibold tabular-nums z-20">
                                                                {selectedInGroup}x
                                                            </div>
                                                        )}
                                                    </div>

                                                    <div className="p-3 flex-1 flex flex-col justify-between">
                                                        <div>
                                                            <h4 className="font-semibold text-navy text-[13px] leading-snug line-clamp-2">
                                                                {group.name}
                                                            </h4>
                                                            <p className="text-[10.5px] text-slate-400 font-mono mt-0.5 truncate">
                                                                Cód. {group.code}
                                                            </p>
                                                        </div>
                                                        <div className="flex justify-between items-end mt-2 pt-2 border-t border-slate-100">
                                                            <div>
                                                                <p className="text-[10px] text-slate-400 font-medium">Tam {group.size}</p>
                                                                <p
                                                                    className={`text-[11px] font-semibold tabular-nums ${
                                                                        totalAvail > 0 ? 'text-emerald-600' : 'text-red-600'
                                                                    }`}
                                                                >
                                                                    {totalAvail} de{' '}
                                                                    {group.allItems.reduce((sum, i) => sum + (i.totalQuantity || 1), 0)} disp.
                                                                </p>
                                                            </div>
                                                            <p className="text-[12.5px] font-bold text-navy tabular-nums">
                                                                {new Intl.NumberFormat('pt-BR', {
                                                                    style: 'currency',
                                                                    currency: 'BRL'
                                                                }).format(
                                                                    (contractType === 'Venda'
                                                                        ? group.allItems[0].salePrice || group.price
                                                                        : group.price) || 0
                                                                )}
                                                            </p>
                                                        </div>
                                                    </div>

                                                    {selectedInGroup === 0 && !isOutOfStock && (
                                                        <div
                                                            onClick={() => adjustQuantity(group, 1)}
                                                            className="absolute inset-0 z-0 cursor-pointer"
                                                        />
                                                    )}
                                                </div>
                                            );
                                        })}
                                    </div>
                                </>
                            )}

                            {/* PACKAGE VIEW */}
                            {viewMode === 'packages' && (
                                <div className="h-full overflow-y-auto pb-8">
                                    {!selectedPackage ? (
                                        <div className="flex flex-col gap-3">
                                            {packages.map(pkg => (
                                                <div
                                                    key={pkg._id}
                                                    className="bg-white rounded-xl border border-slate-200/80 p-4 hover:border-navy transition-colors cursor-pointer group flex flex-col md:flex-row md:items-center gap-4"
                                                    onClick={() => {
                                                        if (autoFulfillPackageItems(pkg)) {
                                                            setSelectedPackage(pkg);
                                                        }
                                                    }}
                                                >
                                                    <div className="flex-1 min-w-[180px]">
                                                        <h3 className="text-sm font-bold text-navy">{pkg.name}</h3>
                                                        <p className="text-lg font-bold text-navy tabular-nums mt-0.5">
                                                            R$ {pkg.price.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                                                        </p>
                                                    </div>

                                                    <div className="flex-[2] flex flex-wrap gap-1.5 items-center">
                                                        {pkg.items_config.map((cfg, idx) => {
                                                            const catPrices = items
                                                                .filter(i => (i.type || '').toLowerCase() === (cfg.category || '').toLowerCase() && (i.price || 0) > 0)
                                                                .map(i => i.price);
                                                            const fallbackUnit = catPrices.length > 0
                                                                ? catPrices.reduce((a, b) => a + b, 0) / catPrices.length
                                                                : 0;
                                                            const unit = typeof cfg.unitPrice === 'number' ? cfg.unitPrice : fallbackUnit;

                                                            return (
                                                                <span
                                                                    key={idx}
                                                                    className="inline-flex items-center gap-1.5 bg-slate-50 px-2.5 py-1 rounded-md border border-slate-200 text-[11px] font-medium text-slate-700"
                                                                >
                                                                    <span>{cfg.itemName || cfg.category}</span>
                                                                    <span className="text-slate-400 font-semibold tabular-nums">×{cfg.quantity}</span>
                                                                    {unit > 0 && (
                                                                        <span className="text-slate-500 tabular-nums border-l border-slate-200 pl-1.5">
                                                                            R$ {unit.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}/un
                                                                        </span>
                                                                    )}
                                                                </span>
                                                            );
                                                        })}
                                                    </div>

                                                    <div className="flex justify-end shrink-0">
                                                        <span className="h-9 px-3.5 rounded-lg bg-navy text-white text-[12px] font-semibold flex items-center gap-1.5 group-hover:bg-slate-800 transition-colors">
                                                            <span className="material-symbols-outlined text-[16px]">add</span>
                                                            Selecionar
                                                        </span>
                                                    </div>
                                                </div>
                                            ))}
                                            {packages.length === 0 && (
                                                <div className="text-center py-12 text-slate-400">
                                                    <span className="material-symbols-outlined text-4xl text-slate-300 block mb-2">
                                                        inventory_2
                                                    </span>
                                                    <p className="text-sm">Nenhum pacote disponível.</p>
                                                </div>
                                            )}
                                        </div>
                                    ) : (
                                        <div className="space-y-4">
                                            <div className="bg-navy text-white p-4 rounded-xl flex justify-between items-center">
                                                <div>
                                                    <p className="text-white/60 text-[10px] font-semibold uppercase tracking-wider">
                                                        Pacote Selecionado
                                                    </p>
                                                    <h2 className="text-base font-bold">{selectedPackage.name}</h2>
                                                </div>
                                                <div className="text-right">
                                                    <p className="text-lg font-bold tabular-nums">
                                                        R$ {selectedPackage.price.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                                                    </p>
                                                    <button
                                                        type="button"
                                                        onClick={() => setSelectedPackage(null)}
                                                        className="text-xs text-white/80 hover:text-white underline"
                                                    >
                                                        Alterar pacote
                                                    </button>
                                                </div>
                                            </div>

                                            <div className="space-y-2.5">
                                                <h3 className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                                                    Itens do Pacote
                                                </h3>
                                                {selectedPackage.items_config.flatMap((cfg, cfgIdx) =>
                                                    Array.from({ length: cfg.quantity }).map((_, qtyIdx) => {
                                                        const globalSlotIndex =
                                                            selectedPackage.items_config
                                                                .slice(0, cfgIdx)
                                                                .reduce((sum, c) => sum + c.quantity, 0) + qtyIdx;

                                                        const selectedItemId = packageSlots[globalSlotIndex];
                                                        const selectedItem = selectedItemId
                                                            ? items.find(i => i.id === selectedItemId)
                                                            : null;

                                                        return (
                                                            <div
                                                                key={`${cfgIdx}-${qtyIdx}`}
                                                                className="bg-white border border-slate-200 rounded-xl p-3.5"
                                                            >
                                                                <div className="flex justify-between items-center mb-2">
                                                                    <h4 className="font-semibold text-navy text-xs">
                                                                        {cfg.category}{' '}
                                                                        <span className="text-slate-400 tabular-nums">#{qtyIdx + 1}</span>
                                                                    </h4>
                                                                    {selectedItem ? (
                                                                        <span className="text-[11px] bg-emerald-50 text-emerald-700 border border-emerald-200 px-2 py-0.5 rounded font-medium">
                                                                            Selecionado
                                                                        </span>
                                                                    ) : (
                                                                        <span className="text-[11px] bg-slate-100 px-2 py-0.5 rounded text-slate-500 font-medium">
                                                                            Pendente
                                                                        </span>
                                                                    )}
                                                                </div>

                                                                {selectedItem ? (
                                                                    <div className="flex items-center gap-3 bg-slate-50 p-2 rounded-lg border border-slate-200/80">
                                                                        <div
                                                                            className="size-10 bg-white rounded-md bg-cover bg-center border border-slate-200 shrink-0"
                                                                            style={{ backgroundImage: `url('${selectedItem.img || ''}')` }}
                                                                        />
                                                                        <div className="flex-1 min-w-0">
                                                                            <p className="font-semibold text-navy text-xs truncate">
                                                                                {selectedItem.name}
                                                                            </p>
                                                                            <p className="text-[11px] text-slate-500">
                                                                                Tam: {selectedItem.size}
                                                                            </p>
                                                                        </div>
                                                                        <button
                                                                            type="button"
                                                                            onClick={() => {
                                                                                const next = { ...packageSlots };
                                                                                delete next[globalSlotIndex];
                                                                                setPackageSlots(next);
                                                                            }}
                                                                            className="size-8 flex items-center justify-center text-red-500 hover:bg-red-50 rounded-lg transition-colors"
                                                                        >
                                                                            <span className="material-symbols-outlined text-[18px]">delete</span>
                                                                        </button>
                                                                    </div>
                                                                ) : (
                                                                    <button
                                                                        type="button"
                                                                        onClick={() => {
                                                                            setActiveSlotIndex(globalSlotIndex);
                                                                            setCatFilter(cfg.category || 'Todos');
                                                                            setViewMode('slot_selection');
                                                                        }}
                                                                        className="w-full p-2.5 bg-slate-50 rounded-lg border border-dashed border-slate-300 text-xs text-slate-500 hover:bg-slate-100 hover:border-navy hover:text-navy transition-colors flex items-center justify-center gap-1.5 font-medium"
                                                                    >
                                                                        <span className="material-symbols-outlined text-[16px]">add_circle</span>
                                                                        Selecionar {cfg.category}
                                                                    </button>
                                                                )}
                                                            </div>
                                                        );
                                                    })
                                                )}
                                            </div>
                                        </div>
                                    )}
                                </div>
                            )}
                        </div>
                    )}

                    {/* Step 3: Review & Payment */}
                    {step === 3 && (
                        <div className="flex flex-col lg:flex-row gap-6 animate-in fade-in duration-200">
                            <div className="flex-1 space-y-5">
                                {selectedPackage && (
                                    <div className="bg-white rounded-xl border border-slate-200/80 p-4 space-y-3">
                                        <div className="flex justify-between items-center">
                                            <div>
                                                <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                                                    Pacote Selecionado
                                                </p>
                                                <h4 className="font-bold text-navy text-sm">{selectedPackage.name}</h4>
                                            </div>
                                            <p className="text-base font-bold text-navy tabular-nums">
                                                R$ {selectedPackage.price.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                                            </p>
                                        </div>
                                        <div className="grid grid-cols-2 md:grid-cols-3 gap-2 pt-2 border-t border-slate-100">
                                            {Object.values(packageSlots).map((itemId, idx) => {
                                                const item = items.find(i => i.id === itemId);
                                                if (!item) return null;
                                                return (
                                                    <div
                                                        key={`${itemId}-${idx}`}
                                                        className="flex items-center gap-2 bg-slate-50 p-2 rounded-lg border border-slate-100"
                                                    >
                                                        <div
                                                            className="size-8 rounded bg-white bg-cover bg-center border border-slate-200 shrink-0"
                                                            style={{ backgroundImage: `url('${item.img}')` }}
                                                        />
                                                        <div className="min-w-0">
                                                            <p className="text-[11px] font-semibold text-navy truncate">{item.name}</p>
                                                            <p className="text-[10px] text-slate-400">Tam {item.size}</p>
                                                        </div>
                                                    </div>
                                                );
                                            })}
                                        </div>
                                    </div>
                                )}

                                <div className="space-y-3">
                                    <h3 className="text-[11px] font-semibold uppercase tracking-[0.08em] text-slate-400">
                                        {selectedPackage ? 'Itens Adicionais (Avulsos)' : 'Itens Selecionados'}
                                    </h3>

                                    {cartItems.length === 0 && selectedPackage ? (
                                        <div className="p-6 text-center bg-white rounded-xl border border-dashed border-slate-200 text-slate-400 text-xs">
                                            Nenhum item adicional selecionado.
                                        </div>
                                    ) : (
                                        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
                                            {cartItems.map(item => (
                                                <div
                                                    key={item.id}
                                                    className="group relative bg-white rounded-xl border border-slate-200/80 overflow-hidden flex flex-col"
                                                >
                                                    <div
                                                        className="aspect-[4/3] bg-slate-100 bg-cover bg-center relative"
                                                        style={{ backgroundImage: `url('${item.img}')` }}
                                                    >
                                                        {item.quantity > 1 && (
                                                            <span className="absolute top-2 left-2 px-1.5 py-0.5 rounded bg-navy text-white text-[10px] font-semibold tabular-nums">
                                                                {item.quantity}x
                                                            </span>
                                                        )}
                                                        <button
                                                            type="button"
                                                            onClick={() => {
                                                                const index = selectedItemIds.indexOf(item.id);
                                                                if (index > -1) {
                                                                    setSelectedItemIds(prev => {
                                                                        const next = [...prev];
                                                                        next.splice(index, 1);
                                                                        return next;
                                                                    });
                                                                    setSaleItemIds(prevSales => {
                                                                        const saleIdx = prevSales.indexOf(item.id);
                                                                        if (saleIdx > -1) {
                                                                            const nextSales = [...prevSales];
                                                                            nextSales.splice(saleIdx, 1);
                                                                            return nextSales;
                                                                        }
                                                                        return prevSales;
                                                                    });
                                                                }
                                                            }}
                                                            className="absolute top-2 right-2 size-7 rounded-md bg-white/90 text-red-600 hover:bg-red-600 hover:text-white opacity-0 group-hover:opacity-100 transition-all flex items-center justify-center"
                                                            title="Remover item"
                                                        >
                                                            <span className="material-symbols-outlined text-[16px]">remove</span>
                                                        </button>
                                                    </div>
                                                    <div className="p-3 space-y-2">
                                                        <h4 className="font-semibold text-navy text-xs truncate">{item.name}</h4>
                                                        <div className="flex justify-between items-center">
                                                            <span className="px-1.5 py-0.5 bg-slate-100 rounded text-[10px] font-medium text-slate-600">
                                                                Tam {item.size}
                                                            </span>
                                                            <button
                                                                type="button"
                                                                onClick={() => toggleSaleItem(item.id)}
                                                                className={`px-2 py-0.5 rounded text-[10px] font-semibold border transition-colors ${
                                                                    saleItemIds.includes(item.id)
                                                                        ? 'bg-amber-50 text-amber-700 border-amber-200'
                                                                        : 'bg-blue-50 text-blue-700 border-blue-200'
                                                                }`}
                                                            >
                                                                {saleItemIds.includes(item.id) ? 'Venda' : 'Aluguel'}
                                                            </button>
                                                        </div>
                                                        <div className="flex justify-between items-center pt-1.5 border-t border-slate-100 text-xs">
                                                            <span className="text-slate-400">Subtotal</span>
                                                            <span className="font-bold text-navy tabular-nums">
                                                                {new Intl.NumberFormat('pt-BR', {
                                                                    style: 'currency',
                                                                    currency: 'BRL'
                                                                }).format(
                                                                    (saleItemIds.includes(item.id)
                                                                        ? item.salePrice || item.price || 0
                                                                        : item.price || 0) * item.quantity
                                                                )}
                                                            </span>
                                                        </div>
                                                    </div>
                                                </div>
                                            ))}
                                        </div>
                                    )}
                                </div>

                                {contractType === 'Aluguel' && (
                                    <div className="bg-white rounded-xl border border-slate-200/80 p-5 space-y-4">
                                        <h3 className="text-sm font-bold text-navy flex items-center gap-2">
                                            <span className="material-symbols-outlined text-[18px] text-slate-500">straighten</span>
                                            Prova e Medidas
                                        </h3>

                                        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                                            <div className="space-y-3">
                                                <div>
                                                    <label className={labelClass}>Data da Prova</label>
                                                    <div className="flex gap-2">
                                                        <input
                                                            type="date"
                                                            value={fittingDate}
                                                            onChange={e => setFittingDate(e.target.value)}
                                                            className={`${inputClass} flex-1 tabular-nums`}
                                                        />
                                                        <input
                                                            type="time"
                                                            value={fittingTime}
                                                            onChange={e => setFittingTime(e.target.value)}
                                                            className={`${inputClass} w-28 tabular-nums`}
                                                        />
                                                    </div>
                                                </div>

                                                <div className="p-3 bg-slate-50 rounded-lg border border-slate-200/70 flex items-start gap-2">
                                                    <span className="material-symbols-outlined text-slate-400 text-[16px] mt-0.5">info</span>
                                                    <p className="text-[11px] text-slate-500 leading-relaxed">
                                                        A prova garante o ajuste ideal das peças antes da retirada.
                                                    </p>
                                                </div>
                                            </div>

                                            <div>
                                                <label className={labelClass}>
                                                    Resumo de Medidas ({selectedClient?.profileType || newClient.profileType || 'Legado'})
                                                </label>
                                                <div className="grid grid-cols-2 gap-1.5">
                                                    {(selectedClient?.profileType === 'Debutante' || (!selectedClient && newClient.profileType === 'Debutante')
                                                        ? DEBUTANTE_FIELDS
                                                        : selectedClient?.profileType === 'Comum' || (!selectedClient && newClient.profileType === 'Comum')
                                                        ? COMMON_FIELDS
                                                        : LEGACY_FIELDS
                                                    ).map(m => (
                                                        <div
                                                            key={m.k}
                                                            className="flex justify-between items-center px-2.5 py-1.5 bg-slate-50/70 rounded-lg border border-slate-100"
                                                        >
                                                            <span className="text-[10px] font-medium text-slate-500">{m.l}</span>
                                                            <input
                                                                value={contractMeasurements?.[m.k] || ''}
                                                                onChange={e =>
                                                                    setContractMeasurements({
                                                                        ...contractMeasurements,
                                                                        [m.k]: e.target.value
                                                                    })
                                                                }
                                                                className="w-12 text-right bg-transparent border-b border-slate-200 focus:border-navy outline-none text-xs font-semibold text-navy tabular-nums"
                                                                placeholder="--"
                                                            />
                                                        </div>
                                                    ))}
                                                </div>
                                            </div>
                                        </div>
                                    </div>
                                )}
                            </div>

                            {/* Right Summary Column */}
                            <div className="w-full lg:w-80 space-y-4 shrink-0">
                                {/* Client Integrity Card */}
                                <div
                                    className={`rounded-xl border p-4 ${
                                        isClientValid
                                            ? 'bg-emerald-50/70 border-emerald-200'
                                            : 'bg-red-50/70 border-red-200'
                                    }`}
                                >
                                    <div className="flex items-start gap-3">
                                        <span
                                            className={`material-symbols-outlined text-[20px] shrink-0 ${
                                                isClientValid ? 'text-emerald-600' : 'text-red-600'
                                            }`}
                                        >
                                            {isClientValid ? 'verified' : 'gpp_bad'}
                                        </span>
                                        <div>
                                            <h4
                                                className={`font-semibold text-xs mb-1 ${
                                                    isClientValid ? 'text-emerald-800' : 'text-red-800'
                                                }`}
                                            >
                                                {isClientValid ? 'Cadastro Completo' : 'Cadastro Incompleto'}
                                            </h4>
                                            {isClientValid ? (
                                                <p className="text-[11px] text-emerald-700 leading-relaxed">
                                                    Todos os dados obrigatórios do cliente estão preenchidos.
                                                </p>
                                            ) : (
                                                <div className="text-[11px] text-red-700 leading-relaxed space-y-2 w-full">
                                                    <div className="flex items-center justify-between gap-2">
                                                        <p>Complete para formalizar o contrato:</p>
                                                        {selectedClient && (
                                                            <button
                                                                type="button"
                                                                onClick={() => {
                                                                    setMissingClientPatch({ ...selectedClient });
                                                                    setIsEditingMissingClient(prev => !prev);
                                                                }}
                                                                className="text-[11px] font-semibold text-navy bg-white border border-red-200 px-2 py-0.5 rounded-md hover:bg-red-50 transition-colors"
                                                            >
                                                                {isEditingMissingClient ? 'Fechar edição' : 'Completar agora'}
                                                            </button>
                                                        )}
                                                    </div>
                                                    {!isEditingMissingClient ? (
                                                        <div className="flex flex-wrap gap-1">
                                                            {missingFields.map(f => (
                                                                <span
                                                                    key={f.key}
                                                                    className="px-1.5 py-0.5 bg-red-100 border border-red-200 rounded text-[10px] font-semibold"
                                                                >
                                                                    {f.label}
                                                                </span>
                                                            ))}
                                                        </div>
                                                    ) : (
                                                        <div className="bg-white rounded-lg border border-red-200 p-2.5 space-y-2 text-navy">
                                                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                                                {missingFields.map(f => (
                                                                    <div key={f.key}>
                                                                        <label className="block text-[10px] font-semibold text-slate-500 uppercase mb-0.5">
                                                                            {f.label}
                                                                        </label>
                                                                        <input
                                                                            type={f.key === 'birthDate' ? 'date' : f.key === 'email' ? 'email' : 'text'}
                                                                            value={(missingClientPatch[f.key as keyof Client] as string) || ''}
                                                                            onChange={async e => {
                                                                                const val =
                                                                                    f.key === 'cpf'
                                                                                        ? maskCPF(e.target.value)
                                                                                        : f.key === 'zip'
                                                                                        ? maskCEP(e.target.value)
                                                                                        : e.target.value;
                                                                                setMissingClientPatch(prev => ({
                                                                                    ...prev,
                                                                                    [f.key]: val
                                                                                }));
                                                                                if (f.key === 'zip' && val.replace(/\D/g, '').length === 8) {
                                                                                    const addr = await viaCepAPI.getAddress(val.replace(/\D/g, ''));
                                                                                    if (addr) {
                                                                                        setMissingClientPatch(prev => ({
                                                                                            ...prev,
                                                                                            zip: val,
                                                                                            address: addr.address || prev.address,
                                                                                            neighborhood: addr.neighborhood || prev.neighborhood,
                                                                                            city: addr.city || prev.city,
                                                                                            state: addr.state || prev.state
                                                                                        }));
                                                                                    }
                                                                                }
                                                                            }}
                                                                            className="w-full h-8 px-2 rounded border border-slate-200 text-[12px] text-navy outline-none focus:border-navy"
                                                                        />
                                                                    </div>
                                                                ))}
                                                            </div>
                                                            <button
                                                                type="button"
                                                                disabled={isSavingMissingClient}
                                                                onClick={async () => {
                                                                    if (!selectedClient) return;
                                                                    setIsSavingMissingClient(true);
                                                                    try {
                                                                        const merged: Client = {
                                                                            ...selectedClient,
                                                                            ...missingClientPatch
                                                                        };
                                                                        await updateClient(merged);
                                                                        setSelectedClient(merged);
                                                                        setIsEditingMissingClient(false);
                                                                        showToast('success', 'Cadastro do cliente atualizado!');
                                                                    } catch {
                                                                        showToast('error', 'Erro ao atualizar cliente.');
                                                                    } finally {
                                                                        setIsSavingMissingClient(false);
                                                                    }
                                                                }}
                                                                className="w-full h-8 rounded-md bg-navy text-white text-[11.5px] font-semibold hover:bg-slate-800 disabled:opacity-50"
                                                            >
                                                                {isSavingMissingClient ? 'Salvando...' : 'Salvar dados no CRM'}
                                                            </button>
                                                        </div>
                                                    )}
                                                </div>
                                            )}
                                        </div>
                                    </div>
                                </div>

                                {/* Financial Summary */}
                                <div className="bg-white rounded-xl border border-slate-200/80 p-5 space-y-4">
                                    <h3 className="font-bold text-navy text-sm flex items-center gap-2">
                                        <span className="material-symbols-outlined text-[18px] text-slate-500">payments</span>
                                        Resumo Financeiro
                                    </h3>

                                    <div className="space-y-2 text-[13px]">
                                        {selectedPackage && (
                                            <div className="flex justify-between text-navy font-medium">
                                                <span>Subtotal Pacote</span>
                                                <span className="tabular-nums">
                                                    R$ {selectedPackage.price.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                                                </span>
                                            </div>
                                        )}
                                        {cartItems.length > 0 && (
                                            <div className="flex justify-between text-slate-600">
                                                <span>Itens Avulsos ({cartItems.length})</span>
                                                <span className="font-medium text-navy tabular-nums">
                                                    R${' '}
                                                    {selectedItemIds
                                                        .reduce((acc, id) => {
                                                            const item = items.find(i => i.id === id);
                                                            const isSale = saleItemIds.includes(id);
                                                            return acc + (isSale ? item?.salePrice || item?.price || 0 : item?.price || 0);
                                                        }, 0)
                                                        .toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                                                </span>
                                            </div>
                                        )}
                                        <div className="flex justify-between items-center text-slate-600">
                                            <span>Desconto</span>
                                            <div className="flex items-center gap-1 w-24">
                                                <span className="text-slate-400 text-xs">R$</span>
                                                <input
                                                    type="number"
                                                    value={discount}
                                                    onChange={e => setDiscount(e.target.value)}
                                                    className="w-full text-right border-b border-slate-300 focus:border-navy outline-none py-0.5 font-semibold text-navy tabular-nums"
                                                />
                                            </div>
                                        </div>
                                        <div className="pt-2.5 border-t border-slate-100 flex justify-between text-base font-bold text-navy">
                                            <span>Total do Contrato</span>
                                            <span className="tabular-nums">
                                                R$ {total.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                                            </span>
                                        </div>
                                    </div>

                                    {contractType === 'Aluguel' ? (
                                        <div className="p-3.5 bg-slate-50 rounded-xl border border-slate-200/80 space-y-3">
                                            <div>
                                                <div className="flex justify-between items-center mb-1.5 gap-2">
                                                    <label className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                                                        Valor da Entrada
                                                    </label>
                                                    <div className="flex items-center gap-1">
                                                        <button
                                                            type="button"
                                                            onClick={() =>
                                                                setPaidAmount(
                                                                    Math.round(total * (isFirstRental ? 0.6 : 0.5) * 100) / 100
                                                                )
                                                            }
                                                            className="text-[11px] font-semibold bg-white border border-slate-200 text-navy px-2 py-0.5 rounded-md hover:bg-slate-100 transition-colors"
                                                        >
                                                            {isFirstRental ? 'Sugerir 60%' : 'Sugerir 50%'}
                                                        </button>
                                                        <button
                                                            type="button"
                                                            onClick={() => setPaidAmount(total)}
                                                            className="text-[11px] font-semibold bg-white border border-slate-200 text-emerald-700 px-2 py-0.5 rounded-md hover:bg-emerald-50 transition-colors"
                                                        >
                                                            100%
                                                        </button>
                                                    </div>
                                                </div>
                                                <div className="relative">
                                                    <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 font-medium text-xs">
                                                        R$
                                                    </span>
                                                    <input
                                                        type="number"
                                                        value={paidAmount || ''}
                                                        onChange={e => setPaidAmount(parseFloat(e.target.value) || 0)}
                                                        className="w-full h-9 pl-9 pr-3 bg-white border border-slate-200 rounded-lg focus:border-slate-400 outline-none font-semibold text-navy text-sm tabular-nums"
                                                        placeholder="0,00"
                                                    />
                                                </div>
                                            </div>

                                            <div>
                                                <label className={labelClass}>Forma de Pagamento</label>
                                                <div className="grid grid-cols-2 gap-1.5">
                                                    {['Pix', 'Dinheiro', 'Crédito', 'Débito', 'Link'].map(method => (
                                                        <button
                                                            key={method}
                                                            type="button"
                                                            onClick={() => setPaymentMethod(method)}
                                                            className={`h-8 px-2.5 rounded-lg text-[12px] font-medium border transition-colors flex items-center justify-center gap-1.5 ${
                                                                paymentMethod === method
                                                                    ? 'bg-navy border-navy text-white'
                                                                    : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                                                            }`}
                                                        >
                                                            {method}
                                                        </button>
                                                    ))}
                                                </div>
                                            </div>
                                        </div>
                                    ) : (
                                        <div className="space-y-3">
                                            <div>
                                                <label className={labelClass}>Forma de Pagamento (Venda Total)</label>
                                                <div className="grid grid-cols-2 gap-1.5">
                                                    {['Pix', 'Dinheiro', 'Crédito', 'Débito', 'Link'].map(method => (
                                                        <button
                                                            key={method}
                                                            type="button"
                                                            onClick={() => {
                                                                setPaymentMethod(method);
                                                                setPaidAmount(total);
                                                            }}
                                                            className={`h-8 px-2.5 rounded-lg text-[12px] font-medium border transition-colors flex items-center justify-center ${
                                                                paymentMethod === method
                                                                    ? 'bg-navy border-navy text-white'
                                                                    : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                                                            }`}
                                                        >
                                                            {method}
                                                        </button>
                                                    ))}
                                                </div>
                                            </div>
                                            <div className="p-3 bg-emerald-50 rounded-lg border border-emerald-200 flex items-center gap-2">
                                                <span className="material-symbols-outlined text-emerald-600 text-[18px]">check_circle</span>
                                                <p className="text-[11px] font-semibold text-emerald-800">
                                                    Venda Definitiva: valor total faturado.
                                                </p>
                                            </div>
                                        </div>
                                    )}

                                    {contractType === 'Aluguel' && (
                                        <div className="flex justify-between items-center px-3 py-2.5 bg-red-50/70 text-red-700 rounded-lg border border-red-200">
                                            <span className="text-xs font-medium">Saldo Remanescente</span>
                                            <span className="text-sm font-bold tabular-nums">
                                                R$ {(total - (paidAmount || 0)).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                                            </span>
                                        </div>
                                    )}

                                    <div>
                                        <label className={labelClass}>Observações Internas</label>
                                        <textarea
                                            value={notes}
                                            onChange={e => setNotes(e.target.value)}
                                            rows={2}
                                            className="w-full p-2.5 rounded-lg border border-slate-200 text-xs text-navy focus:border-slate-400 outline-none resize-none bg-slate-50/70 focus:bg-white"
                                            placeholder="Ex: Cliente virá com stylist..."
                                        />
                                    </div>
                                </div>
                            </div>
                        </div>
                    )}
                </div>

                {/* Footer Actions */}
                <div className="px-6 py-3.5 border-t border-slate-100 bg-slate-50/60 flex justify-between items-center shrink-0">
                    <button
                        type="button"
                        onClick={step === 1 ? onClose : handleBack}
                        className="h-9 px-4 rounded-lg border border-slate-200 bg-white text-[12.5px] font-medium text-slate-600 hover:bg-slate-50 transition-colors"
                    >
                        {step === 1 ? 'Cancelar' : 'Voltar'}
                    </button>

                    <div className="flex items-center gap-2">
                        {step === 1 && selectedItemIds.length > 0 && (
                            <button
                                type="button"
                                onClick={() => handleNext(2)}
                                disabled={
                                    isCreatingNewClient
                                        ? !newClient.name || !newClient.phone
                                        : contractType === 'Aluguel'
                                        ? !startDate || !endDate || !clientId
                                        : !eventDate || !clientId
                                }
                                className="h-9 px-3.5 rounded-lg border border-slate-200 bg-white text-[12.5px] font-semibold text-navy hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                            >
                                Adicionar mais peças
                            </button>
                        )}
                        <button
                            type="button"
                            onClick={() =>
                                step === 3
                                    ? handlePreFinish()
                                    : step === 1 && selectedItemIds.length > 0
                                    ? handleNext(3)
                                    : handleNext()
                            }
                            disabled={
                                (step === 1 &&
                                    (isCreatingNewClient
                                        ? !newClient.name || !newClient.phone
                                        : contractType === 'Aluguel'
                                        ? !startDate || !endDate || !clientId
                                        : !eventDate || !clientId)) ||
                                (step === 2 && selectedItemIds.length === 0 && !selectedPackage)
                            }
                            className="h-9 px-4 rounded-lg bg-navy text-white text-[12.5px] font-semibold hover:bg-slate-800 disabled:bg-slate-200 disabled:text-slate-400 disabled:cursor-not-allowed transition-colors flex items-center gap-1.5"
                        >
                            {step === 3
                                ? 'Confirmar Reserva'
                                : step === 1 && selectedItemIds.length > 0
                                ? 'Ir para Revisão'
                                : 'Próximo Passo'}
                            {step !== 3 && <span className="material-symbols-outlined text-[16px]">arrow_forward</span>}
                        </button>
                    </div>
                </div>
            </div>

            {/* Signature Reminder Modal */}
            {showReminder && (
                <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/40 backdrop-blur-[2px] p-4 animate-in fade-in duration-200">
                    <div className="bg-white w-full max-w-sm rounded-xl border border-slate-200 p-6 shadow-2xl animate-in zoom-in-95 duration-200">
                        <div className="size-10 bg-slate-100 border border-slate-200 text-navy rounded-xl flex items-center justify-center mb-4">
                            <span className="material-symbols-outlined text-[20px]">ink_pen</span>
                        </div>
                        <h3 className="text-base font-bold text-navy mb-1">Reserva Criada</h3>
                        <p className="text-[13px] text-slate-500 mb-5 leading-relaxed">
                            Não esqueça de colher a assinatura do cliente para formalizar o contrato.
                        </p>

                        <div className="flex flex-col gap-2">
                            <button
                                type="button"
                                onClick={() => handleFinalize(true)}
                                className="w-full h-9 rounded-lg text-[12.5px] font-semibold bg-navy text-white hover:bg-slate-800 transition-colors flex items-center justify-center gap-1.5"
                            >
                                <span className="material-symbols-outlined text-[16px]">description</span>
                                Ir para Assinatura (Contrato)
                            </button>
                            <button
                                type="button"
                                onClick={() => handleFinalize(false)}
                                className="w-full h-9 rounded-lg text-[12.5px] font-medium border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 transition-colors"
                            >
                                Apenas Salvar e Fechar
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
