import admin from 'firebase-admin';
import { createRequire } from 'module';
const require = createRequire(import.meta.url);

// Initialize Firebase Admin pointing to the local service account
const serviceAccountPath = '../scripts/adms-server/service-account.json';
if (!admin.apps.length) {
    admin.initializeApp({
        credential: admin.credential.cert(require(serviceAccountPath))
    });
}
const db = admin.firestore();

async function clearSchedules() {
    console.log("--- CLEANING UP TECH SCHEDULES TEST DATA ---");
    try {
        const collectionRef = db.collection('tech_schedules');
        const snapshot = await collectionRef.get();
        
        console.log(`Found ${snapshot.size} schedules in tech_schedules.`);
        
        if (snapshot.size === 0) {
            console.log("No test schedules to delete.");
            return;
        }

        const batch = db.batch();
        snapshot.docs.forEach((doc) => {
            console.log(`Deleting schedule ID: ${doc.id} (Student: ${doc.data().student_name})`);
            batch.delete(doc.ref);
        });

        await batch.commit();
        console.log("Successfully cleared all test schedules!");
    } catch (e) {
        console.error("Failed to clear schedules:", e.message);
    }
}

clearSchedules();
