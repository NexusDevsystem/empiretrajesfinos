import React, { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import api from '../services/api';
import { useToast } from './ToastContext';
import { useApp } from './AppContext';

export interface PackageItemConfig {
    category: string;
    quantity: number;
    unitPrice?: number;
    itemName?: string;
    itemId?: string;
}

export interface Package {
    _id: string;
    name: string;
    description?: string;
    price: number;
    items_config: PackageItemConfig[];
    active: boolean;
}

interface PackageContextData {
    packages: Package[];
    loading: boolean;
    refreshPackages: () => Promise<void>;
    addPackage: (pkg: Omit<Package, '_id' | 'active'>) => Promise<void>;
    updatePackage: (id: string, pkg: Partial<Package>) => Promise<void>;
    deletePackage: (id: string) => Promise<void>;
}

const PackageContext = createContext<PackageContextData>({} as PackageContextData);

export function PackageProvider({ children }: { children: ReactNode }) {
    const [packages, setPackages] = useState<Package[]>([]);
    const [loading, setLoading] = useState(false);
    const { showToast } = useToast();
    const { user, profile } = useApp();

    const fetchPackages = async () => {
        if (!user || (profile?.role || user.role) === 'pending') {
            setPackages([]);
            setLoading(false);
            return;
        }
        try {
            setLoading(true);
            const response = await api.get('/packages');
            setPackages(response.data);
        } catch (error) {
            console.error('Error fetching packages:', error);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchPackages();
    }, [user?.id, profile?.role]);

    const addPackage = async (pkg: Omit<Package, '_id' | 'active'>) => {
        try {
            const response = await api.post('/packages', pkg);
            setPackages(prev => [...prev, response.data]);
            showToast('success', 'Pacote criado com sucesso!');
        } catch (error) {
            console.error('Error adding package:', error);
            showToast('error', 'Erro ao criar pacote.');
            throw error;
        }
    };

    const updatePackage = async (id: string, pkg: Partial<Package>) => {
        try {
            const response = await api.put(`/packages/${id}`, pkg);
            setPackages(prev => prev.map(p => (p._id === id ? response.data : p)));
            showToast('success', 'Pacote atualizado!');
        } catch (error) {
            console.error('Error updating package:', error);
            showToast('error', 'Erro ao atualizar pacote.');
            throw error;
        }
    };

    const deletePackage = async (id: string) => {
        try {
            await api.delete(`/packages/${id}`);
            setPackages(prev => prev.filter(p => p._id !== id));
            showToast('success', 'Pacote removido!');
        } catch (error) {
            console.error('Error deleting package:', error);
            showToast('error', 'Erro ao remover pacote.');
            throw error;
        }
    };

    return (
        <PackageContext.Provider
            value={{
                packages,
                loading,
                refreshPackages: fetchPackages,
                addPackage,
                updatePackage,
                deletePackage
            }}
        >
            {children}
        </PackageContext.Provider>
    );
}

export const usePackages = () => useContext(PackageContext);
