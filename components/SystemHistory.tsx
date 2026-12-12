import React, { useState, useEffect } from 'react';
import { logsAPI } from '../services/api';
import { useToast } from '../contexts/ToastContext';
import { usePrivacy } from '../contexts/PrivacyContext';

export default function SystemHistory() {
    const { showToast } = useToast();
    const { maskLogText } = usePrivacy();
    const [logs, setLogs] = useState<any[]>([]);
    const [loading, setLoading] = useState(false);

    const [dateRange, setDateRange] = useState({ start: '', end: '' });
    const [selectedUser, setSelectedUser] = useState('Todos usuários');
    const [selectedModule, setSelectedModule] = useState('Todos módulos');
    const [searchQuery, setSearchQuery] = useState('');

    const [availableUsers, setAvailableUsers] = useState<any[]>([]);

    const [currentPage, setCurrentPage] = useState(1);
    const [itemsPerPage, setItemsPerPage] = useState(10);
    const [totalItems, setTotalItems] = useState(0);
    const [totalPages, setTotalPages] = useState(1);

    useEffect(() => {
        fetchUsers();
    }, []);

    useEffect(() => {
        const timeoutId = setTimeout(() => {
            fetchLogs();
        }, 500);
        return () => clearTimeout(timeoutId);
    }, [currentPage, itemsPerPage, selectedUser, selectedModule, dateRange, searchQuery]);

    const fetchUsers = async () => {
        try {
            const users = await logsAPI.getUsers();
            setAvailableUsers(users);
        } catch (error) {
            console.error('Error fetching users for filter', error);
        }
    };

    const fetchLogs = async () => {
        setLoading(true);
        try {
            const params: any = {
                page: currentPage,
                limit: itemsPerPage
            };

            if (selectedUser !== 'Todos usuários') params.user = selectedUser;
            if (selectedModule !== 'Todos módulos') params.module = selectedModule;
            if (searchQuery) params.search = searchQuery;
            if (dateRange.start) params.startDate = dateRange.start;
            if (dateRange.end) params.endDate = dateRange.end;

            const response = await logsAPI.getAll(params);
            setLogs(response.data);
            setTotalItems(response.pagination.total);
            setTotalPages(Math.max(1, response.pagination.pages || 1));
        } catch (error) {
            console.error('Error fetching logs', error);
            showToast('error', 'Erro ao carregar histórico do sistema.');
        } finally {
            setLoading(false);
        }
    };

    const formatTimestamp = (isoString: string) => {
        if (!isoString) return '';
        const date = new Date(isoString);
        return date.toLocaleString('pt-BR', {
            day: '2-digit',
            month: '2-digit',
            year: 'numeric',
            hour: '2-digit',
            minute: '2-digit'
        });
    };

    return (
        <div className="w-full flex flex-col gap-4 pb-8 animate-in fade-in duration-500">
            <div>
                <h1 className="text-xl font-bold tracking-tight text-navy">Histórico do sistema</h1>
                <p className="text-[13px] text-slate-500 mt-0.5">
                    Registro de auditoria e ações realizadas pelos usuários
                </p>
            </div>

            <div className="bg-white rounded-xl border border-slate-200/80 overflow-hidden">
                {/* Filters Bar */}
                <div className="p-3 border-b border-slate-100 flex flex-wrap gap-2.5 items-center">
                    <div className="flex-1 min-w-[200px] relative">
                        <span className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 text-[17px]">
                            search
                        </span>
                        <input
                            type="text"
                            placeholder="Buscar por descrição..."
                            value={searchQuery}
                            onChange={(e) => {
                                setSearchQuery(e.target.value);
                                setCurrentPage(1);
                            }}
                            className="w-full h-9 bg-slate-50/80 border border-slate-200/70 rounded-lg pl-9 pr-3 text-[13px] text-navy outline-none focus:bg-white focus:border-slate-300 transition-colors"
                        />
                    </div>

                    <div className="flex items-center w-full sm:w-auto justify-between bg-slate-50/80 border border-slate-200/70 rounded-lg px-2.5 h-10 sm:h-9 gap-2">
                        <input
                            type="date"
                            value={dateRange.start}
                            className="text-[12.5px] text-slate-600 outline-none bg-transparent tabular-nums flex-1 min-w-0"
                            onChange={(e) => {
                                setDateRange(prev => ({ ...prev, start: e.target.value }));
                                setCurrentPage(1);
                            }}
                        />
                        <span className="text-slate-300">-</span>
                        <input
                            type="date"
                            value={dateRange.end}
                            className="text-[12.5px] text-slate-600 outline-none bg-transparent tabular-nums flex-1 min-w-0"
                            onChange={(e) => {
                                setDateRange(prev => ({ ...prev, end: e.target.value }));
                                setCurrentPage(1);
                            }}
                        />
                    </div>

                    <div className="relative flex-1 sm:flex-initial">
                        <select
                            value={selectedUser}
                            onChange={(e) => {
                                setSelectedUser(e.target.value);
                                setCurrentPage(1);
                            }}
                            className="w-full sm:w-auto h-10 sm:h-9 appearance-none bg-white border border-slate-200 text-slate-700 text-[12.5px] font-medium rounded-lg pl-3 pr-8 outline-none cursor-pointer hover:border-slate-300 transition-colors"
                        >
                            <option>Todos usuários</option>
                            {availableUsers.map(u => (
                                <option key={u._id} value={u.full_name}>{u.full_name}</option>
                            ))}
                        </select>
                        <span className="material-symbols-outlined absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 text-[16px] pointer-events-none">
                            expand_more
                        </span>
                    </div>

                    <div className="relative flex-1 sm:flex-initial">
                        <select
                            value={selectedModule}
                            onChange={(e) => {
                                setSelectedModule(e.target.value);
                                setCurrentPage(1);
                            }}
                            className="w-full sm:w-auto h-10 sm:h-9 appearance-none bg-white border border-slate-200 text-slate-700 text-[12.5px] font-medium rounded-lg pl-3 pr-8 outline-none cursor-pointer hover:border-slate-300 transition-colors"
                        >
                            <option>Todos módulos</option>
                            <option>Agendamentos</option>
                            <option>Clientes</option>
                            <option>Financeiro</option>
                            <option>Contratos</option>
                        </select>
                        <span className="material-symbols-outlined absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 text-[16px] pointer-events-none">
                            expand_more
                        </span>
                    </div>
                </div>

                {/* Mobile Cards */}
                <div className="md:hidden divide-y divide-slate-100">
                    {loading ? (
                        <div className="py-10 text-center text-slate-400 text-[13px]">
                            Carregando histórico...
                        </div>
                    ) : logs.length === 0 ? (
                        <div className="py-10 text-center text-slate-400 text-[13px]">
                            Nenhum registro encontrado.
                        </div>
                    ) : (
                        logs.map((item) => (
                            <div key={item._id} className="p-4 space-y-2">
                                <div className="flex items-center justify-between gap-2">
                                    <span className="px-2 py-0.5 rounded-md bg-slate-100 text-navy text-[11px] font-semibold">
                                        {item.module}
                                    </span>
                                    <span className="text-[11px] text-slate-400 tabular-nums">
                                        {formatTimestamp(item.timestamp)}
                                    </span>
                                </div>
                                <p className="text-[13px] text-slate-700 leading-relaxed">
                                    <span dangerouslySetInnerHTML={{ __html: maskLogText(item.description) }} />
                                </p>
                                <p className="text-[11.5px] font-medium text-slate-500">
                                    Por: <span className="text-navy">{item.user_name}</span>
                                </p>
                            </div>
                        ))
                    )}
                </div>

                {/* Desktop Table */}
                <div className="hidden md:block overflow-x-auto min-h-[300px]">
                    <table className="w-full text-left border-collapse">
                        <thead>
                            <tr className="border-b border-slate-200/80 bg-slate-50/70">
                                <th className="py-2.5 px-4 text-[11px] font-semibold uppercase text-slate-400 tracking-wider">Módulo</th>
                                <th className="py-2.5 px-4 text-[11px] font-semibold uppercase text-slate-400 tracking-wider w-1/2">Descrição</th>
                                <th className="py-2.5 px-4 text-[11px] font-semibold uppercase text-slate-400 tracking-wider">Data</th>
                                <th className="py-2.5 px-4 text-[11px] font-semibold uppercase text-slate-400 tracking-wider">Usuário</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                            {loading ? (
                                <tr>
                                    <td colSpan={4} className="py-10 text-center text-slate-400 text-[13px]">
                                        Carregando histórico...
                                    </td>
                                </tr>
                            ) : logs.length === 0 ? (
                                <tr>
                                    <td colSpan={4} className="py-10 text-center text-slate-400 text-[13px]">
                                        Nenhum registro encontrado.
                                    </td>
                                </tr>
                            ) : (
                                logs.map((item) => (
                                    <tr key={item._id} className="hover:bg-slate-50/70 transition-colors">
                                        <td className="py-3 px-4">
                                            <span className="px-2 py-0.5 rounded-md bg-slate-100 text-navy text-[11.5px] font-semibold">
                                                {item.module}
                                            </span>
                                        </td>
                                        <td className="py-3 px-4 text-[13px] text-slate-600">
                                            <span dangerouslySetInnerHTML={{ __html: maskLogText(item.description) }} />
                                        </td>
                                        <td className="py-3 px-4 text-[12.5px] text-slate-500 tabular-nums">
                                            {formatTimestamp(item.timestamp)}
                                        </td>
                                        <td className="py-3 px-4 text-[12.5px] font-medium text-navy">
                                            {item.user_name}
                                        </td>
                                    </tr>
                                ))
                            )}
                        </tbody>
                    </table>
                </div>

                {/* Pagination */}
                <div className="px-4 py-3 border-t border-slate-100 bg-slate-50/40 flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-1.5">
                        <button
                            disabled={currentPage === 1}
                            onClick={() => setCurrentPage(1)}
                            className="size-10 md:size-8 rounded-lg md:rounded-md flex items-center justify-center bg-white border border-slate-200 text-slate-500 disabled:opacity-40 hover:bg-slate-50 active:scale-95 transition-all"
                        >
                            <span className="material-symbols-outlined text-[18px] md:text-[16px]">keyboard_double_arrow_left</span>
                        </button>
                        <button
                            disabled={currentPage === 1}
                            onClick={() => setCurrentPage(prev => Math.max(1, prev - 1))}
                            className="size-10 md:size-8 rounded-lg md:rounded-md flex items-center justify-center bg-white border border-slate-200 text-slate-500 disabled:opacity-40 hover:bg-slate-50 active:scale-95 transition-all"
                        >
                            <span className="material-symbols-outlined text-[18px] md:text-[16px]">chevron_left</span>
                        </button>

                        <div className="h-10 md:h-8 min-w-10 md:min-w-8 px-2.5 rounded-lg md:rounded-md flex items-center justify-center bg-navy text-white text-[13px] md:text-[12.5px] font-semibold tabular-nums">
                            {currentPage}
                        </div>

                        <button
                            disabled={currentPage === totalPages}
                            onClick={() => setCurrentPage(prev => Math.min(totalPages, prev + 1))}
                            className="size-10 md:size-8 rounded-lg md:rounded-md flex items-center justify-center bg-white border border-slate-200 text-slate-500 disabled:opacity-40 hover:bg-slate-50 active:scale-95 transition-all"
                        >
                            <span className="material-symbols-outlined text-[18px] md:text-[16px]">chevron_right</span>
                        </button>
                        <button
                            disabled={currentPage === totalPages}
                            onClick={() => setCurrentPage(totalPages)}
                            className="size-10 md:size-8 rounded-lg md:rounded-md flex items-center justify-center bg-white border border-slate-200 text-slate-500 disabled:opacity-40 hover:bg-slate-50 active:scale-95 transition-all"
                        >
                            <span className="material-symbols-outlined text-[18px] md:text-[16px]">keyboard_double_arrow_right</span>
                        </button>
                    </div>

                    <div className="flex items-center gap-3">
                        <div className="relative">
                            <select
                                value={itemsPerPage}
                                onChange={(e) => {
                                    setItemsPerPage(Number(e.target.value));
                                    setCurrentPage(1);
                                }}
                                className="appearance-none h-8 bg-white border border-slate-200 text-slate-600 text-[12px] font-medium rounded-md pl-2.5 pr-6 outline-none cursor-pointer"
                            >
                                <option value={10}>10</option>
                                <option value={20}>20</option>
                                <option value={50}>50</option>
                            </select>
                            <span className="material-symbols-outlined absolute right-1 top-1/2 -translate-y-1/2 text-slate-400 text-[15px] pointer-events-none">
                                expand_more
                            </span>
                        </div>
                        <span className="text-[12px] text-slate-500 tabular-nums">
                            {logs.length > 0 ? (currentPage - 1) * itemsPerPage + 1 : 0}–{Math.min(currentPage * itemsPerPage, totalItems)} de {totalItems}
                        </span>
                    </div>
                </div>
            </div>
        </div>
    );
}
