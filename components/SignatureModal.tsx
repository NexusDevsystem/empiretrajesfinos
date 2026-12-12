import React, { useRef, useState, useEffect } from 'react';
import SignatureCanvas from 'react-signature-canvas';

interface SignatureModalProps {
    isOpen: boolean;
    onClose: () => void;
    onSave: (signatureData: string) => void;
    title: string;
}

export default function SignatureModal({ isOpen, onClose, onSave, title }: SignatureModalProps) {
    const sigPad = useRef<SignatureCanvas>(null);
    const containerRef = useRef<HTMLDivElement>(null);
    const [isEmpty, setIsEmpty] = useState(true);
    const [canvasSize, setCanvasSize] = useState({ width: 500, height: 300 });

    useEffect(() => {
        if (!isOpen) return;

        const updateSize = () => {
            if (containerRef.current) {
                const { clientWidth, clientHeight } = containerRef.current;
                setCanvasSize({
                    width: clientWidth,
                    height: clientHeight
                });
            }
        };

        const timer = setTimeout(updateSize, 100);
        window.addEventListener('resize', updateSize);

        return () => {
            window.removeEventListener('resize', updateSize);
            clearTimeout(timer);
        };
    }, [isOpen]);

    if (!isOpen) return null;

    const clear = () => {
        sigPad.current?.clear();
        setIsEmpty(true);
    };

    const save = () => {
        if (sigPad.current) {
            if (sigPad.current.isEmpty()) {
                return;
            }
            const canvas = sigPad.current.getCanvas();
            const dataUrl = canvas.toDataURL('image/png');
            onSave(dataUrl);
            onClose();
        }
    };

    return (
        <div className="fixed inset-0 z-[200] flex items-center justify-center bg-slate-950/40 backdrop-blur-[2px] animate-in fade-in duration-200 p-0 md:p-6">
            <div className="bg-white w-full h-full md:h-auto md:max-w-2xl md:rounded-xl border border-slate-200 shadow-2xl overflow-hidden flex flex-col animate-in zoom-in-95 duration-200">
                {/* Header */}
                <div className="px-6 py-4 border-b border-slate-100 flex justify-between items-center bg-white shrink-0">
                    <div className="flex items-center gap-3">
                        <div className="size-9 rounded-lg bg-slate-100 border border-slate-200 flex items-center justify-center text-navy shrink-0">
                            <span className="material-symbols-outlined text-[18px]">ink_pen</span>
                        </div>
                        <div>
                            <h3 className="font-bold text-base text-navy tracking-tight">{title}</h3>
                            <p className="text-[11px] text-slate-400">Assinatura digital manuscrita</p>
                        </div>
                    </div>
                    <button
                        type="button"
                        onClick={onClose}
                        className="size-8 flex items-center justify-center rounded-lg hover:bg-slate-100 text-slate-400 hover:text-navy transition-colors"
                    >
                        <span className="material-symbols-outlined text-[18px]">close</span>
                    </button>
                </div>

                {/* Canvas Area */}
                <div className="flex-1 p-5 md:p-6 flex flex-col bg-slate-50/70">
                    <div
                        ref={containerRef}
                        className="flex-1 min-h-[280px] bg-white border border-slate-200 rounded-xl relative overflow-hidden focus-within:border-slate-400 transition-colors"
                    >
                        <SignatureCanvas
                            ref={sigPad}
                            penColor="#1A1F2C"
                            canvasProps={{
                                width: canvasSize.width,
                                height: canvasSize.height,
                                className: 'signature-canvas w-full h-full cursor-crosshair'
                            }}
                            onBegin={() => setIsEmpty(false)}
                            velocityFilterWeight={0.7}
                            minWidth={1.8}
                            maxWidth={4.2}
                        />

                        {isEmpty && (
                            <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                                <div className="size-12 rounded-xl bg-slate-50 border border-slate-100 flex items-center justify-center mb-3 text-slate-300">
                                    <span className="material-symbols-outlined text-2xl">gesture</span>
                                </div>
                                <span className="text-sm font-semibold text-slate-400">Assine aqui seu nome</span>
                                <p className="text-[11px] text-slate-400 mt-1">Use o mouse, caneta ou o dedo</p>
                            </div>
                        )}

                        <div className="absolute bottom-8 left-8 right-8 pointer-events-none">
                            <div className="h-px bg-slate-200 w-full"></div>
                            <p className="text-center text-[10px] font-medium uppercase tracking-widest mt-1.5 text-slate-400">
                                Linha de assinatura
                            </p>
                        </div>
                    </div>
                </div>

                {/* Footer */}
                <div className="px-6 py-3.5 border-t border-slate-100 flex flex-col sm:flex-row justify-between items-center bg-slate-50/60 gap-3 shrink-0">
                    <button
                        type="button"
                        onClick={clear}
                        disabled={isEmpty}
                        className="w-full sm:w-auto h-9 px-3 rounded-lg text-[12.5px] font-medium text-slate-500 hover:text-red-600 hover:bg-red-50 disabled:opacity-40 disabled:hover:text-slate-500 disabled:hover:bg-transparent transition-colors flex items-center justify-center gap-1.5"
                    >
                        <span className="material-symbols-outlined text-[16px]">delete_sweep</span>
                        Limpar campo
                    </button>

                    <div className="flex gap-2 w-full sm:w-auto">
                        <button
                            type="button"
                            onClick={onClose}
                            className="flex-1 sm:flex-none h-9 px-4 rounded-lg border border-slate-200 bg-white text-[12.5px] font-medium text-slate-600 hover:bg-slate-50 transition-colors"
                        >
                            Cancelar
                        </button>
                        <button
                            type="button"
                            onClick={save}
                            disabled={isEmpty}
                            className={`flex-1 sm:flex-none h-9 px-4 rounded-lg text-[12.5px] font-semibold text-white transition-colors flex items-center justify-center gap-1.5 ${
                                isEmpty
                                    ? 'bg-slate-200 text-slate-400 cursor-not-allowed'
                                    : 'bg-navy hover:bg-slate-800'
                            }`}
                        >
                            <span className="material-symbols-outlined text-[16px]">verified</span>
                            Confirmar Assinatura
                        </button>
                    </div>
                </div>
            </div>
        </div>
    );
}
