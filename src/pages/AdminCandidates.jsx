import React, { useEffect, useState, useMemo } from 'react';
import { collection, query, getDocs, doc, updateDoc, deleteDoc, addDoc } from 'firebase/firestore';
import { ref, uploadBytes, getDownloadURL, deleteObject } from 'firebase/storage';
import { db, storage } from '../lib/firebase';
import { useAuth } from '../lib/auth';
import { 
    Search, Users, CheckCircle2, XCircle, Clock, FileText, 
    Upload, Trash2, Eye, Award, ExternalLink, Calendar, Filter,
    ChevronRight, CornerDownRight, X, AlertCircle, ArrowLeft, ArrowUpRight,
    Briefcase, Target
} from 'lucide-react';
import { cn, getApiBaseUrl } from '../lib/utils';

const AdminCandidates = () => {
    const { role } = useAuth();
    const isSuperAdmin = role === 'superadmin';
    const isAdmin = role === 'admin';
    const isAuthorized = isSuperAdmin || isAdmin;

    // States
    const [candidates, setCandidates] = useState([]);
    const [selectedCandidate, setSelectedCandidate] = useState(null);
    const [candidateDocs, setCandidateDocs] = useState([]);
    const [loading, setLoading] = useState(true);
    const [searchQuery, setSearchQuery] = useState('');
    const [statusFilter, setStatusFilter] = useState('all');
    const [expFilter, setExpFilter] = useState('all');
    const [isBreakdownModalOpen, setIsBreakdownModalOpen] = useState(false);

    // Calculate dynamic admissions breakdown by course across all candidates
    const courseBreakdown = useMemo(() => {
        const counts = {};
        candidates.forEach(c => {
            if (c.students) {
                c.students.forEach(s => {
                    const courseName = s.course || 'General';
                    counts[courseName] = (counts[courseName] || 0) + 1;
                });
            }
        });
        return Object.entries(counts)
            .map(([course, count]) => ({ course, count }))
            .sort((a, b) => b.count - a.count);
    }, [candidates]);

    // Remarks & Status update
    const [adminRemarks, setAdminRemarks] = useState('');
    const [candidateStatus, setCandidateStatus] = useState('pending');
    const [updatingStatus, setUpdatingStatus] = useState(false);
    const [noOfUnits, setNoOfUnits] = useState(0);
    const [target, setTarget] = useState(0);
    const [achieved, setAchieved] = useState(0);

    // Upload Document States (Admin-only)
    const [isUploadOpen, setIsUploadOpen] = useState(false);
    const [uploadDocType, setUploadDocType] = useState('degree_certificate');
    const [uploadFile, setUploadFile] = useState(null);
    const [uploading, setUploading] = useState(false);

    useEffect(() => {
        if (isAuthorized) {
            fetchCandidates();
        }
    }, [role]);

    // Fetch All Candidates (via API Bypass)
    const fetchCandidates = async () => {
        setLoading(true);
        try {
            const apiUrl = getApiBaseUrl();
            const response = await fetch(`${apiUrl}/api/candidates`);
            if (!response.ok) throw new Error('Failed to fetch from API');
            const result = await response.json();
            
            if (result && result.error) {
                throw new Error(result.message || 'Error fetching candidates from server');
            }
            
            const list = Array.isArray(result) ? result : [];
            // Sort by applied_at desc
            list.sort((a, b) => new Date(b.applied_at || 0) - new Date(a.applied_at || 0));
            setCandidates(list);
        } catch (error) {
            console.error('Error fetching candidates:', error);
            alert('Failed to load candidate profiles: ' + error.message);
        } finally {
            setLoading(false);
        }
    };

    // Fetch documents for the active candidate (via API Bypass)
    const fetchCandidateDocs = async (candidateId) => {
        try {
            const apiUrl = getApiBaseUrl();
            const response = await fetch(`${apiUrl}/api/candidates/${candidateId}/documents`);
            if (!response.ok) throw new Error('Failed to fetch candidate documents');
            const filtered = await response.json();
            setCandidateDocs(filtered);
        } catch (error) {
            console.error('Error fetching candidate documents:', error);
        }
    };

    // Filtered list (simple search)
    const filteredCandidates = useMemo(() => {
        return candidates.filter(c => {
            const matchesSearch = 
                (c.name || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
                (c.email || '').toLowerCase().includes(searchQuery.toLowerCase());
            return matchesSearch;
        });
    }, [candidates, searchQuery]);

    // Counters
    const metrics = useMemo(() => {
        const totalAdmissions = candidates.reduce((sum, c) => sum + (c.no_of_units || 0), 0);
        const totalTarget = candidates.reduce((sum, c) => sum + (c.target || 0), 0);
        const totalAchieved = candidates.reduce((sum, c) => sum + (c.achieved || 0), 0);
        const totalPending = totalTarget - totalAchieved;
        const activeStaff = candidates.length;
        
        return {
            totalAdmissions,
            totalTarget,
            totalAchieved,
            totalPending,
            activeStaff
        };
    }, [candidates]);

    // Handle candidate selection
    const handleSelectCandidate = (candidate) => {
        setSelectedCandidate(candidate);
        setCandidateStatus(candidate.status || 'pending');
        setAdminRemarks(candidate.admin_remarks || '');
        setNoOfUnits(candidate.no_of_units || 0);
        setTarget(candidate.target || 0);
        setAchieved(candidate.achieved || 0);
        setCandidateDocs([]);
        fetchCandidateDocs(candidate.id);
    };

    // Update Status & Remarks (via API Bypass)
    const handleUpdateReview = async (e) => {
        e.preventDefault();
        if (!selectedCandidate) return;

        setUpdatingStatus(true);
        try {
            const apiUrl = getApiBaseUrl();
            const response = await fetch(`${apiUrl}/api/candidates/${selectedCandidate.id}/review`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    status: candidateStatus,
                    admin_remarks: adminRemarks.trim(),
                    no_of_units: Number(noOfUnits),
                    target: Number(target),
                    achieved: Number(achieved)
                })
            });
            if (!response.ok) throw new Error('Failed to update review status on server');

            // Update local state
            setCandidates(prev => prev.map(c => 
                c.id === selectedCandidate.id 
                    ? { 
                        ...c, 
                        status: candidateStatus, 
                        admin_remarks: adminRemarks.trim(),
                        no_of_units: Number(noOfUnits),
                        target: Number(target),
                        achieved: Number(achieved)
                    } 
                    : c
            ));
            setSelectedCandidate(prev => ({
                ...prev,
                status: candidateStatus,
                admin_remarks: adminRemarks.trim(),
                no_of_units: Number(noOfUnits),
                target: Number(target),
                achieved: Number(achieved)
            }));

            alert('Application review updated successfully!');
        } catch (error) {
            console.error('Error updating review:', error);
            alert('Failed to update status: ' + error.message);
        } finally {
            setUpdatingStatus(false);
        }
    };

    // Upload document (Admin Only - via API Bypass)
    const handleAdminUpload = async (e) => {
        e.preventDefault();
        if (!isAdmin) return;
        if (!uploadFile || !selectedCandidate) return;

        setUploading(true);
        try {
            let downloadUrl = '';
            let isStorageSaved = false;

            // Try storage
            try {
                const storagePath = `candidates/${selectedCandidate.id}/${uploadDocType}_${Date.now()}_${uploadFile.name}`;
                const fileRef = ref(storage, storagePath);
                await uploadBytes(fileRef, uploadFile);
                downloadUrl = await getDownloadURL(fileRef);
                isStorageSaved = true;
            } catch (error) {
                console.warn('[Storage upload failed] Falling back to Firestore base64:', error.message);
                if (uploadFile.size > 800 * 1024) {
                    throw new Error('File is too large for Firestore base64 backup. Compress to <800KB or setup Firebase Storage.');
                }
                downloadUrl = await new Promise((resolve, reject) => {
                    const reader = new FileReader();
                    reader.readAsDataURL(uploadFile);
                    reader.onload = () => resolve(reader.result);
                    reader.onerror = err => reject(err);
                });
            }

            const apiUrl = getApiBaseUrl();
            const response = await fetch(`${apiUrl}/api/candidates/${selectedCandidate.id}/documents`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    document_type: uploadDocType,
                    file_name: uploadFile.name,
                    file_url: downloadUrl,
                    is_fallback_base64: !isStorageSaved
                })
            });
            if (!response.ok) throw new Error('Failed to record document on server');

            alert('Document uploaded successfully!');
            
            // Reset & Refresh docs
            setUploadFile(null);
            setIsUploadOpen(false);
            fetchCandidateDocs(selectedCandidate.id);
        } catch (error) {
            console.error('Admin upload error:', error);
            alert('Failed to upload document: ' + error.message);
        } finally {
            setUploading(false);
        }
    };

    // Delete document (Admin Only - via API Bypass)
    const handleAdminDeleteDoc = async (docItem) => {
        if (!isAdmin) return;
        if (!window.confirm(`Are you sure you want to permanently delete candidate's ${docItem.document_type}?`)) return;

        try {
            // Delete from Storage if present
            if (docItem.file_url && !docItem.is_fallback_base64 && docItem.file_url.includes('firebasestorage')) {
                try {
                    const decoded = decodeURIComponent(docItem.file_url);
                    const path = decoded.split('/o/')[1]?.split('?')[0];
                    if (path) {
                        await deleteObject(ref(storage, path));
                    }
                } catch (e) {
                    console.warn('Storage file deletion failed or skipped:', e.message);
                }
            }

            // Delete record via API Bypass
            const apiUrl = getApiBaseUrl();
            const response = await fetch(`${apiUrl}/api/candidates/documents/${docItem.id}`, {
                method: 'DELETE'
            });
            if (!response.ok) throw new Error('Failed to delete document from server');

            setCandidateDocs(prev => prev.filter(d => d.id !== docItem.id));
            alert('Document deleted successfully!');
        } catch (error) {
            console.error('Error deleting document:', error);
            alert('Failed to delete: ' + error.message);
        }
    };

    // Render badge helper
    const renderStatusBadge = (status) => {
        switch (status) {
            case 'shortlisted':
                return (
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold bg-emerald-50 text-emerald-700 border border-emerald-100">
                        <CheckCircle2 size={12} />
                        Shortlisted
                    </span>
                );
            case 'rejected':
                return (
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold bg-red-50 text-red-700 border border-red-100">
                        <XCircle size={12} />
                        Rejected
                    </span>
                );
            case 'reviewing':
                return (
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold bg-sky-50 text-sky-700 border border-sky-100">
                        <Clock size={12} />
                        Reviewing
                    </span>
                );
            default:
                return (
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold bg-amber-50 text-amber-700 border border-amber-100">
                        <Clock size={12} />
                        Pending
                    </span>
                );
        }
    };

    if (!isAuthorized) {
        return (
            <div className="font-sans min-h-[60vh] flex flex-col items-center justify-center text-center p-8 bg-white rounded-3xl border border-slate-100 shadow-sm">
                <AlertCircle size={64} className="text-red-500 mb-4 animate-bounce" />
                <h2 className="text-2xl font-black text-slate-800">Clearance Denied</h2>
                <p className="text-slate-500 mt-2 max-w-md font-semibold">You do not have the required administrative role (Admin or Super Admin) to access candidate profiles.</p>
            </div>
        );
    }

    return (
        <div className="font-sans min-h-screen bg-slate-50/50 p-6 md:p-10">
            {/* Split Screen Master View */}
            {!selectedCandidate ? (
                /* MASTER TABLE VIEW */
                <div>
                    {/* Header */}
                    <div className="mb-8">
                        <h1 className="text-3xl font-extrabold tracking-tight text-slate-900">Staff Sales Pipeline</h1>
                        <p className="text-slate-500 mt-1">Monitor staff admissions performance, monthly targets, and collection values from Google Sheets.</p>
                    </div>

                    {/* Metrics Bar */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-5 mb-8">
                        <div 
                            onClick={() => setIsBreakdownModalOpen(true)}
                            className="bg-white p-5 rounded-2xl border border-slate-100 shadow-sm flex items-center gap-4 cursor-pointer hover:bg-slate-50 hover:border-sky-300 hover:shadow-md transition-all group"
                            title="Click to view admissions by course"
                        >
                            <div className="p-3 bg-sky-50 rounded-xl text-sky-600 group-hover:bg-sky-100 transition-colors">
                                <Users size={20} />
                            </div>
                            <div>
                                <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest flex items-center gap-1">
                                    Total Admissions <ArrowUpRight size={10} className="text-sky-500 opacity-0 group-hover:opacity-100 transition-opacity" />
                                </p>
                                <h3 className="text-xl font-black text-slate-800 mt-0.5">{metrics.totalAdmissions}</h3>
                            </div>
                        </div>
                        <div className="bg-white p-5 rounded-2xl border border-slate-100 shadow-sm flex items-center gap-4">
                            <div className="p-3 bg-violet-50 rounded-xl text-violet-600">
                                <Target size={20} />
                            </div>
                            <div>
                                <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">Total Target</p>
                                <h3 className="text-xl font-black text-slate-800 mt-0.5">₹{metrics.totalTarget.toLocaleString('en-IN')}</h3>
                            </div>
                        </div>
                        <div className="bg-white p-5 rounded-2xl border border-slate-100 shadow-sm flex items-center gap-4">
                            <div className="p-3 bg-emerald-50 rounded-xl text-emerald-600">
                                <CheckCircle2 size={20} />
                            </div>
                            <div>
                                <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">Total Achieved</p>
                                <h3 className="text-xl font-black text-emerald-600 mt-0.5">₹{metrics.totalAchieved.toLocaleString('en-IN')}</h3>
                            </div>
                        </div>
                        <div className="bg-white p-5 rounded-2xl border border-slate-100 shadow-sm flex items-center gap-4">
                            <div className="p-3 bg-amber-50 rounded-xl text-amber-600">
                                <AlertCircle size={20} />
                            </div>
                            <div>
                                <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">Total Pending</p>
                                <h3 className="text-xl font-black text-amber-600 mt-0.5">₹{metrics.totalPending.toLocaleString('en-IN')}</h3>
                            </div>
                        </div>
                        <div className="bg-white p-5 rounded-2xl border border-slate-100 shadow-sm flex items-center gap-4">
                            <div className="p-3 bg-indigo-50 rounded-xl text-indigo-600">
                                <Briefcase size={20} />
                            </div>
                            <div>
                                <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">Active Staff</p>
                                <h3 className="text-xl font-black text-slate-800 mt-0.5">{metrics.activeStaff}</h3>
                            </div>
                        </div>
                    </div>

                    {/* Search Bar */}
                    <div className="bg-white p-4 rounded-2xl border border-slate-100 shadow-sm flex flex-col md:flex-row gap-4 mb-6">
                        <div className="flex-1 relative">
                            <Search className="absolute left-3.5 top-3.5 text-slate-400" size={16} />
                            <input 
                                type="text" 
                                value={searchQuery}
                                onChange={e => setSearchQuery(e.target.value)}
                                placeholder="Search staff by name or email..."
                                className="w-full pl-10 pr-4 py-2.5 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-sky-500 text-sm font-semibold"
                            />
                        </div>
                    </div>

                    {/* Candidates Table Grid */}
                    <div className="bg-white rounded-2xl border border-slate-100 shadow-sm overflow-hidden">
                        <div className="overflow-x-auto">
                            <table className="w-full text-left border-collapse">
                                <thead>
                                    <tr className="bg-slate-50/75 border-b border-slate-100 text-[10px] font-bold text-slate-400 uppercase tracking-widest">
                                        <th className="py-4 px-6">Staff Member</th>
                                        <th className="py-4 px-4">No of Units</th>
                                        <th className="py-4 px-4">Target</th>
                                        <th className="py-4 px-4">Achieved</th>
                                        <th className="py-4 px-4 text-center">Pending</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100 text-sm font-semibold text-slate-700">
                                    {loading ? (
                                        <tr>
                                            <td colSpan="5" className="py-12 text-center text-slate-400">
                                                <div className="w-8 h-8 border-4 border-sky-500 border-t-transparent rounded-full animate-spin mx-auto mb-3" />
                                                Auditing Pipeline profiles...
                                            </td>
                                        </tr>
                                    ) : filteredCandidates.length === 0 ? (
                                        <tr>
                                            <td colSpan="5" className="py-12 text-center text-slate-400">
                                                No candidates found matching the criteria.
                                            </td>
                                        </tr>
                                    ) : (
                                        filteredCandidates.map(candidate => {
                                            const targetVal = candidate.target !== undefined && candidate.target !== null ? Number(candidate.target) : 0;
                                            const achievedVal = candidate.achieved !== undefined && candidate.achieved !== null ? Number(candidate.achieved) : 0;
                                            const pendingVal = targetVal - achievedVal;
                                            
                                            return (
                                                <tr 
                                                    key={candidate.id} 
                                                    onClick={() => handleSelectCandidate(candidate)}
                                                    className="hover:bg-slate-50/50 transition-colors cursor-pointer"
                                                >
                                                    <td className="py-4 px-6">
                                                        <div className="font-bold text-slate-900">{candidate.name}</div>
                                                        <div className="text-xs text-slate-400 font-semibold">{candidate.email}</div>
                                                    </td>
                                                    <td className="py-4 px-4 font-bold text-slate-700">
                                                        {candidate.no_of_units !== undefined && candidate.no_of_units !== null ? candidate.no_of_units : '0'}
                                                    </td>
                                                    <td className="py-4 px-4 font-bold text-slate-600">
                                                        ₹{targetVal.toLocaleString('en-IN')}
                                                    </td>
                                                    <td className="py-4 px-4 font-bold text-emerald-600">
                                                        ₹{achievedVal.toLocaleString('en-IN')}
                                                    </td>
                                                    <td className="py-4 px-4 text-center font-bold text-amber-600">
                                                        ₹{pendingVal.toLocaleString('en-IN')}
                                                    </td>
                                                </tr>
                                            );
                                        })
                                    )}
                                </tbody>
                            </table>
                        </div>
                    </div>
                </div>
            ) : (
                /* DETAIL PANEL SCREEN */
                <div className="animate-fadeIn">
                    {/* Breadcrumbs / Back button */}
                    <button 
                        onClick={() => setSelectedCandidate(null)}
                        className="mb-6 px-4 py-2 border border-slate-200 hover:border-slate-300 text-slate-600 hover:text-slate-800 bg-white rounded-xl font-bold flex items-center gap-2 transition-all text-xs uppercase tracking-wider shadow-sm hover:shadow"
                    >
                        <ArrowLeft size={14} />
                        Back to Pipeline
                    </button>

                    {/* Detail Grid */}
                    <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
                        
                        {/* Profile Summary (Left Side - Col 5) */}
                        <div className="lg:col-span-5 space-y-6">
                            
                            {/* Staff Profile Card */}
                            <div className="bg-white p-6 rounded-3xl border border-slate-100 shadow-sm relative overflow-hidden">
                                <div className="absolute top-0 right-0 w-32 h-32 rounded-full bg-sky-500/5 translate-x-10 -translate-y-10" />
                                
                                <div className="flex items-start gap-4 mb-6">
                                    <div className="h-14 w-14 bg-sky-500/10 border border-sky-500/20 text-sky-600 rounded-2xl flex items-center justify-center shadow-sm shrink-0">
                                        <Users size={26} />
                                    </div>
                                    <div>
                                        <h2 className="text-xl font-extrabold text-slate-900">{selectedCandidate.name}</h2>
                                        <p className="text-xs font-bold text-sky-600 uppercase tracking-widest mt-0.5">Sales Representative</p>
                                    </div>
                                </div>

                                <div className="space-y-4 border-t border-slate-50 pt-5 text-sm font-semibold text-slate-700">
                                    {selectedCandidate.email && (
                                        <div className="flex justify-between items-center">
                                            <span className="text-slate-400 text-xs">Email Address</span>
                                            <span className="text-slate-800 select-all">{selectedCandidate.email}</span>
                                        </div>
                                    )}
                                    {selectedCandidate.phone && (
                                        <div className="flex justify-between items-center">
                                            <span className="text-slate-400 text-xs">Phone Number</span>
                                            <span className="text-slate-800">{selectedCandidate.phone}</span>
                                        </div>
                                    )}
                                    <div className="flex justify-between items-center border-t border-slate-50 pt-3">
                                        <span className="text-slate-400 text-xs">No. of Admissions</span>
                                        <span className="text-slate-800 font-bold">{selectedCandidate.no_of_units ?? 0} Students</span>
                                    </div>
                                    {selectedCandidate.course_summary && selectedCandidate.course_summary.length > 0 && (
                                        <div className="pl-4 pb-2 space-y-2 border-b border-slate-50/50">
                                            {selectedCandidate.course_summary.map((summary, sIdx) => (
                                                <div key={sIdx} className="flex justify-between items-center text-xs">
                                                    <span className="text-slate-400 font-medium">{summary.course}</span>
                                                    <span className="text-slate-500 font-semibold">{summary.count}</span>
                                                </div>
                                            ))}
                                        </div>
                                    )}
                                    <div className="flex justify-between items-center">
                                        <span className="text-slate-400 text-xs">Monthly Target</span>
                                        <span className="text-slate-800 font-bold">₹{(selectedCandidate.target || 0).toLocaleString('en-IN')}</span>
                                    </div>
                                    <div className="flex justify-between items-center">
                                        <span className="text-slate-400 text-xs">Achieved</span>
                                        <span className="text-slate-800 font-bold text-emerald-600">₹{(selectedCandidate.achieved || 0).toLocaleString('en-IN')}</span>
                                    </div>
                                    <div className="flex justify-between items-center">
                                        <span className="text-slate-400 text-xs">Pending Target</span>
                                        <span className={`font-bold ${(selectedCandidate.target - selectedCandidate.achieved) <= 0 ? 'text-emerald-600' : 'text-amber-600'}`}>
                                            ₹{Math.max(0, selectedCandidate.target - selectedCandidate.achieved).toLocaleString('en-IN')}
                                        </span>
                                    </div>
                                    <div className="flex justify-between items-center border-t border-slate-50 pt-3">
                                        <span className="text-slate-400 text-xs">Target Progress</span>
                                        <span className="text-indigo-600 font-bold bg-indigo-50 px-2.5 py-1 rounded-lg">
                                            {selectedCandidate.target > 0 ? ((selectedCandidate.achieved / selectedCandidate.target) * 100).toFixed(1) : 0}%
                                        </span>
                                    </div>
                                </div>
                            </div>
                        </div>
 
                        {/* Registered Students List (Right Side - Col 7) */}
                        <div className="lg:col-span-7 space-y-6">
                            <div className="bg-white p-6 rounded-3xl border border-slate-100 shadow-sm">
                                <div className="mb-6 border-b border-slate-50 pb-3">
                                    <h3 className="text-base font-extrabold text-slate-900">Registered Students</h3>
                                    <p className="text-slate-400 text-xs mt-0.5">Admissions registered in the Google Sheet by this employee.</p>
                                </div>
 
                                <div className="max-h-[500px] overflow-y-auto pr-2">
                                    {(!selectedCandidate.students || selectedCandidate.students.length === 0) ? (
                                        <div className="py-10 text-center text-slate-400 text-xs font-semibold">
                                            No student records found for this employee.
                                        </div>
                                    ) : (
                                        <div className="overflow-x-auto">
                                            <table className="w-full text-left border-collapse">
                                                <thead>
                                                    <tr className="border-b border-slate-100 text-[10px] font-bold text-slate-400 uppercase tracking-widest bg-slate-50/50">
                                                        <th className="py-3 px-4">Student Name</th>
                                                        <th className="py-3 px-4">Course</th>
                                                        <th className="py-3 px-4 text-right">Amount Paid</th>
                                                    </tr>
                                                </thead>
                                                <tbody className="divide-y divide-slate-100 text-sm font-semibold text-slate-700">
                                                    {selectedCandidate.students.map((student, idx) => (
                                                        <tr key={idx} className="hover:bg-slate-50/30 transition-colors">
                                                            <td className="py-3 px-4 font-bold text-slate-800">
                                                                {student.studentName}
                                                            </td>
                                                            <td className="py-3 px-4 text-xs font-semibold text-slate-500">
                                                                {student.course || 'General'}
                                                            </td>
                                                            <td className="py-3 px-4 text-right font-bold text-emerald-600">
                                                                ₹{student.totalPaid.toLocaleString('en-IN')}
                                                            </td>
                                                        </tr>
                                                    ))}
                                                </tbody>
                                            </table>
                                        </div>
                                    )}
                                </div>
                            </div>
                        </div>

                    </div>
                </div>
            )}

            {/* ADMISSIONS BREAKDOWN MODAL */}
            {isBreakdownModalOpen && (
                <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-[150] p-4 backdrop-blur-sm">
                    <div className="bg-white rounded-3xl shadow-xl w-full max-w-md overflow-hidden animate-fadeIn border border-slate-100">
                        <div className="p-6 border-b border-slate-100 flex justify-between items-center bg-sky-50/30">
                            <div>
                                <h2 className="text-lg font-extrabold text-slate-900">Admissions Breakdown</h2>
                                <p className="text-xs text-sky-600 font-semibold mt-0.5">Total registered students by course</p>
                            </div>
                            <button 
                                onClick={() => setIsBreakdownModalOpen(false)} 
                                className="text-slate-400 hover:text-slate-600 p-1 hover:bg-slate-100 rounded-full transition-colors"
                            >
                                <X size={20} />
                            </button>
                        </div>
                        
                        <div className="p-6 space-y-4 max-h-[60vh] overflow-y-auto">
                            <div className="space-y-3">
                                {courseBreakdown.map((item, idx) => (
                                    <div key={idx} className="flex items-center justify-between p-3.5 bg-slate-50/50 rounded-2xl border border-slate-100/50 hover:bg-slate-50 transition-colors">
                                        <span className="font-bold text-slate-800 text-sm">{item.course}</span>
                                        <span className="bg-sky-50 text-sky-700 font-extrabold text-xs px-3 py-1 rounded-full border border-sky-100">
                                            {item.count}
                                        </span>
                                    </div>
                                ))}
                                {courseBreakdown.length === 0 && (
                                    <p className="text-slate-400 text-center py-8 text-sm font-semibold">No admissions registered yet.</p>
                                )}
                            </div>
                        </div>

                        <div className="p-6 bg-slate-50/50 border-t border-slate-100 flex justify-between items-center text-sm font-extrabold text-slate-800">
                            <span>Total Count</span>
                            <span className="bg-sky-600 text-white px-3.5 py-1 rounded-full shadow-sm">
                                {metrics.totalAdmissions}
                            </span>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};

export default AdminCandidates;
