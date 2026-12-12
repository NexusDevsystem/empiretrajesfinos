import React, { useState } from 'react';
import { useApp } from '../contexts/AppContext';
import { useToast } from '../contexts/ToastContext';
import { usePwaInstall } from '../contexts/PwaInstallContext';
import { IMAGES } from '../constants';

export default function LoginScreen() {
    const { signIn, signUp } = useApp();
    const { showToast } = useToast();
    const { isStandalone, platform, triggerInstall } = usePwaInstall();
    const [isLogin, setIsLogin] = useState(true);
    const [loading, setLoading] = useState(false);
    const [showPassword, setShowPassword] = useState(false);

    // Form State
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [fullName, setFullName] = useState('');

    const handleAuth = async (e: React.FormEvent) => {
        e.preventDefault();
        setLoading(true);

        try {
            if (isLogin) {
                await signIn(email, password);
            } else {
                await signUp(email, password, fullName);
                showToast('success', 'Solicitação registrada! Aguarde a liberação do administrador.');
            }
        } catch (error: any) {
            const msg = error?.response?.data?.message || error?.message || 'Erro de autenticação';
            showToast('error', msg);
        } finally {
            setLoading(false);
        }
    };

    const toggleMode = () => {
        if (loading) return;
        setIsLogin((prev) => !prev);
    };

    return (
        <div className="min-h-screen flex bg-white text-slate-900 selection:bg-primary/20">
            {/* Left Panel — Exclusive Proprietary Identity */}
            <aside className="hidden lg:flex lg:w-[46%] xl:w-[44%] bg-navy text-white relative overflow-hidden flex-col justify-between p-12 border-r border-slate-800">
                {/* Subtle architectural grid background */}
                <div
                    className="pointer-events-none absolute inset-0 opacity-[0.035]"
                    style={{
                        backgroundImage:
                            'linear-gradient(to right, #ffffff 1px, transparent 1px), linear-gradient(to bottom, #ffffff 1px, transparent 1px)',
                        backgroundSize: '48px 48px',
                    }}
                />
                {/* Subtle top gold hairline accent */}
                <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-primary/60 to-transparent" />

                {/* Top Brand Mark */}
                <div className="relative z-10 flex items-center gap-3">
                    <div className="size-10 rounded-xl bg-white/[0.06] border border-white/10 flex items-center justify-center p-2 shrink-0">
                        {IMAGES.logoShort ? (
                            <img
                                src={IMAGES.logoShort}
                                alt="Empire"
                                className="w-full h-full object-contain"
                            />
                        ) : (
                            <span className="material-symbols-outlined text-primary text-[20px]">
                                diamond
                            </span>
                        )}
                    </div>
                    <div className="flex flex-col">
                        <span className="text-[13px] font-extrabold tracking-[0.18em] text-white leading-tight">
                            EMPIRE
                        </span>
                        <span className="text-[11px] font-medium text-slate-400 tracking-wide leading-tight">
                            Aluguel de Trajes Finos
                        </span>
                    </div>
                </div>

                {/* Bespoke Internal Statement */}
                <div className="relative z-10 max-w-md space-y-6">
                    <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/[0.05] border border-white/10 text-[11px] font-semibold uppercase tracking-[0.14em] text-primary">
                        <span className="material-symbols-outlined text-[14px]">lock</span>
                        Sistema Proprietário
                    </div>

                    <div className="space-y-4">
                        <h1 className="text-3xl xl:text-[34px] font-semibold tracking-tight text-white leading-[1.18]">
                            Portal exclusivo da equipe Empire Trajes Finos.
                        </h1>
                        <p className="text-[14px] text-slate-400 leading-relaxed">
                            Ambiente interno desenvolvido sob medida para a operação da loja — agenda de provas, contratos, acervo e controle financeiro em um sistema único e privado.
                        </p>
                    </div>

                    <div className="pt-6 border-t border-white/10 grid grid-cols-2 gap-6">
                        <div>
                            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                                Acesso
                            </p>
                            <p className="text-[13px] font-medium text-slate-200 mt-1">
                                Restrito à equipe interna
                            </p>
                        </div>
                        <div>
                            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                                Liberação
                            </p>
                            <p className="text-[13px] font-medium text-slate-200 mt-1">
                                Validada pela administração
                            </p>
                        </div>
                    </div>
                </div>

                {/* Minimal Institutional Footer */}
                <div className="relative z-10 flex items-center justify-between text-[11px] text-slate-500 pt-6 border-t border-white/10">
                    <span>Uso interno exclusivo · Empire Trajes Finos</span>
                    <span className="font-mono text-slate-400">ERP v1.0</span>
                </div>
            </aside>

            {/* Right Panel — Private Access Form */}
            <main className="flex-1 flex flex-col justify-between bg-white px-6 py-8 sm:px-12">
                {/* Mobile Brand Header */}
                <div className="lg:hidden flex items-center justify-between">
                    <div className="flex items-center gap-2.5">
                        <div className="size-8 rounded-lg bg-navy flex items-center justify-center shrink-0 ring-1 ring-black/10 p-1.5">
                            {IMAGES.logoShort ? (
                                <img
                                    src={IMAGES.logoShort}
                                    alt="Empire"
                                    className="w-full h-full object-contain"
                                />
                            ) : (
                                <span className="material-symbols-outlined text-primary text-[18px]">
                                    diamond
                                </span>
                            )}
                        </div>
                        <div className="flex flex-col">
                            <span className="text-[13px] font-extrabold tracking-[0.14em] text-navy leading-tight">
                                EMPIRE
                            </span>
                            <span className="text-[10px] font-medium text-slate-400 tracking-wide leading-tight">
                                Trajes Finos · Uso Interno
                            </span>
                        </div>
                    </div>
                    <span className="text-[11px] font-mono text-slate-400">v1.0</span>
                </div>

                {/* Centered Private Access Container */}
                <div className="w-full max-w-[380px] mx-auto my-auto py-8">
                    <div className="mb-7">
                        <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-slate-400 mb-2">
                            <span className="material-symbols-outlined text-[14px] text-primary">
                                shield_lock
                            </span>
                            Acesso Privado · Empire
                        </span>
                        <h2 className="text-2xl font-bold tracking-tight text-navy">
                            {isLogin ? 'Entrar no sistema' : 'Solicitar acesso'}
                        </h2>
                        <p className="text-sm text-slate-500 mt-1.5 leading-relaxed">
                            {isLogin
                                ? 'Acesso exclusivo para colaboradores autorizados da Empire Trajes Finos.'
                                : 'Solicite sua credencial interna. Novos acessos dependem da aprovação da administração.'}
                        </p>
                    </div>

                    <form onSubmit={handleAuth} className="space-y-4">
                        {!isLogin && (
                            <div>
                                <label
                                    htmlFor="login-fullname"
                                    className="block text-xs font-medium text-slate-700 mb-1.5"
                                >
                                    Nome completo
                                </label>
                                <div className="relative">
                                    <span className="material-symbols-outlined text-[18px] text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none">
                                        person
                                    </span>
                                    <input
                                        id="login-fullname"
                                        type="text"
                                        required
                                        autoComplete="name"
                                        value={fullName}
                                        onChange={(e) => setFullName(e.target.value)}
                                        placeholder="Nome do colaborador"
                                        className="w-full h-10 pl-10 pr-3.5 rounded-lg bg-white border border-slate-200 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-navy focus:ring-2 focus:ring-navy/10 transition-all"
                                    />
                                </div>
                            </div>
                        )}

                        <div>
                            <label
                                htmlFor="login-email"
                                className="block text-xs font-medium text-slate-700 mb-1.5"
                            >
                                E-mail
                            </label>
                            <div className="relative">
                                <span className="material-symbols-outlined text-[18px] text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none">
                                    mail
                                </span>
                                <input
                                    id="login-email"
                                    type="email"
                                    required
                                    autoComplete="email"
                                    value={email}
                                    onChange={(e) => setEmail(e.target.value)}
                                    placeholder="colaborador@empiretrajesfinos.com"
                                    className="w-full h-10 pl-10 pr-3.5 rounded-lg bg-white border border-slate-200 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-navy focus:ring-2 focus:ring-navy/10 transition-all"
                                />
                            </div>
                        </div>

                        <div>
                            <label
                                htmlFor="login-password"
                                className="block text-xs font-medium text-slate-700 mb-1.5"
                            >
                                Senha
                            </label>
                            <div className="relative">
                                <span className="material-symbols-outlined text-[18px] text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none">
                                    lock
                                </span>
                                <input
                                    id="login-password"
                                    type={showPassword ? 'text' : 'password'}
                                    required
                                    minLength={6}
                                    autoComplete={isLogin ? 'current-password' : 'new-password'}
                                    value={password}
                                    onChange={(e) => setPassword(e.target.value)}
                                    placeholder="••••••••"
                                    className="w-full h-10 pl-10 pr-10 rounded-lg bg-white border border-slate-200 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-navy focus:ring-2 focus:ring-navy/10 transition-all"
                                />
                                <button
                                    type="button"
                                    onClick={() => setShowPassword(!showPassword)}
                                    aria-label={showPassword ? 'Ocultar senha' : 'Mostrar senha'}
                                    className="absolute right-2.5 top-1/2 -translate-y-1/2 size-7 flex items-center justify-center rounded-md text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-colors"
                                >
                                    <span className="material-symbols-outlined text-[18px]">
                                        {showPassword ? 'visibility_off' : 'visibility'}
                                    </span>
                                </button>
                            </div>
                        </div>

                        <button
                            type="submit"
                            disabled={loading}
                            className="w-full h-10 mt-2 rounded-lg bg-navy hover:bg-slate-800 text-white text-sm font-semibold transition-all flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                        >
                            {loading ? (
                                <span className="size-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                            ) : (
                                <>
                                    <span>{isLogin ? 'Acessar sistema' : 'Enviar solicitação'}</span>
                                    <span className="material-symbols-outlined text-[17px]">
                                        arrow_forward
                                    </span>
                                </>
                            )}
                        </button>
                    </form>

                    {/* Secondary Staff Access Link */}
                    <div className="mt-6 pt-5 border-t border-slate-100 text-center space-y-3">
                        <p className="text-xs text-slate-500">
                            {isLogin ? 'Novo membro da equipe?' : 'Já possui acesso liberado?'}{' '}
                            <button
                                type="button"
                                onClick={toggleMode}
                                className="font-semibold text-navy hover:underline underline-offset-4"
                            >
                                {isLogin ? 'Solicitar cadastro interno' : 'Voltar ao login'}
                            </button>
                        </p>

                        {!isStandalone && (
                            <button
                                type="button"
                                onClick={triggerInstall}
                                className="w-full h-9 px-3 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 text-xs font-semibold transition-colors inline-flex items-center justify-center gap-2"
                            >
                                <span className="material-symbols-outlined text-[16px] text-navy">
                                    {platform === 'desktop' ? 'install_desktop' : 'add_to_home_screen'}
                                </span>
                                <span>Instalar aplicativo na tela inicial</span>
                            </button>
                        )}
                    </div>
                </div>

                {/* Bottom subtle security note */}
                <div className="text-center lg:text-right text-[11px] text-slate-400">
                    Sistema exclusivo Empire Trajes Finos · Acesso restrito a pessoal autorizado.
                </div>
            </main>
        </div>
    );
}
