import React, { createContext, useContext, useEffect, useState } from 'react';

const STORAGE_KEY = 'empire_privacy_hide_values';

interface PrivacyContextValue {
    hideValues: boolean;
    togglePrivacy: () => void;
    setHideValues: (hide: boolean) => void;
    maskBRL: (val: number | string | undefined | null) => string;
    maskSensitive: (val?: string | null, placeholder?: string) => string;
    maskLogText: (text: string) => string;
}

const PrivacyContext = createContext<PrivacyContextValue>({
    hideValues: true,
    togglePrivacy: () => {},
    setHideValues: () => {},
    maskBRL: () => 'R$ •••••',
    maskSensitive: () => '••••••••',
    maskLogText: (t) => t,
});

export function PrivacyProvider({ children }: { children: React.ReactNode }) {
    const [hideValues, setHideValuesState] = useState<boolean>(() => {
        try {
            const saved = localStorage.getItem(STORAGE_KEY);
            return saved === null ? true : saved === 'true';
        } catch {
            return true;
        }
    });

    const setHideValues = (hide: boolean) => {
        setHideValuesState(hide);
        try {
            localStorage.setItem(STORAGE_KEY, String(hide));
        } catch {}
    };

    const togglePrivacy = () => setHideValues(!hideValues);

    useEffect(() => {
        document.documentElement.classList.toggle('privacy-hidden', hideValues);
    }, [hideValues]);

    const maskBRL = (val: number | string | undefined | null): string => {
        if (hideValues) return 'R$ •••••';
        const num = Number(val) || 0;
        return `R$ ${num.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
    };

    const maskSensitive = (val?: string | null, placeholder = '••••••••'): string => {
        if (!val) return '—';
        if (hideValues) return placeholder;
        return val;
    };

    const maskLogText = (text: string): string => {
        if (!hideValues || !text) return text;
        return text.replace(/R\$\s*[\d.,]+/g, 'R$ •••••');
    };

    return (
        <PrivacyContext.Provider
            value={{
                hideValues,
                togglePrivacy,
                setHideValues,
                maskBRL,
                maskSensitive,
                maskLogText,
            }}
        >
            {children}
        </PrivacyContext.Provider>
    );
}

export function usePrivacy() {
    return useContext(PrivacyContext);
}
