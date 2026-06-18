import { initializeApp } from 'firebase/app';
import { getFirestore, collection, getDocs, limit, query } from 'firebase/firestore';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Load env from workspace root
dotenv.config({ path: path.resolve(__dirname, '../.env') });

const firebaseConfig = {
    apiKey: process.env.VITE_FIREBASE_API_KEY,
    authDomain: process.env.VITE_FIREBASE_AUTH_DOMAIN,
    projectId: process.env.VITE_FIREBASE_PROJECT_ID,
    storageBucket: process.env.VITE_FIREBASE_STORAGE_BUCKET,
    messagingSenderId: process.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
    appId: process.env.VITE_FIREBASE_APP_ID,
};

const app = initializeApp(firebaseConfig);
const db = getFirestore(app);

async function checkCandidates() {
    try {
        const coll = collection(db, 'candidates');
        const q = query(coll, limit(5));
        const snapshot = await getDocs(q);
        console.log('Total candidates found in query:', snapshot.size);
        snapshot.forEach(doc => {
            console.log('Doc ID:', doc.id, 'Data:', JSON.stringify(doc.data(), null, 2));
        });
    } catch (error) {
        console.error('Error checking Firebase candidates:', error);
    }
}

checkCandidates();
