import fetch from 'cross-fetch';

const sheetUrl = '';

async function run() {
    try {
        const res = await fetch(sheetUrl);
        const json = await res.json();
        console.log("Status:", json.status);
        console.log("Keys on first item:", json.data && json.data.length > 0 ? Object.keys(json.data[0]) : "No data");
        console.log("Sample row:", json.data && json.data.length > 0 ? json.data[0] : "No data");
        console.log("Unique courses in sheet:", [...new Set(json.data.map(r => r.course || r.appliedRole || r.applied_role || r.AppliedRole || r.Course || r.subject || r.Subject || Object.keys(r).find(k => k.toLowerCase().includes('course'))))]);
    } catch (e) {
        console.error("Error fetching sheet:", e);
    }
}

run();
