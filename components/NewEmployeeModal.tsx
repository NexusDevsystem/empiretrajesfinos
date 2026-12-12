import React, { useState, useEffect } from 'react';
import { Employee } from '../types';

interface NewEmployeeModalProps {
    isOpen: boolean;
    onClose: () => void;
    onSave: (employee: Partial<Employee>) => void;
    initialData?: Employee | null;
}

export default function NewEmployeeModal({ isOpen, onClose, onSave, initialData }: NewEmployeeModalProps) {
    const [name, setName] = useState('');
    const [role, setRole] = useState('');
    const [email, setEmail] = useState('');
    const [phone, setPhone] = useState('');
    const [status, setStatus] = useState<Employee['status']>('Ativo');
    const [salary, setSalary] = useState('');
    const [commissionRate, setCommissionRate] = useState('');

    useEffect(() => {
        if (isOpen) {
            if (initialData) {
                setName(initialData.name);
                setRole(initialData.role);
                setEmail(initialData.email);
                setPhone(initialData.phone);
                setStatus(initialData.status);
                setSalary(initialData.salary?.toString() || '');
                setCommissionRate(initialData.commissionRate?.toString() || '');
            } else {
                setName('');
                setRole('');
                setEmail('');
                setPhone('');
                setStatus('Ativo');
                setSalary('');
                setCommissionRate('');
            }
        }
    }, [isOpen, initialData]);

    if (!isOpen) return null;

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        onSave({
            name,
            role,
            email,
            phone,
            status,
            salary: salary ? parseFloat(salary) : 0,
            commissionRate: commissionRate ? parseFloat(commissionRate) : 0,
            admissionDate: initialData?.admissionDate || new Date().toISOString()
        });
        onClose();
    };

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <div className="absolute inset-0 bg-slate-950/40 backdrop-blur-[2px]" onClick={onClose} />
            <div className="relative bg-white rounded-xl border border-slate-200 shadow-2xl w-full max-w-lg overflow-hidden flex flex-col max-h-[90vh] animate-in zoom-in-95 duration-200">
                <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
                    <h2 className="text-base font-bold text-navy">
                        {initialData ? 'Editar colaborador' : 'Novo colaborador'}
                    </h2>
                    <button
                        onClick={onClose}
                        className="size-8 rounded-lg hover:bg-slate-100 flex items-center justify-center text-slate-400 hover:text-navy transition-colors"
                    >
                        <span className="material-symbols-outlined text-[18px]">close</span>
                    </button>
                </div>

                <div className="p-6 overflow-y-auto">
                    <form id="employee-form" onSubmit={handleSubmit} className="space-y-4">
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                            <div>
                                <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">
                                    Nome completo *
                                </label>
                                <input
                                    required
                                    value={name}
                                    onChange={e => setName(e.target.value)}
                                    className="w-full h-9 px-3 rounded-lg border border-slate-200 focus:border-slate-400 outline-none text-[13px] text-navy"
                                    placeholder="Ex: Ana Silva"
                                />
                            </div>
                            <div>
                                <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">
                                    Cargo / Função *
                                </label>
                                <input
                                    required
                                    value={role}
                                    onChange={e => setRole(e.target.value)}
                                    className="w-full h-9 px-3 rounded-lg border border-slate-200 focus:border-slate-400 outline-none text-[13px] text-navy"
                                    placeholder="Ex: Vendedora"
                                />
                            </div>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                            <div>
                                <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">
                                    Email
                                </label>
                                <input
                                    type="email"
                                    value={email}
                                    onChange={e => setEmail(e.target.value)}
                                    className="w-full h-9 px-3 rounded-lg border border-slate-200 focus:border-slate-400 outline-none text-[13px] text-navy"
                                    placeholder="ana@empire.com"
                                />
                            </div>
                            <div>
                                <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">
                                    Telefone
                                </label>
                                <input
                                    value={phone}
                                    onChange={e => setPhone(e.target.value)}
                                    className="w-full h-9 px-3 rounded-lg border border-slate-200 focus:border-slate-400 outline-none text-[13px] text-navy tabular-nums"
                                    placeholder="(11) 99999-9999"
                                />
                            </div>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                            <div>
                                <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">
                                    Salário base (R$)
                                </label>
                                <input
                                    type="number"
                                    value={salary}
                                    onChange={e => setSalary(e.target.value)}
                                    className="w-full h-9 px-3 rounded-lg border border-slate-200 focus:border-slate-400 outline-none text-[13px] text-navy tabular-nums"
                                    placeholder="0.00"
                                />
                            </div>
                            <div>
                                <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">
                                    Comissão (%)
                                </label>
                                <input
                                    type="number"
                                    value={commissionRate}
                                    onChange={e => setCommissionRate(e.target.value)}
                                    className="w-full h-9 px-3 rounded-lg border border-slate-200 focus:border-slate-400 outline-none text-[13px] text-navy tabular-nums"
                                    placeholder="Ex: 5"
                                />
                            </div>
                        </div>

                        <div>
                            <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1.5">
                                Status
                            </label>
                            <div className="grid grid-cols-4 gap-2">
                                {(['Ativo', 'Férias', 'Afastado', 'Desligado'] as const).map(s => (
                                    <button
                                        key={s}
                                        type="button"
                                        onClick={() => setStatus(s)}
                                        className={`h-8 rounded-lg text-[12px] font-medium border transition-colors ${
                                            status === s
                                                ? 'bg-navy text-white border-navy font-semibold'
                                                : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                                        }`}
                                    >
                                        {s}
                                    </button>
                                ))}
                            </div>
                        </div>
                    </form>
                </div>

                <div className="px-6 py-3.5 border-t border-slate-100 bg-slate-50/60 flex justify-end gap-2">
                    <button
                        type="button"
                        onClick={onClose}
                        className="h-9 px-4 rounded-lg border border-slate-200 bg-white text-[12.5px] font-medium text-slate-600 hover:bg-slate-50 transition-colors"
                    >
                        Cancelar
                    </button>
                    <button
                        type="submit"
                        form="employee-form"
                        className="h-9 px-4 bg-navy text-white text-[12.5px] font-semibold rounded-lg hover:bg-slate-800 transition-colors"
                    >
                        Salvar
                    </button>
                </div>
            </div>
        </div>
    );
}
