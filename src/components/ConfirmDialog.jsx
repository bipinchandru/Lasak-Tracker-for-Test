import React from 'react';
import { Trash2, AlertTriangle, Info, HelpCircle } from 'lucide-react';
import { cn } from '../lib/utils';

const ConfirmDialog = ({
    isOpen,
    title,
    message,
    confirmText = 'Confirm',
    cancelText = 'Cancel',
    onConfirm,
    onCancel,
    type = 'danger' // 'danger' | 'warning' | 'info'
}) => {
    if (!isOpen) return null;

    const iconMap = {
        danger: <Trash2 size={24} className="text-red-500" />,
        warning: <AlertTriangle size={24} className="text-amber-500" />,
        info: <Info size={24} className="text-sky-500" />,
        question: <HelpCircle size={24} className="text-indigo-500" />
    };

    const bgIconMap = {
        danger: 'bg-red-50 border-red-100',
        warning: 'bg-amber-50 border-amber-100',
        info: 'bg-sky-50 border-sky-100',
        question: 'bg-indigo-50 border-indigo-100'
    };

    const confirmBtnMap = {
        danger: 'hover:bg-red-50 text-red-600 font-bold',
        warning: 'hover:bg-amber-50 text-amber-600 font-bold',
        info: 'hover:bg-sky-50 text-sky-600 font-bold',
        question: 'hover:bg-indigo-50 text-indigo-600 font-bold'
    };

    return (
        <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-[200] p-4 backdrop-blur-sm animate-fadeIn">
            <div className="bg-white rounded-2xl shadow-xl w-full max-w-sm overflow-hidden border border-slate-100 animate-scaleIn">
                <div className="p-6 text-center space-y-4">
                    <div className={cn(
                        "w-12 h-12 rounded-full border flex items-center justify-center mx-auto",
                        bgIconMap[type] || bgIconMap.danger
                    )}>
                        {iconMap[type] || iconMap.danger}
                    </div>
                    <div className="space-y-1">
                        <h3 className="font-extrabold text-slate-900 text-lg">{title}</h3>
                        <p className="text-slate-500 text-xs font-semibold leading-relaxed">{message}</p>
                    </div>
                </div>
                <div className="flex border-t border-slate-100 text-sm font-semibold">
                    <button 
                        type="button"
                        onClick={onCancel}
                        className="flex-1 py-4 hover:bg-slate-50 text-slate-500 border-r border-slate-100 transition-colors"
                    >
                        {cancelText}
                    </button>
                    <button 
                        type="button"
                        onClick={onConfirm}
                        className={cn("flex-1 py-4 transition-colors", confirmBtnMap[type] || confirmBtnMap.danger)}
                    >
                        {confirmText}
                    </button>
                </div>
            </div>
            
            <style dangerouslySetInnerHTML={{__html: `
                @keyframes fadeIn {
                    from { opacity: 0; }
                    to { opacity: 1; }
                }
                @keyframes scaleIn {
                    from { transform: scale(0.95); opacity: 0; }
                    to { transform: scale(1); opacity: 1; }
                }
                .animate-fadeIn {
                    animation: fadeIn 0.2s ease-out forwards;
                }
                .animate-scaleIn {
                    animation: scaleIn 0.2s cubic-bezier(0.16, 1, 0.3, 1) forwards;
                }
            `}} />
        </div>
    );
};

export default ConfirmDialog;
