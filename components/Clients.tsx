import React, { useState, useMemo } from 'react';
import { useApp } from '../contexts/AppContext';
import ConfirmationModal from './ConfirmationModal';
import NewAppointmentModal from './NewAppointmentModal';
import { useToast } from '../contexts/ToastContext';
import { usePrivacy } from '../contexts/PrivacyContext';
import { viaCepAPI } from '../services/api';
import { Client } from '../types';

// Helper functions for masking
const formatCPF = (v: string) =>
    v.replace(/\D/g, '')
        .replace(/(\d{3})(\d)/, '$1.$2')
        .replace(/(\d{3})(\d)/, '$1.$2')
        .replace(/(\d{3})(\d{1,2})/, '$1-$2')
        .replace(/(-\d{2})\d+?$/, '$1');

const formatPhone = (v: string) =>
    v.replace(/\D/g, '')
        .replace(/^(\d{2})(\d)/g, '($1) $2')
        .replace(/(\d)(\d{4})$/, '$1-$2');

const formatCEP = (v: string) =>
    v.replace(/\D/g, '')
        .replace(/(\d{5})(\d)/, '$1-$2')
        .replace(/(-\d{3})\d+?$/, '$1');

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

const EMPTY_CLIENT: Partial<Client> = {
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
};

type ClientFilter = 'all' | 'active' | 'vip' | 'debutante';

const WhatsAppIcon = ({ className = 'size-4' }: { className?: string }) => (
    <svg viewBox="0 0 24 24" className={`${className} fill-current`} xmlns="http://www.w3.org/2000/svg">
        <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967c-.273-.099-.471-.148-.67.15c-.197.297-.767.966-.94 1.164c-.173.197-.347.222-.643.075c-.297-.15-1.255-.463-2.39-1.475c-.883-.788-1.48-1.761-1.653-2.059c-.173-.297-.018-.458.13-.606c.134-.133.298-.347.446-.52c.149-.174.198-.298.298-.497c.099-.198.05-.371-.025-.52c-.075-.149-.669-1.612-.916-2.207c-.242-.579-.487-.5-.669-.51a12.876 12.876 0 0 0-.57-.01c-.198 0-.52.074-.792.372c-.272.297-1.04 1.016-1.04 2.479c0 1.462 1.065 2.875 1.213 3.074c.149.198 2.096 3.2 5.077 4.487c.709.306 1.262.489 1.694.625c.712.227 1.36.195 1.871.118c.571-.085 1.758-.719 2.006-1.413c.248-.694.248-1.289.173-1.413c-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 0 1-5.031-1.378l-.361-.214l-3.741.982l.998-3.648l-.235-.374a9.86 9.86 0 0 1-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884c2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 0 1 2.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0 0 12.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 0 0 5.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 0 0-3.48-8.413Z" />
    </svg>
);

export default function Clients() {
    const { clients, addClient, updateClient, deleteClient, contracts, openWizard, navigateTo, setSelectedContractId } = useApp();
    const { showToast } = useToast();
    const { maskBRL, maskSensitive } = usePrivacy();

    const [isModalOpen, setIsModalOpen] = useState(false);
    const [searchTerm, setSearchTerm] = useState('');
    const [activeFilter, setActiveFilter] = useState<ClientFilter>('all');
    const [viewMode, setViewMode] = useState<'table' | 'grid'>('table');
    const [selectedClient, setSelectedClient] = useState<Client | null>(null);
    const [newClient, setNewClient] = useState<Partial<Client>>(EMPTY_CLIENT);
    const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
    const [apptClientId, setApptClientId] = useState<string | null>(null);

    const handleCEPChange = async (cep: string) => {
        const formatted = formatCEP(cep);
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

    const openNewClientModal = () => {
        setNewClient({ ...EMPTY_CLIENT, measurements: {} });
        setIsModalOpen(true);
    };

    const handleSave = async () => {
        if (!newClient.name?.trim() || !newClient.phone?.trim()) {
            showToast('error', 'Preencha pelo menos nome e telefone.');
            return;
        }

        const clientData: Client = {
            id: newClient.id || crypto.randomUUID(),
            name: newClient.name.trim(),
            phone: newClient.phone.trim(),
            email: newClient.email?.trim() || '',
            initials: newClient.name
                .trim()
                .split(' ')
                .filter(Boolean)
                .slice(0, 2)
                .map(n => n[0])
                .join('')
                .toUpperCase(),
            cpf: newClient.cpf,
            rg: newClient.rg,
            address: newClient.address,
            neighborhood: newClient.neighborhood,
            city: newClient.city,
            state: newClient.state,
            zip: newClient.zip,
            birthDate: newClient.birthDate,
            profileType: newClient.profileType,
            measurements: newClient.measurements
        };

        try {
            if (newClient.id) {
                await updateClient(clientData);
                if (selectedClient && selectedClient.id === clientData.id) {
                    setSelectedClient(clientData);
                }
                showToast('success', 'Cliente atualizado com sucesso!');
            } else {
                const savedClient = await addClient(clientData);
                setSelectedClient(savedClient);
                showToast('success', 'Cliente cadastrado! Já pode gerar contrato ou agendar.');
            }

            setIsModalOpen(false);
            setNewClient({ ...EMPTY_CLIENT, measurements: {} });
        } catch (error: any) {
            showToast('error', error?.response?.data?.message || 'Erro ao salvar cliente. Verifique os dados.');
        }
    };

    const handleEdit = (client: Client) => {
        setNewClient({
            ...client,
            birthDate: client.birthDate ? String(client.birthDate).split('T')[0] : ''
        });
        setIsModalOpen(true);
    };

    const handleDeleteClick = (clientId: string) => {
        setConfirmDeleteId(clientId);
    };

    const handleConfirmDelete = async () => {
        if (confirmDeleteId) {
            try {
                await deleteClient(confirmDeleteId);
                showToast('info', 'Cliente removido.', { duration: 3000 });
                setSelectedClient(null);
                setConfirmDeleteId(null);
            } catch (error: any) {
                showToast('error', error?.response?.data?.message || 'Erro ao remover cliente.');
            }
        }
    };

    const clientStatsMap = useMemo(() => {
        const map = new Map<string, { contractCount: number; activeCount: number; totalSpent: number }>();
        clients.forEach(client => {
            const clientContracts = contracts?.filter(c => c.clientId === client.id) || [];
            const activeCount = clientContracts.filter(c => c.status === 'Ativo').length;
            const totalSpent = clientContracts
                .filter(c => c.status !== 'Cancelado')
                .reduce((acc, c) => acc + c.totalValue, 0);
            map.set(client.id, { contractCount: clientContracts.length, activeCount, totalSpent });
        });
        return map;
    }, [clients, contracts]);

    const summary = useMemo(() => {
        let activeClients = 0;
        let vipClients = 0;
        let totalRevenue = 0;

        clients.forEach(c => {
            const st = clientStatsMap.get(c.id);
            if (st) {
                if (st.activeCount > 0) activeClients++;
                if (st.totalSpent > 1000) vipClients++;
                totalRevenue += st.totalSpent;
            }
        });

        return { total: clients.length, activeClients, vipClients, totalRevenue };
    }, [clients, clientStatsMap]);

    const filteredClients = useMemo(() => {
        const q = searchTerm.trim().toLowerCase();
        const qDigits = searchTerm.replace(/\D/g, '');
        return clients.filter(c => {
            const phoneStr = c.phone || '';
            const cpfStr = c.cpf || '';
            const matchesQuery =
                !q ||
                (c.name || '').toLowerCase().includes(q) ||
                (c.email || '').toLowerCase().includes(q) ||
                phoneStr.toLowerCase().includes(q) ||
                cpfStr.toLowerCase().includes(q) ||
                (qDigits.length >= 3 && (phoneStr.replace(/\D/g, '').includes(qDigits) || cpfStr.replace(/\D/g, '').includes(qDigits))) ||
                (c.city || '').toLowerCase().includes(q);

            if (!matchesQuery) return false;

            const st = clientStatsMap.get(c.id);
            if (activeFilter === 'active') return (st?.activeCount || 0) > 0;
            if (activeFilter === 'vip') return (st?.totalSpent || 0) > 1000;
            if (activeFilter === 'debutante') return c.profileType === 'Debutante';
            return true;
        });
    }, [clients, searchTerm, activeFilter, clientStatsMap]);

    const getInitials = (name?: string) =>
        (name || '')
            .split(' ')
            .filter(Boolean)
            .slice(0, 2)
            .map(n => n[0])
            .join('')
            .toUpperCase() || 'CL';

    const formatBRL = (val: number) => maskBRL(val);

    const filterTabs: { id: ClientFilter; label: string }[] = [
        { id: 'all', label: 'Todos' },
        { id: 'active', label: 'Ativos' },
        { id: 'vip', label: 'VIP' },
        { id: 'debutante', label: 'Debutantes' }
    ];

    return (
        <div className="w-full h-full flex flex-col gap-4 pb-6 animate-in fade-in duration-500">
            {/* Header */}
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 shrink-0">
                <div>
                    <h1 className="text-xl font-bold tracking-tight text-navy">Clientes / CRM</h1>
                    <p className="text-[13px] text-slate-500 mt-0.5">
                        Base de clientes, medidas e histórico de locações
                    </p>
                </div>
                <button
                    onClick={openNewClientModal}
                    className="w-full sm:w-auto h-9 inline-flex items-center justify-center gap-1.5 px-3.5 rounded-lg bg-navy text-white text-[12.5px] font-semibold hover:bg-slate-800 active:scale-[0.99] transition-all"
                >
                    <span className="material-symbols-outlined text-[17px]">person_add</span>
                    <span>Novo cliente</span>
                </button>
            </div>

            {/* Compact KPI Strip */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 shrink-0">
                <div className="bg-white rounded-xl border border-slate-200/80 px-4 py-3 flex items-center justify-between">
                    <div>
                        <p className="text-[11.5px] font-medium text-slate-500">Total de clientes</p>
                        <p className="text-lg font-bold text-navy tabular-nums mt-0.5">{summary.total}</p>
                    </div>
                    <span className="material-symbols-outlined text-[20px] text-slate-400">group</span>
                </div>
                <div className="bg-white rounded-xl border border-slate-200/80 px-4 py-3 flex items-center justify-between">
                    <div>
                        <p className="text-[11.5px] font-medium text-slate-500">Com locação ativa</p>
                        <p className="text-lg font-bold text-navy tabular-nums mt-0.5">{summary.activeClients}</p>
                    </div>
                    <span className="material-symbols-outlined text-[20px] text-emerald-600">check_circle</span>
                </div>
                <div className="bg-white rounded-xl border border-slate-200/80 px-4 py-3 flex items-center justify-between">
                    <div>
                        <p className="text-[11.5px] font-medium text-slate-500">Clientes VIP</p>
                        <p className="text-lg font-bold text-navy tabular-nums mt-0.5">{summary.vipClients}</p>
                    </div>
                    <span className="material-symbols-outlined text-[20px] text-primary">verified</span>
                </div>
                <div className="bg-white rounded-xl border border-slate-200/80 px-4 py-3 flex items-center justify-between">
                    <div>
                        <p className="text-[11.5px] font-medium text-slate-500">Receita acumulada</p>
                        <p className="text-lg font-bold text-navy tabular-nums mt-0.5">{formatBRL(summary.totalRevenue)}</p>
                    </div>
                    <span className="material-symbols-outlined text-[20px] text-slate-400">payments</span>
                </div>
            </div>

            {/* Filter & Search Toolbar */}
            <div className="bg-white rounded-xl border border-slate-200/80 p-2.5 flex flex-col md:flex-row items-stretch md:items-center justify-between gap-2.5 shrink-0">
                <div className="relative flex-1 max-w-md">
                    <span className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 text-[18px]">
                        search
                    </span>
                    <input
                        value={searchTerm}
                        onChange={(e) => setSearchTerm(e.target.value)}
                        className="w-full h-9 pl-9 pr-8 bg-slate-50/80 border border-slate-200/70 rounded-lg text-[13px] focus:outline-none focus:bg-white focus:border-slate-300 transition-colors text-navy placeholder:text-slate-400"
                        placeholder="Buscar por nome, telefone, email, CPF ou cidade..."
                    />
                    {searchTerm && (
                        <button
                            onClick={() => setSearchTerm('')}
                            className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                            title="Limpar"
                        >
                            <span className="material-symbols-outlined text-[16px]">close</span>
                        </button>
                    )}
                </div>

                <div className="flex items-center justify-between md:justify-end gap-2">
                    {/* Segmented Filter */}
                    <div className="inline-flex items-center bg-slate-100/80 p-0.5 rounded-lg border border-slate-200/60 overflow-x-auto">
                        {filterTabs.map(tab => (
                            <button
                                key={tab.id}
                                onClick={() => setActiveFilter(tab.id)}
                                className={`px-3 py-1 rounded-md text-[12px] font-medium whitespace-nowrap transition-all ${
                                    activeFilter === tab.id
                                        ? 'bg-white text-navy shadow-sm font-semibold'
                                        : 'text-slate-500 hover:text-navy'
                                }`}
                            >
                                {tab.label}
                            </button>
                        ))}
                    </div>

                    {/* View Switcher (Desktop) */}
                    <div className="hidden md:inline-flex items-center bg-slate-100/80 p-0.5 rounded-lg border border-slate-200/60">
                        <button
                            onClick={() => setViewMode('table')}
                            title="Visualização em tabela"
                            className={`size-7 flex items-center justify-center rounded-md transition-all ${
                                viewMode === 'table'
                                    ? 'bg-white text-navy shadow-sm'
                                    : 'text-slate-400 hover:text-navy'
                            }`}
                        >
                            <span className="material-symbols-outlined text-[17px]">table_rows</span>
                        </button>
                        <button
                            onClick={() => setViewMode('grid')}
                            title="Visualização em grade"
                            className={`size-7 flex items-center justify-center rounded-md transition-all ${
                                viewMode === 'grid'
                                    ? 'bg-white text-navy shadow-sm'
                                    : 'text-slate-400 hover:text-navy'
                            }`}
                        >
                            <span className="material-symbols-outlined text-[17px]">grid_view</span>
                        </button>
                    </div>
                </div>
            </div>

            {/* Content Area */}
            {filteredClients.length === 0 ? (
                <div className="flex-1 bg-white rounded-xl border border-slate-200/80 flex flex-col items-center justify-center py-16 px-4 text-center">
                    <div className="size-11 rounded-xl bg-slate-50 border border-slate-100 flex items-center justify-center text-slate-400 mb-3">
                        <span className="material-symbols-outlined text-[22px]">person_search</span>
                    </div>
                    <p className="text-[14px] font-semibold text-navy">Nenhum cliente encontrado</p>
                    <p className="text-[12.5px] text-slate-400 mt-1 max-w-sm">
                        {searchTerm || activeFilter !== 'all'
                            ? 'Tente ajustar os termos de busca ou limpar os filtros ativos.'
                            : 'Cadastre seu primeiro cliente para começar a gerenciar contratos e medidas.'}
                    </p>
                </div>
            ) : (
                <>
                    {/* Desktop Table View */}
                    {viewMode === 'table' && (
                        <div className="hidden md:flex flex-col flex-1 bg-white rounded-xl border border-slate-200/80 overflow-hidden min-h-0">
                            <div className="flex-1 overflow-auto">
                                <table className="w-full text-left border-collapse">
                                    <thead className="sticky top-0 z-10 bg-slate-50/95 backdrop-blur-sm border-b border-slate-200/80">
                                        <tr>
                                            <th className="py-2.5 px-4 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                                                Cliente
                                            </th>
                                            <th className="py-2.5 px-4 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                                                Contato
                                            </th>
                                            <th className="py-2.5 px-4 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                                                Cidade / UF
                                            </th>
                                            <th className="py-2.5 px-4 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                                                Perfil
                                            </th>
                                            <th className="py-2.5 px-4 text-[11px] font-semibold uppercase tracking-wider text-slate-400 text-right">
                                                Locações
                                            </th>
                                            <th className="py-2.5 px-4 text-[11px] font-semibold uppercase tracking-wider text-slate-400 text-right">
                                                Total gasto
                                            </th>
                                            <th className="py-2.5 px-4 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                                                Status
                                            </th>
                                            <th className="py-2.5 px-4 text-[11px] font-semibold uppercase tracking-wider text-slate-400 text-right">
                                                Ações
                                            </th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-slate-100">
                                        {filteredClients.map((client) => {
                                            const st = clientStatsMap.get(client.id) || {
                                                contractCount: 0,
                                                activeCount: 0,
                                                totalSpent: 0
                                            };
                                            const isActive = st.activeCount > 0;
                                            const isVip = st.totalSpent > 1000;

                                            return (
                                                <tr
                                                    key={client.id}
                                                    onClick={() => setSelectedClient(client)}
                                                    className="hover:bg-slate-50/80 transition-colors cursor-pointer group"
                                                >
                                                    <td className="py-3 px-4">
                                                        <div className="flex items-center gap-3 min-w-0">
                                                            {client.img ? (
                                                                <div
                                                                    className="size-9 rounded-lg bg-slate-100 bg-cover bg-center border border-slate-200 shrink-0"
                                                                    style={{ backgroundImage: `url('${client.img}')` }}
                                                                />
                                                            ) : (
                                                                <div className="size-9 rounded-lg bg-slate-100 text-navy flex items-center justify-center text-[11px] font-bold shrink-0">
                                                                    {getInitials(client.name)}
                                                                </div>
                                                            )}
                                                            <div className="min-w-0">
                                                                <div className="flex items-center gap-1.5">
                                                                    <span className="text-[13px] font-semibold text-navy truncate group-hover:text-primary transition-colors">
                                                                        {client.name}
                                                                    </span>
                                                                    {isVip && (
                                                                        <span
                                                                            className="material-symbols-outlined text-[14px] text-primary shrink-0"
                                                                            title="Cliente VIP"
                                                                        >
                                                                            verified
                                                                        </span>
                                                                    )}
                                                                </div>
                                                                {client.cpf && (
                                                                    <p className="text-[11px] text-slate-400 tabular-nums">
                                                                        {maskSensitive(client.cpf, '•••.•••.•••-••')}
                                                                    </p>
                                                                )}
                                                            </div>
                                                        </div>
                                                    </td>

                                                    <td className="py-3 px-4">
                                                        <p className="text-[12.5px] font-medium text-slate-700 tabular-nums">
                                                            {maskSensitive(client.phone, '(••) •••••-••••')}
                                                        </p>
                                                        <p className="text-[11.5px] text-slate-400 truncate max-w-[200px]">
                                                            {client.email ? maskSensitive(client.email, '••••••@••••') : 'Sem email'}
                                                        </p>
                                                    </td>

                                                    <td className="py-3 px-4 text-[12.5px] text-slate-600">
                                                        {client.city
                                                            ? `${client.city}${client.state ? `, ${client.state}` : ''}`
                                                            : '—'}
                                                    </td>

                                                    <td className="py-3 px-4">
                                                        <span className="inline-flex px-2 py-0.5 rounded-md text-[11px] font-medium bg-slate-100 text-slate-600">
                                                            {client.profileType || 'Legado'}
                                                        </span>
                                                    </td>

                                                    <td className="py-3 px-4 text-[13px] font-medium text-slate-700 text-right tabular-nums">
                                                        {st.contractCount}
                                                    </td>

                                                    <td className="py-3 px-4 text-[13px] font-semibold text-navy text-right tabular-nums">
                                                        {formatBRL(st.totalSpent)}
                                                    </td>

                                                    <td className="py-3 px-4">
                                                        <span
                                                            className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[11px] font-medium ${
                                                                isActive
                                                                    ? 'bg-emerald-50 text-emerald-700'
                                                                    : 'bg-slate-100 text-slate-500'
                                                            }`}
                                                        >
                                                            <span
                                                                className={`size-1.5 rounded-full ${
                                                                    isActive ? 'bg-emerald-500' : 'bg-slate-400'
                                                                }`}
                                                            />
                                                            {isActive ? 'Ativo' : 'Inativo'}
                                                        </span>
                                                    </td>

                                                    <td
                                                        className="py-3 px-4 text-right"
                                                        onClick={(e) => e.stopPropagation()}
                                                    >
                                                        <div className="inline-flex items-center gap-1">
                                                            <button
                                                                onClick={() =>
                                                                    openWizard({
                                                                        clientId: client.id,
                                                                        eventType:
                                                                            client.profileType === 'Debutante'
                                                                                ? 'Debutante'
                                                                                : undefined
                                                                    })
                                                                }
                                                                className="size-7 inline-flex items-center justify-center rounded-md text-navy hover:bg-slate-100 transition-colors"
                                                                title="Novo Contrato"
                                                            >
                                                                <span className="material-symbols-outlined text-[16px]">description</span>
                                                            </button>
                                                            <button
                                                                onClick={() => setApptClientId(client.id)}
                                                                className="size-7 inline-flex items-center justify-center rounded-md text-slate-500 hover:text-navy hover:bg-slate-100 transition-colors"
                                                                title="Agendar Visita"
                                                            >
                                                                <span className="material-symbols-outlined text-[16px]">event</span>
                                                            </button>
                                                            {client.phone ? (
                                                                <a
                                                                    href={`https://wa.me/55${client.phone.replace(/\D/g, '')}`}
                                                                    target="_blank"
                                                                    rel="noreferrer"
                                                                    className="size-7 inline-flex items-center justify-center rounded-md text-emerald-600 hover:bg-emerald-50 transition-colors"
                                                                    title="WhatsApp"
                                                                >
                                                                    <WhatsAppIcon className="size-4" />
                                                                </a>
                                                            ) : null}
                                                            <button
                                                                onClick={() => handleEdit(client)}
                                                                className="size-7 inline-flex items-center justify-center rounded-md text-slate-400 hover:text-navy hover:bg-slate-100 transition-colors"
                                                                title="Editar"
                                                            >
                                                                <span className="material-symbols-outlined text-[16px]">edit</span>
                                                            </button>
                                                            <button
                                                                onClick={() => setSelectedClient(client)}
                                                                className="size-7 inline-flex items-center justify-center rounded-md text-slate-400 hover:text-navy hover:bg-slate-100 transition-colors"
                                                                title="Ver Perfil"
                                                            >
                                                                <span className="material-symbols-outlined text-[17px]">chevron_right</span>
                                                            </button>
                                                        </div>
                                                    </td>
                                                </tr>
                                            );
                                        })}
                                    </tbody>
                                </table>
                            </div>

                            <div className="px-4 py-2.5 border-t border-slate-100 bg-slate-50/50 flex items-center justify-between text-[11.5px] text-slate-400 shrink-0">
                                <span>
                                    Exibindo <strong className="text-slate-600">{filteredClients.length}</strong> de{' '}
                                    <strong className="text-slate-600">{clients.length}</strong> clientes
                                </span>
                                <span>Clique em uma linha para abrir o perfil completo</span>
                            </div>
                        </div>
                    )}

                    {/* Grid View (Desktop when toggled OR always on Mobile) */}
                    <div
                        className={`${
                            viewMode === 'grid' ? 'grid' : 'grid md:hidden'
                        } grid-cols-1 md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 gap-3`}
                    >
                        {filteredClients.map((client) => {
                            const st = clientStatsMap.get(client.id) || {
                                contractCount: 0,
                                activeCount: 0,
                                totalSpent: 0
                            };

                            return (
                                <div
                                    key={client.id}
                                    onClick={() => setSelectedClient(client)}
                                    className="group flex items-center p-3.5 bg-white border border-slate-200/80 rounded-xl hover:border-slate-300 transition-colors cursor-pointer"
                                >
                                    <div className="relative shrink-0">
                                        {client.img ? (
                                            <div
                                                className="size-12 rounded-lg bg-slate-100 bg-cover bg-center border border-slate-200"
                                                style={{ backgroundImage: `url('${client.img}')` }}
                                            />
                                        ) : (
                                            <div className="size-12 rounded-lg bg-slate-100 flex items-center justify-center text-sm font-bold text-navy select-none">
                                                {getInitials(client.name)}
                                            </div>
                                        )}
                                        {st.activeCount > 0 && (
                                            <div className="absolute -top-1 -right-1 size-3 bg-emerald-500 border-2 border-white rounded-full" />
                                        )}
                                    </div>

                                    <div className="ml-3.5 flex-1 min-w-0">
                                        <div className="flex items-center gap-1.5">
                                            <h3 className="text-[13.5px] font-semibold text-navy truncate group-hover:text-primary transition-colors">
                                                {client.name}
                                            </h3>
                                            {st.totalSpent > 1000 && (
                                                <span className="material-symbols-outlined text-[14px] text-primary" title="Cliente VIP">
                                                    verified
                                                </span>
                                            )}
                                        </div>
                                        <p className="text-[11.5px] text-slate-400 truncate mt-0.5">
                                            {client.city || 'Sem cidade'} · {st.contractCount} {st.contractCount === 1 ? 'locação' : 'locações'}
                                        </p>
                                        <p className="text-[12px] font-semibold text-navy tabular-nums mt-1">
                                            {formatBRL(st.totalSpent)}
                                        </p>
                                    </div>

                                    <div
                                        className="flex flex-col gap-1.5 ml-2 pl-2 border-l border-slate-100"
                                        onClick={(e) => e.stopPropagation()}
                                    >
                                        {client.phone ? (
                                            <a
                                                href={`https://wa.me/55${client.phone.replace(/\D/g, '')}`}
                                                target="_blank"
                                                rel="noreferrer"
                                                className="size-10 md:size-7 flex items-center justify-center rounded-xl md:rounded-md text-emerald-600 hover:bg-emerald-50 active:scale-95 transition-all"
                                                title="WhatsApp"
                                            >
                                                <WhatsAppIcon className="size-5 md:size-4" />
                                            </a>
                                        ) : null}
                                        <button
                                            onClick={() => setSelectedClient(client)}
                                            className="size-10 md:size-7 flex items-center justify-center rounded-xl md:rounded-md text-slate-400 hover:text-navy hover:bg-slate-100 active:scale-95 transition-all"
                                            title="Ver Perfil"
                                        >
                                            <span className="material-symbols-outlined text-[20px] md:text-[17px]">chevron_right</span>
                                        </button>
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                </>
            )}

            {/* Profile Drawer */}
            {selectedClient && (
                <div
                    className="fixed inset-0 z-40 bg-slate-950/35 backdrop-blur-[2px] flex justify-end"
                    onClick={() => setSelectedClient(null)}
                >
                    <div
                        className="w-full max-w-2xl bg-white h-full shadow-2xl overflow-y-auto animate-in slide-in-from-right duration-300 flex flex-col"
                        onClick={(e) => e.stopPropagation()}
                    >
                        {/* Clean Minimalist Drawer Header */}
                        <div className="px-6 py-5 border-b border-slate-100 flex items-start justify-between gap-4 shrink-0 bg-white sticky top-0 z-20">
                            <div className="flex items-center gap-4 min-w-0">
                                {selectedClient.img ? (
                                    <div
                                        className="size-14 rounded-xl bg-slate-100 bg-cover bg-center border border-slate-200 shrink-0"
                                        style={{ backgroundImage: `url('${selectedClient.img}')` }}
                                    />
                                ) : (
                                    <div className="size-14 rounded-xl bg-navy text-white flex items-center justify-center text-lg font-bold shrink-0 select-none">
                                        {getInitials(selectedClient.name)}
                                    </div>
                                )}
                                <div className="min-w-0">
                                    <div className="flex items-center gap-2">
                                        <h2 className="text-lg font-bold text-navy truncate">
                                            {selectedClient.name}
                                        </h2>
                                        {(clientStatsMap.get(selectedClient.id)?.totalSpent || 0) > 1000 && (
                                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-primary/10 text-primary text-[10.5px] font-semibold">
                                                VIP
                                            </span>
                                        )}
                                    </div>
                                    <p className="text-[12.5px] text-slate-400 mt-0.5 truncate">
                                        {selectedClient.city
                                            ? `${selectedClient.city}${selectedClient.state ? ` · ${selectedClient.state}` : ''}`
                                            : 'Sem endereço cadastrado'}
                                        {' · '}
                                        {selectedClient.profileType || 'Legado'}
                                    </p>
                                </div>
                            </div>

                            <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                                <button
                                    onClick={() =>
                                        openWizard({
                                            clientId: selectedClient.id,
                                            eventType:
                                                selectedClient.profileType === 'Debutante'
                                                    ? 'Debutante'
                                                    : undefined
                                        })
                                    }
                                    className="h-8 px-3 inline-flex items-center gap-1.5 rounded-lg bg-navy hover:bg-slate-800 text-white text-[12px] font-semibold transition-colors"
                                >
                                    <span className="material-symbols-outlined text-[15px]">add_circle</span>
                                    <span className="hidden sm:inline">Novo Contrato</span>
                                </button>
                                <button
                                    onClick={() => setApptClientId(selectedClient.id)}
                                    className="h-8 px-3 inline-flex items-center gap-1.5 rounded-lg border border-slate-200 text-navy hover:bg-slate-50 text-[12px] font-medium transition-colors"
                                >
                                    <span className="material-symbols-outlined text-[15px]">calendar_add_on</span>
                                    <span className="hidden sm:inline">Agendar</span>
                                </button>
                                {selectedClient.phone ? (
                                    <a
                                        href={`https://wa.me/55${selectedClient.phone.replace(/\D/g, '')}`}
                                        target="_blank"
                                        rel="noreferrer"
                                        className="h-8 px-3 inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[12px] font-semibold transition-colors"
                                    >
                                        <WhatsAppIcon className="size-3.5" />
                                        <span className="hidden sm:inline">WhatsApp</span>
                                    </a>
                                ) : null}
                                <button
                                    onClick={() => handleEdit(selectedClient)}
                                    className="h-8 px-3 inline-flex items-center gap-1 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 text-[12px] font-medium transition-colors"
                                >
                                    <span className="material-symbols-outlined text-[15px]">edit</span>
                                    <span className="hidden sm:inline">Editar</span>
                                </button>
                                <button
                                    onClick={() => handleDeleteClick(selectedClient.id)}
                                    className="size-8 inline-flex items-center justify-center rounded-lg border border-slate-200 text-slate-400 hover:text-red-600 hover:border-red-200 hover:bg-red-50 transition-colors"
                                    title="Excluir cliente"
                                >
                                    <span className="material-symbols-outlined text-[16px]">delete</span>
                                </button>
                                <button
                                    onClick={() => setSelectedClient(null)}
                                    className="size-8 inline-flex items-center justify-center rounded-lg text-slate-400 hover:text-navy hover:bg-slate-100 transition-colors ml-1"
                                    title="Fechar"
                                >
                                    <span className="material-symbols-outlined text-[18px]">close</span>
                                </button>
                            </div>
                        </div>

                        {/* Drawer Body */}
                        <div className="p-6 space-y-6 flex-1 bg-slate-50/40">
                            {/* Stats Cards */}
                            <div className="grid grid-cols-3 gap-3">
                                <div className="p-3.5 rounded-xl bg-white border border-slate-200/80">
                                    <p className="text-[11px] font-medium text-slate-400">Total gasto</p>
                                    <p className="text-base font-bold text-navy tabular-nums mt-1">
                                        {formatBRL(
                                            contracts
                                                ?.filter(c => c.clientId === selectedClient.id && c.status !== 'Cancelado')
                                                .reduce((acc, c) => acc + c.totalValue, 0) || 0
                                        )}
                                    </p>
                                </div>
                                <div className="p-3.5 rounded-xl bg-white border border-slate-200/80">
                                    <p className="text-[11px] font-medium text-slate-400">Locações</p>
                                    <p className="text-base font-bold text-navy tabular-nums mt-1">
                                        {contracts?.filter(c => c.clientId === selectedClient.id).length || 0}
                                    </p>
                                </div>
                                <div className="p-3.5 rounded-xl bg-white border border-slate-200/80">
                                    <p className="text-[11px] font-medium text-slate-400">Status</p>
                                    <div className="mt-1">
                                        {contracts?.some(c => c.clientId === selectedClient.id && c.status === 'Ativo') ? (
                                            <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[11.5px] font-medium bg-emerald-50 text-emerald-700">
                                                <span className="size-1.5 rounded-full bg-emerald-500" />
                                                Ativo
                                            </span>
                                        ) : (
                                            <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[11.5px] font-medium bg-slate-100 text-slate-500">
                                                <span className="size-1.5 rounded-full bg-slate-400" />
                                                Inativo
                                            </span>
                                        )}
                                    </div>
                                </div>
                            </div>

                            {/* Personal Data & Measurements */}
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                                <div className="bg-white rounded-xl border border-slate-200/80 p-4">
                                    <h3 className="text-[11px] font-semibold uppercase tracking-[0.08em] text-slate-400 mb-3.5 flex items-center gap-1.5">
                                        <span className="material-symbols-outlined text-[15px]">badge</span>
                                        Dados pessoais
                                    </h3>
                                    <div className="space-y-3 text-[12.5px]">
                                        <div>
                                            <p className="text-[10.5px] text-slate-400 uppercase font-medium">Telefone</p>
                                            <p className="font-semibold text-navy tabular-nums">
                                                {maskSensitive(selectedClient.phone, '(••) •••••-••••')}
                                            </p>
                                        </div>
                                        <div>
                                            <p className="text-[10.5px] text-slate-400 uppercase font-medium">Email</p>
                                            <p className="font-semibold text-navy truncate" title={selectedClient.email}>
                                                {maskSensitive(selectedClient.email, '••••••@••••')}
                                            </p>
                                        </div>
                                        {(selectedClient.cpf || selectedClient.rg) && (
                                            <div className="grid grid-cols-2 gap-2">
                                                <div>
                                                    <p className="text-[10.5px] text-slate-400 uppercase font-medium">CPF</p>
                                                    <p className="font-semibold text-navy tabular-nums">
                                                        {maskSensitive(selectedClient.cpf, '•••.•••.•••-••')}
                                                    </p>
                                                </div>
                                                <div>
                                                    <p className="text-[10.5px] text-slate-400 uppercase font-medium">RG</p>
                                                    <p className="font-semibold text-navy tabular-nums">
                                                        {maskSensitive(selectedClient.rg, '••••••••')}
                                                    </p>
                                                </div>
                                            </div>
                                        )}
                                        <div>
                                            <p className="text-[10.5px] text-slate-400 uppercase font-medium">Nascimento</p>
                                            <p className="font-semibold text-navy tabular-nums">
                                                {selectedClient.birthDate
                                                    ? maskSensitive(
                                                          new Date(selectedClient.birthDate).toLocaleDateString('pt-BR', { timeZone: 'UTC' }),
                                                          '••/••/••••'
                                                      )
                                                    : '—'}
                                            </p>
                                        </div>
                                        <div>
                                            <p className="text-[10.5px] text-slate-400 uppercase font-medium">Endereço</p>
                                            <p className="font-semibold text-navy leading-snug">
                                                {maskSensitive(selectedClient.address, '••••••••••••••••')}
                                            </p>
                                            {(selectedClient.neighborhood || selectedClient.zip) && (
                                                <p className="text-[11.5px] text-slate-400 mt-0.5">
                                                    {selectedClient.neighborhood}
                                                    {selectedClient.zip ? ` · CEP ${maskSensitive(selectedClient.zip, '•••••-•••')}` : ''}
                                                </p>
                                            )}
                                        </div>
                                    </div>
                                </div>

                                <div className="bg-white rounded-xl border border-slate-200/80 p-4">
                                    <h3 className="text-[11px] font-semibold uppercase tracking-[0.08em] text-slate-400 mb-3.5 flex items-center gap-1.5">
                                        <span className="material-symbols-outlined text-[15px]">straighten</span>
                                        Medidas
                                    </h3>
                                    <div className="grid grid-cols-3 gap-2">
                                        {(!selectedClient.profileType
                                            ? LEGACY_FIELDS
                                            : selectedClient.profileType === 'Debutante'
                                            ? DEBUTANTE_FIELDS
                                            : COMMON_FIELDS
                                        )
                                            .filter(m => {
                                                const val = selectedClient.measurements?.[m.k as keyof typeof selectedClient.measurements];
                                                return val && val !== '' && val !== '0';
                                            })
                                            .map((m) => (
                                                <div
                                                    key={m.k}
                                                    className="bg-slate-50/80 rounded-lg p-2 border border-slate-100 text-center"
                                                >
                                                    <p className="text-[10px] text-slate-400 font-medium uppercase truncate">
                                                        {m.l}
                                                    </p>
                                                    <p className="text-[12.5px] font-bold text-navy tabular-nums mt-0.5">
                                                        {selectedClient.measurements?.[m.k as keyof typeof selectedClient.measurements]}
                                                    </p>
                                                </div>
                                            ))}
                                        {(!selectedClient.measurements ||
                                            Object.values(selectedClient.measurements).every(v => !v || v === '' || v === '0')) && (
                                            <p className="col-span-full text-center text-[12px] text-slate-400 py-6">
                                                Nenhuma medida registrada.
                                            </p>
                                        )}
                                    </div>
                                </div>
                            </div>

                            {/* Rental History */}
                            <div className="bg-white rounded-xl border border-slate-200/80 p-4">
                                <h3 className="text-[11px] font-semibold uppercase tracking-[0.08em] text-slate-400 mb-3.5 flex items-center gap-1.5">
                                    <span className="material-symbols-outlined text-[15px]">history_edu</span>
                                    Histórico de locações
                                </h3>

                                {contracts?.filter(c => c.clientId === selectedClient.id).length === 0 ? (
                                    <p className="text-slate-400 text-[12.5px] py-3">Nenhuma locação registrada.</p>
                                ) : (
                                    <div className="divide-y divide-slate-100">
                                        {contracts
                                            ?.filter(c => c.clientId === selectedClient.id)
                                            .sort((a, b) => new Date(b.startDate).getTime() - new Date(a.startDate).getTime())
                                            .map((contract) => {
                                                const isActiveOrScheduled =
                                                    contract.status === 'Ativo' || contract.status === 'Agendado';
                                                const isCancelled = contract.status === 'Cancelado';

                                                return (
                                                    <button
                                                        type="button"
                                                        key={contract.id}
                                                        onClick={() => {
                                                            setSelectedContractId(contract.id);
                                                            navigateTo('contracts');
                                                        }}
                                                        className="w-full text-left flex items-center justify-between py-2.5 px-2 -mx-2 rounded-lg first:pt-1.5 last:pb-1.5 gap-3 hover:bg-slate-50 transition-colors cursor-pointer"
                                                    >
                                                        <div className="flex items-center gap-2.5 min-w-0">
                                                            <span
                                                                className={`size-2 rounded-full shrink-0 ${
                                                                    isActiveOrScheduled
                                                                        ? 'bg-emerald-500'
                                                                        : isCancelled
                                                                        ? 'bg-red-400'
                                                                        : 'bg-slate-400'
                                                                }`}
                                                            />
                                                            <div className="min-w-0">
                                                                <p className="text-[12.5px] font-semibold text-navy truncate">
                                                                    {contract.contractType === 'Venda' ? 'Venda' : 'Locação'} #
                                                                    {contract.customId || (contract.number ? `CN-${contract.number}` : contract.id.slice(-4))}
                                                                </p>
                                                                <p className="text-[11px] text-slate-400 tabular-nums">
                                                                    {contract.startDate ? new Date(contract.startDate).toLocaleDateString('pt-BR', { timeZone: 'UTC' }) : '-'} ·{' '}
                                                                    {formatBRL(contract.totalValue)}
                                                                </p>
                                                            </div>
                                                        </div>

                                                        <span
                                                            className={`px-2 py-0.5 rounded-md text-[10.5px] font-semibold shrink-0 ${
                                                                isActiveOrScheduled
                                                                    ? 'bg-emerald-50 text-emerald-700'
                                                                    : isCancelled
                                                                    ? 'bg-red-50 text-red-600'
                                                                    : 'bg-slate-100 text-slate-600'
                                                            }`}
                                                        >
                                                            {contract.status}
                                                        </span>
                                                    </button>
                                                );
                                            })}
                                    </div>
                                )}
                            </div>
                        </div>
                    </div>
                </div>
            )}

            {/* Modal Novo / Editar Cliente */}
            {isModalOpen && (
                <div
                    className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/40 backdrop-blur-[2px] p-4"
                    onClick={() => setIsModalOpen(false)}
                >
                    <div
                        className="bg-white rounded-xl border border-slate-200 shadow-2xl w-full max-w-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-200"
                        onClick={(e) => e.stopPropagation()}
                    >
                        <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
                            <h2 className="text-base font-bold text-navy">
                                {newClient.id ? 'Editar cliente' : 'Novo cliente'}
                            </h2>
                            <button
                                onClick={() => setIsModalOpen(false)}
                                className="size-7 rounded-md flex items-center justify-center text-slate-400 hover:text-navy hover:bg-slate-100 transition-colors"
                            >
                                <span className="material-symbols-outlined text-[18px]">close</span>
                            </button>
                        </div>

                        <div className="p-6 space-y-4 max-h-[75vh] overflow-y-auto">
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                                <div className="col-span-1 md:col-span-2">
                                    <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">
                                        Nome completo *
                                    </label>
                                    <input
                                        value={newClient.name || ''}
                                        onChange={e => setNewClient({ ...newClient, name: e.target.value })}
                                        className="w-full h-9 px-3 rounded-lg border border-slate-200 focus:border-slate-400 outline-none text-[13px] text-navy"
                                        placeholder="Ex: João da Silva"
                                    />
                                </div>

                                <div>
                                    <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">
                                        Telefone *
                                    </label>
                                    <input
                                        value={newClient.phone || ''}
                                        onChange={e => setNewClient({ ...newClient, phone: formatPhone(e.target.value) })}
                                        className="w-full h-9 px-3 rounded-lg border border-slate-200 focus:border-slate-400 outline-none text-[13px] text-navy tabular-nums"
                                        placeholder="(00) 00000-0000"
                                        maxLength={15}
                                    />
                                </div>

                                <div>
                                    <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">
                                        Email
                                    </label>
                                    <input
                                        value={newClient.email || ''}
                                        onChange={e => setNewClient({ ...newClient, email: e.target.value })}
                                        className="w-full h-9 px-3 rounded-lg border border-slate-200 focus:border-slate-400 outline-none text-[13px] text-navy"
                                        placeholder="cliente@email.com"
                                    />
                                </div>

                                <div>
                                    <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">
                                        CPF
                                    </label>
                                    <input
                                        value={newClient.cpf || ''}
                                        onChange={e => setNewClient({ ...newClient, cpf: formatCPF(e.target.value) })}
                                        className="w-full h-9 px-3 rounded-lg border border-slate-200 focus:border-slate-400 outline-none text-[13px] text-navy tabular-nums"
                                        placeholder="000.000.000-00"
                                        maxLength={14}
                                    />
                                </div>

                                <div>
                                    <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">
                                        RG
                                    </label>
                                    <input
                                        value={newClient.rg || ''}
                                        onChange={e => setNewClient({ ...newClient, rg: e.target.value })}
                                        className="w-full h-9 px-3 rounded-lg border border-slate-200 focus:border-slate-400 outline-none text-[13px] text-navy tabular-nums"
                                        placeholder="RG"
                                        maxLength={20}
                                    />
                                </div>

                                <div>
                                    <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">
                                        CEP
                                    </label>
                                    <input
                                        value={newClient.zip || ''}
                                        onChange={e => handleCEPChange(e.target.value)}
                                        className="w-full h-9 px-3 rounded-lg border border-slate-200 focus:border-slate-400 outline-none text-[13px] text-navy tabular-nums"
                                        placeholder="00000-000"
                                        maxLength={9}
                                    />
                                </div>

                                <div>
                                    <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">
                                        Bairro
                                    </label>
                                    <input
                                        value={newClient.neighborhood || ''}
                                        onChange={e => setNewClient({ ...newClient, neighborhood: e.target.value })}
                                        className="w-full h-9 px-3 rounded-lg border border-slate-200 focus:border-slate-400 outline-none text-[13px] text-navy"
                                    />
                                </div>

                                <div className="col-span-1 md:col-span-2">
                                    <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">
                                        Endereço (Rua, Av, etc.)
                                    </label>
                                    <input
                                        value={newClient.address || ''}
                                        onChange={e => setNewClient({ ...newClient, address: e.target.value })}
                                        className="w-full h-9 px-3 rounded-lg border border-slate-200 focus:border-slate-400 outline-none text-[13px] text-navy"
                                        placeholder="Rua das Flores, 123"
                                    />
                                </div>

                                <div>
                                    <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">
                                        Cidade
                                    </label>
                                    <input
                                        value={newClient.city || ''}
                                        onChange={e => setNewClient({ ...newClient, city: e.target.value })}
                                        className="w-full h-9 px-3 rounded-lg border border-slate-200 focus:border-slate-400 outline-none text-[13px] text-navy"
                                    />
                                </div>

                                <div>
                                    <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">
                                        Estado (UF)
                                    </label>
                                    <input
                                        value={newClient.state || ''}
                                        onChange={e => setNewClient({ ...newClient, state: e.target.value })}
                                        className="w-full h-9 px-3 rounded-lg border border-slate-200 focus:border-slate-400 outline-none text-[13px] text-navy uppercase"
                                        maxLength={2}
                                        placeholder="PA"
                                    />
                                </div>

                                <div>
                                    <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">
                                        Data de nascimento
                                    </label>
                                    <input
                                        type="date"
                                        value={newClient.birthDate || ''}
                                        onChange={e => setNewClient({ ...newClient, birthDate: e.target.value })}
                                        className="w-full h-9 px-3 rounded-lg border border-slate-200 focus:border-slate-400 outline-none text-[13px] text-navy"
                                    />
                                </div>

                                <div className="col-span-1 md:col-span-2 pt-1">
                                    <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-2">
                                        {newClient.id && !newClient.profileType ? 'Cliente Legado (Medidas Antigas)' : 'Tipo de Cliente'}
                                    </label>
                                    {(!newClient.id || newClient.profileType) ? (
                                        <div className="grid grid-cols-2 gap-2.5">
                                            <button
                                                type="button"
                                                onClick={() => setNewClient({ ...newClient, profileType: 'Comum' })}
                                                className={`h-9 rounded-lg border text-[12.5px] font-semibold transition-colors ${
                                                    newClient.profileType !== 'Debutante'
                                                        ? 'bg-navy text-white border-navy'
                                                        : 'bg-white text-slate-500 border-slate-200 hover:text-navy'
                                                }`}
                                            >
                                                Comum
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => setNewClient({ ...newClient, profileType: 'Debutante' })}
                                                className={`h-9 rounded-lg border text-[12.5px] font-semibold transition-colors ${
                                                    newClient.profileType === 'Debutante'
                                                        ? 'bg-navy text-white border-navy'
                                                        : 'bg-white text-slate-500 border-slate-200 hover:text-navy'
                                                }`}
                                            >
                                                Debutante
                                            </button>
                                        </div>
                                    ) : (
                                        <div className="p-3 bg-slate-50 rounded-lg border border-slate-200 text-[12px] text-slate-500">
                                            Este cliente foi cadastrado antes do novo sistema de medidas. Suas medidas originais serão preservadas.
                                        </div>
                                    )}
                                </div>

                                <div className="col-span-1 md:col-span-2 pt-2">
                                    <label className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-2.5 flex items-center gap-1.5">
                                        <span className="material-symbols-outlined text-[15px]">straighten</span>
                                        Medidas ({newClient.profileType || 'Legado'})
                                    </label>
                                    <div className="grid grid-cols-3 md:grid-cols-5 gap-2.5">
                                        {(!newClient.profileType
                                            ? LEGACY_FIELDS
                                            : newClient.profileType === 'Debutante'
                                            ? DEBUTANTE_FIELDS
                                            : COMMON_FIELDS
                                        ).map((m) => (
                                            <div key={m.k}>
                                                <label
                                                    className="block text-[10px] font-medium text-slate-400 uppercase mb-1 truncate"
                                                    title={m.l}
                                                >
                                                    {m.l}
                                                </label>
                                                <input
                                                    value={newClient.measurements?.[m.k as keyof typeof newClient.measurements] || ''}
                                                    onChange={e =>
                                                        setNewClient({
                                                            ...newClient,
                                                            measurements: { ...newClient.measurements, [m.k]: e.target.value }
                                                        })
                                                    }
                                                    className="w-full h-8 px-2 text-center rounded-lg border border-slate-200 focus:border-slate-400 outline-none text-[12.5px] font-semibold text-navy tabular-nums"
                                                />
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            </div>
                        </div>

                        <div className="px-6 py-3.5 border-t border-slate-100 bg-slate-50/50 flex justify-end gap-2">
                            <button
                                onClick={() => setIsModalOpen(false)}
                                className="h-9 px-4 rounded-lg border border-slate-200 bg-white text-[12.5px] font-medium text-slate-600 hover:bg-slate-50 transition-colors"
                            >
                                Cancelar
                            </button>
                            <button
                                onClick={handleSave}
                                className="h-9 px-4 rounded-lg bg-navy text-white text-[12.5px] font-semibold hover:bg-slate-800 transition-colors"
                            >
                                Salvar cliente
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* Confirmation Modal */}
            <ConfirmationModal
                isOpen={!!confirmDeleteId}
                onClose={() => setConfirmDeleteId(null)}
                onConfirm={handleConfirmDelete}
                title="Excluir Cliente"
                description="Tem certeza que deseja excluir esse cliente? Todo o histórico de locações e pagamentos será perdido permanentemente."
                confirmText="Excluir Cliente"
                isDangerous={true}
            />

            <NewAppointmentModal
                isOpen={!!apptClientId}
                onClose={() => setApptClientId(null)}
                initialClientId={apptClientId || undefined}
            />
        </div>
    );
}
