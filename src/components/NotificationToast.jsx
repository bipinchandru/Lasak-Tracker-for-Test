import React, { useEffect } from 'react';
import { CheckCircle2, XCircle, AlertCircle } from 'lucide-react';
import { cn } from '../lib/utils';

const NotificationToast = ({
    isOpen,
    type = 'success', // 'success' | 'error' | 'info'
    message,
    onClose,
    duration = 4000
}) => {
    useEffect(() => {
        if (isOpen && duration > 0) {
            const timer = setTimeout(() => {
                onClose();
            }, duration);
            return () => clearTimeout(timer);
        }
    }, [isOpen, duration, onClose]);

    if (!isOpen) return null;

    const iconMap = {
        success: <CheckCircle2 className="text-emerald-500 shrink-0" size={18} />,
        error: <XCircle className="text-red-500 shrink-0" size={18} />,
        info: <AlertCircle className="text-sky-500 shrink-0" size={18} />
    };

    const containerStyleMap = {
        success: 'bg-emerald-50 border-emerald-100 text-emerald-800',
        error: 'bg-red-50 border-red-100 text-red-800',
        info: 'bg-sky-50 border-sky-100 text-sky-800'
    };

    return (
        <div className="fixed bottom-6 right-6 z-[250] animate-slideUp">
            <div className={cn(
                "flex items-center gap-3 px-5 py-3.5 rounded-2xl border shadow-xl text-sm font-semibold pr-10 relative min-w-[280px] max-w-sm",
                containerStyleMap[type] || containerStyleMap.success
            )}>
                {iconMap[type] || iconMap.success}
                <div className="flex-1 break-words">{message}</div>
                <button 
                    type="button"
                    onClick={onClose}
                    className="absolute top-1/2 -translate-y-1/2 right-3 text-slate-400 hover:text-slate-600 transition-colors"
                >
                    <XCircle size={16} />
                </button>
            </div>
            
            <style dangerouslySetInnerHTML={{__html: `
                @keyframes slideUp {
                    from { transform: translateY(100px); opacity: 0; }
                    to { transform: translateY(0); opacity: 1; }
                }
                .animate-slideUp {
                    animation: slideUp 0.3s cubic-bezier(0.16, 1, 0.3, 1) forwards;
                }
            `}} />
        </div>
    );
};

export default NotificationToast;
