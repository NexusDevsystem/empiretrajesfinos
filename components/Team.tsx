import React, { useState } from 'react';
import { useApp } from '../contexts/AppContext';
import { Employee } from '../types';
import { useToast } from '../contexts/ToastContext';
import { usePrivacy } from '../contexts/PrivacyContext';

export default function Team() {
    const { employees, updateEmployee, deleteEmployee, profile: currentUserProfile } = useApp();
    const { showToast } = useToast();
    const { maskSensitive } = usePrivacy();
    const [loading, setLoading] = useState<string | null>(null);

    const pendingUsers = employees.filter(e => e.role === 'pending');
    const activeUsers = employees.filter(e => e.role !== 'pending');

    const handleRoleChange = async (employee: Employee, newRole: string) => {
        if (loading) return;
        setLoading(employee.id);
        try {
            await updateEmployee({ ...employee, role: newRole });
            showToast('success', 'Permissão atualizada com sucesso!');
        } catch (error) {
            showToast('error', 'Erro ao atualizar permissão.');
        } finally {
            setLoading(null);
        }
    };

    const handleDelete = async (id: string) => {
        if (!confirm('Tem certeza que deseja remover este colaborador?')) return;
        if (loading) return;
        setLoading(id);
        try {
            await deleteEmployee(id);
            showToast('success', 'Colaborador removido com sucesso!');
        } catch (error) {
            showToast('error', 'Erro ao remover colaborador.');
        } finally {
            setLoading(null);
        }
    };

    const getRoleColor = (role: string) => {
        switch (role) {
            case 'admin': return 'bg-purple-50 text-purple-700';
            case 'gerente': return 'bg-blue-50 text-blue-700';
            case 'vendedor': return 'bg-emerald-50 text-emerald-700';
            case 'pending': return 'bg-amber-50 text-amber-700';
            default: return 'bg-slate-100 text-slate-700';
        }
    };

    const getRoleLabel = (role: string) => {
        switch (role) {
            case 'admin': return 'Administrador';
            case 'gerente': return 'Gerente';
            case 'vendedor': return 'Vendedor';
            case 'pending': return 'Pendente';
            default: return role;
        }
    };

    return (
        <div className="w-full flex flex-col gap-5 pb-10 animate-in fade-in duration-500">
            <div className="flex flex-wrap justify-between items-end gap-3">
                <div>
                    <h1 className="text-xl font-bold tracking-tight text-navy">Equipe</h1>
                    <p className="text-[13px] text-slate-500 mt-0.5">
                        Gestão de colaboradores, aprovações e níveis de acesso
                    </p>
                </div>
            </div>

            {/* Pending Requests Section */}
            {pendingUsers.length > 0 && (
                <div className="bg-amber-50/50 border border-amber-200/70 rounded-xl p-4 space-y-3">
                    <div className="flex items-center gap-2">
                        <span className="material-symbols-outlined text-[18px] text-amber-600">person_add</span>
                        <h3 className="font-semibold text-navy text-[13.5px]">
                            Solicitações de acesso ({pendingUsers.length})
                        </h3>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                        {pendingUsers.map(user => (
                            <div key={user.id} className="bg-white p-3.5 rounded-xl border border-amber-200/70 flex flex-col gap-3">
                                <div className="flex items-center gap-3">
                                    <div className="size-9 rounded-lg bg-navy text-white flex items-center justify-center font-semibold text-[11px] uppercase shrink-0">
                                        {(user.name || 'US').substring(0, 2)}
                                    </div>
                                    <div className="min-w-0">
                                        <p className="font-semibold text-navy text-[13px] truncate">{user.name || 'Usuário'}</p>
                                        <p className="text-[11.5px] text-slate-400 truncate">
                                            {maskSensitive(user.email, '••••••@••••')}
                                        </p>
                                    </div>
                                </div>
                                <div className="flex gap-2">
                                    <button
                                        onClick={() => handleRoleChange(user, 'vendedor')}
                                        disabled={loading === user.id}
                                        className="flex-1 h-8 bg-navy text-white text-[12px] font-semibold rounded-lg hover:bg-slate-800 transition-colors flex items-center justify-center gap-1"
                                    >
                                        <span className="material-symbols-outlined text-[15px]">check</span>
                                        <span>Aprovar (Vendedor)</span>
                                    </button>
                                    <button
                                        onClick={() => handleDelete(user.id)}
                                        disabled={loading === user.id}
                                        className="size-8 border border-slate-200 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg flex items-center justify-center transition-colors"
                                        title="Recusar"
                                    >
                                        <span className="material-symbols-outlined text-[17px]">close</span>
                                    </button>
                                </div>
                            </div>
                        ))}
                    </div>
                </div>
            )}

            {/* Active List */}
            <div className="bg-white rounded-xl border border-slate-200/80 overflow-hidden">
                <div className="px-4 py-3.5 border-b border-slate-100 flex items-center justify-between">
                    <div className="flex items-center gap-2">
                        <span className="material-symbols-outlined text-slate-400 text-[18px]">group</span>
                        <h3 className="font-semibold text-navy text-[14px]">Membros ativos</h3>
                    </div>
                    <span className="text-[11.5px] text-slate-400 tabular-nums">
                        {activeUsers.length} {activeUsers.length === 1 ? 'membro' : 'membros'}
                    </span>
                </div>

                {/* Mobile Card View */}
                <div className="md:hidden divide-y divide-slate-100">
                    {activeUsers.length === 0 ? (
                        <div className="p-8 text-center text-slate-400 text-[13px]">
                            Nenhum colaborador ativo encontrado.
                        </div>
                    ) : (
                        activeUsers.map((employee) => (
                            <div key={employee.id} className="p-4 space-y-3">
                                <div className="flex items-center gap-3">
                                    {employee.avatar ? (
                                        <div
                                            className="size-10 rounded-lg bg-cover bg-center border border-slate-200 shrink-0"
                                            style={{ backgroundImage: `url('${employee.avatar}')` }}
                                        />
                                    ) : (
                                        <div className="size-10 rounded-lg bg-navy text-white flex items-center justify-center font-semibold text-xs uppercase shrink-0">
                                            {(employee.name || 'US').substring(0, 2)}
                                        </div>
                                    )}
                                    <div className="flex-1 min-w-0">
                                        <div className="flex items-center gap-1.5">
                                            <p className="font-semibold text-navy text-[13px] truncate">{employee.name || 'Usuário'}</p>
                                            {currentUserProfile?.id === employee.id && (
                                                <span className="text-[10px] bg-slate-100 text-slate-600 px-1.5 py-0.5 rounded font-semibold">
                                                    Você
                                                </span>
                                            )}
                                        </div>
                                        <p className="text-[11.5px] text-slate-400 truncate">
                                            {maskSensitive(employee.email, '••••••@••••')}
                                        </p>
                                        <div className="flex items-center gap-2 mt-1">
                                            <span className={`px-2 py-0.5 rounded-full text-[10.5px] font-medium ${getRoleColor(employee.role)}`}>
                                                {getRoleLabel(employee.role)}
                                            </span>
                                        </div>
                                    </div>
                                </div>
                                {currentUserProfile?.id !== employee.id && (
                                    <div className="flex items-center gap-2 pt-2 border-t border-slate-100">
                                        <select
                                            value={employee.role}
                                            disabled={loading === employee.id}
                                            onChange={(e) => handleRoleChange(employee, e.target.value)}
                                            className="flex-1 h-8 text-[12px] border border-slate-200 rounded-lg px-2 bg-white text-slate-700 outline-none cursor-pointer"
                                        >
                                            <option value="pending">Pendente</option>
                                            <option value="vendedor">Vendedor</option>
                                            <option value="gerente">Gerente</option>
                                            <option value="admin">Admin</option>
                                        </select>
                                        <button
                                            onClick={() => handleDelete(employee.id)}
                                            disabled={loading === employee.id}
                                            className="size-8 flex items-center justify-center text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors"
                                            title="Remover"
                                        >
                                            <span className="material-symbols-outlined text-[18px]">delete</span>
                                        </button>
                                    </div>
                                )}
                            </div>
                        ))
                    )}
                </div>

                {/* Desktop Table View */}
                <div className="hidden md:block overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                        <thead>
                            <tr className="bg-slate-50/70 border-b border-slate-200/80 text-[11px] uppercase tracking-wider text-slate-400">
                                <th className="py-2.5 px-4 font-semibold">Colaborador</th>
                                <th className="py-2.5 px-4 font-semibold">Email</th>
                                <th className="py-2.5 px-4 font-semibold">Função</th>
                                <th className="py-2.5 px-4 font-semibold">Data de início</th>
                                <th className="py-2.5 px-4 font-semibold text-right">Ações</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                            {activeUsers.length === 0 ? (
                                <tr>
                                    <td colSpan={5} className="p-8 text-center text-slate-400 text-[13px]">
                                        Nenhum colaborador ativo encontrado.
                                    </td>
                                </tr>
                            ) : (
                                activeUsers.map((employee) => (
                                    <tr key={employee.id} className="hover:bg-slate-50/70 transition-colors">
                                        <td className="py-3 px-4">
                                            <div className="flex items-center gap-3">
                                                {employee.avatar ? (
                                                    <div
                                                        className="size-9 rounded-lg bg-cover bg-center border border-slate-200 shrink-0"
                                                        style={{ backgroundImage: `url('${employee.avatar}')` }}
                                                    />
                                                ) : (
                                                    <div className="size-9 rounded-lg bg-navy text-white flex items-center justify-center font-semibold text-[11px] uppercase shrink-0">
                                                        {(employee.name || 'US').substring(0, 2)}
                                                    </div>
                                                )}
                                                <div className="flex items-center gap-2">
                                                    <p className="font-semibold text-navy text-[13px]">{employee.name || 'Usuário'}</p>
                                                    {currentUserProfile?.id === employee.id && (
                                                        <span className="text-[10px] bg-slate-100 text-slate-600 px-1.5 py-0.5 rounded font-semibold">
                                                            Você
                                                        </span>
                                                    )}
                                                </div>
                                            </div>
                                        </td>
                                        <td className="py-3 px-4 text-[12.5px] text-slate-600">
                                            {maskSensitive(employee.email, '••••••@••••')}
                                        </td>
                                        <td className="py-3 px-4">
                                            <span className={`px-2 py-0.5 rounded-full text-[11px] font-medium ${getRoleColor(employee.role)}`}>
                                                {getRoleLabel(employee.role)}
                                            </span>
                                        </td>
                                        <td className="py-3 px-4 text-[12.5px] text-slate-500 tabular-nums">
                                            {employee.admissionDate && !isNaN(new Date(employee.admissionDate).getTime())
                                                ? new Date(employee.admissionDate).toLocaleDateString('pt-BR')
                                                : '-'}
                                        </td>
                                        <td className="py-3 px-4 text-right">
                                            {currentUserProfile?.id !== employee.id && (
                                                <div className="inline-flex items-center justify-end gap-2">
                                                    <select
                                                        value={employee.role}
                                                        disabled={loading === employee.id}
                                                        onChange={(e) => handleRoleChange(employee, e.target.value)}
                                                        className="h-8 text-[12px] border border-slate-200 rounded-lg px-2 bg-white text-slate-700 outline-none cursor-pointer hover:border-slate-300 transition-colors"
                                                    >
                                                        <option value="pending">Pendente</option>
                                                        <option value="vendedor">Vendedor</option>
                                                        <option value="gerente">Gerente</option>
                                                        <option value="admin">Admin</option>
                                                    </select>

                                                    <button
                                                        onClick={() => handleDelete(employee.id)}
                                                        disabled={loading === employee.id}
                                                        className="size-7 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-md inline-flex items-center justify-center transition-colors"
                                                        title="Remover"
                                                    >
                                                        <span className="material-symbols-outlined text-[17px]">delete</span>
                                                    </button>
                                                </div>
                                            )}
                                        </td>
                                    </tr>
                                ))
                            )}
                        </tbody>
                    </table>
                </div>
            </div>
        </div>
    );
}
