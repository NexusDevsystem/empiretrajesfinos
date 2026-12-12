import React, { useState } from 'react';
import { useApp } from '../contexts/AppContext';

export default function PendingApprovalScreen() {
    const { signOut, user } = useApp();
    const [copied, setCopied] = useState(false);

    const handleCopyEmail = async () => {
        const email = user?.email || '';
        if (!email) return;
        try {
            if (navigator.clipboard?.writeText) {
                await navigator.clipboard.writeText(email);
            } else {
                const textArea = document.createElement('textarea');
                textArea.value = email;
                textArea.style.position = 'fixed';
                textArea.style.opacity = '0';
                document.body.appendChild(textArea);
                textArea.select();
                document.execCommand('copy');
                document.body.removeChild(textArea);
            }
            setCopied(true);
            setTimeout(() => setCopied(false), 2000);
        } catch (err) {
            console.error('Copy failed:', err);
        }
    };

    return (
        <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
            <div className="bg-white w-full max-w-md rounded-xl border border-slate-200 p-6 md:p-8 shadow-lg text-center animate-in fade-in duration-200">
                <div className="size-12 bg-amber-50 border border-amber-200 text-amber-600 rounded-xl flex items-center justify-center mx-auto mb-5">
                    <span className="material-symbols-outlined text-2xl">hourglass_empty</span>
                </div>

                <h1 className="text-lg font-bold text-navy mb-1.5">Aguardando aprovação</h1>
                <p className="text-[13px] text-slate-500 mb-6 leading-relaxed">
                    Seu cadastro foi realizado com sucesso. Para liberar seu acesso, envie seu email abaixo para o administrador da loja.
                </p>

                <button
                    type="button"
                    onClick={handleCopyEmail}
                    title="Clique para copiar"
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 mb-6 flex items-center justify-between hover:border-slate-300 hover:bg-slate-100/70 transition-colors text-left"
                >
                    <div className="min-w-0">
                        <span className="block text-[10px] font-semibold text-slate-400 uppercase tracking-wider">
                            Seu email de cadastro
                        </span>
                        <span className="text-[13px] text-navy font-semibold truncate block">
                            {user?.email || '-'}
                        </span>
                    </div>
                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-500 shrink-0 ml-2">
                        <span className="material-symbols-outlined text-[16px]">
                            {copied ? 'check' : 'content_copy'}
                        </span>
                        {copied ? 'Copiado!' : 'Copiar'}
                    </span>
                </button>

                <div className="flex flex-col gap-2.5">
                    <a
                        href={`mailto:empiretrajesfinos@gmail.com?subject=Solicitação de Acesso - ${user?.email || ''}`}
                        className="w-full h-9 flex items-center justify-center gap-2 bg-navy text-white text-[13px] font-semibold rounded-lg hover:bg-slate-800 transition-colors"
                    >
                        <span className="material-symbols-outlined text-[17px]">mail</span>
                        Contatar Administrador
                    </a>

                    <button
                        type="button"
                        onClick={signOut}
                        className="w-full h-9 flex items-center justify-center gap-2 border border-slate-200 bg-white text-slate-600 text-[13px] font-medium rounded-lg hover:bg-slate-50 transition-colors"
                    >
                        <span className="material-symbols-outlined text-[17px]">logout</span>
                        Sair da Conta
                    </button>
                </div>

                <p className="mt-6 pt-4 border-t border-slate-100 text-[11px] text-slate-400">
                    Empire Trajes Finos · ERP
                </p>
            </div>
        </div>
    );
}
