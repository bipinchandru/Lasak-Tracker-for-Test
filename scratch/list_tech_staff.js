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

async function listTechStaff() {
    console.log("Fetching IT/Tech staff...");
    const snap = await db.collection('employees').get();
    let count = 0;
    snap.forEach(doc => {
        const emp = doc.data();
        const dept = (emp.department || '').toLowerCase().trim();
        const isTechStaff = ['it', 'technology', 'tech'].some(d => dept.includes(d));
        if (isTechStaff) {
            count++;
            console.log(`${count}. Name: ${emp.name} | Email: ${emp.email || 'No email'} | Department: ${emp.department}`);
        }
    });
    console.log(`Total matched tech staff: ${count}`);
}

listTechStaff().then(() => process.exit(0));
