import admin from 'firebase-admin';
import fetch from 'cross-fetch';
import { createRequire } from 'module';
const require = createRequire(import.meta.url);

// Initialize Firebase Admin (pointing to the local service account used by the server)
const serviceAccountPath = '../scripts/adms-server/service-account.json';
if (!admin.apps.length) {
    admin.initializeApp({
        credential: admin.credential.cert(require(serviceAccountPath))
    });
}
const db = admin.firestore();

async function runTest() {
    console.log("--- STARTING TECH TEAM API VERIFICATION TEST ---");

    // 1. Create a test employee with NO specialization
    console.log("1. Creating test employee with NO specialization...");
    const empRef = await db.collection('employees').add({
        name: "Test Instructor",
        email: "test.instructor.lasak@gmail.com", // Make sure this is a valid email format
        department: "IT",
        role: "employee",
        branch_id: "global"
    });
    const testEmployeeId = empRef.id;
    console.log(`Test employee created with ID: ${testEmployeeId}`);

    try {
        // 2. Hit the /api/tech-team/new-student webhook (assuming server is running on localhost:8081)
        const serverUrl = 'http://localhost:8081';
        console.log(`2. Sending new student request to ${serverUrl}/api/tech-team/new-student...`);
        
        const response = await fetch(`${serverUrl}/api/tech-team/new-student`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                studentName: "Dinesh Test Student",
                course: "Data Analyst"
            })
        });

        if (!response.ok) {
            const errText = await response.text();
            throw new Error(`Server returned error status ${response.status}: ${errText}`);
        }

        const resJson = await response.json();
        console.log("Response JSON:", resJson);
        const scheduleId = resJson.id;
        console.log(`Schedule created with ID: ${scheduleId}`);

        // 3. Verify schedule is created in Firestore with status 'pending_staff'
        console.log("3. Verifying schedule record in Firestore...");
        const scheduleDoc = await db.collection('tech_schedules').doc(scheduleId).get();
        if (!scheduleDoc.exists) {
            throw new Error(`Schedule document ${scheduleId} not found in Firestore!`);
        }
        
        const scheduleData = scheduleDoc.data();
        console.log("Created Schedule Data:", scheduleData);
        if (scheduleData.status !== 'pending_staff') {
            throw new Error(`Expected status to be 'pending_staff', got '${scheduleData.status}'`);
        }
        console.log("Schedule verified successfully!");

        // 4. Simulate acceptance click
        console.log("4. Simulating email link accept click (GET /api/tech-team/accept-class)...");
        const acceptResponse = await fetch(`${serverUrl}/api/tech-team/accept-class?scheduleId=${scheduleId}&staffId=${testEmployeeId}`);
        if (!acceptResponse.ok) {
            throw new Error(`Accept request failed with status: ${acceptResponse.status}`);
        }

        const acceptHtml = await acceptResponse.text();
        console.log("Accept Response HTML Snippet:", acceptHtml.slice(0, 300));

        // 5. Verify status has updated to 'assigned' and staff_id is linked
        console.log("5. Checking schedule update in Firestore...");
        const updatedDoc = await db.collection('tech_schedules').doc(scheduleId).get();
        const updatedData = updatedDoc.data();
        console.log("Updated Schedule Data:", updatedData);
        
        if (updatedData.status !== 'assigned') {
            throw new Error(`Expected status to be 'assigned', got '${updatedData.status}'`);
        }
        if (updatedData.staff_id !== testEmployeeId) {
            throw new Error(`Expected staff_id to be '${testEmployeeId}', got '${updatedData.staff_id}'`);
        }
        if (updatedData.staff_name !== "Test Instructor") {
            throw new Error(`Expected staff_name to be 'Test Instructor', got '${updatedData.staff_name}'`);
        }

        console.log("Class assignment click verified successfully!");

    } catch (e) {
        console.error("Test failed:", e.message);
    } finally {
        // Cleanup
        console.log("Cleaning up test records...");
        await db.collection('employees').doc(testEmployeeId).delete();
        console.log("Test employee deleted.");
    }
}

runTest();
