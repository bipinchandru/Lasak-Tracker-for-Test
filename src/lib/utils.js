import { clsx } from 'clsx';
import { twMerge } from 'tailwind-merge';

export function cn(...inputs) {
    return twMerge(clsx(inputs));
}

export function getApiBaseUrl() {
    // In production, Nginx proxies /api requests to the backend, so we use a relative URL
    if (
        window.location.hostname === 'attendance.lasak.in' ||
        window.location.hostname === 'lasak--staff-attendance.firebaseapp.com' ||
        window.location.hostname === 'lasak--staff-attendance.web.app'
    ) {
        return '';
    }
    
    // In local development, the frontend runs on port 5173 and backend on port 8081.
    // Dynamically target port 8081 on the current browser host (localhost or network IP)
    return `http://${window.location.hostname}:8081`;
}
