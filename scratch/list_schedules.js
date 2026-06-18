import admin from 'firebase-admin';
import { createRequire } from 'module';
const require = createRequire(import.meta.url);

const serviceAccountPath = '../scripts/adms-server/service-account.json';
if (!admin.apps.length) {
    admin.initializeApp({
        credential: admin.credential.cert(require(serviceAccountPath))
    });
}
const db = admin.firestore();

async function listSchedules() {
    console.log("Fetching tech schedules...");
    const snap = await db.collection('tech_schedules').get();
    console.log(`Total schedules: ${snap.size}`);
    snap.forEach(doc => {
        const data = doc.id + " | " + JSON.stringify(doc.data(), null, 2);
        console.log(data);
        console.log("-----------------------------------------");
    });
}

listSchedules().then(() => process.exit(0));
