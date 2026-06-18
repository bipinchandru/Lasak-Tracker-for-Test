import { execSync } from 'child_process';
import fs from 'fs';

try {
    console.log('--- Git Push Process Starting ---');
    
    // Check if .git exists, if not initialize
    if (!fs.existsSync('.git')) {
        console.log('1. Initializing new Git repository...');
        execSync('git init', { stdio: 'inherit' });
        execSync('git remote add origin https://github.com/Lasak-Tech/LasakAttendance.git', { stdio: 'inherit' });
        console.log('Repo initialized and remote added.');
    } else {
        console.log('1. Updating remote URL...');
        try {
            execSync('git remote set-url origin https://github.com/Lasak-Tech/LasakAttendance.git', { stdio: 'inherit' });
        } catch (e) {
            execSync('git remote add origin https://github.com/Lasak-Tech/LasakAttendance.git', { stdio: 'inherit' });
        }
    }

    // Set Identity
    console.log('2. Setting author identity...');
    execSync('git config user.email "website.lasak@gmail.com"', { stdio: 'inherit' });
    execSync('git config user.name "Lasak Admin"', { stdio: 'inherit' });

    console.log('3. Adding changes...');
    execSync('git add .', { stdio: 'inherit' });
    
    console.log('4. Committing changes...');
    const commitMsg = 'Feature: Unified Productivity Tracker, Multi-Course Submissions, and Monthly Admin Export';
    try {
        execSync(`git commit -m "${commitMsg}"`, { stdio: 'inherit' });
    } catch (e) {
        console.log('Nothing new to commit or commit failed.');
    }
    
    console.log('5. Pushing to GitHub...');
    console.log('Note: If it asks for credentials, use:');
    console.log('Username: website.lasak@gmail.com');
    console.log('Password: (The one you provided)');
    
    // Ensure we are on main and push
    execSync('git branch -M main', { stdio: 'inherit' });
    execSync('git push -u origin main --force', { stdio: 'inherit' });
    
    console.log('--- Successfully pushed to GitHub! ---');
} catch (error) {
    console.error('--- Git operation failed ---');
    console.error(error.message);
}
