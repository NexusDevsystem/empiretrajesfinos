import React, { useState, useRef, useEffect } from 'react';
import { useApp } from '../contexts/AppContext';
import { useToast } from '../contexts/ToastContext';
import { Item } from '../types';

interface NewItemModalProps {
    isOpen: boolean;
    onClose: () => void;
    onSave: (item: Partial<Item> & { quantity?: number }) => Promise<void> | void;
}

export default function NewItemModal({ isOpen, onClose, onSave }: NewItemModalProps) {
    interface NewItemDraft extends Partial<Item> {
        quantity?: number;
    }

    const { showToast } = useToast();
    const [step, setStep] = useState<'details' | 'camera'>('details');
    const [isSaving, setIsSaving] = useState(false);
    const [newItem, setNewItem] = useState<NewItemDraft>({
        status: 'Disponível',
        statusColor: 'primary',
        type: '',
        img: '',
        quantity: 1,
        code: '',
        price: 0
    });

    const videoRef = useRef<HTMLVideoElement>(null);
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const [cameraStream, setCameraStream] = useState<MediaStream | null>(null);
    const { items } = useApp();

    useEffect(() => {
        return () => {
            if (cameraStream) {
                cameraStream.getTracks().forEach(track => track.stop());
            }
        };
    }, [cameraStream]);

    const startCamera = async () => {
        try {
            const stream = await navigator.mediaDevices.getUserMedia({
                video: { facingMode: 'environment' }
            });
            setCameraStream(stream);
            setStep('camera');
            setTimeout(() => {
                if (videoRef.current) {
                    videoRef.current.srcObject = stream;
                }
            }, 100);
        } catch (err) {
            console.error('Erro ao acessar camera:', err);
            alert('Não foi possível acessar a câmera. Verifique as permissões.');
        }
    };

    const capturePhoto = () => {
        if (videoRef.current && canvasRef.current) {
            const context = canvasRef.current.getContext('2d');
            if (context) {
                canvasRef.current.width = videoRef.current.videoWidth;
                canvasRef.current.height = videoRef.current.videoHeight;
                context.drawImage(videoRef.current, 0, 0);
                const dataUrl = canvasRef.current.toDataURL('image/jpeg', 0.8);
                setNewItem({ ...newItem, img: dataUrl });
                stopCamera();
                setStep('details');
            }
        }
    };

    const stopCamera = () => {
        if (cameraStream) {
            cameraStream.getTracks().forEach(track => track.stop());
            setCameraStream(null);
        }
        setStep('details');
    };

    const existingCategories = Array.from(new Set(items.map(i => i.type).filter(Boolean))).sort();

    const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (file) {
            const reader = new FileReader();
            reader.onload = (event) => {
                const img = new Image();
                img.onload = () => {
                    const canvas = document.createElement('canvas');
                    const ctx = canvas.getContext('2d');

                    const MAX_SIZE = 800;
                    let width = img.width;
                    let height = img.height;

                    if (width > height) {
                        if (width > MAX_SIZE) {
                            height *= MAX_SIZE / width;
                            width = MAX_SIZE;
                        }
                    } else {
                        if (height > MAX_SIZE) {
                            width *= MAX_SIZE / height;
                            height = MAX_SIZE;
                        }
                    }

                    canvas.width = width;
                    canvas.height = height;
                    ctx?.drawImage(img, 0, 0, width, height);

                    const compressedDataUrl = canvas.toDataURL('image/jpeg', 0.7);
                    setNewItem(prev => ({ ...prev, img: compressedDataUrl }));
                };
                img.src = event.target?.result as string;
            };
            reader.readAsDataURL(file);
        }
    };

    const buildSuggestedSku = (typeName?: string) => {
        const clean = (typeName || '')
            .normalize('NFD')
            .replace(/[\u0300-\u036f]/g, '')
            .replace(/[^a-zA-Z0-9]/g, '')
            .toUpperCase();
        const prefix = clean.length >= 3 ? clean.slice(0, 3) : 'EMP';
        const existingNums = items
            .map(i => {
                const match = (i.code || '').match(/(\d+)$/);
                return match ? parseInt(match[1], 10) : 0;
            })
            .filter(n => !isNaN(n));
        const nextNum = (existingNums.length > 0 ? Math.max(...existingNums) : 0) + 1;
        return `${prefix}-${String(nextNum).padStart(4, '0')}`;
    };

    const handleSaveClick = async (keepTemplateForNextSize = false) => {
        if (!newItem.name) {
            showToast('error', 'Preencha pelo menos o Nome do produto.');
            return;
        }
        setIsSaving(true);
        try {
            const payload = {
                ...newItem,
                code: newItem.code?.trim() ? newItem.code.trim().toUpperCase() : buildSuggestedSku(newItem.type)
            };
            await onSave(payload);
            if (keepTemplateForNextSize) {
                showToast('success', 'Item salvo! Informe o próximo tamanho.');
                setNewItem(prev => ({
                    ...prev,
                    size: '',
                    code: ''
                }));
            } else {
                setNewItem({
                    status: 'Disponível',
                    statusColor: 'primary',
                    type: '',
                    img: '',
                    price: 0,
                    color: '',
                    code: '',
                    quantity: 1
                });
                onClose();
            }
        } catch (error: any) {
            showToast('error', error?.response?.data?.message || 'Erro ao salvar item. Tente novamente.');
        } finally {
            setIsSaving(false);
        }
    };

    if (!isOpen) return null;

    return (
        <div
            className="fixed inset-0 z-50 flex items-end md:items-center justify-center bg-slate-950/40 backdrop-blur-[2px] p-0 md:p-4 animate-in fade-in duration-200"
            onClick={onClose}
        >
            {step === 'details' && (
                <div
                    className="bg-white w-full h-full md:h-auto md:max-h-[90vh] md:max-w-2xl md:rounded-xl border border-slate-200 shadow-2xl overflow-hidden flex flex-col animate-in zoom-in-95 duration-200"
                    onClick={e => e.stopPropagation()}
                >
                    {/* Header */}
                    <div className="px-6 py-4 border-b border-slate-100 flex justify-between items-center shrink-0">
                        <div>
                            <h2 className="text-base font-bold text-navy">Novo item no acervo</h2>
                            <p className="text-[12px] text-slate-400">Cadastre modelo, valores e quantidade inicial</p>
                        </div>
                        <button
                            onClick={onClose}
                            className="size-8 rounded-lg flex items-center justify-center hover:bg-slate-100 text-slate-400 hover:text-navy transition-colors"
                        >
                            <span className="material-symbols-outlined text-[18px]">close</span>
                        </button>
                    </div>

                    {/* Content */}
                    <div className="flex-1 overflow-y-auto p-6">
                        <div className="flex flex-col md:flex-row gap-6">
                            {/* Left: Image */}
                            <div className="w-full md:w-48 shrink-0 flex flex-col gap-2.5">
                                <div className="aspect-[3/4] rounded-xl bg-slate-50 border border-dashed border-slate-300 flex flex-col items-center justify-center relative overflow-hidden group hover:border-slate-400 transition-colors cursor-pointer">
                                    {newItem.img ? (
                                        <>
                                            <img src={newItem.img} className="w-full h-full object-cover" alt="Preview" />
                                            <div className="absolute inset-0 bg-slate-950/40 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity">
                                                <span className="text-white text-[11.5px] font-semibold flex items-center gap-1">
                                                    <span className="material-symbols-outlined text-[15px]">edit</span>
                                                    Alterar foto
                                                </span>
                                            </div>
                                        </>
                                    ) : (
                                        <div className="text-center p-4">
                                            <span className="material-symbols-outlined text-slate-400 text-[26px] mb-1.5 block">
                                                add_a_photo
                                            </span>
                                            <p className="text-[11.5px] text-slate-500 font-medium">Adicionar foto</p>
                                        </div>
                                    )}
                                    <input
                                        type="file"
                                        accept="image/*"
                                        className="absolute inset-0 opacity-0 cursor-pointer z-10"
                                        onChange={handleFileChange}
                                    />
                                </div>

                                <button
                                    type="button"
                                    onClick={startCamera}
                                    className="w-full h-8 bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 rounded-lg text-[12px] font-medium flex items-center justify-center gap-1.5 transition-colors"
                                >
                                    <span className="material-symbols-outlined text-[16px] text-slate-400">photo_camera</span>
                                    Usar câmera
                                </button>
                            </div>

                            {/* Right: Form */}
                            <div className="flex-1 space-y-4">
                                <div>
                                    <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">
                                        Nome do produto *
                                    </label>
                                    <input
                                        value={newItem.name || ''}
                                        onChange={e => setNewItem({ ...newItem, name: e.target.value })}
                                        className="w-full h-9 px-3 rounded-lg border border-slate-200 bg-slate-50/70 focus:bg-white focus:border-slate-400 outline-none text-[13px] text-navy"
                                        placeholder="Ex: Smoking Italiano Lã Fria"
                                    />
                                </div>

                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                                    <div>
                                        <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">
                                            Categoria
                                        </label>
                                        <input
                                            list="categories-list"
                                            value={newItem.type || ''}
                                            onChange={e => setNewItem({ ...newItem, type: e.target.value })}
                                            className="w-full h-9 px-3 rounded-lg border border-slate-200 bg-slate-50/70 focus:bg-white focus:border-slate-400 outline-none text-[13px] text-navy"
                                            placeholder="Ex: Vestido, Terno..."
                                        />
                                        <datalist id="categories-list">
                                            {existingCategories.map(cat => (
                                                <option key={cat} value={cat} />
                                            ))}
                                        </datalist>
                                    </div>

                                    <div>
                                        <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">
                                            Cor
                                        </label>
                                        <input
                                            value={newItem.color || ''}
                                            onChange={e => setNewItem({ ...newItem, color: e.target.value })}
                                            className="w-full h-9 px-3 rounded-lg border border-slate-200 bg-slate-50/70 focus:bg-white focus:border-slate-400 outline-none text-[13px] text-navy"
                                            placeholder="Ex: Azul Marinho"
                                        />
                                    </div>

                                    <div>
                                        <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">
                                            Tamanho
                                        </label>
                                        <input
                                            value={newItem.size || ''}
                                            onChange={e => setNewItem({ ...newItem, size: e.target.value })}
                                            className="w-full h-9 px-3 rounded-lg border border-slate-200 bg-slate-50/70 focus:bg-white focus:border-slate-400 outline-none text-[13px] text-navy"
                                            placeholder="Ex: 50R"
                                        />
                                    </div>

                                    <div>
                                        <div className="flex items-center justify-between mb-1">
                                            <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                                                Código (SKU)
                                            </label>
                                            <button
                                                type="button"
                                                onClick={() => setNewItem({ ...newItem, code: buildSuggestedSku(newItem.type) })}
                                                className="text-[10.5px] font-semibold text-navy hover:underline"
                                            >
                                                Gerar automático
                                            </button>
                                        </div>
                                        <input
                                            value={newItem.code || ''}
                                            onChange={e => setNewItem({ ...newItem, code: e.target.value })}
                                            className="w-full h-9 px-3 rounded-lg border border-slate-200 bg-slate-50/70 focus:bg-white focus:border-slate-400 outline-none text-[13px] text-navy tabular-nums"
                                            placeholder="Auto se vazio (ex: TER-0001)"
                                        />
                                    </div>

                                    <div>
                                        <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">
                                            Locação (R$)
                                        </label>
                                        <input
                                            type="number"
                                            value={newItem.price || ''}
                                            onChange={e => setNewItem({ ...newItem, price: parseFloat(e.target.value) })}
                                            className="w-full h-9 px-3 rounded-lg border border-slate-200 bg-slate-50/70 focus:bg-white focus:border-slate-400 outline-none text-[13px] text-navy tabular-nums"
                                            placeholder="0,00"
                                        />
                                    </div>

                                    <div>
                                        <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">
                                            Venda (R$)
                                        </label>
                                        <input
                                            type="number"
                                            value={newItem.salePrice || ''}
                                            onChange={e => setNewItem({ ...newItem, salePrice: parseFloat(e.target.value) })}
                                            className="w-full h-9 px-3 rounded-lg border border-slate-200 bg-slate-50/70 focus:bg-white focus:border-slate-400 outline-none text-[13px] text-navy tabular-nums"
                                            placeholder="0,00"
                                        />
                                    </div>
                                </div>

                                <div className="p-3.5 bg-slate-50/80 rounded-lg border border-slate-200/70 flex items-center justify-between gap-4">
                                    <div>
                                        <p className="text-[12.5px] font-semibold text-navy">Quantidade inicial</p>
                                        <p className="text-[11px] text-slate-400">
                                            Unidades idênticas cadastradas neste item
                                        </p>
                                    </div>

                                    <div className="flex items-center bg-white rounded-lg border border-slate-200 p-0.5 shrink-0">
                                        <button
                                            type="button"
                                            onClick={() => setNewItem({ ...newItem, quantity: Math.max(1, (newItem.quantity || 1) - 1) })}
                                            className="size-7 flex items-center justify-center rounded-md hover:bg-slate-100 text-slate-600 transition-colors"
                                        >
                                            <span className="material-symbols-outlined text-[15px]">remove</span>
                                        </button>
                                        <input
                                            type="number"
                                            value={newItem.quantity || 1}
                                            onChange={e => setNewItem({ ...newItem, quantity: Math.max(1, parseInt(e.target.value) || 1) })}
                                            className="w-10 text-center text-[13px] font-bold text-navy outline-none tabular-nums"
                                        />
                                        <button
                                            type="button"
                                            onClick={() => setNewItem({ ...newItem, quantity: (newItem.quantity || 1) + 1 })}
                                            className="size-7 flex items-center justify-center rounded-md hover:bg-slate-100 text-slate-600 transition-colors"
                                        >
                                            <span className="material-symbols-outlined text-[15px]">add</span>
                                        </button>
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>

                    {/* Footer */}
                    <div className="px-6 py-3.5 border-t border-slate-100 bg-slate-50/60 flex flex-wrap justify-end gap-2 shrink-0">
                        <button
                            type="button"
                            onClick={onClose}
                            className="h-9 px-4 rounded-lg border border-slate-200 bg-white text-[12.5px] font-medium text-slate-600 hover:bg-slate-50 transition-colors"
                        >
                            Cancelar
                        </button>
                        <button
                            type="button"
                            onClick={() => handleSaveClick(true)}
                            disabled={!newItem.name || isSaving}
                            className="h-9 px-3.5 rounded-lg border border-slate-200 bg-white text-[12.5px] font-semibold text-navy hover:bg-slate-100 transition-colors disabled:opacity-40 disabled:cursor-not-allowed inline-flex items-center gap-1.5"
                        >
                            <span className="material-symbols-outlined text-[16px]">content_copy</span>
                            Salvar e outro tamanho
                        </button>
                        <button
                            type="button"
                            onClick={() => handleSaveClick(false)}
                            disabled={!newItem.name || isSaving}
                            className="h-9 px-4 rounded-lg bg-navy text-white text-[12.5px] font-semibold hover:bg-slate-800 transition-colors disabled:opacity-40 disabled:cursor-not-allowed inline-flex items-center gap-1.5"
                        >
                            <span className="material-symbols-outlined text-[16px]">save</span>
                            {isSaving ? 'Salvando...' : `Salvar ${newItem.quantity && newItem.quantity > 1 ? `(${newItem.quantity})` : 'item'}`}
                        </button>
                    </div>
                </div>
            )}

            {step === 'camera' && (
                <div
                    className="bg-black fixed inset-0 z-[60] flex items-center justify-center p-0 md:p-10 text-white"
                    onClick={e => e.stopPropagation()}
                >
                    <div className="relative w-full h-full md:h-auto md:max-w-xl md:aspect-video bg-neutral-900 md:rounded-xl md:border md:border-white/10 overflow-hidden flex flex-col shadow-2xl">
                        <div className="absolute top-0 left-0 right-0 p-4 flex justify-between items-center z-10 bg-gradient-to-b from-black/60 to-transparent">
                            <button
                                onClick={stopCamera}
                                className="size-9 border border-white/20 flex items-center justify-center hover:bg-white hover:text-black transition-colors rounded-lg bg-black/30 backdrop-blur-sm"
                            >
                                <span className="material-symbols-outlined text-[18px]">close</span>
                            </button>
                            <span className="text-white/60 text-[11px] font-medium">Capturar foto do item</span>
                            <div className="size-9" />
                        </div>

                        <div className="flex-1 relative bg-black flex items-center justify-center overflow-hidden">
                            <video ref={videoRef} autoPlay playsInline muted className="w-full h-full object-cover" />
                        </div>

                        <div className="h-20 bg-black flex items-center justify-center">
                            <button
                                onClick={capturePhoto}
                                className="group size-14 rounded-full border-2 border-white/40 flex items-center justify-center hover:border-white transition-colors"
                            >
                                <div className="size-10 rounded-full bg-white group-hover:scale-90 transition-transform" />
                            </button>
                        </div>

                        <canvas ref={canvasRef} className="hidden" />
                    </div>
                </div>
            )}
        </div>
    );
}
