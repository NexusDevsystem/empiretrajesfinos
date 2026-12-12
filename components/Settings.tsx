import React, { useState, useEffect } from 'react';
import { useApp } from '../contexts/AppContext';
import { useToast } from '../contexts/ToastContext';

export default function Settings() {
    const { signOut, storeSettings, updateStoreSettings } = useApp();
    const { showToast } = useToast();
    const [formData, setFormData] = useState<any>(storeSettings || {});
    const [isSaving, setIsSaving] = useState(false);

    useEffect(() => {
        if (storeSettings) {
            setFormData(storeSettings);
        }
    }, [storeSettings]);

    const handleChange = (field: string, value: string) => {
        setFormData((prev: any) => ({ ...prev, [field]: value }));
    };

    const handleSave = async () => {
        setIsSaving(true);
        try {
            await updateStoreSettings(formData);
            showToast('success', 'Configurações salvas com sucesso!');
        } catch (error) {
            console.error('Erro ao salvar:', error);
            showToast('error', 'Erro ao salvar. Tente novamente.');
        } finally {
            setIsSaving(false);
        }
    };

    return (
        <div className="w-full pb-10 space-y-5 animate-in fade-in duration-500">
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
                <div>
                    <h1 className="text-xl font-bold tracking-tight text-navy">Configurações</h1>
                    <p className="text-[13px] text-slate-500 mt-0.5">
                        Dados institucionais da loja e preferências do sistema
                    </p>
                </div>
                <button
                    onClick={handleSave}
                    disabled={isSaving}
                    className="h-9 px-4 bg-navy text-white text-[12.5px] font-semibold rounded-lg hover:bg-slate-800 transition-colors inline-flex items-center gap-1.5 disabled:opacity-50 disabled:cursor-not-allowed"
                >
                    <span className="material-symbols-outlined text-[16px]">save</span>
                    {isSaving ? 'Salvando...' : 'Salvar alterações'}
                </button>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                {/* Store Profile */}
                <section className="lg:col-span-8 bg-white rounded-xl border border-slate-200/80 p-5">
                    <div className="pb-3 mb-4 border-b border-slate-100">
                        <h2 className="text-[14px] font-semibold text-navy">Perfil da loja</h2>
                        <p className="text-[12px] text-slate-400">Informações exibidas em contratos e recibos</p>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div>
                            <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">
                                Nome da loja
                            </label>
                            <input
                                className="w-full h-9 px-3 rounded-lg border border-slate-200 bg-slate-50/70 focus:bg-white focus:border-slate-400 outline-none text-[13px] font-medium text-navy transition-colors"
                                value={formData.store_name || ''}
                                onChange={(e) => handleChange('store_name', e.target.value)}
                            />
                        </div>
                        <div>
                            <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">
                                CNPJ
                            </label>
                            <input
                                className="w-full h-9 px-3 rounded-lg border border-slate-200 focus:border-slate-400 outline-none text-[13px] text-navy tabular-nums transition-colors"
                                value={formData.store_cnpj || ''}
                                onChange={(e) => handleChange('store_cnpj', e.target.value)}
                                placeholder="00.000.000/0001-00"
                            />
                        </div>
                        <div className="md:col-span-2">
                            <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">
                                Endereço
                            </label>
                            <input
                                className="w-full h-9 px-3 rounded-lg border border-slate-200 focus:border-slate-400 outline-none text-[13px] text-navy transition-colors"
                                value={formData.store_address || ''}
                                onChange={(e) => handleChange('store_address', e.target.value)}
                                placeholder="Rua das Flores, 123 - Centro"
                            />
                        </div>
                        <div>
                            <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">
                                Telefone / WhatsApp
                            </label>
                            <input
                                className="w-full h-9 px-3 rounded-lg border border-slate-200 focus:border-slate-400 outline-none text-[13px] text-navy tabular-nums transition-colors"
                                value={formData.store_phone || ''}
                                onChange={(e) => handleChange('store_phone', e.target.value)}
                                placeholder="(99) 99999-9999"
                            />
                        </div>
                        <div>
                            <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">
                                Instagram
                            </label>
                            <input
                                className="w-full h-9 px-3 rounded-lg border border-slate-200 focus:border-slate-400 outline-none text-[13px] text-navy transition-colors"
                                value={formData.store_instagram || ''}
                                onChange={(e) => handleChange('store_instagram', e.target.value)}
                                placeholder="@loja"
                            />
                        </div>
                    </div>
                </section>

                {/* Right Column: Notifications + Account */}
                <div className="lg:col-span-4 space-y-5">
                    <section className="bg-white rounded-xl border border-slate-200/80 p-5">
                        <div className="pb-3 mb-4 border-b border-slate-100">
                            <h2 className="text-[14px] font-semibold text-navy">Notificações</h2>
                            <p className="text-[12px] text-slate-400">Preferências de alertas operacionais</p>
                        </div>

                        <div className="flex items-center justify-between gap-3">
                            <div>
                                <p className="font-medium text-navy text-[13px]">Alertas de atraso</p>
                                <p className="text-[11.5px] text-slate-400 mt-0.5">
                                    Avisar quando houver devolução atrasada
                                </p>
                            </div>
                            <label className="relative inline-flex items-center cursor-pointer shrink-0">
                                <input
                                    type="checkbox"
                                    className="sr-only peer"
                                    checked={formData.delay_alerts !== false}
                                    onChange={(e) => setFormData((prev: any) => ({ ...prev, delay_alerts: e.target.checked }))}
                                />
                                <div className="w-10 h-5 bg-slate-200 rounded-full peer peer-checked:after:translate-x-5 after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-navy" />
                            </label>
                        </div>
                    </section>

                    <section className="bg-white rounded-xl border border-slate-200/80 p-5">
                        <div className="pb-3 mb-4 border-b border-slate-100">
                            <h2 className="text-[14px] font-semibold text-navy">Sessão e conta</h2>
                            <p className="text-[12px] text-slate-400">Encerrar acesso neste dispositivo</p>
                        </div>

                        <button
                            onClick={signOut}
                            className="w-full h-9 px-4 border border-red-200 text-red-600 font-semibold rounded-lg text-[12.5px] hover:bg-red-50 transition-colors inline-flex items-center justify-center gap-1.5"
                        >
                            <span className="material-symbols-outlined text-[16px]">logout</span>
                            Sair da conta
                        </button>
                    </section>
                </div>
            </div>
        </div>
    );
}
