/**
 * Helpers de data e código de contrato seguros para fuso horário local (evita desvio -1 dia UTC vs BRT).
 */

export function parseCalendarDate(value?: Date | string | null): Date | null {
    if (!value) return null;

    if (value instanceof Date) {
        if (isNaN(value.getTime())) return null;
        return new Date(value.getFullYear(), value.getMonth(), value.getDate());
    }

    if (typeof value === 'string') {
        const trimmed = value.trim();
        if (!trimmed) return null;

        // Date-only string or midnight UTC ISO date from Mongo ('YYYY-MM-DD' or 'YYYY-MM-DDT00:00:00...')
        const dateOnlyMatch = trimmed.match(/^(\d{4})-(\d{2})-(\d{2})(?:$|[T\s]00:00:00)/);
        if (dateOnlyMatch) {
            const year = Number(dateOnlyMatch[1]);
            const month = Number(dateOnlyMatch[2]) - 1;
            const day = Number(dateOnlyMatch[3]);
            return new Date(year, month, day);
        }

        const parsed = new Date(trimmed);
        if (isNaN(parsed.getTime())) return null;
        return new Date(parsed.getFullYear(), parsed.getMonth(), parsed.getDate());
    }

    return null;
}

export function formatDateKey(value?: Date | string | null): string {
    const d = parseCalendarDate(value);
    if (!d) return '';
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
}

export function getTodayLocalKey(): string {
    return formatDateKey(new Date());
}

export function formatDateBR(value?: Date | string | null, fallback = '-'): string {
    const d = parseCalendarDate(value);
    if (!d) return fallback;
    return d.toLocaleDateString('pt-BR');
}

export function addDaysLocal(date: Date, days: number): Date {
    const d = new Date(date.getFullYear(), date.getMonth(), date.getDate());
    d.setDate(d.getDate() + days);
    return d;
}

export function formatContractCode(contract?: { customId?: string; number?: number | string; id?: string } | null): string {
    if (!contract) return '---';
    if (contract.customId) return contract.customId;
    if (contract.number !== undefined && contract.number !== null && contract.number !== '') {
        return `CN-${contract.number}`;
    }
    return contract.id ? contract.id.slice(-6).toUpperCase() : '---';
}
