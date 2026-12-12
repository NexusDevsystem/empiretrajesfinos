import React, { useState, useRef, useEffect } from 'react';
import { useApp } from '../contexts/AppContext';

export default function NotificationBell() {
    const { notifications, unreadCount, markAsRead, markAllRead, navigateTo, setSelectedContractId } = useApp();
    const [isOpen, setIsOpen] = useState(false);
    const dropdownRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        const handleClickOutside = (event: MouseEvent) => {
            if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
                setIsOpen(false);
            }
        };
        document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, []);

    const handleNotificationClick = (id: string, link?: string) => {
        markAsRead(id);
        if (link) {
            const segments = link.replace(/^\//, '').split('/').filter(Boolean);
            const view = segments[0];
            const resourceId = segments[1];
            if (view === 'contracts' && resourceId) {
                setSelectedContractId(resourceId);
            }
            if (view) {
                navigateTo(view);
            }
        }
        setIsOpen(false);
    };

    const getTypeIcon = (type: string) => {
        switch (type) {
            case 'alert':
            case 'error':
                return 'error';
            case 'warning':
                return 'warning';
            case 'success':
                return 'check_circle';
            default:
                return 'info';
        }
    };

    const getTypeColor = (type: string) => {
        switch (type) {
            case 'alert':
            case 'error':
                return 'text-red-600 bg-red-50';
            case 'warning':
                return 'text-amber-600 bg-amber-50';
            case 'success':
                return 'text-emerald-600 bg-emerald-50';
            default:
                return 'text-blue-600 bg-blue-50';
        }
    };

    const formatTimestamp = (notification: any) => {
        const raw = notification.created_at || notification.date;
        if (!raw) return '';
        const parsed = new Date(raw);
        if (isNaN(parsed.getTime())) return '';
        return parsed.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
    };

    return (
        <div className="relative" ref={dropdownRef}>
            <button
                type="button"
                onClick={() => setIsOpen(!isOpen)}
                className="relative size-9 rounded-lg flex items-center justify-center text-slate-400 hover:text-navy hover:bg-slate-100 transition-colors"
                aria-label="Notificações"
            >
                <span className="material-symbols-outlined text-[20px]">notifications</span>
                {unreadCount > 0 && (
                    <span className="absolute top-1.5 right-1.5 flex size-2">
                        <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-red-400 opacity-75"></span>
                        <span className="relative inline-flex rounded-full size-2 bg-red-500"></span>
                    </span>
                )}
            </button>

            {isOpen && (
                <div className="absolute right-0 top-full mt-2 w-80 md:w-96 bg-white rounded-xl shadow-xl border border-slate-200 z-50 overflow-hidden animate-in fade-in duration-150">
                    <div className="px-4 py-3 border-b border-slate-100 flex justify-between items-center gap-2">
                        <div className="flex items-center gap-2">
                            <h3 className="text-[13px] font-bold text-navy">Notificações</h3>
                            {unreadCount > 0 && (
                                <span className="text-[11px] font-semibold px-2 py-0.5 bg-red-50 border border-red-200 text-red-600 rounded-md tabular-nums">
                                    {unreadCount} nova(s)
                                </span>
                            )}
                        </div>
                        {unreadCount > 0 && (
                            <button
                                type="button"
                                onClick={() => markAllRead()}
                                className="text-[11px] font-medium text-slate-500 hover:text-navy transition-colors"
                            >
                                Marcar lidas
                            </button>
                        )}
                    </div>

                    <div className="max-h-[60vh] overflow-y-auto">
                        {notifications.length === 0 ? (
                            <div className="p-8 text-center text-slate-400">
                                <span className="material-symbols-outlined text-3xl text-slate-300 mb-1.5 block">
                                    notifications_off
                                </span>
                                <p className="text-xs font-medium">Nenhuma notificação</p>
                            </div>
                        ) : (
                            <div className="divide-y divide-slate-100">
                                {notifications.map(notification => (
                                    <button
                                        key={notification.id}
                                        type="button"
                                        onClick={() => handleNotificationClick(notification.id, notification.link)}
                                        className={`w-full text-left px-4 py-3 hover:bg-slate-50 transition-colors flex gap-3 ${
                                            !notification.read ? 'bg-blue-50/30' : ''
                                        }`}
                                    >
                                        <div
                                            className={`shrink-0 size-8 rounded-lg flex items-center justify-center ${getTypeColor(
                                                notification.type
                                            )}`}
                                        >
                                            <span className="material-symbols-outlined text-[16px]">
                                                {getTypeIcon(notification.type)}
                                            </span>
                                        </div>
                                        <div className="flex-1 min-w-0 space-y-0.5">
                                            <div className="flex justify-between items-baseline gap-2">
                                                <p
                                                    className={`text-[13px] truncate ${
                                                        !notification.read
                                                            ? 'font-semibold text-navy'
                                                            : 'font-medium text-slate-600'
                                                    }`}
                                                >
                                                    {notification.title}
                                                </p>
                                                <span className="text-[10px] text-slate-400 whitespace-nowrap tabular-nums">
                                                    {formatTimestamp(notification)}
                                                </span>
                                            </div>
                                            <p className="text-xs text-slate-500 line-clamp-2 leading-relaxed">
                                                {notification.message}
                                            </p>
                                        </div>
                                        {!notification.read && (
                                            <div className="shrink-0 self-center">
                                                <div className="size-2 rounded-full bg-blue-600"></div>
                                            </div>
                                        )}
                                    </button>
                                ))}
                            </div>
                        )}
                    </div>

                    <div className="px-4 py-2.5 border-t border-slate-100 bg-slate-50/60 text-center">
                        <button
                            type="button"
                            onClick={() => setIsOpen(false)}
                            className="text-xs font-medium text-slate-500 hover:text-navy transition-colors"
                        >
                            Fechar
                        </button>
                    </div>
                </div>
            )}
        </div>
    );
}
