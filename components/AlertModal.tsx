import React from 'react';

type AlertType = 'success' | 'error' | 'warning' | 'info';

interface AlertModalProps {
    isOpen: boolean;
    onClose: () => void;
    title: string;
    message: string;
    type?: AlertType;
    buttonText?: string;
    actionText?: string;
    onAction?: () => void;
}

export default function AlertModal({
    isOpen,
    onClose,
    title,
    message,
    type = 'info',
    buttonText = 'Entendi',
    actionText,
    onAction
}: AlertModalProps) {
    if (!isOpen) return null;

    const styles = {
        success: {
            iconBg: 'bg-emerald-50 text-emerald-600 border-emerald-200/70',
            icon: 'check_circle',
            button: 'bg-emerald-600 hover:bg-emerald-700'
        },
        error: {
            iconBg: 'bg-red-50 text-red-600 border-red-200/70',
            icon: 'error',
            button: 'bg-red-600 hover:bg-red-700'
        },
        warning: {
            iconBg: 'bg-amber-50 text-amber-600 border-amber-200/70',
            icon: 'lock',
            button: 'bg-navy hover:bg-slate-800'
        },
        info: {
            iconBg: 'bg-slate-100 text-navy border-slate-200',
            icon: 'info',
            button: 'bg-navy hover:bg-slate-800'
        }
    };

    const currentStyle = styles[type];

    return (
        <div
            className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/40 backdrop-blur-[2px] p-4 animate-in fade-in duration-200"
            onClick={onClose}
        >
            <div
                className="bg-white rounded-xl border border-slate-200 shadow-2xl w-full max-w-sm overflow-hidden animate-in zoom-in-95 duration-200 p-6 text-center"
                onClick={e => e.stopPropagation()}
            >
                <div className={`size-11 rounded-xl border flex items-center justify-center mx-auto mb-4 ${currentStyle.iconBg}`}>
                    <span className="material-symbols-outlined text-[22px]">
                        {currentStyle.icon}
                    </span>
                </div>

                <h3 className="text-base font-bold text-navy mb-1.5">{title}</h3>
                <p className="text-[13px] text-slate-500 leading-relaxed mb-5">
                    {message}
                </p>

                <div className="flex flex-col gap-2">
                    {actionText && onAction && (
                        <button
                            onClick={() => {
                                onClose();
                                onAction();
                            }}
                            className={`w-full h-9 rounded-lg text-[12.5px] font-semibold text-white transition-colors ${currentStyle.button}`}
                        >
                            {actionText}
                        </button>
                    )}
                    <button
                        onClick={onClose}
                        className={`w-full h-9 rounded-lg text-[12.5px] font-semibold transition-colors ${
                            actionText && onAction
                                ? 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                                : `text-white ${currentStyle.button}`
                        }`}
                    >
                        {buttonText}
                    </button>
                </div>
            </div>
        </div>
    );
}
