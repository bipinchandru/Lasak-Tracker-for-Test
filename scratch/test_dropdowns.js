import fetch from 'cross-fetch';

const url = '';

async function test() {
    try {
        console.log("Fetching from:", url);
        const res = await fetch(url);
        console.log("Response status:", res.status);
        const text = await res.text();
        console.log("Response body:", text.substring(0, 1000));
    } catch (e) {
        console.error("Fetch failed:", e);
    }
}

test();
