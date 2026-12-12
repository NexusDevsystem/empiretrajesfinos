import React, { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import { Item, Contract, Client, ContractStatus, Appointment, Transaction, Employee } from '../types';
import {
    authAPI,
    itemsAPI,
    clientsAPI,
    contractsAPI,
    appointmentsAPI,
    transactionsAPI,
    employeesAPI,
    notificationsAPI,
    settingsAPI
} from '../services/api';
import { parseCalendarDate, addDaysLocal } from '../utils/dateUtils';

interface AuthUser {
    id: string;
    email: string;
    full_name: string;
    role: string;
}

interface AppContextType {
    items: Item[];
    contracts: Contract[];
    clients: Client[];
    appointments: Appointment[];
    transactions: Transaction[];
    employees: Employee[];

    addItem: (item: Item) => Promise<void>;
    updateItemStatus: (itemId: string, status: Item['status'], loc?: string) => Promise<void>;
    updateItem: (itemId: string, data: Partial<Item>) => Promise<void>;
    deleteItem: (itemId: string) => Promise<void>;

    addContract: (contract: Contract) => Promise<Contract>;
    updateContractStatus: (contractId: string, status: ContractStatus) => Promise<void>;
    updateContract: (contractId: string, data: Partial<Contract>) => Promise<void>;
    deleteContract: (contractId: string) => Promise<void>;

    addClient: (client: Client) => Promise<Client>;
    updateClient: (client: Client) => Promise<void>;
    deleteClient: (clientId: string) => Promise<void>;

    addAppointment: (appointment: Appointment) => Promise<void>;
    updateAppointment: (appointment: Appointment) => Promise<void>;
    deleteAppointment: (appointmentId: string) => Promise<void>;

    addTransaction: (transaction: Transaction) => Promise<void>;
    updateTransaction: (transactionId: string, data: Partial<Transaction>) => Promise<void>;
    deleteTransaction: (transactionId: string) => Promise<void>;

    addEmployee: (employee: Employee) => Promise<void>;
    updateEmployee: (employee: Employee) => Promise<void>;
    deleteEmployee: (employeeId: string) => Promise<void>;

    isItemAvailable: (itemId: string, startDate: string, endDate: string, excludeContractId?: string) => boolean;

    currentView: string;
    navigateTo: (view: string) => void;
    showWizard: boolean;
    closeWizard: () => void;

    user: AuthUser | null;
    profile: any;
    signIn: (email: string, password: string) => Promise<void>;
    signUp: (email: string, password: string, full_name: string) => Promise<void>;
    signOut: () => Promise<void>;
    isLoading: boolean;

    storeSettings: any;
    updateStoreSettings: (settings: any) => Promise<void>;

    notifications: any[];
    unreadCount: number;
    markAsRead: (id: string) => Promise<void>;
    markAllRead: () => Promise<void>;
    addNotification: (notification: any) => Promise<void>;
    selectedContractId: string | null;
    setSelectedContractId: (id: string | null) => void;
    wizardInitialData: WizardInitialData | null;
    openWizard: (initialData?: WizardInitialData) => void;
}

const AppContext = createContext<AppContextType | undefined>(undefined);

export interface WizardInitialData {
    clientId?: string;
    clientName?: string;
    startDate?: string;
    endDate?: string;
    eventDate?: string;
    eventType?: string;
    contractType?: 'Aluguel' | 'Venda';
    itemIds?: string[];
    notes?: string;
    appointmentId?: string;
}

const mapItemFromDB = (db: any): Item => ({
    id: db._id || db.id,
    name: db.name || '',
    type: db.type || '',
    size: db.size || '',
    color: db.color || '',
    price: db.rental_price ?? 0,
    salePrice: db.sale_price,
    status: db.status || 'Disponível',
    statusColor: db.status_color || 'primary',
    img: db.image_url || '',
    loc: db.location || '',
    code: db.code || '',
    note: db.notes || '',
    totalQuantity: db.total_quantity,
    availableQuantity: db.available_quantity,
    rentedUnits: db.rented_units
});

const mapItemToDB = (item: Partial<Item>) => {
    const out: Record<string, any> = {};
    if (item.name !== undefined) out.name = item.name;
    if (item.type !== undefined) out.type = item.type;
    if (item.size !== undefined) out.size = item.size;
    if (item.color !== undefined) out.color = item.color;
    if (item.price !== undefined) out.rental_price = item.price;
    if (item.salePrice !== undefined) out.sale_price = item.salePrice;
    if (item.status !== undefined) out.status = item.status;
    if (item.statusColor !== undefined) out.status_color = item.statusColor;
    if (item.img !== undefined) out.image_url = item.img;
    if (item.totalQuantity !== undefined) out.total_quantity = item.totalQuantity;
    if (item.availableQuantity !== undefined) out.available_quantity = item.availableQuantity;
    if (item.rentedUnits !== undefined) out.rented_units = item.rentedUnits;
    if (item.loc !== undefined) out.location = item.loc;
    if (item.code !== undefined) out.code = item.code;
    if (item.note !== undefined) out.notes = item.note;
    return out;
};

const mapClientFromDB = (db: any): Client => ({
    id: db._id || db.id,
    name: db.name || '',
    email: db.email || '',
    phone: db.phone || '',
    cpf: db.cpf,
    rg: db.rg,
    address: db.address_street,
    number: db.address_number,
    neighborhood: db.address_neighborhood,
    city: db.address_city,
    state: db.address_state,
    zip: db.address_zip,
    birthDate: db.birth_date,
    profileType: db.profile_type,
    measurements: db.measurements,
    img: ''
});

const mapAppointmentFromDB = (db: any): Appointment => ({
    id: db.id || db._id,
    clientId: db.clientId,
    clientName: db.clientName,
    contractId: db.contractId,
    date: db.date
        ? typeof db.date === 'string'
            ? db.date.split('T')[0]
            : new Date(db.date).toISOString().split('T')[0]
        : '',
    time: db.time,
    type: db.type,
    notes: db.notes,
    status: db.status
});

const mapClientToDB = (client: Client) => ({
    name: client.name,
    email: client.email,
    phone: client.phone,
    cpf: client.cpf || null,
    rg: client.rg,
    address_street: client.address,
    address_number: client.number,
    address_neighborhood: client.neighborhood,
    address_city: client.city,
    address_state: client.state,
    address_zip: client.zip,
    birth_date: client.birthDate || null,
    profile_type: client.profileType,
    measurements: client.measurements
});

const DEFAULT_SETTINGS = {
    store_name: 'Empire Trajes Finos',
    store_cnpj: '52.377.689/0001-71',
    store_address: 'Av. Transmangueirão, Belém - PA',
    store_phone: '(91) 98428-7746',
    store_email: 'empiretrajesfinos@gmail.com',
    store_instagram: '@empiretrajesfinos',
    monthly_goal: 15000,
    delay_alerts: true
};

export function AppProvider({ children }: { children: ReactNode }) {
    const [items, setItems] = useState<Item[]>([]);
    const [contracts, setContracts] = useState<Contract[]>([]);
    const [clients, setClients] = useState<Client[]>([]);
    const [appointments, setAppointments] = useState<Appointment[]>([]);
    const [transactions, setTransactions] = useState<Transaction[]>([]);
    const [employees, setEmployees] = useState<Employee[]>([]);
    const [currentView, setCurrentView] = useState(() => {
        if (typeof window !== 'undefined') {
            return localStorage.getItem('empire_trajes_last_view') || 'dashboard';
        }
        return 'dashboard';
    });
    const [selectedContractId, setSelectedContractId] = useState<string | null>(null);
    const [showWizard, setShowWizard] = useState(false);
    const [wizardInitialData, setWizardInitialData] = useState<WizardInitialData | null>(null);
    const [user, setUser] = useState<AuthUser | null>(null);
    const [profile, setProfile] = useState<any>(null);
    const [isLoading, setIsLoading] = useState(true);
    const [storeSettings, setStoreSettings] = useState<any>(DEFAULT_SETTINGS);
    const [notifications, setNotifications] = useState<any[]>([]);

    const unreadCount = notifications.filter(n => !n.read).length;

    const resetSessionState = () => {
        setUser(null);
        setProfile(null);
        setItems([]);
        setClients([]);
        setContracts([]);
        setAppointments([]);
        setTransactions([]);
        setEmployees([]);
        setNotifications([]);
        setSelectedContractId(null);
        setWizardInitialData(null);
        setShowWizard(false);
        setCurrentView('dashboard');
    };

    // Monitor for pending payables & overdue rental returns and generate alerts
    useEffect(() => {
        if (storeSettings?.delay_alerts === false) return;
        const today = parseCalendarDate(new Date());
        if (!today || !user) return;

        const isFinanceStaff = user.role === 'admin' || user.role === 'gerente';

        setNotifications(prev => {
            const currentNotifs = [...prev];
            let hasChanges = false;
            const nowIso = new Date().toISOString();

            if (isFinanceStaff && transactions.length > 0) {
                transactions.forEach(t => {
                    if (t.type === 'expense' && t.status === 'pendente' && t.dueDate) {
                        const dueDate = parseCalendarDate(t.dueDate);
                        if (!dueDate) return;

                        const diffDays = Math.round((dueDate.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
                        const alertId = `debt-${t.id}`;
                        if (currentNotifs.some(n => n.id === alertId)) return;

                        if (diffDays <= 3 && diffDays >= 0) {
                            currentNotifs.unshift({
                                id: alertId,
                                title: diffDays === 0 ? 'Vence Hoje!' : 'Vencimento Próximo',
                                message: `A conta "${t.description}" de R$ ${t.amount.toLocaleString('pt-BR', { minimumFractionDigits: 2 })} vence ${diffDays === 0 ? 'hoje' : `em ${diffDays} dias`}.`,
                                type: 'warning',
                                date: nowIso,
                                created_at: nowIso,
                                link: '/payables',
                                read: false
                            });
                            hasChanges = true;
                        } else if (diffDays < 0) {
                            currentNotifs.unshift({
                                id: alertId,
                                title: 'Conta em Atraso',
                                message: `A conta "${t.description}" de R$ ${t.amount.toLocaleString('pt-BR', { minimumFractionDigits: 2 })} venceu em ${dueDate.toLocaleDateString('pt-BR')}.`,
                                type: 'error',
                                date: nowIso,
                                created_at: nowIso,
                                link: '/payables',
                                read: false
                            });
                            hasChanges = true;
                        }
                    }
                });
            }

            if (contracts.length > 0) {
                contracts.forEach(c => {
                    if (c.contractType === 'Venda' || c.status !== 'Ativo') return;
                    const endDate = parseCalendarDate(c.endDate || c.eventDate);
                    if (!endDate || endDate >= today) return;

                    const alertId = `overdue-contract-${c.id}`;
                    const alreadyHasServerOrLocal = currentNotifs.some(
                        n => n.id === alertId || n.link === `/contracts/${c.id}`
                    );
                    if (alreadyHasServerOrLocal) return;

                    const code = c.customId || (c.number ? `CN-${c.number}` : c.id.slice(-6).toUpperCase());
                    currentNotifs.unshift({
                        id: alertId,
                        title: 'Devolução em Atraso',
                        message: `Contrato ${code} (${c.clientName || 'Cliente'}) com retorno previsto para ${endDate.toLocaleDateString('pt-BR')}.`,
                        type: 'error',
                        date: nowIso,
                        created_at: nowIso,
                        link: `/contracts/${c.id}`,
                        read: false
                    });
                    hasChanges = true;
                });
            }

            return hasChanges ? currentNotifs : prev;
        });
    }, [transactions, contracts, user, storeSettings?.delay_alerts]);

    // Listen to global 401 unauthorized events
    useEffect(() => {
        const handleUnauthorized = () => {
            localStorage.removeItem('empire_trajes_last_view');
            resetSessionState();
        };
        window.addEventListener('empire:unauthorized', handleUnauthorized);
        return () => window.removeEventListener('empire:unauthorized', handleUnauthorized);
    }, []);

    const openWizard = (initialData?: WizardInitialData) => {
        setWizardInitialData(initialData || null);
        setShowWizard(true);
    };

    const closeWizard = () => {
        setShowWizard(false);
        setWizardInitialData(null);
    };

    const navigateTo = (view: string) => {
        setCurrentView(view);
        localStorage.setItem('empire_trajes_last_view', view);
    };

    useEffect(() => {
        const initAuth = async () => {
            const token = localStorage.getItem('token');
            if (token) {
                try {
                    const userData = await authAPI.getMe();
                    setUser(userData);
                    setProfile(userData);
                    if (userData.role && userData.role !== 'pending') {
                        await loadData(userData.role);
                    } else {
                        setIsLoading(false);
                    }
                } catch {
                    localStorage.removeItem('token');
                    setIsLoading(false);
                }
            } else {
                setIsLoading(false);
            }
        };

        initAuth();
    }, []);

    const loadData = async (userRole?: string) => {
        try {
            const [itemsData, clientsData, contractsData, appointmentsData, notificationsData] = await Promise.all([
                itemsAPI.getAll().catch(err => { console.error('Items load error:', err); return []; }),
                clientsAPI.getAll().catch(err => { console.error('Clients load error:', err); return []; }),
                contractsAPI.getAll().catch(err => { console.error('Contracts load error:', err); return []; }),
                appointmentsAPI.getAll().catch(err => { console.error('Appointments load error:', err); return []; }),
                notificationsAPI.getAll().catch(err => { console.error('Notifications load error:', err); return []; })
            ]);

            setItems(itemsData.map(mapItemFromDB));
            setClients(clientsData.map(mapClientFromDB));
            setContracts(contractsData);
            setAppointments(appointmentsData.map(mapAppointmentFromDB));
            setNotifications(notificationsData);

            const role = userRole || profile?.role || user?.role;
            if (role === 'admin' || role === 'gerente') {
                try {
                    const [employeesData, transactionsData] = await Promise.all([
                        employeesAPI.getAll(),
                        transactionsAPI.getAll()
                    ]);

                    setTransactions(transactionsData);
                    setEmployees(
                        employeesData.map((e: any) => ({
                            id: e.id,
                            name: e.name,
                            email: e.email,
                            role: e.role,
                            phone: '',
                            admissionDate: e.created_at,
                            status: 'Ativo',
                            avatar: e.avatar_url
                        }))
                    );
                } catch (error) {
                    console.error('Error loading restricted management data:', error);
                }
            } else {
                setTransactions([]);
                setEmployees([]);
            }
        } catch (error) {
            console.error('Core data load error:', error);
        } finally {
            try {
                const settings = await settingsAPI.getAll();
                if (settings && settings._id) {
                    setStoreSettings({ ...DEFAULT_SETTINGS, ...settings });
                }
            } catch (error) {
                console.error('[AppContext] Error loading settings:', error);
            }

            setIsLoading(false);
        }
    };

    const signIn = async (email: string, password: string) => {
        setIsLoading(true);
        try {
            const result = await authAPI.login(email, password);
            const { token, user: authUser } = result;
            localStorage.setItem('token', token);
            setUser(authUser);
            setProfile(authUser);
            if (authUser.role && authUser.role !== 'pending') {
                await loadData(authUser.role);
            } else {
                setIsLoading(false);
            }
        } catch (error) {
            setIsLoading(false);
            throw error;
        }
    };

    const signUp = async (email: string, password: string, full_name: string) => {
        setIsLoading(true);
        try {
            const { token, user: authUser } = await authAPI.register(email, password, full_name);
            localStorage.setItem('token', token);
            setUser(authUser);
            setProfile(authUser);
            setIsLoading(false);
        } catch (error) {
            setIsLoading(false);
            throw error;
        }
    };

    const signOut = async () => {
        localStorage.removeItem('token');
        localStorage.removeItem('empire_trajes_last_view');
        resetSessionState();
    };

    // Items
    const addItem = async (item: Item) => {
        const tempId = crypto.randomUUID();
        const tempItem: Item = { ...item, id: tempId };
        setItems(prev => [...prev, tempItem]);

        try {
            const dbItem = mapItemToDB(item);
            const saved = await itemsAPI.create(dbItem);
            const savedItem = mapItemFromDB(saved);
            setItems(prev => prev.map(i => (i.id === tempId ? savedItem : i)));
        } catch (error) {
            console.error('[AppContext] Error adding item:', error);
            setItems(prev => prev.filter(i => i.id !== tempId));
            throw error;
        }
    };

    const updateItemStatus = async (itemId: string, status: Item['status'], loc?: string) => {
        const payload: Record<string, any> = { status };
        if (loc !== undefined) payload.location = loc;
        const saved = await itemsAPI.update(itemId, payload);
        const mapped = saved?._id ? mapItemFromDB(saved) : null;
        setItems(prev =>
            prev.map(i =>
                i.id === itemId
                    ? mapped || { ...i, status, loc: loc !== undefined ? loc : i.loc }
                    : i
            )
        );
    };

    const updateItem = async (itemId: string, data: Partial<Item>) => {
        const dbData = mapItemToDB(data);
        const saved = await itemsAPI.update(itemId, dbData);
        const mapped = saved?._id ? mapItemFromDB(saved) : null;
        setItems(prev => prev.map(i => (i.id === itemId ? mapped || { ...i, ...data } : i)));
    };

    const deleteItem = async (itemId: string) => {
        await itemsAPI.delete(itemId);
        setItems(prev => prev.filter(i => i.id !== itemId));
    };

    // Clients
    const addClient = async (client: Client) => {
        const tempId = crypto.randomUUID();
        const tempClient: Client = { ...client, id: tempId };
        setClients(prev => [...prev, tempClient]);

        try {
            const dbClient = mapClientToDB(client);
            const saved = await clientsAPI.create(dbClient);
            const mapped = mapClientFromDB(saved);
            setClients(prev => prev.map(c => (c.id === tempId ? mapped : c)));
            return mapped;
        } catch (error) {
            console.error('[AppContext] Error adding client:', error);
            setClients(prev => prev.filter(c => c.id !== tempId));
            throw error;
        }
    };

    const updateClient = async (client: Client) => {
        const dbClient = mapClientToDB(client);
        const saved = await clientsAPI.update(client.id, dbClient);
        const mapped = saved?._id ? mapClientFromDB(saved) : client;
        setClients(prev => prev.map(c => (c.id === client.id ? mapped : c)));
    };

    const deleteClient = async (clientId: string) => {
        await clientsAPI.delete(clientId);
        setClients(prev => prev.filter(c => c.id !== clientId));
    };

    // Contracts
    const addContract = async (contract: Contract) => {
        const tempId = crypto.randomUUID();
        const tempContract: Contract = { ...contract, id: tempId };
        setContracts(prev => [...prev, tempContract]);

        const originalItems = [...items];
        const allContractIds = new Set([...(contract.items || []), ...(contract.saleItems || [])]);

        if (contract.saleItems && contract.saleItems.length > 0) {
            const salesMap: Record<string, number> = {};
            contract.saleItems.forEach(id => {
                salesMap[id] = (salesMap[id] || 0) + 1;
            });
            setItems(prev =>
                prev.map(item => {
                    if (salesMap[item.id]) {
                        const baseTotal = item.totalQuantity ?? 1;
                        const baseAvail = item.availableQuantity ?? baseTotal;
                        const newTotal = Math.max(0, baseTotal - salesMap[item.id]);
                        const newAvail = Math.max(0, baseAvail - salesMap[item.id]);
                        return {
                            ...item,
                            totalQuantity: newTotal,
                            availableQuantity: newAvail,
                            status: newTotal === 0 ? 'Vendido' : item.status
                        };
                    }
                    return allContractIds.has(item.id)
                        ? { ...item, status: contract.contractType === 'Venda' ? 'Vendido' : 'Alugado' }
                        : item;
                })
            );
        } else if (allContractIds.size > 0) {
            setItems(prev =>
                prev.map(item =>
                    allContractIds.has(item.id)
                        ? { ...item, status: contract.contractType === 'Venda' ? 'Vendido' : 'Alugado' }
                        : item
                )
            );
        }

        try {
            const saved = await contractsAPI.create(contract);
            setContracts(prev => prev.map(c => (c.id === tempId ? saved : c)));

            if (contract.saleItems && contract.saleItems.length > 0) {
                const salesMap: Record<string, number> = {};
                contract.saleItems.forEach(id => {
                    salesMap[id] = (salesMap[id] || 0) + 1;
                });

                for (const [itemId, qty] of Object.entries(salesMap)) {
                    const item = originalItems.find(i => i.id === itemId);
                    if (item) {
                        const baseTotal = item.totalQuantity ?? 1;
                        const baseAvail = item.availableQuantity ?? baseTotal;
                        const newTotal = Math.max(0, baseTotal - qty);
                        const newAvail = Math.max(0, baseAvail - qty);
                        updateItem(itemId, {
                            totalQuantity: newTotal,
                            availableQuantity: newAvail
                        }).catch(e => console.error('Background item update failed', e));
                    }
                }
            }

            return saved;
        } catch (error) {
            console.error('[AppContext] Error adding contract:', error);
            setContracts(prev => prev.filter(c => c.id !== tempId));
            setItems(originalItems);
            throw error;
        }
    };

    const syncItemsAndTransactions = () => {
        const role = profile?.role || user?.role;
        itemsAPI.getAll().then(freshItems => setItems(freshItems.map(mapItemFromDB))).catch(() => {});
        if (role === 'admin' || role === 'gerente') {
            transactionsAPI.getAll().then(setTransactions).catch(() => {});
        }
    };

    const updateContractStatus = async (contractId: string, status: ContractStatus) => {
        const contract = contracts.find(c => c.id === contractId);
        const updateData: any = { status };

        if (status === 'Finalizado' && contract) {
            updateData.paidAmount = contract.totalValue;
            updateData.balance = 0;
        }

        const saved = await contractsAPI.update(contractId, updateData);
        setContracts(prev => prev.map(c => (c.id === contractId ? saved : c)));
        syncItemsAndTransactions();
    };

    const updateContract = async (contractId: string, data: Partial<Contract>) => {
        const saved = await contractsAPI.update(contractId, data);
        setContracts(prev => prev.map(c => (c.id === contractId ? saved : c)));
        syncItemsAndTransactions();
    };

    const deleteContract = async (contractId: string) => {
        const target = contracts.find(c => c.id === contractId);
        await contractsAPI.delete(contractId);
        const remainingContracts = contracts.filter(c => c.id !== contractId);
        setContracts(remainingContracts);

        if (target) {
            const releasedIds = new Set([...(target.items || []), ...(target.saleItems || [])]);
            const fulfilled = new Set(['Agendado', 'Ativo', 'Confirmado', 'Retirado', 'Alugado', 'Em Prova']);
            const operational = new Set(['Devolução', 'Na Lavanderia', 'No Atelier', 'Quarentena']);

            setItems(prev =>
                prev.map(item => {
                    if (!releasedIds.has(item.id) || operational.has(item.status)) return item;
                    const stillHeld = remainingContracts.some(
                        c => fulfilled.has(c.status) && [...(c.items || []), ...(c.saleItems || [])].includes(item.id)
                    );
                    return stillHeld ? item : { ...item, status: 'Disponível', statusColor: 'primary' };
                })
            );
        }
    };

    // Appointments
    const addAppointment = async (appointment: Appointment) => {
        const tempId = crypto.randomUUID();
        const tempAppt: Appointment = { ...appointment, id: tempId };
        setAppointments(prev => [...prev, tempAppt]);

        try {
            const saved = await appointmentsAPI.create(appointment);
            setAppointments(prev => prev.map(a => (a.id === tempId ? mapAppointmentFromDB(saved) : a)));
        } catch (error) {
            console.error('[AppContext] Error adding appointment:', error);
            setAppointments(prev => prev.filter(a => a.id !== tempId));
            throw error;
        }
    };

    const updateAppointment = async (appointment: Appointment) => {
        const saved = await appointmentsAPI.update(appointment.id, appointment);
        setAppointments(prev => prev.map(a => (a.id === appointment.id ? mapAppointmentFromDB(saved) : a)));
    };

    const deleteAppointment = async (appointmentId: string) => {
        await appointmentsAPI.delete(appointmentId);
        setAppointments(prev => prev.filter(a => a.id !== appointmentId));
    };

    // Transactions
    const addTransaction = async (transaction: Transaction) => {
        const saved = await transactionsAPI.create(transaction);
        setTransactions(prev => [saved, ...prev]);
    };

    const updateTransaction = async (transactionId: string, data: Partial<Transaction>) => {
        const saved = await transactionsAPI.update(transactionId, data);
        setTransactions(prev => prev.map(t => (t.id === transactionId ? saved : t)));
    };

    const deleteTransaction = async (transactionId: string) => {
        await transactionsAPI.delete(transactionId);
        setTransactions(prev => prev.filter(t => t.id !== transactionId));
    };

    // Employees
    const addEmployee = async (employee: Employee) => {
        setEmployees(prev => [...prev, employee]);
    };

    const updateEmployee = async (employee: Employee) => {
        await employeesAPI.updateRole(employee.id, employee.role);
        setEmployees(prev => prev.map(e => (e.id === employee.id ? { ...e, role: employee.role } : e)));
    };

    const deleteEmployee = async (employeeId: string) => {
        await employeesAPI.delete(employeeId);
        setEmployees(prev => prev.filter(e => e.id !== employeeId));
    };

    // Settings
    const updateStoreSettings = async (partialSettings: any) => {
        const prevSettings = storeSettings;
        const newSettings = { ...storeSettings, ...partialSettings };
        setStoreSettings(newSettings);

        try {
            const saved = await settingsAPI.update(newSettings);
            if (saved) setStoreSettings({ ...DEFAULT_SETTINGS, ...saved });
        } catch (error) {
            console.error('[AppContext] Error updating settings:', error);
            setStoreSettings(prevSettings);
            throw error;
        }
    };

    // Notifications
    const markAsRead = async (id: string) => {
        setNotifications(prev => prev.map(n => (n.id === id ? { ...n, read: true } : n)));
        if (/^[0-9a-fA-F]{24}$/.test(id)) {
            try {
                await notificationsAPI.markRead(id);
            } catch (error) {
                console.error('Error marking notification as read:', error);
            }
        }
    };

    const markAllRead = async () => {
        setNotifications(prev => prev.map(n => ({ ...n, read: true })));
        try {
            await notificationsAPI.markAllRead();
        } catch (error) {
            console.error('Error marking all notifications as read:', error);
        }
    };

    const addNotification = async (notification: any) => {
        const nowIso = new Date().toISOString();
        setNotifications(prev => [
            {
                ...notification,
                id: notification.id || 'notif-' + Date.now(),
                date: notification.date || nowIso,
                created_at: notification.created_at || nowIso,
                read: false
            },
            ...prev
        ]);
    };

    // Date-safe, DST-safe, quantity-aware availability check
    const isItemAvailable = (itemId: string, startDate: string, endDate: string, excludeContractId?: string) => {
        const item = items.find(i => i.id === itemId);
        if (!item) return false;

        const totalQty = item.totalQuantity ?? 1;
        if (totalQty <= 0 || item.status === 'Vendido') return false;

        const requestedStart = parseCalendarDate(startDate);
        const requestedEnd = parseCalendarDate(endDate);
        if (!requestedStart || !requestedEnd || requestedEnd < requestedStart) return false;

        const sanitationBufferDays = 2;
        const requestedEndWithBuffer = addDaysLocal(requestedEnd, sanitationBufferDays);

        const operationalStatuses = ['Devolução', 'No Atelier', 'Na Lavanderia', 'Quarentena'];
        const physicallyBlockedUnits = operationalStatuses.includes(item.status) ? 1 : 0;

        const rentedInPeriod = contracts.reduce((count, c) => {
            if (excludeContractId && c.id === excludeContractId) return count;
            if (c.status === 'Cancelado' || c.status === 'Finalizado' || c.status === 'Rascunho') return count;

            const cStart = parseCalendarDate(c.startDate || c.eventDate);
            const cEnd = parseCalendarDate(c.endDate || c.eventDate);
            if (!cStart || !cEnd) return count;

            const cEndEffective = c.contractType === 'Venda' ? new Date(2100, 0, 1) : addDaysLocal(cEnd, sanitationBufferDays);
            const overlaps = !(requestedEndWithBuffer < cStart || requestedStart > cEndEffective);
            if (!overlaps) return count;

            const occurrences = [...(c.items || []), ...(c.saleItems || [])].filter(id => id === itemId).length;
            return count + occurrences;
        }, 0);

        return rentedInPeriod + physicallyBlockedUnits < totalQty;
    };

    const value: AppContextType = {
        items,
        contracts,
        clients,
        appointments,
        transactions,
        employees,
        addItem,
        updateItemStatus,
        updateItem,
        deleteItem,
        addContract,
        updateContractStatus,
        updateContract,
        deleteContract,
        addClient,
        updateClient,
        deleteClient,
        addAppointment,
        updateAppointment,
        deleteAppointment,
        addTransaction,
        updateTransaction,
        deleteTransaction,
        addEmployee,
        updateEmployee,
        deleteEmployee,
        isItemAvailable,
        currentView,
        navigateTo,
        showWizard,
        openWizard,
        closeWizard,
        user,
        profile,
        signIn,
        signUp,
        signOut,
        isLoading,
        storeSettings,
        updateStoreSettings,
        notifications,
        unreadCount,
        markAsRead,
        markAllRead,
        addNotification,
        selectedContractId,
        setSelectedContractId,
        wizardInitialData
    };

    return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp() {
    const context = useContext(AppContext);
    if (!context) {
        throw new Error('useApp must be used within AppProvider');
    }
    return context;
}
