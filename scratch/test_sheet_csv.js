import fetch from 'cross-fetch';

const sheetId = '1_EogsB578cs59LQ_G6n0ftlwZ_yjHjfKVpKFP2h5v5A';
const csvUrl = `https://docs.google.com/spreadsheets/d/${sheetId}/export?format=csv&gid=0`;

async function testFetchCsv() {
    console.log(`Fetching spreadsheet CSV from: ${csvUrl}`);
    try {
        const response = await fetch(csvUrl);
        if (!response.ok) {
            throw new Error(`Failed to fetch CSV: ${response.statusText}`);
        }
        const csvText = await response.text();
        console.log("CSV Downloaded successfully! Length:", csvText.length);
        
        // Simple CSV parser
        const lines = csvText.split('\n');
        console.log(`Total rows in sheet: ${lines.length}`);
        
        if (lines.length > 1) {
            const headers = lines[0].split(',');
            console.log("Headers:", headers);
            
            // Print the last few entries
            console.log("\nLast few entries:");
            for (let i = Math.max(1, lines.length - 5); i < lines.length; i++) {
                if (lines[i].trim()) {
                    console.log(`Row ${i}: ${lines[i]}`);
                }
            }
        }
    } catch (e) {
        console.error("Error fetching CSV:", e.message);
    }
}

testFetchCsv().then(() => process.exit(0));
