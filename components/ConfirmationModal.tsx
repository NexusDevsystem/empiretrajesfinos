import React from 'react';

interface ConfirmationModalProps {
    isOpen: boolean;
    onClose: () => void;
    onConfirm: () => void;
    title: string;
    description: string;
    confirmText?: string;
    cancelText?: string;
    isDangerous?: boolean;
}

export default function ConfirmationModal({
    isOpen,
    onClose,
    onConfirm,
    title,
    description,
    confirmText = 'Confirmar',
    cancelText = 'Cancelar',
    isDangerous = false
}: ConfirmationModalProps) {
    if (!isOpen) return null;

    return (
        <div
            className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/40 backdrop-blur-[2px] p-4 animate-in fade-in duration-200"
            onClick={onClose}
        >
            <div
                className="bg-white rounded-xl border border-slate-200 shadow-2xl w-full max-w-sm overflow-hidden animate-in zoom-in-95 duration-200 p-6 text-center"
                onClick={e => e.stopPropagation()}
            >
                <div
                    className={`size-11 rounded-xl border flex items-center justify-center mx-auto mb-4 ${
                        isDangerous
                            ? 'bg-red-50 text-red-600 border-red-200/70'
                            : 'bg-slate-100 text-navy border-slate-200'
                    }`}
                >
                    <span className="material-symbols-outlined text-[22px]">
                        {isDangerous ? 'warning' : 'help'}
                    </span>
                </div>

                <h3 className="text-base font-bold text-navy mb-1.5">{title}</h3>
                <p className="text-[13px] text-slate-500 leading-relaxed mb-5">
                    {description}
                </p>

                <div className="flex gap-2">
                    <button
                        onClick={onClose}
                        className="flex-1 h-9 rounded-lg border border-slate-200 bg-white text-[12.5px] font-medium text-slate-600 hover:bg-slate-50 transition-colors"
                    >
                        {cancelText}
                    </button>
                    <button
                        onClick={() => {
                            onConfirm();
                            onClose();
                        }}
                        className={`flex-1 h-9 rounded-lg text-[12.5px] font-semibold text-white transition-colors ${
                            isDangerous
                                ? 'bg-red-600 hover:bg-red-700'
                                : 'bg-navy hover:bg-slate-800'
                        }`}
                    >
                        {confirmText}
                    </button>
                </div>
            </div>
        </div>
    );
}
