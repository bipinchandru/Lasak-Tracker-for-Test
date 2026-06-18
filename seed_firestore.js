import admin from 'firebase-admin';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Helper function to resolve paths regardless of execution dir
const resolvePath = (relPath) => {
    return fs.existsSync(relPath) ? relPath : path.resolve(__dirname, relPath);
};

const serviceAccountPath = resolvePath('./scripts/adms-server/service-account.json');

if (!fs.existsSync(serviceAccountPath)) {
    console.error(`Error: service-account.json not found at: ${serviceAccountPath}`);
    process.exit(1);
}

const serviceAccount = JSON.parse(fs.readFileSync(serviceAccountPath, 'utf8'));

if (serviceAccount.project_id === 'your-project-id' || serviceAccount.private_key.includes('YOUR-PRIVATE-KEY')) {
    console.error('Error: Please update scripts/adms-server/service-account.json with your actual Firebase credentials before running this script.');
    process.exit(1);
}

// Initialize Firebase Admin
admin.initializeApp({
    credential: admin.credential.cert(serviceAccount)
});

const db = admin.firestore();

// Helper to delete collections to clean up old test data
async function deleteCollection(collectionPath) {
    const collectionRef = db.collection(collectionPath);
    const query = collectionRef.limit(100);
    
    return new Promise((resolve, reject) => {
        deleteQueryBatch(query, resolve, reject);
    });
}

async function deleteQueryBatch(query, resolve, reject) {
    const snapshot = await query.get();
    
    if (snapshot.size === 0) {
        resolve();
        return;
    }
    
    const batch = db.batch();
    snapshot.docs.forEach((doc) => {
        batch.delete(doc.ref);
    });
    
    await batch.commit();
    
    process.nextTick(() => {
        deleteQueryBatch(query, resolve, reject);
    });
}

// Helper to get or create authentication users
async function getOrCreateAuthUser(email, password, displayName) {
    try {
        const userRecord = await admin.auth().getUserByEmail(email);
        console.log(`Auth user already exists: ${email} (UID: ${userRecord.uid})`);
        return userRecord.uid;
    } catch (e) {
        if (e.code === 'auth/user-not-found') {
            const userRecord = await admin.auth().createUser({
                email: email,
                password: password,
                displayName: displayName,
                emailVerified: true
            });
            console.log(`Created new Auth login: ${email} with password: ${password} (UID: ${userRecord.uid})`);
            return userRecord.uid;
        } else {
            throw e;
        }
    }
}

const mockBranches = [
    {
        id: "gandhipuram-branch-id",
        name: "Gandhipuram Branch",
        location: "No.655 F Shri Paaththaa avenue 1st floor, Gandhipuram, Coimbatore",
        created_at: new Date().toISOString()
    },
    {
        id: "peelamedu-branch-id",
        name: "Peelamedu Branch",
        location: "11A, STV Nagar, Peelamedu, Nava India, Coimbatore",
        created_at: new Date().toISOString()
    }
];

const mockDevices = [
    {
        id: "A250900779",
        sn: "A250900779",
        name: "Gandhipuram Terminal",
        branch_id: "gandhipuram-branch-id",
        status: "online",
        last_seen: new Date().toISOString(),
        created_at: new Date().toISOString()
    },
    {
        id: "NFZ8253801012",
        sn: "NFZ8253801012",
        name: "Peelamedu Terminal",
        branch_id: "peelamedu-branch-id",
        status: "online",
        last_seen: new Date().toISOString(),
        created_at: new Date().toISOString()
    }
];

const mockEmployees = [
    {
        id: "HDCY1o2cGZRNOyKydimOZDRTkM72", // Bipin Chandru B (actual authenticated UID)
        name: "Bipin Chandru B",
        email: "bbipinchandru@gmail.com",
        role: "admin",
        department: "IT",
        device_user_id: 3,
        branch_id: "gandhipuram-branch-id",
        status: "active",
        salary: 18000,
        salary_type: "Monthly",
        allowed_leaves: 12,
        created_at: new Date().toISOString()
    },
    {
        id: "aravindh-uid-placeholder",
        name: "Aravindh S",
        email: "aravindh.test@gmail.com",
        role: "employee",
        department: "Mechanical",
        device_user_id: 1,
        branch_id: "gandhipuram-branch-id",
        status: "active",
        salary: 15000,
        salary_type: "Monthly",
        allowed_leaves: 12,
        created_at: new Date().toISOString()
    },
    {
        id: "kishor-uid-placeholder",
        name: "Kishor Bala G",
        email: "kishor.test@gmail.com",
        role: "admin", // Kishor Bala G is co-owner/admin
        department: "IT",
        device_user_id: 8,
        branch_id: "peelamedu-branch-id",
        status: "active",
        salary: 18000,
        salary_type: "Monthly",
        allowed_leaves: 12,
        created_at: new Date().toISOString()
    },
    {
        id: "pragadeesh-uid-placeholder",
        name: "Pragadeesh S",
        email: "pragadeesh.test@gmail.com",
        role: "employee", // Changed from branch_admin to employee to restrict owner level access
        department: "IT",
        device_user_id: 4,
        branch_id: "peelamedu-branch-id",
        status: "active",
        salary: 20000,
        salary_type: "Monthly",
        allowed_leaves: 12,
        created_at: new Date().toISOString()
    },
    {
        id: "rithanya-uid-placeholder",
        name: "Rithanya T",
        email: "rithanya.test@gmail.com",
        role: "employee",
        department: "Sales",
        device_user_id: 5,
        branch_id: "gandhipuram-branch-id",
        status: "active",
        salary: 16000,
        salary_type: "Monthly",
        allowed_leaves: 12,
        created_at: new Date().toISOString()
    },
    {
        id: "harshitha-uid-placeholder",
        name: "Harshitha N",
        email: "harshitha.test@gmail.com",
        role: "employee",
        department: "IT",
        device_user_id: 6,
        branch_id: "peelamedu-branch-id",
        status: "active",
        salary: 17000,
        salary_type: "Monthly",
        allowed_leaves: 12,
        created_at: new Date().toISOString()
    },
    {
        id: "jacquillin-uid-placeholder",
        name: "Jacquillin S",
        email: "jacquillin.test@gmail.com",
        role: "employee",
        department: "IT",
        device_user_id: 7,
        branch_id: "peelamedu-branch-id",
        status: "active",
        salary: 17000,
        salary_type: "Monthly",
        allowed_leaves: 12,
        created_at: new Date().toISOString()
    },
    {
        id: "sam-uid-placeholder",
        name: "Sam Abishek S",
        email: "sam.test@gmail.com",
        role: "employee",
        department: "Sales",
        device_user_id: 2,
        branch_id: "gandhipuram-branch-id",
        status: "active",
        salary: 16000,
        salary_type: "Monthly",
        allowed_leaves: 12,
        created_at: new Date().toISOString()
    }
];

const mockHolidays = [
    {
        id: "new-years-day",
        name: "New Year's Day",
        date: "2026-01-01",
        isRecurring: true,
        created_at: new Date().toISOString()
    },
    {
        id: "republic-day",
        name: "Republic Day",
        date: "2026-01-26",
        isRecurring: true,
        created_at: new Date().toISOString()
    },
    {
        id: "independence-day",
        name: "Independence Day",
        date: "2026-08-15",
        isRecurring: true,
        created_at: new Date().toISOString()
    }
];

// Helper to generate dates for logs (yesterday and today)
const todayStr = new Date().toISOString().split('T')[0];
const yesterday = new Date();
yesterday.setDate(yesterday.getDate() - 1);
const yesterdayStr = yesterday.toISOString().split('T')[0];

const mockLogs = [
    // Yesterday logs
    {
        device_user_id: 1,
        timestamp: `${yesterdayStr}T10:05:00.000Z`,
        punch_type: "check_in",
        verify_mode: 1,
        device_sn: "A250900779",
        branch_id: "gandhipuram-branch-id",
        created_at: new Date().toISOString()
    },
    {
        device_user_id: 1,
        timestamp: `${yesterdayStr}T18:02:00.000Z`,
        punch_type: "check_out",
        verify_mode: 1,
        device_sn: "A250900779",
        branch_id: "gandhipuram-branch-id",
        created_at: new Date().toISOString()
    },
    {
        device_user_id: 8,
        timestamp: `${yesterdayStr}T09:58:00.000Z`,
        punch_type: "check_in",
        verify_mode: 1,
        device_sn: "NFZ8253801012",
        branch_id: "peelamedu-branch-id",
        created_at: new Date().toISOString()
    },
    {
        device_user_id: 8,
        timestamp: `${yesterdayStr}T17:15:00.000Z`,
        punch_type: "check_out",
        verify_mode: 1,
        device_sn: "NFZ8253801012",
        branch_id: "peelamedu-branch-id",
        created_at: new Date().toISOString()
    },
    // Today logs
    {
        device_user_id: 1,
        timestamp: `${todayStr}T09:59:00.000Z`,
        punch_type: "check_in",
        verify_mode: 1,
        device_sn: "A250900779",
        branch_id: "gandhipuram-branch-id",
        created_at: new Date().toISOString()
    },
    {
        device_user_id: 8,
        timestamp: `${todayStr}T10:02:00.000Z`,
        punch_type: "check_in",
        verify_mode: 1,
        device_sn: "NFZ8253801012",
        branch_id: "peelamedu-branch-id",
        created_at: new Date().toISOString()
    }
];

let mockLeaves = [
    {
        employee_id: "aravindh-uid-placeholder",
        employee_name: "Aravindh S",
        leave_type: "Casual Leave",
        from_date: `${todayStr}`,
        to_date: `${todayStr}`,
        reason: "Personal work",
        status: "pending",
        created_at: new Date().toISOString()
    }
];

async function seed() {
    console.log("Starting Firestore Dummy Database Seeding...");

    // Clean up collections first to avoid duplicates
    console.log("Cleaning up existing collections...");
    const collectionsToClean = [
        'branches',
        'devices',
        'employees',
        'holidays',
        'attendance_logs',
        'leave_requests',
        'permission_requests',
        'sales_daily_reports',
        'it_daily_reports',
        'mechanical_daily_reports',
        'civil_daily_reports',
        'staff_documents'
    ];
    for (const coll of collectionsToClean) {
        await deleteCollection(coll);
    }
    console.log("Cleanup complete.");

    // 1. Seed Branches
    console.log("Seeding branches...");
    for (const branch of mockBranches) {
        await db.collection('branches').doc(branch.id).set(branch);
    }

    // 2. Seed Devices
    console.log("Seeding devices...");
    for (const device of mockDevices) {
        await db.collection('devices').doc(device.id).set(device);
    }

    // 3. Seed Employees & Create Firebase Auth login credentials
    console.log("Creating login accounts in Firebase Auth and seeding employees...");
    const defaultPassword = 'Lasak@2026';
    for (const emp of mockEmployees) {
        let uid = emp.id;
        
        // If placeholder, create a login account and get the real Firebase Auth generated UID
        if (emp.id.includes('-placeholder')) {
            uid = await getOrCreateAuthUser(emp.email, defaultPassword, emp.name);
        } else {
            // Ensure the main admin account is registered in Auth as well
            await getOrCreateAuthUser(emp.email, defaultPassword, emp.name);
        }

        // Keep track of resolved UIDs for leaves mapping
        if (emp.id === "aravindh-uid-placeholder") {
            mockLeaves[0].employee_id = uid;
        }

        // Set profile document in Firestore
        await db.collection('employees').doc(uid).set({
            ...emp,
            id: uid
        });
    }

    // 4. Seed Holidays
    console.log("Seeding holidays...");
    for (const holiday of mockHolidays) {
        await db.collection('holidays').doc(holiday.id).set(holiday);
    }

    // 5. Seed Attendance Logs
    console.log("Seeding attendance logs...");
    for (const log of mockLogs) {
        // Use timestamp as unique doc ID key
        const docId = `${log.device_user_id}_${log.timestamp.replace(/[:.]/g, '-')}`;
        await db.collection('attendance_logs').doc(docId).set(log);
    }

    // 6. Seed Leaves
    console.log("Seeding leaves...");
    for (const leave of mockLeaves) {
        await db.collection('leave_requests').add(leave);
    }

    console.log("\nFirestore Dummy Database Seeded Successfully!");
    console.log("Check your Firebase console to see the seeded collections and users.");
    process.exit(0);
}

seed().catch(err => {
    console.error("Error seeding Firestore:", err);
    process.exit(1);
});
