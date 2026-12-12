import React, { useState } from 'react';
import { Contract, Client, Item, Receipt } from '../types';
import { useApp } from '../contexts/AppContext';
import { useToast } from '../contexts/ToastContext';
import { usePrivacy } from '../contexts/PrivacyContext';
import ConfirmationModal from './ConfirmationModal';
import SignatureModal from './SignatureModal';
import { receiptsAPI } from '../services/api';
import PrintableReceipt from './PrintableReceipt';
import ContractItemsEditor from './ContractItemsEditor';
import ContractInfoEditor from './ContractInfoEditor';
import { formatDateBR, formatContractCode } from '../utils/dateUtils';

const LEGACY_FIELDS = [
    { k: 'height', l: 'Altura' },
    { k: 'weight', l: 'Peso' },
    { k: 'shoeSize', l: 'Sapato' },
    { k: 'shirtSize', l: 'Camisa' },
    { k: 'pantsSize', l: 'Calça' },
    { k: 'jacketSize', l: 'Paletó' },
    { k: 'chest', l: 'Tórax' },
    { k: 'waist', l: 'Cintura' },
    { k: 'hips', l: 'Quadril' },
    { k: 'shoulder', l: 'Ombro' },
    { k: 'sleeve', l: 'Manga' },
    { k: 'inseam', l: 'Gancho' },
    { k: 'neck', l: 'Colarinho' }
];

const DEBUTANTE_FIELDS = [
    { k: 'busto', l: 'Busto' },
    { k: 'abBusto', l: 'AB. Busto' },
    { k: 'cintura', l: 'Cintura' },
    { k: 'quadril', l: 'Quadril' },
    { k: 'altQuadril', l: 'Alt. Quadril' },
    { k: 'ombro', l: 'Ombro' },
    { k: 'manga', l: 'Manga' },
    { k: 'cava', l: 'Cava' },
    { k: 'frente', l: 'Frente' },
    { k: 'costa', l: 'Costa' },
    { k: 'comprBlusa', l: 'Compr. Blusa' },
    { k: 'comprSaia', l: 'Compr. Saia' },
    { k: 'comprShort', l: 'Compr. Short' },
    { k: 'comprManga', l: 'Compr. Manga' },
    { k: 'colarinho', l: 'Colarinho' },
    { k: 'largBraco', l: 'Larg. Braço' },
    { k: 'punho', l: 'Punho' }
];

const COMMON_FIELDS = [
    { k: 'busto', l: 'Busto' },
    { k: 'abBusto', l: 'Abaix. Busto' },
    { k: 'cintura', l: 'Cintura' },
    { k: 'terno', l: 'Terno' },
    { k: 'cm', l: 'CM' },
    { k: 'calca', l: 'Calça' },
    { k: 'cc', l: 'CC' },
    { k: 'height', l: 'Altura' },
    { k: 'weight', l: 'Peso' },
    { k: 'shoeSize', l: 'Sapato' }
];

interface ContractDetailsProps {
    contract: Contract;
    client: Client;
    items: Item[];
    onClose: () => void;
    onPrint: () => void;
}

export default function ContractDetails({ contract, client, items, onClose, onPrint }: ContractDetailsProps) {
    const { updateContractStatus, updateItem, updateContract, deleteContract } = useApp();
    const { showToast } = useToast();
    const { maskBRL, maskSensitive } = usePrivacy();
    const [isCancelModalOpen, setIsCancelModalOpen] = useState(false);
    const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
    const [isSignatureModalOpen, setIsSignatureModalOpen] = useState(false);
    const [sigType, setSigType] = useState<'lessee' | 'attendant'>('lessee');
    const [createdReceipt, setCreatedReceipt] = useState<Receipt | null>(null);
    const [isGeneratingReceipt, setIsGeneratingReceipt] = useState(false);
    const [isReceiptConfirmOpen, setIsReceiptConfirmOpen] = useState(false);
    const [receiptMode, setReceiptMode] = useState<'total' | 'paid' | 'balance'>('total');
    const [isSettlingBalance, setIsSettlingBalance] = useState(false);
    const [isUpdatingStatus, setIsUpdatingStatus] = useState(false);
    const [isEditItemsOpen, setIsEditItemsOpen] = useState(false);
    const [isEditInfoOpen, setIsEditInfoOpen] = useState(false);

    const paidAmount = Number(contract.paidAmount || 0);
    const currentBalance =
        contract.balance !== undefined
            ? Math.max(0, Number(contract.balance))
            : Math.max(0, Number(contract.totalValue || 0) - paidAmount);

    const handleSettleBalance = async () => {
        if (currentBalance <= 0) return;
        setIsSettlingBalance(true);
        try {
            await updateContract(contract.id, {
                paidAmount: contract.totalValue,
                balance: 0
            });
            showToast('success', 'Saldo quitado com sucesso!');
            setReceiptMode('balance');
            setIsReceiptConfirmOpen(true);
        } catch {
            showToast('error', 'Erro ao quitar saldo do contrato.');
        } finally {
            setIsSettlingBalance(false);
        }
    };

    const handleQuickPickup = async () => {
        if (!isFullySigned) {
            showToast('warning', 'Colha a assinatura antes de confirmar a retirada.');
            return;
        }
        setIsUpdatingStatus(true);
        try {
            await updateContractStatus(contract.id, 'Ativo');
            showToast('success', 'Retirada confirmada! Contrato em andamento.');
        } catch {
            showToast('error', 'Erro ao confirmar retirada.');
        } finally {
            setIsUpdatingStatus(false);
        }
    };

    const handleQuickReturn = async () => {
        setIsUpdatingStatus(true);
        try {
            await updateContractStatus(contract.id, 'Finalizado');
            showToast('success', 'Devolução registrada e peças encaminhadas para triagem!');
        } catch {
            showToast('error', 'Erro ao registrar devolução.');
        } finally {
            setIsUpdatingStatus(false);
        }
    };

    const handleCancelContract = () => {
        updateContractStatus(contract.id, 'Cancelado');
        contract.items.forEach(itemId => {
            updateItem(itemId, { status: 'Disponível', statusColor: 'primary' });
        });
        showToast('info', 'Contrato cancelado e itens liberados.');
        onClose();
    };

    const handleDeleteContract = async () => {
        try {
            await deleteContract(contract.id);
            contract.items.forEach(itemId => {
                updateItem(itemId, { status: 'Disponível', statusColor: 'primary' });
            });
            showToast('success', 'Contrato excluído permanentemente.');
            onClose();
        } catch (error) {
            console.error('Erro ao excluir contrato:', error);
            showToast('error', 'Erro ao excluir contrato.');
        }
    };

    const handleOpenSig = (type: 'lessee' | 'attendant') => {
        setSigType(type);
        setIsSignatureModalOpen(true);
    };

    const handleSaveSig = async (data: string) => {
        try {
            if (sigType === 'lessee') {
                await updateContract(contract.id, { lesseeSignature: data, isPhysicallySigned: false });
            } else {
                await updateContract(contract.id, { attendantSignature: data });
            }
            showToast('success', `Assinatura do ${sigType === 'lessee' ? 'cliente' : 'atendente'} salva com sucesso!`);
        } catch (error) {
            showToast('error', 'Erro ao salvar assinatura.');
        }
    };

    const handleTogglePhysicalSignature = async () => {
        try {
            const newValue = !contract.isPhysicallySigned;
            await updateContract(contract.id, {
                isPhysicallySigned: newValue,
                lesseeSignature: newValue ? '' : contract.lesseeSignature,
                attendantSignature: newValue ? '' : contract.attendantSignature
            });
            showToast('success', newValue ? 'Contrato marcado como Assinado no Papel.' : 'Assinatura física removida.');
        } catch (error) {
            showToast('error', 'Erro ao atualizar status de assinatura.');
        }
    };

    const statusColors: Record<string, string> = {
        'Ativo': 'bg-emerald-50 text-emerald-700 border-emerald-200',
        'Agendado': 'bg-blue-50 text-blue-700 border-blue-200',
        'Finalizado': 'bg-slate-100 text-slate-700 border-slate-200',
        'Cancelado': 'bg-red-50 text-red-700 border-red-200',
        'Aguardando Assinatura': 'bg-amber-50 text-amber-700 border-amber-200',
        'Rascunho': 'bg-slate-100 text-slate-600 border-slate-200'
    };

    const isFullySigned = Boolean(
        contract.isPhysicallySigned || (contract.lesseeSignature && contract.attendantSignature)
    );

    return (
        <div className="fixed inset-0 z-50 flex justify-end">
            {/* Backdrop */}
            <div className="absolute inset-0 bg-slate-950/40 backdrop-blur-[2px] transition-opacity" onClick={onClose}></div>

            {/* Drawer */}
            <div className="relative w-full md:max-w-2xl bg-white h-full shadow-2xl border-l border-slate-200 animate-in slide-in-from-right duration-200 flex flex-col">
                {/* Header */}
                <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between bg-white shrink-0">
                    <div>
                        <h2 className="text-base font-bold text-navy tracking-tight">Detalhes do Contrato</h2>
                        <p className="text-[12px] text-slate-400 tabular-nums mt-0.5">
                            #{formatContractCode(contract)}
                        </p>
                    </div>
                    <button
                        type="button"
                        onClick={onClose}
                        className="size-8 rounded-lg hover:bg-slate-100 flex items-center justify-center text-slate-400 hover:text-navy transition-colors"
                    >
                        <span className="material-symbols-outlined text-[18px]">close</span>
                    </button>
                </div>

                {/* Content */}
                <div className="flex-1 overflow-y-auto p-6 space-y-6">
                    {/* Status Banner */}
                    <div className={`px-4 py-3 rounded-xl border flex flex-wrap items-center justify-between gap-3 ${statusColors[contract.status] || statusColors['Agendado']}`}>
                        <div className="flex items-center gap-3">
                            <span className="material-symbols-outlined text-[20px]">
                                {contract.status === 'Cancelado' ? 'block' : 'info'}
                            </span>
                            <div>
                                <p className="text-[10px] font-semibold uppercase tracking-wider opacity-75">Status atual</p>
                                <p className="text-sm font-bold leading-tight">{contract.status}</p>
                            </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                            {contract.status === 'Agendado' && (
                                <button
                                    type="button"
                                    disabled={isUpdatingStatus}
                                    onClick={handleQuickPickup}
                                    className="h-8 px-3 bg-navy hover:bg-slate-800 text-white rounded-lg font-semibold text-[12px] flex items-center gap-1.5 transition-colors disabled:opacity-50"
                                >
                                    <span className="material-symbols-outlined text-[15px]">output</span>
                                    Confirmar Retirada
                                </button>
                            )}
                            {contract.status === 'Ativo' && contract.contractType !== 'Venda' && (
                                <button
                                    type="button"
                                    disabled={isUpdatingStatus}
                                    onClick={handleQuickReturn}
                                    className="h-8 px-3 bg-orange-500 hover:bg-orange-600 text-white rounded-lg font-semibold text-[12px] flex items-center gap-1.5 transition-colors disabled:opacity-50"
                                >
                                    <span className="material-symbols-outlined text-[15px]">input</span>
                                    Receber Devolução
                                </button>
                            )}
                            <button
                                type="button"
                                onClick={() => setIsEditInfoOpen(true)}
                                className="h-8 px-3 bg-white/80 hover:bg-white text-navy border border-slate-200/70 rounded-lg font-medium text-[12px] flex items-center gap-1.5 transition-colors"
                            >
                                <span className="material-symbols-outlined text-[15px]">edit_note</span>
                                Editar Dados
                            </button>
                        </div>
                    </div>

                    {/* Financial Summary Strip */}
                    <div className="bg-white p-4 rounded-xl border border-slate-200/80 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                        <div className="grid grid-cols-3 gap-4 flex-1">
                            <div>
                                <span className="text-[10.5px] font-semibold uppercase tracking-wider text-slate-400">
                                    Total
                                </span>
                                <p className="text-sm font-bold text-navy tabular-nums mt-0.5">
                                    {maskBRL(contract.totalValue || 0)}
                                </p>
                            </div>
                            <div>
                                <span className="text-[10.5px] font-semibold uppercase tracking-wider text-emerald-600">
                                    Recebido
                                </span>
                                <p className="text-sm font-bold text-emerald-700 tabular-nums mt-0.5">
                                    {maskBRL(paidAmount)}
                                </p>
                            </div>
                            <div>
                                <span className="text-[10.5px] font-semibold uppercase tracking-wider text-slate-400">
                                    Saldo a receber
                                </span>
                                <p
                                    className={`text-sm font-bold tabular-nums mt-0.5 ${
                                        currentBalance > 0 ? 'text-red-600' : 'text-emerald-600'
                                    }`}
                                >
                                    {maskBRL(currentBalance)}
                                </p>
                            </div>
                        </div>

                        {currentBalance > 0 && contract.status !== 'Cancelado' && (
                            <button
                                type="button"
                                disabled={isSettlingBalance}
                                onClick={handleSettleBalance}
                                className="h-9 px-3.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[12px] font-semibold inline-flex items-center justify-center gap-1.5 shrink-0 transition-colors disabled:opacity-50"
                            >
                                <span className="material-symbols-outlined text-[16px]">payments</span>
                                {isSettlingBalance ? 'Quitando...' : 'Quitar Saldo'}
                            </button>
                        )}
                    </div>

                    {/* Client Info */}
                    <section>
                        <h3 className="text-[11px] font-semibold text-slate-400 uppercase tracking-[0.08em] mb-2.5 flex items-center gap-1.5">
                            <span className="material-symbols-outlined text-[15px]">person</span>
                            {contract.eventType === 'Debutante' ? 'Dados do Responsável' : 'Dados do Cliente'}
                        </h3>
                        <div className="bg-white p-4 rounded-xl border border-slate-200/80 flex flex-col sm:flex-row items-center sm:items-start gap-4">
                            <div
                                className="size-12 rounded-lg bg-slate-100 border border-slate-200 bg-cover bg-center shrink-0 flex items-center justify-center text-slate-500 font-bold text-base select-none"
                                style={client.img ? { backgroundImage: `url('${client.img}')` } : {}}
                            >
                                {!client.img && ((client.name && client.name[0]) || '?')}
                            </div>
                            <div className="text-center sm:text-left flex-1 min-w-0">
                                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                                    <h4 className="text-sm font-bold text-navy">{client.name}</h4>
                                    {client.phone && (
                                        <a
                                            href={`https://wa.me/55${client.phone.replace(/\D/g, '')}`}
                                            target="_blank"
                                            rel="noreferrer"
                                            className="inline-flex items-center justify-center gap-1 h-7 px-2.5 rounded-md bg-emerald-50 border border-emerald-200 text-emerald-700 hover:bg-emerald-100 text-[11px] font-semibold transition-colors"
                                        >
                                            <span className="material-symbols-outlined text-[14px]">chat</span>
                                            WhatsApp
                                        </a>
                                    )}
                                </div>
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-x-6 gap-y-1 mt-2">
                                    <div className="flex items-center justify-center sm:justify-start gap-1.5 text-xs text-slate-600 tabular-nums">
                                        <span className="material-symbols-outlined text-[15px] text-slate-400">call</span>
                                        {maskSensitive(client.phone, '(••) •••••-••••')}
                                    </div>
                                    <div className="flex items-center justify-center sm:justify-start gap-1.5 text-xs text-slate-600 truncate">
                                        <span className="material-symbols-outlined text-[15px] text-slate-400">mail</span>
                                        {maskSensitive(client.email, '••••••@••••')}
                                    </div>
                                    {client.cpf && (
                                        <div className="flex items-center justify-center sm:justify-start gap-1.5 text-xs text-slate-600 tabular-nums">
                                            <span className="material-symbols-outlined text-[15px] text-slate-400">badge</span>
                                            CPF: {maskSensitive(client.cpf, '•••.•••.•••-••')}
                                        </div>
                                    )}
                                    {client.rg && (
                                        <div className="flex items-center justify-center sm:justify-start gap-1.5 text-xs text-slate-600 tabular-nums">
                                            <span className="material-symbols-outlined text-[15px] text-slate-400">id_card</span>
                                            RG: {maskSensitive(client.rg, '••••••••')}
                                        </div>
                                    )}
                                    {client.birthDate && (
                                        <div className="flex items-center justify-center sm:justify-start gap-1.5 text-xs text-slate-600 tabular-nums">
                                            <span className="material-symbols-outlined text-[15px] text-slate-400">cake</span>
                                            Nasc: {maskSensitive(formatDateBR(client.birthDate), '••/••/••••')}
                                        </div>
                                    )}
                                    {client.address && (
                                        <div className="flex items-center justify-center sm:justify-start gap-1.5 text-xs text-slate-600 md:col-span-2">
                                            <span className="material-symbols-outlined text-[15px] text-slate-400">location_on</span>
                                            {maskSensitive(`${client.address}, ${client.neighborhood} - ${client.city}/${client.state}`, '••••••••••••••••••••')}
                                        </div>
                                    )}
                                </div>
                            </div>
                        </div>
                    </section>

                    {/* Debutante or Complementary Info */}
                    {contract.eventType === 'Debutante' ? (
                        <section>
                            <h3 className="text-[11px] font-semibold text-slate-400 uppercase tracking-[0.08em] mb-2.5 flex items-center gap-1.5">
                                <span className="material-symbols-outlined text-[15px]">celebration</span>
                                Dados da Debutante
                            </h3>
                            <div className="bg-white p-4 rounded-xl border border-slate-200/80 grid grid-cols-2 gap-4">
                                <div>
                                    <p className="text-[10px] text-slate-400 uppercase font-semibold">Nome</p>
                                    <p className="text-sm font-semibold text-navy">{contract.debutanteDetails?.name || '-'}</p>
                                </div>
                                <div>
                                    <p className="text-[10px] text-slate-400 uppercase font-semibold">Data Nasc.</p>
                                    <p className="text-sm font-semibold text-navy tabular-nums">
                                        {formatDateBR(contract.debutanteDetails?.birthDate)}
                                    </p>
                                </div>
                                <div>
                                    <p className="text-[10px] text-slate-400 uppercase font-semibold">Tema</p>
                                    <p className="text-sm font-semibold text-navy">{contract.debutanteDetails?.theme || '-'}</p>
                                </div>
                                <div>
                                    <p className="text-[10px] text-slate-400 uppercase font-semibold">Local</p>
                                    <p className="text-sm font-semibold text-navy">{contract.debutanteDetails?.eventLocation || '-'}</p>
                                </div>
                            </div>
                        </section>
                    ) : (
                        <section>
                            <h3 className="text-[11px] font-semibold text-slate-400 uppercase tracking-[0.08em] mb-2.5 flex items-center gap-1.5">
                                <span className="material-symbols-outlined text-[15px]">event_note</span>
                                Informações Complementares
                            </h3>
                            <div className="bg-white p-4 rounded-xl border border-slate-200/80 space-y-3">
                                <div className="grid grid-cols-2 gap-4">
                                    <div>
                                        <p className="text-[10px] text-slate-400 uppercase font-semibold">Local do Evento</p>
                                        <p className="text-sm font-semibold text-navy">{contract.eventLocation || '-'}</p>
                                    </div>
                                    <div>
                                        <p className="text-[10px] text-slate-400 uppercase font-semibold">Contato Evento</p>
                                        <p className="text-sm font-semibold text-navy">{contract.contact || '-'}</p>
                                    </div>
                                </div>
                                <div className="flex flex-wrap items-center gap-3 pt-2.5 border-t border-slate-100">
                                    <span
                                        className={`inline-flex items-center gap-1.5 text-xs font-medium ${
                                            contract.guestRole === 'Anfitrião' ? 'text-navy' : 'text-slate-400'
                                        }`}
                                    >
                                        <span className="material-symbols-outlined text-[16px]">
                                            {contract.guestRole === 'Anfitrião' ? 'stars' : 'radio_button_unchecked'}
                                        </span>
                                        Anfitrião
                                    </span>
                                    <span
                                        className={`inline-flex items-center gap-1.5 text-xs font-medium ${
                                            contract.guestRole === 'Convidado' ? 'text-navy' : 'text-slate-400'
                                        }`}
                                    >
                                        <span className="material-symbols-outlined text-[16px]">
                                            {contract.guestRole === 'Convidado' ? 'check_circle' : 'radio_button_unchecked'}
                                        </span>
                                        Convidado
                                    </span>
                                    {contract.isFirstRental && (
                                        <span className="ml-auto inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md bg-amber-50 border border-amber-200 text-amber-700 text-[11px] font-semibold">
                                            <span className="material-symbols-outlined text-[14px]">new_releases</span>
                                            1º Aluguel
                                        </span>
                                    )}
                                </div>
                            </div>
                        </section>
                    )}

                    {/* Dates / Sale Details */}
                    <section>
                        <h3 className="text-[11px] font-semibold text-slate-400 uppercase tracking-[0.08em] mb-2.5 flex items-center gap-1.5">
                            <span className="material-symbols-outlined text-[15px]">
                                {contract.contractType === 'Venda' ? 'shopping_bag' : 'event'}
                            </span>
                            {contract.contractType === 'Venda' ? 'Detalhes da Venda' : 'Detalhes da Locação'}
                        </h3>
                        {contract.contractType === 'Venda' ? (
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                                <div className="p-3.5 bg-slate-50/70 rounded-xl border border-slate-200/80">
                                    <p className="text-[11px] text-slate-400 font-medium mb-0.5">Data da Venda/Entrega</p>
                                    <p className="text-base font-bold text-navy tabular-nums">
                                        {contract.eventDate
                                            ? new Date(contract.eventDate.split('T')[0] + 'T00:00:00').toLocaleDateString('pt-BR')
                                            : 'Não informada'}
                                    </p>
                                </div>
                                <div className="p-3.5 bg-slate-50/70 rounded-xl border border-slate-200/80 flex items-center gap-2.5">
                                    <span className="material-symbols-outlined text-emerald-600 text-[18px]">check_circle</span>
                                    <p className="text-xs font-semibold text-navy">Venda Definitiva</p>
                                </div>
                            </div>
                        ) : (
                            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                                <div className="p-3.5 bg-slate-50/70 rounded-xl border border-slate-200/80">
                                    <p className="text-[11px] text-slate-400 mb-0.5">Retirada</p>
                                    <p className="text-sm font-bold text-navy tabular-nums">
                                        {formatDateBR(contract.startDate, 'Não informada')}
                                    </p>
                                </div>
                                <div className="p-3.5 bg-amber-50/50 rounded-xl border border-amber-200/70">
                                    <p className="text-[11px] text-amber-700 font-medium mb-0.5">Data do Evento</p>
                                    <p className="text-sm font-bold text-navy tabular-nums">
                                        {formatDateBR(contract.eventDate, 'Não informada')}
                                    </p>
                                </div>
                                <div className="p-3.5 bg-slate-50/70 rounded-xl border border-slate-200/80">
                                    <p className="text-[11px] text-slate-400 mb-0.5">Devolução</p>
                                    <p className="text-sm font-bold text-navy tabular-nums">
                                        {formatDateBR(contract.endDate, 'Não informada')}
                                    </p>
                                </div>
                            </div>
                        )}
                    </section>

                    {/* Technical Details */}
                    <section>
                        <h3 className="text-[11px] font-semibold text-slate-400 uppercase tracking-[0.08em] mb-2.5 flex items-center gap-1.5">
                            <span className="material-symbols-outlined text-[15px]">straighten</span>
                            Detalhes Técnicos
                        </h3>
                        <div className="bg-white rounded-xl border border-slate-200/80 overflow-hidden">
                            <div className="px-4 py-3 bg-slate-50/60 border-b border-slate-100 flex flex-col sm:flex-row justify-between gap-3">
                                {contract.contractType !== 'Venda' && (
                                    <div>
                                        <p className="text-[10px] text-slate-400 uppercase font-semibold mb-0.5">Prova de Roupa</p>
                                        <div className="flex items-center gap-1.5 text-navy text-sm font-semibold tabular-nums">
                                            <span className="material-symbols-outlined text-[16px] text-slate-400">schedule</span>
                                            <span>
                                                {contract.fittingDate
                                                    ? new Date(contract.fittingDate.split('T')[0] + 'T00:00:00').toLocaleDateString('pt-BR')
                                                    : 'Não agendada'}
                                                {contract.fittingTime && ` às ${contract.fittingTime}`}
                                            </span>
                                        </div>
                                    </div>
                                )}
                                {contract.paymentMethod && (
                                    <div className={contract.contractType === 'Venda' ? 'text-left' : 'sm:text-right'}>
                                        <p className="text-[10px] text-slate-400 uppercase font-semibold mb-0.5">Forma de Pagamento</p>
                                        <span className="inline-block px-2.5 py-0.5 bg-white rounded-md text-xs font-semibold border border-slate-200 text-navy">
                                            {contract.paymentMethod}
                                        </span>
                                    </div>
                                )}
                            </div>

                            <div className="p-4 grid grid-cols-1 md:grid-cols-2 gap-4">
                                {contract.contractType !== 'Venda' ? (
                                    <div>
                                        <p className="text-[10px] text-slate-400 uppercase font-semibold mb-2">
                                            Medidas no Contrato ({client.profileType || 'Legado'})
                                        </p>
                                        <div className="grid grid-cols-2 gap-1.5">
                                            {contract.measurements && Object.keys(contract.measurements).length > 0 ? (
                                                (!client.profileType
                                                    ? LEGACY_FIELDS
                                                    : client.profileType === 'Debutante'
                                                    ? DEBUTANTE_FIELDS
                                                    : COMMON_FIELDS
                                                )
                                                    .filter(m => contract.measurements?.[m.k])
                                                    .map(m => (
                                                        <div
                                                            key={m.k}
                                                            className="flex justify-between items-center px-2.5 py-1.5 bg-slate-50/70 rounded-lg border border-slate-100"
                                                        >
                                                            <span className="text-[10px] font-medium text-slate-500">{m.l}</span>
                                                            <span className="text-xs font-semibold text-navy tabular-nums">
                                                                {String(contract.measurements![m.k]) || '--'}
                                                            </span>
                                                        </div>
                                                    ))
                                            ) : (
                                                <p className="text-xs text-slate-400 col-span-2">Sem medidas registradas.</p>
                                            )}
                                        </div>
                                    </div>
                                ) : (
                                    <div className="flex items-center gap-2.5 p-3 bg-slate-50 rounded-lg border border-slate-100 h-fit">
                                        <span className="material-symbols-outlined text-slate-400 text-[18px]">inventory_2</span>
                                        <p className="text-xs text-slate-500">Item vendido: medidas e provas não aplicáveis.</p>
                                    </div>
                                )}

                                <div className="flex flex-col">
                                    <p className="text-[10px] text-slate-400 uppercase font-semibold mb-2">Observações</p>
                                    <div className="flex-1 p-3 bg-slate-50/70 rounded-lg border border-slate-100 text-xs text-slate-600 leading-relaxed">
                                        {contract.observations || 'Nenhuma observação interna.'}
                                    </div>
                                </div>
                            </div>
                        </div>
                    </section>

                    {/* Package Info */}
                    {contract.packageName && (
                        <section>
                            <div className="p-3.5 bg-slate-50 rounded-xl border border-slate-200/80 flex items-center justify-between">
                                <div className="flex items-center gap-3">
                                    <div className="size-9 rounded-lg bg-navy text-white flex items-center justify-center shrink-0">
                                        <span className="material-symbols-outlined text-[18px]">inventory_2</span>
                                    </div>
                                    <div>
                                        <p className="text-[10px] text-slate-400 uppercase font-semibold">Plano / Pacote</p>
                                        <p className="text-sm font-bold text-navy">{contract.packageName}</p>
                                    </div>
                                </div>
                                <span className="hidden sm:inline-block px-2.5 py-1 bg-white rounded-md border border-slate-200 text-[11px] font-medium text-slate-600">
                                    Pacote ativo
                                </span>
                            </div>
                        </section>
                    )}

                    {/* Items List */}
                    <section>
                        <div className="flex items-center justify-between mb-2.5">
                            <h3 className="text-[11px] font-semibold text-slate-400 uppercase tracking-[0.08em] flex items-center gap-1.5">
                                <span className="material-symbols-outlined text-[15px]">checkroom</span>
                                Itens do Contrato ({items.length})
                            </h3>
                            {(contract.status === 'Agendado' || contract.status === 'Rascunho') && (
                                <button
                                    type="button"
                                    onClick={() => setIsEditItemsOpen(true)}
                                    className="h-7 px-2.5 rounded-lg border border-slate-200 bg-white text-navy hover:bg-slate-50 text-[11px] font-medium transition-colors flex items-center gap-1"
                                >
                                    <span className="material-symbols-outlined text-[14px]">edit</span>
                                    Editar Itens
                                </button>
                            )}
                        </div>
                        <div className="space-y-2">
                            {items.map(item => (
                                <div
                                    key={item.id}
                                    className="flex items-center gap-3 p-3 rounded-xl border border-slate-200/80 bg-white"
                                >
                                    <div
                                        className="size-11 rounded-lg bg-slate-100 bg-cover bg-center border border-slate-200 shrink-0"
                                        style={{ backgroundImage: `url('${item.img}')` }}
                                    />
                                    <div className="flex-1 min-w-0">
                                        <p className="font-semibold text-navy text-sm truncate">{item.name}</p>
                                        <div className="flex items-center gap-2 mt-0.5">
                                            <span className="text-[10px] text-slate-500 bg-slate-50 px-1.5 py-0.5 rounded border border-slate-200/70">
                                                {item.type}
                                            </span>
                                            <span className="text-[11px] text-slate-500">Tam: {item.size}</span>
                                        </div>
                                    </div>
                                    <p className="font-bold text-navy text-sm tabular-nums shrink-0">
                                        {maskBRL((contract.saleItems?.includes(item.id) ? item.salePrice || item.price : item.price) || 0)}
                                    </p>
                                </div>
                            ))}
                        </div>
                    </section>

                    {/* Signatures */}
                    <section>
                        <h3 className="text-[11px] font-semibold text-slate-400 uppercase tracking-[0.08em] mb-2.5 flex items-center gap-1.5">
                            <span className="material-symbols-outlined text-[15px]">ink_pen</span>
                            Assinaturas
                        </h3>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <div
                                onClick={() => handleOpenSig('lessee')}
                                className={`p-3.5 rounded-xl border cursor-pointer transition-colors ${
                                    contract.lesseeSignature || contract.isPhysicallySigned
                                        ? 'bg-emerald-50/70 border-emerald-200'
                                        : 'bg-slate-50/70 border-slate-200 hover:border-slate-300'
                                }`}
                            >
                                <div className="flex items-center justify-between mb-2">
                                    <div className="flex items-center gap-1.5">
                                        <span
                                            className={`material-symbols-outlined text-[16px] ${
                                                contract.lesseeSignature || contract.isPhysicallySigned ? 'text-emerald-600' : 'text-slate-400'
                                            }`}
                                        >
                                            {contract.lesseeSignature || contract.isPhysicallySigned ? 'check_circle' : 'pending'}
                                        </span>
                                        <span className="text-xs font-semibold text-slate-700">
                                            {contract.contractType === 'Venda' ? 'Comprador' : 'Cliente / Locatário'}
                                        </span>
                                    </div>
                                    {contract.isPhysicallySigned && (
                                        <span className="text-[10px] font-semibold text-emerald-700 bg-emerald-100 px-1.5 py-0.5 rounded">
                                            Papel
                                        </span>
                                    )}
                                </div>
                                {contract.lesseeSignature ? (
                                    <img src={contract.lesseeSignature} alt="Assinatura Cliente" className="h-11 object-contain" />
                                ) : contract.isPhysicallySigned ? (
                                    <div className="h-11 flex items-center gap-1.5 text-emerald-700">
                                        <span className="material-symbols-outlined text-[18px]">description</span>
                                        <p className="text-xs font-medium">Assinado manualmente</p>
                                    </div>
                                ) : (
                                    <p className="text-xs text-slate-400">Clique para assinar digitalmente</p>
                                )}
                            </div>

                            <div
                                onClick={() => handleOpenSig('attendant')}
                                className={`p-3.5 rounded-xl border cursor-pointer transition-colors ${
                                    contract.attendantSignature || contract.isPhysicallySigned
                                        ? 'bg-emerald-50/70 border-emerald-200'
                                        : 'bg-slate-50/70 border-slate-200 hover:border-slate-300'
                                }`}
                            >
                                <div className="flex items-center justify-between mb-2">
                                    <div className="flex items-center gap-1.5">
                                        <span
                                            className={`material-symbols-outlined text-[16px] ${
                                                contract.attendantSignature || contract.isPhysicallySigned ? 'text-emerald-600' : 'text-slate-400'
                                            }`}
                                        >
                                            {contract.attendantSignature || contract.isPhysicallySigned ? 'check_circle' : 'pending'}
                                        </span>
                                        <span className="text-xs font-semibold text-slate-700">Representante Empire</span>
                                    </div>
                                    {contract.isPhysicallySigned && (
                                        <span className="text-[10px] font-semibold text-emerald-700 bg-emerald-100 px-1.5 py-0.5 rounded">
                                            Papel
                                        </span>
                                    )}
                                </div>
                                {contract.attendantSignature ? (
                                    <img src={contract.attendantSignature} alt="Assinatura Atendente" className="h-11 object-contain" />
                                ) : contract.isPhysicallySigned ? (
                                    <div className="h-11 flex items-center gap-1.5 text-emerald-700">
                                        <span className="material-symbols-outlined text-[18px]">description</span>
                                        <p className="text-xs font-medium">Assinado no papel</p>
                                    </div>
                                ) : (
                                    <p className="text-xs text-slate-400">Clique para assinar</p>
                                )}
                            </div>
                        </div>

                        {/* Manual Signature Toggle */}
                        <div className="mt-3 p-3.5 rounded-xl bg-slate-50/70 border border-slate-200/80 flex items-center justify-between gap-3">
                            <div className="flex items-center gap-3">
                                <div
                                    className={`size-9 rounded-lg flex items-center justify-center transition-colors ${
                                        contract.isPhysicallySigned
                                            ? 'bg-emerald-600 text-white'
                                            : 'bg-white text-slate-400 border border-slate-200'
                                    }`}
                                >
                                    <span className="material-symbols-outlined text-[18px]">
                                        {contract.isPhysicallySigned ? 'inventory_2' : 'history_edu'}
                                    </span>
                                </div>
                                <div>
                                    <p className="text-[13px] font-semibold text-navy">Assinatura no Papel (Manual)</p>
                                    <p className="text-[11px] text-slate-500">
                                        Use se o cliente já assinou o contrato impresso manualmente.
                                    </p>
                                </div>
                            </div>
                            <button
                                type="button"
                                onClick={handleTogglePhysicalSignature}
                                className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out ${
                                    contract.isPhysicallySigned ? 'bg-emerald-600' : 'bg-slate-300'
                                }`}
                            >
                                <span
                                    className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow transition duration-200 ease-in-out ${
                                        contract.isPhysicallySigned ? 'translate-x-5' : 'translate-x-0'
                                    }`}
                                />
                            </button>
                        </div>
                    </section>
                </div>

                {/* Footer Actions */}
                <div className="px-6 py-3.5 border-t border-slate-100 bg-slate-50/60 flex flex-col sm:flex-row gap-3 justify-between items-stretch sm:items-center shrink-0">
                    <div className="flex gap-2">
                        {(contract.status === 'Agendado' || contract.status === 'Ativo') && (
                            <button
                                type="button"
                                onClick={() => setIsCancelModalOpen(true)}
                                className="h-9 px-3 rounded-lg bg-white text-red-600 border border-red-200 hover:bg-red-50 transition-colors flex items-center justify-center gap-1.5 text-[12px] font-medium"
                            >
                                <span className="material-symbols-outlined text-[15px]">block</span>
                                Cancelar
                            </button>
                        )}
                        <button
                            type="button"
                            onClick={() => setIsDeleteModalOpen(true)}
                            className="h-9 px-3 rounded-lg bg-white text-slate-500 border border-slate-200 hover:bg-red-50 hover:text-red-600 hover:border-red-200 transition-colors flex items-center justify-center gap-1.5 text-[12px] font-medium"
                        >
                            <span className="material-symbols-outlined text-[15px]">delete</span>
                            Excluir
                        </button>
                    </div>

                    <div className="flex flex-wrap gap-2 justify-end">
                        <button
                            type="button"
                            onClick={() => handleOpenSig(!contract.lesseeSignature ? 'lessee' : 'attendant')}
                            disabled={contract.isPhysicallySigned}
                            className={`h-9 px-3.5 rounded-lg font-medium border transition-colors flex items-center gap-1.5 text-[12.5px] ${
                                isFullySigned
                                    ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                    : 'bg-white text-navy border-slate-200 hover:bg-slate-50'
                            } ${contract.isPhysicallySigned ? 'opacity-50 cursor-not-allowed' : ''}`}
                        >
                            <span className="material-symbols-outlined text-[16px]">
                                {isFullySigned ? 'check_circle' : 'ink_pen'}
                            </span>
                            {contract.isPhysicallySigned
                                ? 'Assinado Manual'
                                : contract.lesseeSignature && contract.attendantSignature
                                ? 'Assinado'
                                : 'Assinar'}
                        </button>

                        <button
                            type="button"
                            onClick={() => {
                                setReceiptMode(currentBalance > 0 && paidAmount > 0 ? 'paid' : 'total');
                                setIsReceiptConfirmOpen(true);
                            }}
                            disabled={isGeneratingReceipt}
                            className="h-9 px-3.5 rounded-lg font-medium bg-white text-navy border border-slate-200 hover:bg-slate-50 transition-colors flex items-center gap-1.5 text-[12.5px]"
                        >
                            <span className="material-symbols-outlined text-[16px]">receipt_long</span>
                            Recibo
                        </button>

                        <button
                            type="button"
                            onClick={onPrint}
                            className={`h-9 px-4 rounded-lg font-semibold text-white transition-colors flex items-center gap-1.5 text-[12.5px] ${
                                isFullySigned
                                    ? 'bg-emerald-600 hover:bg-emerald-700'
                                    : 'bg-navy hover:bg-slate-800'
                            }`}
                        >
                            <span className="material-symbols-outlined text-[16px]">visibility</span>
                            Visualizar
                        </button>
                    </div>
                </div>
            </div>

            {/* Receipt Generator Modal */}
            {isReceiptConfirmOpen && (
                <div
                    className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/40 backdrop-blur-[2px] p-4 animate-in fade-in duration-200"
                    onClick={() => setIsReceiptConfirmOpen(false)}
                >
                    <div
                        className="bg-white rounded-xl border border-slate-200 shadow-2xl w-full max-w-md p-6 space-y-4 animate-in zoom-in-95 duration-200"
                        onClick={e => e.stopPropagation()}
                    >
                        <div className="flex items-center justify-between">
                            <h3 className="text-base font-bold text-navy">Emitir Recibo do Contrato</h3>
                            <button
                                type="button"
                                onClick={() => setIsReceiptConfirmOpen(false)}
                                className="size-8 rounded-lg flex items-center justify-center text-slate-400 hover:text-navy hover:bg-slate-100"
                            >
                                <span className="material-symbols-outlined text-[18px]">close</span>
                            </button>
                        </div>

                        <p className="text-[12.5px] text-slate-500">
                            Escolha o valor referente ao pagamento de <strong className="text-navy">{client.name}</strong>:
                        </p>

                        <div className="space-y-2">
                            {[
                                {
                                    id: 'total' as const,
                                    label: 'Valor integral do contrato',
                                    value: Number(contract.totalValue || 0),
                                    concept: `Pagamento integral referente ao contrato #${formatContractCode(contract)}${contract.packageName ? ` (${contract.packageName})` : ''}`
                                },
                                {
                                    id: 'paid' as const,
                                    label: 'Valor já recebido (Sinal / Entrada)',
                                    value: paidAmount,
                                    concept: `Recebimento de entrada/sinal referente ao contrato #${formatContractCode(contract)}${contract.packageName ? ` (${contract.packageName})` : ''}`
                                },
                                {
                                    id: 'balance' as const,
                                    label: currentBalance > 0 ? 'Saldo em aberto restante' : 'Quitação de saldo',
                                    value: currentBalance > 0 ? currentBalance : Number(contract.totalValue || 0),
                                    concept: `Quitação de saldo referente ao contrato #${formatContractCode(contract)}${contract.packageName ? ` (${contract.packageName})` : ''}`
                                }
                            ].map(opt => (
                                <button
                                    key={opt.id}
                                    type="button"
                                    onClick={() => setReceiptMode(opt.id)}
                                    className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-lg border text-left transition-colors ${
                                        receiptMode === opt.id
                                            ? 'border-navy bg-slate-50 ring-1 ring-navy/10'
                                            : 'border-slate-200 hover:border-slate-300'
                                    }`}
                                >
                                    <span className="text-[12.5px] font-medium text-navy">{opt.label}</span>
                                    <span className="text-[13px] font-bold text-navy tabular-nums">
                                        R$ {opt.value.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                                    </span>
                                </button>
                            ))}
                        </div>

                        <div className="pt-2 flex justify-end gap-2">
                            <button
                                type="button"
                                onClick={() => setIsReceiptConfirmOpen(false)}
                                className="h-9 px-4 rounded-lg border border-slate-200 text-[12.5px] font-medium text-slate-600 hover:bg-slate-50"
                            >
                                Cancelar
                            </button>
                            <button
                                type="button"
                                disabled={isGeneratingReceipt}
                                onClick={async () => {
                                    const chosenValue =
                                        receiptMode === 'paid'
                                            ? paidAmount
                                            : receiptMode === 'balance'
                                            ? currentBalance > 0
                                                ? currentBalance
                                                : Number(contract.totalValue || 0)
                                            : Number(contract.totalValue || 0);

                                    const conceptText =
                                        receiptMode === 'paid'
                                            ? `Recebimento de entrada/sinal referente ao contrato #${formatContractCode(contract)}${contract.packageName ? ` (${contract.packageName})` : ''}`
                                            : receiptMode === 'balance'
                                            ? `Quitação de saldo referente ao contrato #${formatContractCode(contract)}${contract.packageName ? ` (${contract.packageName})` : ''}`
                                            : `Pagamento integral referente ao contrato #${formatContractCode(contract)}${contract.packageName ? ` (${contract.packageName})` : ''}`;

                                    setIsGeneratingReceipt(true);
                                    try {
                                        const receipt = await receiptsAPI.create({
                                            value: chosenValue,
                                            clientName: client.name,
                                            clientDoc: client.cpf || '',
                                            clientId: client.id,
                                            date: new Date().toISOString().split('T')[0],
                                            concept: conceptText,
                                            paymentMethod: contract.paymentMethod || 'PIX',
                                            contractId: contract.id
                                        });
                                        setCreatedReceipt(receipt);
                                        setIsReceiptConfirmOpen(false);
                                        showToast('success', 'Recibo gerado com sucesso!');
                                    } catch (error) {
                                        console.error(error);
                                        showToast('error', 'Erro ao gerar recibo.');
                                    } finally {
                                        setIsGeneratingReceipt(false);
                                    }
                                }}
                                className="h-9 px-4 rounded-lg bg-navy text-white text-[12.5px] font-semibold hover:bg-slate-800 disabled:opacity-50"
                            >
                                {isGeneratingReceipt ? 'Gerando...' : 'Gerar Recibo'}
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {createdReceipt && (
                <PrintableReceipt
                    receipt={createdReceipt}
                    onClose={() => setCreatedReceipt(null)}
                />
            )}

            <SignatureModal
                isOpen={isSignatureModalOpen}
                onClose={() => setIsSignatureModalOpen(false)}
                onSave={handleSaveSig}
                title={
                    sigType === 'lessee'
                        ? contract.contractType === 'Venda'
                            ? 'Assinatura do Comprador'
                            : 'Assinatura do Cliente / Locatário'
                        : 'Assinatura Representante Empire'
                }
            />

            <ConfirmationModal
                isOpen={isCancelModalOpen}
                onClose={() => setIsCancelModalOpen(false)}
                onConfirm={handleCancelContract}
                title="Cancelar Contrato"
                description={
                    contract.contractType === 'Venda'
                        ? 'Tem certeza que deseja cancelar esta venda? Os itens retornarão ao estoque imediatamente.'
                        : 'Tem certeza que deseja cancelar este contrato? Os itens serão liberados para novas locações imediatamente.'
                }
                confirmText="Sim, Cancelar Contrato"
                isDangerous={true}
            />

            <ConfirmationModal
                isOpen={isDeleteModalOpen}
                onClose={() => setIsDeleteModalOpen(false)}
                onConfirm={handleDeleteContract}
                title="Excluir Contrato Permanentemente"
                description="Tem certeza que deseja EXCLUIR este contrato? Esta ação não pode ser desfeita e todos os dados serão perdidos. Os itens vinculados serão liberados."
                confirmText="Sim, Excluir Permanentemente"
                isDangerous={true}
            />

            {isEditItemsOpen && (
                <ContractItemsEditor
                    contract={contract}
                    isOpen={isEditItemsOpen}
                    onClose={() => setIsEditItemsOpen(false)}
                />
            )}

            {isEditInfoOpen && (
                <ContractInfoEditor
                    contract={contract}
                    isOpen={isEditInfoOpen}
                    onClose={() => setIsEditInfoOpen(false)}
                />
            )}
        </div>
    );
}
