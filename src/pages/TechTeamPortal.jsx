import React, { useEffect, useState, useMemo } from 'react';
import { db } from '../lib/firebase';
import { useAuth } from '../lib/auth';
import { 
    Calendar as CalendarIcon, Clock, User, BookOpen, Trash2, Edit, Plus, Mail, CheckCircle2, 
    XCircle, AlertCircle, ChevronLeft, ChevronRight, Search, Filter, RefreshCw, PlusCircle
} from 'lucide-react';
import { cn, getApiBaseUrl } from '../lib/utils';

const parseStartAndEndFromSlot = (slotStr) => {
    const defaultVal = { start: '10:00', end: '11:00' };
    if (!slotStr) return defaultVal;
    const parts = slotStr.split('-');
    if (parts.length < 2) return defaultVal;
    
    const parseSingle = (str) => {
        const timeMatch = str.trim().match(/(\d+):(\d+)\s*(AM|PM)/i);
        if (!timeMatch) return null;
        let hours = Number(timeMatch[1]);
        const minutes = Number(timeMatch[2]);
        const ampm = timeMatch[3].toUpperCase();
        if (ampm === 'PM' && hours < 12) hours += 12;
        if (ampm === 'AM' && hours === 12) hours = 0;
        return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
    };

    const start = parseSingle(parts[0]) || '10:00';
    const end = parseSingle(parts[1]) || '11:00';
    return { start, end };
};

const formatTimeSlot = (start24, end24) => {
    if (!start24 || !end24) return '';
    
    const to12Hour = (time24) => {
        const [hoursStr, minutesStr] = time24.split(':');
        let hours = Number(hoursStr);
        const minutes = Number(minutesStr);
        const ampm = hours >= 12 ? 'PM' : 'AM';
        const displayH = hours % 12 === 0 ? 12 : hours % 12;
        const displayM = String(minutes).padStart(2, '0');
        return `${String(displayH).padStart(2, '0')}:${displayM} ${ampm}`;
    };

    return `${to12Hour(start24)} - ${to12Hour(end24)}`;
};

const calculateDuration = (start24, end24) => {
    if (!start24 || !end24) return '';
    const [startH, startM] = start24.split(':').map(Number);
    const [endH, endM] = end24.split(':').map(Number);
    
    let diffMins = (endH * 60 + endM) - (startH * 60 + startM);
    if (diffMins < 0) {
        return 'Invalid range';
    }
    
    const hours = Math.floor(diffMins / 60);
    const mins = diffMins % 60;
    
    const hourStr = hours > 0 ? `${hours} Hour${hours > 1 ? 's' : ''}` : '';
    const minStr = mins > 0 ? `${mins} Min${mins > 1 ? 's' : ''}` : '';
    
    if (hours === 0 && mins === 0) return '0 Mins';
    return [hourStr, minStr].filter(Boolean).join(' ');
};

const TechTeamPortal = () => {
    const { role } = useAuth();
    const isAuthorized = role === 'superadmin' || role === 'admin';

    // States
    const [schedules, setSchedules] = useState([]);
    const [employees, setEmployees] = useState([]);
    const [loading, setLoading] = useState(true);
    const [searchQuery, setSearchQuery] = useState('');
    const [viewMode, setViewMode] = useState('calendar'); // 'calendar' or 'assign'
    const [googleStudents, setGoogleStudents] = useState([]);
    const [courses, setCourses] = useState([]);
    const [isStudentFieldsDisabled, setIsStudentFieldsDisabled] = useState(false);
    
    // Calendar Navigation States
    const [currentYear, setCurrentYear] = useState(new Date().getFullYear());
    const [currentMonth, setCurrentMonth] = useState(new Date().getMonth()); // 0-indexed
    
    // Selected Date (default to today YYYY-MM-DD)
    const todayStr = new Date().toISOString().split('T')[0];
    const [selectedDateStr, setSelectedDateStr] = useState(todayStr);

    // Modal & Form States
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [editingSchedule, setEditingSchedule] = useState(null);

    // Custom Confirmation Dialog State
    const [confirmDialog, setConfirmDialog] = useState({
        isOpen: false,
        title: '',
        message: '',
        onConfirm: null
    });
    
    // Custom Notification Toast State
    const [notification, setNotification] = useState({
        isOpen: false,
        type: 'success', // 'success', 'error', 'info'
        message: ''
    });

    const [emailSendingKeys, setEmailSendingKeys] = useState(new Set());
    const [sentEmailKeys, setSentEmailKeys] = useState(new Set());

    const getEmailKey = (sched) => `${(sched.student_name || '').trim().toLowerCase()}_${(sched.course || '').trim().toLowerCase()}`;

    const showNotification = (message, type = 'success') => {
        setNotification({ isOpen: true, type, message });
        setTimeout(() => {
            setNotification(prev => ({ ...prev, isOpen: false }));
        }, 4000);
    };

    const triggerConfirm = (title, message, onConfirm) => {
        setConfirmDialog({
            isOpen: true,
            title,
            message,
            onConfirm: () => {
                onConfirm();
                setConfirmDialog(prev => ({ ...prev, isOpen: false }));
            }
        });
    };
    const [startTime, setStartTime] = useState('10:00');
    const [endTime, setEndTime] = useState('11:00');

    const [formData, setFormData] = useState({
        studentName: '',
        course: 'JAVA Full stack',
        start_date: '',
        time_slot: '',
        duration: '',
        notes: '',
        staff_id: '',
    });

    useEffect(() => {
        if (isAuthorized) {
            fetchData();
        }
    }, [role]);

    const fetchData = async () => {
        setLoading(true);
        try {
            const apiUrl = getApiBaseUrl();
            
            // 1. Fetch schedules
            const schedRes = await fetch(`${apiUrl}/api/tech-team/schedules`);
            if (!schedRes.ok) throw new Error('Failed to fetch schedules');
            const schedData = await schedRes.json();
            setSchedules(schedData);

            // 2. Fetch employees (for staff lookup/availabilities)
            const { collection, getDocs } = await import('firebase/firestore');
            const empSnap = await getDocs(collection(db, 'employees'));
            const empList = empSnap.docs.map(doc => ({ id: doc.id, ...doc.data() }));
            setEmployees(empList);

            // 3. Fetch candidates (students) from Google Sheets
            const candidatesRes = await fetch(`${apiUrl}/api/candidates`);
            if (candidatesRes.ok) {
                const candidatesData = await candidatesRes.json();
                const extractedStudents = [];
                const studentNamesSeen = new Set();
                
                if (Array.isArray(candidatesData)) {
                    candidatesData.forEach(cand => {
                        if (cand.students && Array.isArray(cand.students)) {
                            cand.students.forEach(stud => {
                                const studName = (stud.studentName || '').trim();
                                const courseName = (stud.course || 'General').trim();
                                if (studName && studName.toLowerCase() !== 'n/a') {
                                    const key = `${studName.toLowerCase()}_${courseName.toLowerCase()}`;
                                    if (!studentNamesSeen.has(key)) {
                                        studentNamesSeen.add(key);
                                        extractedStudents.push({
                                            studentName: studName,
                                            course: courseName
                                        });
                                    }
                                }
                            });
                        }
                    });
                }
                setGoogleStudents(extractedStudents);
            }

            // 4. Fetch dropdown courses dynamically from Sheet2
            const coursesRes = await fetch(`${apiUrl}/api/courses`);
            if (coursesRes.ok) {
                const coursesData = await coursesRes.json();
                if (Array.isArray(coursesData)) {
                    setCourses(coursesData);
                }
            }

        } catch (error) {
            console.error('Error fetching tech team portal data:', error);
        } finally {
            setLoading(false);
        }
    };

    // Filtered Tech Staff
    const techStaffList = useMemo(() => {
        return employees.filter(e => e.department && ['it', 'technology', 'tech'].some(d => e.department.toLowerCase().includes(d)));
    }, [employees]);

    // Calendar Generation Helpers
    const getDaysInMonth = (y, m) => new Date(y, m + 1, 0).getDate();
    const getFirstDayOfMonth = (y, m) => new Date(y, m, 1).getDay();

    const calendarCells = useMemo(() => {
        const totalDays = getDaysInMonth(currentYear, currentMonth);
        const startOffset = getFirstDayOfMonth(currentYear, currentMonth);
        const cells = [];

        // Previous month days padding
        const prevMonthVal = currentMonth === 0 ? 11 : currentMonth - 1;
        const prevYearVal = currentMonth === 0 ? currentYear - 1 : currentYear;
        const totalDaysPrevMonth = getDaysInMonth(prevYearVal, prevMonthVal);

        for (let i = startOffset - 1; i >= 0; i--) {
            const dayNum = totalDaysPrevMonth - i;
            const mm = String(prevMonthVal + 1).padStart(2, '0');
            const dd = String(dayNum).padStart(2, '0');
            cells.push({
                day: dayNum,
                isCurrentMonth: false,
                dateStr: `${prevYearVal}-${mm}-${dd}`
            });
        }

        // Current month days
        for (let i = 1; i <= totalDays; i++) {
            const mm = String(currentMonth + 1).padStart(2, '0');
            const dd = String(i).padStart(2, '0');
            cells.push({
                day: i,
                isCurrentMonth: true,
                dateStr: `${currentYear}-${mm}-${dd}`
            });
        }

        // Next month days padding to fill the grid (multiple of 7, standard 42 cells)
        const totalCellsSoFar = cells.length;
        const remainingCells = 42 - totalCellsSoFar;
        const nextMonthVal = currentMonth === 11 ? 0 : currentMonth + 1;
        const nextYearVal = currentMonth === 11 ? currentYear + 1 : currentYear;

        for (let i = 1; i <= remainingCells; i++) {
            const mm = String(nextMonthVal + 1).padStart(2, '0');
            const dd = String(i).padStart(2, '0');
            cells.push({
                day: i,
                isCurrentMonth: false,
                dateStr: `${nextYearVal}-${mm}-${dd}`
            });
        }

        return cells;
    }, [currentYear, currentMonth]);

    // Group schedules by start_date for calendar lookup
    const schedulesByDate = useMemo(() => {
        const groups = {};
        schedules.forEach(s => {
            if (s.start_date) {
                const dateKey = s.start_date; // YYYY-MM-DD
                if (!groups[dateKey]) groups[dateKey] = [];
                groups[dateKey].push(s);
            }
        });
        return groups;
    }, [schedules]);

    // Timetable list for the selected date
    const selectedDateSchedules = useMemo(() => {
        let list = schedulesByDate[selectedDateStr] || [];
        if (searchQuery) {
            list = list.filter(s => 
                (s.student_name || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
                (s.staff_name || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
                (s.course || '').toLowerCase().includes(searchQuery.toLowerCase())
            );
        }
        return list;
    }, [selectedDateStr, schedulesByDate, searchQuery]);

    // Combined list of Google Sheet students and Firestore schedules
    const combinedGoogleSchedules = useMemo(() => {
        return googleStudents.map(gStudent => {
            const match = schedules.find(s => 
                (s.student_name || '').trim().toLowerCase() === gStudent.studentName.trim().toLowerCase() &&
                (s.course || '').trim().toLowerCase() === gStudent.course.trim().toLowerCase()
            );
            
            if (match) {
                return match;
            } else {
                return {
                    id: `google_${gStudent.studentName.replace(/\s+/g, '_')}_${gStudent.course.replace(/\s+/g, '_')}`,
                    isPlaceholder: true,
                    student_name: gStudent.studentName,
                    course: gStudent.course,
                    status: 'pending_staff',
                    staff_id: null,
                    staff_name: null,
                    start_date: null,
                    time_slot: null,
                    duration: null,
                    notes: ''
                };
            }
        });
    }, [googleStudents, schedules]);

    // Timetable list for the assignments table view (latest first)
    const assignmentSchedules = useMemo(() => {
        let list = [...combinedGoogleSchedules];
        list.sort((a, b) => {
            const dateA = a.start_date || '';
            const dateB = b.start_date || '';
            if (dateA && !dateB) return -1;
            if (!dateA && dateB) return 1;
            if (dateA !== dateB) {
                return dateB.localeCompare(dateA);
            }
            const nameA = a.student_name || '';
            const nameB = b.student_name || '';
            return nameA.localeCompare(nameB);
        });

        if (searchQuery) {
            list = list.filter(s => 
                (s.student_name || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
                (s.staff_name || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
                (s.course || '').toLowerCase().includes(searchQuery.toLowerCase())
            );
        }
        return list;
    }, [combinedGoogleSchedules, searchQuery]);

    // Month navigation handlers
    const handlePrevMonth = () => {
        if (currentMonth === 0) {
            setCurrentMonth(11);
            setCurrentYear(prev => prev - 1);
        } else {
            setCurrentMonth(prev => prev - 1);
        }
    };

    const handleNextMonth = () => {
        if (currentMonth === 11) {
            setCurrentMonth(0);
            setCurrentYear(prev => prev + 1);
        } else {
            setCurrentMonth(prev => prev + 1);
        }
    };

    // Calculated Duration memo
    const computedDuration = useMemo(() => {
        return calculateDuration(startTime, endTime);
    }, [startTime, endTime]);

    // Dynamic Course options with casing correction and fallback
    const courseOptions = useMemo(() => {
        const baseList = courses.length > 0 ? courses : [
            "JAVA Full stack",
            "Python Full stack",
            "Data Analyst",
            "Mech combo",
            "Civil combo",
            "DM",
            "Cyber Security"
        ];
        const list = [...baseList];
        if (formData.course) {
            const matchedIndex = list.findIndex(c => c.toLowerCase() === formData.course.toLowerCase());
            if (matchedIndex !== -1) {
                list[matchedIndex] = formData.course; // Match case exactly
            } else {
                list.push(formData.course); // Dynamic append if completely missing
            }
        }
        return list;
    }, [courses, formData.course]);

    // Form inputs and modal handlers
    const handleInputChange = (e) => {
        setFormData({ ...formData, [e.target.name]: e.target.value });
    };

    const handleOpenAddModal = () => {
        setEditingSchedule(null);
        setIsStudentFieldsDisabled(false);
        setStartTime('10:00');
        setEndTime('11:00');
        setFormData({
            studentName: '',
            course: courses.length > 0 ? courses[0] : 'JAVA Full stack',
            start_date: selectedDateStr, // Auto-populate clicked date
            time_slot: '',
            duration: '1 Hour',
            notes: '',
            staff_id: '',
        });
        setIsModalOpen(true);
    };

    const handleOpenEditModal = (sched) => {
        setEditingSchedule(sched.isPlaceholder ? null : sched);
        setIsStudentFieldsDisabled(true);
        const slot = sched.time_slot || '';
        const { start, end } = parseStartAndEndFromSlot(slot);
        
        setStartTime(start);
        setEndTime(end);
        
        setFormData({
            studentName: sched.student_name || '',
            course: sched.course || (courses.length > 0 ? courses[0] : 'JAVA Full stack'),
            start_date: sched.start_date || selectedDateStr,
            time_slot: slot,
            duration: sched.duration || calculateDuration(start, end) || '1 Hour',
            notes: sched.notes || '',
            staff_id: sched.staff_id || '',
        });
        setIsModalOpen(true);
    };

    const handleFormSubmit = async (e) => {
        e.preventDefault();
        
        const calculatedDur = calculateDuration(startTime, endTime);
        if (calculatedDur === 'Invalid range') {
            showNotification('End time must be after start time', 'error');
            return;
        }

        try {
            const apiUrl = getApiBaseUrl();
            const method = editingSchedule ? 'PUT' : 'POST';
            const url = editingSchedule 
                ? `${apiUrl}/api/tech-team/schedules/${editingSchedule.id}`
                : `${apiUrl}/api/tech-team/schedules`;

            const slotValue = formatTimeSlot(startTime, endTime);

            const selectedStaff = employees.find(emp => emp.id === formData.staff_id);
            const payload = {
                studentName: formData.studentName,
                course: formData.course,
                start_date: formData.start_date,
                time_slot: slotValue,
                duration: calculatedDur,
                notes: formData.notes,
                staff_id: formData.staff_id || null,
                staff_name: selectedStaff ? selectedStaff.name : null,
                student_name: formData.studentName,
                status: formData.staff_id ? 'assigned' : 'pending_staff'
            };

            const res = await fetch(url, {
                method,
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload)
            });

            if (!res.ok) throw new Error('Failed to save schedule');
            
            showNotification(editingSchedule ? 'Schedule updated successfully!' : 'Schedule created! Staff emails dispatched.', 'success');
            setIsModalOpen(false);
            fetchData();
        } catch (err) {
            showNotification('Error saving schedule: ' + err.message, 'error');
        }
    };

    const handleDeleteSchedule = async (id) => {
        triggerConfirm(
            'Delete Schedule',
            'Are you sure you want to permanently delete this schedule?',
            async () => {
                try {
                    const apiUrl = getApiBaseUrl();
                    const res = await fetch(`${apiUrl}/api/tech-team/schedules/${id}`, {
                        method: 'DELETE'
                    });
                    if (!res.ok) throw new Error('Failed to delete schedule');
                    
                    setSchedules(schedules.filter(s => s.id !== id));
                    showNotification('Schedule deleted successfully.', 'success');
                } catch (err) {
                    showNotification('Error deleting schedule: ' + err.message, 'error');
                }
            }
        );
    };

    const handleResendMail = async (sched) => {
        const emailKey = getEmailKey(sched);
        setEmailSendingKeys(prev => {
            const next = new Set(prev);
            next.add(emailKey);
            return next;
        });

        try {
            const apiUrl = getApiBaseUrl();
            let res;
            
            if (sched.isPlaceholder) {
                // If it is a placeholder (row from Google Sheet not in Firestore yet),
                // we create it using POST which automatically triggers email dispatch.
                const payload = {
                    studentName: sched.student_name,
                    course: sched.course,
                    start_date: sched.start_date || selectedDateStr,
                    time_slot: sched.time_slot || formatTimeSlot(startTime, endTime),
                    duration: sched.duration || computedDuration || '1 Hour',
                    notes: sched.notes || '',
                    staff_id: null,
                    staff_name: null,
                    status: 'pending_staff'
                };
                
                res = await fetch(`${apiUrl}/api/tech-team/schedules`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(payload)
                });
            } else {
                // If it already exists in Firestore, trigger the dedicated resend endpoint
                res = await fetch(`${apiUrl}/api/tech-team/schedules/${sched.id}/resend-email`, {
                    method: 'POST'
                });
            }

            if (!res.ok) throw new Error('Failed to dispatch email notifications');
            
            setSentEmailKeys(prev => {
                const next = new Set(prev);
                next.add(emailKey);
                return next;
            });
            
            showNotification('Assignment emails successfully sent to matching staff!', 'success');
            fetchData();
        } catch (err) {
            showNotification('Error sending emails: ' + err.message, 'error');
        } finally {
            setEmailSendingKeys(prev => {
                const next = new Set(prev);
                next.delete(emailKey);
                return next;
            });
        }
    };

    const handleDirectAssign = async (scheduleId, staffId) => {
        try {
            const apiUrl = getApiBaseUrl();
            const sched = combinedGoogleSchedules.find(s => s.id === scheduleId);
            if (!sched) return;

            const selectedStaff = employees.find(emp => emp.id === staffId);
            
            if (sched.isPlaceholder) {
                const payload = {
                    studentName: sched.student_name,
                    course: sched.course,
                    staff_id: staffId || null,
                    staff_name: selectedStaff ? selectedStaff.name : null,
                    start_date: null,
                    time_slot: null,
                    duration: null,
                    notes: ''
                };
                
                const res = await fetch(`${apiUrl}/api/tech-team/schedules`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(payload)
                });
                
                if (!res.ok) throw new Error('Failed to create assignment');
                
                showNotification(
                    staffId 
                        ? `Staff "${selectedStaff.name}" assigned successfully!` 
                        : 'Assignment created.', 
                    'success'
                );
            } else {
                const payload = {
                    student_name: sched.student_name,
                    course: sched.course,
                    status: staffId ? 'assigned' : 'pending_staff',
                    staff_id: staffId || null,
                    staff_name: selectedStaff ? selectedStaff.name : null,
                    start_date: staffId ? sched.start_date : null,
                    time_slot: staffId ? sched.time_slot : null,
                    duration: staffId ? sched.duration : null,
                    notes: staffId ? (sched.notes || '') : ''
                };

                const res = await fetch(`${apiUrl}/api/tech-team/schedules/${scheduleId}`, {
                    method: 'PUT',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(payload)
                });

                if (!res.ok) throw new Error('Failed to update assignment');

                showNotification(
                    staffId 
                        ? `Staff "${selectedStaff.name}" assigned successfully!` 
                        : 'Staff assignment cleared.', 
                    'success'
                );
            }
            fetchData();
        } catch (err) {
            showNotification('Error updating assignment: ' + err.message, 'error');
        }
    };

    // Format human readable date
    const formattedHumanSelectedDate = useMemo(() => {
        if (!selectedDateStr) return '';
        const [y, m, d] = selectedDateStr.split('-').map(Number);
        const dateObj = new Date(y, m - 1, d);
        return dateObj.toLocaleDateString('en-US', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });
    }, [selectedDateStr]);

    const monthName = new Date(currentYear, currentMonth).toLocaleDateString('en-US', { month: 'long', year: 'numeric' });

    if (!isAuthorized) {
        return (
            <div className="font-sans min-h-[60vh] flex flex-col items-center justify-center text-center p-8 bg-white rounded-3xl border border-slate-100 shadow-sm">
                <AlertCircle size={64} className="text-red-500 mb-4 animate-bounce" />
                <h2 className="text-2xl font-black text-slate-800">Clearance Denied</h2>
                <p className="text-slate-500 mt-2 max-w-md font-semibold">You do not have the required administrative role (Admin or Super Admin) to access the Tech Team portal.</p>
            </div>
        );
    }

    return (
        <div className="font-sans min-h-screen bg-slate-50/50 p-6 md:p-10 animate-fadeIn">
            {/* Header Section */}
            <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-6 mb-8">
                <div>
                    <h1 className="text-3xl font-extrabold tracking-tight text-slate-900 flex items-center gap-2">
                        <CalendarIcon className="text-sky-600" /> Tech Team Portal
                    </h1>
                    <p className="text-slate-500 mt-1 font-semibold">
                        {viewMode === 'calendar' 
                            ? "Calendar timetable: click a date to review and manage that day's student classes." 
                            : "Student assignments: search students and assign lecturers directly from the table."}
                    </p>
                </div>
                
                <div className="flex flex-wrap gap-3 w-full md:w-auto">
                    <button 
                        onClick={() => setViewMode(viewMode === 'calendar' ? 'assign' : 'calendar')}
                        className="flex-1 md:flex-none px-5 py-3 bg-sky-600 hover:bg-sky-700 text-white rounded-xl font-bold flex items-center justify-center gap-2 shadow-lg shadow-sky-600/10 transition-all text-xs uppercase tracking-wider animate-fadeIn"
                    >
                        {viewMode === 'calendar' ? (
                            <>
                                <User size={16} /> Assign Staff
                            </>
                        ) : (
                            <>
                                <CalendarIcon size={16} /> Calendar View
                            </>
                        )}
                    </button>
                    
                    <button 
                        onClick={handleOpenAddModal}
                        className="flex-1 md:flex-none px-5 py-3 border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 rounded-xl font-bold flex items-center justify-center gap-2 transition-all text-xs uppercase tracking-wider"
                    >
                        <PlusCircle size={16} /> Add Class Entry
                    </button>

                    <button 
                        onClick={fetchData}
                        className="px-4 py-3 border border-slate-200 bg-white hover:bg-slate-50 rounded-xl text-slate-600 transition-colors"
                        title="Reload Data"
                    >
                        <RefreshCw size={16} className={cn(loading && "animate-spin")} />
                    </button>
                </div>
            </div>

            {/* Main Content Workspace Toggle */}
            {viewMode === 'calendar' ? (
                <>
                    {/* Split Grid: Monthly Calendar & Day Timetable Details */}
                    <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
                        
                        {/* 1. Monthly Calendar Grid (Col 7) */}
                        <div className="lg:col-span-7 bg-white p-6 rounded-3xl border border-slate-100 shadow-sm">
                            <div className="flex justify-between items-center mb-6 border-b border-slate-100 pb-4">
                                <h2 className="text-lg font-extrabold text-slate-900">{monthName}</h2>
                                
                                <div className="flex gap-1">
                                    <button 
                                        onClick={handlePrevMonth}
                                        className="p-2 border border-slate-200 bg-white hover:bg-slate-50 rounded-xl text-slate-600 transition-colors shadow-sm"
                                    >
                                        <ChevronLeft size={16} />
                                    </button>
                                    <button 
                                        onClick={handleNextMonth}
                                        className="p-2 border border-slate-200 bg-white hover:bg-slate-50 rounded-xl text-slate-600 transition-colors shadow-sm"
                                    >
                                        <ChevronRight size={16} />
                                    </button>
                                </div>
                            </div>

                            {/* Weekdays header */}
                            <div className="grid grid-cols-7 gap-2 text-center text-[10px] font-black text-slate-400 uppercase tracking-widest mb-3">
                                {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map(d => (
                                    <div key={d} className="py-1">{d}</div>
                                ))}
                            </div>

                            {/* Monthly Days grid */}
                            <div className="grid grid-cols-7 gap-2">
                                {calendarCells.map((cell, idx) => {
                                    const dateScheds = schedulesByDate[cell.dateStr] || [];
                                    const isSelected = cell.dateStr === selectedDateStr;
                                    const isToday = cell.dateStr === todayStr;

                                    return (
                                        <button
                                            key={idx}
                                            onClick={() => setSelectedDateStr(cell.dateStr)}
                                            className={cn(
                                                "min-h-[70px] p-2 rounded-2xl border text-left flex flex-col justify-between transition-all relative group",
                                                cell.isCurrentMonth ? "bg-slate-50/30" : "bg-slate-50/10 opacity-40",
                                                isSelected 
                                                    ? "border-sky-500 bg-sky-500/5 ring-2 ring-sky-500/20 shadow-md font-bold" 
                                                    : "border-slate-100 hover:border-slate-300 hover:bg-slate-50/50",
                                                isToday && !isSelected && "border-indigo-500/60 bg-indigo-500/5 font-extrabold"
                                            )}
                                        >
                                            <span className={cn(
                                                "text-xs px-1.5 py-0.5 rounded-md self-start font-bold",
                                                isToday && "text-indigo-600",
                                                isSelected ? "text-sky-600" : "text-slate-500"
                                            )}>
                                                {cell.day}
                                            </span>

                                            {/* Small Indicators for Classes */}
                                            {dateScheds.length > 0 && (
                                                <div className="mt-2 w-full flex items-center justify-between gap-1">
                                                    {/* Tiny Pill indicating count */}
                                                    <span className={cn(
                                                        "text-[8px] font-black tracking-tighter px-1.5 py-0.5 rounded-full shrink-0 border uppercase",
                                                        dateScheds.some(s => s.status === 'pending_staff')
                                                            ? "bg-amber-50 text-amber-700 border-amber-100 animate-pulse"
                                                            : "bg-sky-50 text-sky-700 border-sky-100"
                                                    )}>
                                                        {dateScheds.length} Cls
                                                    </span>
                                                    {/* Colored Dots */}
                                                    <div className="flex gap-0.5">
                                                        {dateScheds.slice(0, 3).map((s, i) => (
                                                            <span 
                                                                key={i} 
                                                                className={cn(
                                                                    "w-1.5 h-1.5 rounded-full",
                                                                    s.status === 'assigned' ? "bg-emerald-500" : "bg-amber-500"
                                                                )}
                                                            />
                                                        ))}
                                                    </div>
                                                </div>
                                            )}
                                        </button>
                                    );
                                })}
                            </div>
                        </div>

                        {/* 2. Detailed Timetable Pane for Selected Date (Col 5) */}
                        <div className="lg:col-span-5 bg-white p-6 rounded-3xl border border-slate-100 shadow-sm relative min-h-[480px]">
                            <div className="mb-6 pb-4 border-b border-slate-100">
                                <h2 className="text-base font-extrabold text-slate-900">Daily Timetable Details</h2>
                                <p className="text-sky-600 text-xs font-bold mt-1 tracking-wide">{formattedHumanSelectedDate}</p>
                            </div>

                            {/* Inline Search Filter inside Detail Panel */}
                            <div className="relative mb-5">
                                <Search className="absolute left-3 top-2.5 text-slate-400" size={14} />
                                <input 
                                    type="text" 
                                    value={searchQuery}
                                    onChange={e => setSearchQuery(e.target.value)}
                                    placeholder="Filter this day's classes..."
                                    className="w-full pl-9 pr-4 py-1.5 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-sky-500 text-xs font-semibold"
                                />
                            </div>

                            {/* Schedules details stack */}
                            <div className="space-y-4 max-h-[500px] overflow-y-auto pr-1">
                                {selectedDateSchedules.map(sched => (
                                    <div 
                                        key={sched.id} 
                                        className="p-4 border border-slate-100 rounded-2xl bg-slate-50/50 hover:shadow-sm transition-all"
                                    >
                                        <div className="flex justify-between items-start gap-2 mb-3">
                                            <div>
                                                <h3 className="font-extrabold text-slate-900 text-sm">{sched.student_name}</h3>
                                                <span className="text-xs font-bold text-sky-600 bg-sky-50 px-2 py-0.5 rounded border border-sky-100 inline-block mt-1">
                                                    {sched.course}
                                                </span>
                                            </div>

                                            {/* Action Buttons */}
                                            <div className="flex gap-1 shrink-0">
                                                {sched.status === 'pending_staff' && (() => {
                                                    const emailKey = getEmailKey(sched);
                                                    const isSending = emailSendingKeys.has(emailKey);
                                                    const isSent = sentEmailKeys.has(emailKey);
                                                    const isDisableEmail = isSending || isSent;
                                                    
                                                    return (
                                                        <button 
                                                            onClick={() => handleResendMail(sched)}
                                                            disabled={isDisableEmail}
                                                            className={cn(
                                                                "p-1.5 border rounded-lg transition-colors",
                                                                isSent 
                                                                    ? "bg-emerald-50 border-emerald-200 text-emerald-600 cursor-not-allowed"
                                                                    : isSending 
                                                                        ? "bg-slate-50 border-slate-200 text-slate-400 cursor-wait"
                                                                        : "border-slate-200 bg-white hover:bg-slate-50 text-slate-500 hover:text-sky-600"
                                                            )}
                                                            title={isSent ? "Emails Sent Successfully" : isSending ? "Sending..." : "Resend Invite Emails"}
                                                        >
                                                            {isSending ? (
                                                                <RefreshCw size={13} className="animate-spin" />
                                                            ) : isSent ? (
                                                                <CheckCircle2 size={13} className="text-emerald-600" />
                                                            ) : (
                                                                <Mail size={13} />
                                                            )}
                                                        </button>
                                                    );
                                                })()}
                                                <button 
                                                    onClick={() => handleOpenEditModal(sched)}
                                                    className="p-1.5 border border-slate-200 bg-white hover:bg-slate-50 rounded-lg text-slate-500 hover:text-blue-600 transition-colors"
                                                >
                                                    <Edit size={13} />
                                                </button>
                                                <button 
                                                    onClick={() => handleDeleteSchedule(sched.id)}
                                                    className="p-1.5 border border-slate-200 bg-white hover:bg-slate-50 rounded-lg text-slate-500 hover:text-red-600 transition-colors"
                                                >
                                                    <Trash2 size={13} />
                                                </button>
                                            </div>
                                        </div>

                                        <div className="space-y-2 border-t border-slate-100/60 pt-3 text-xs font-semibold text-slate-600">
                                            <div className="flex items-center gap-1.5">
                                                <Clock size={12} className="text-slate-400" />
                                                Slot: <span className="text-slate-800 font-bold">{sched.time_slot || 'TBD'}</span>
                                                {sched.duration && (
                                                    <span className="text-[10px] font-bold text-slate-500 bg-slate-100 px-1.5 py-0.5 rounded ml-1.5">
                                                        {sched.duration}
                                                    </span>
                                                )}
                                            </div>
                                            <div className="flex items-center gap-1.5">
                                                <User size={12} className="text-slate-400" />
                                                Lecturer: {sched.status === 'assigned' ? (
                                                    <span className="text-slate-800 font-bold flex items-center gap-1">
                                                        <CheckCircle2 size={12} className="text-emerald-500 shrink-0" />
                                                        {sched.staff_name}
                                                    </span>
                                                ) : (
                                                    <span className="text-amber-600 font-bold flex items-center gap-1 animate-pulse">
                                                        <Clock size={12} className="shrink-0" />
                                                        Awaiting Accept Link
                                                    </span>
                                                )}
                                            </div>
                                            {sched.notes && (
                                                <div className="bg-white p-2 rounded-lg border border-slate-100/50 text-[11px] text-slate-400 font-medium italic mt-2">
                                                    "{sched.notes}"
                                                </div>
                                            )}
                                        </div>
                                    </div>
                                ))}

                                {selectedDateSchedules.length === 0 && (
                                    <div className="py-16 text-center text-slate-400 flex flex-col items-center justify-center">
                                        <BookOpen size={48} className="text-slate-200 mb-3" />
                                        <p className="text-xs font-semibold">No classes scheduled for this date.</p>
                                        <button 
                                            onClick={handleOpenAddModal}
                                            className="mt-4 px-4 py-2 border border-dashed border-sky-500 text-sky-500 hover:bg-sky-500/5 text-xs font-bold rounded-xl transition-all"
                                        >
                                            + Add First Class
                                        </button>
                                    </div>
                                )}
                            </div>
                        </div>

                    </div>

                    {/* Lecturers availability overview (below split screen) */}
                    <div className="bg-white p-6 rounded-3xl border border-slate-100 shadow-sm mt-8">
                        <div className="mb-6">
                            <h2 className="text-lg font-extrabold text-slate-900">Tech Staff Availability</h2>
                            <p className="text-slate-400 text-xs mt-0.5">Quick summary of staff members who are taking classes vs who are free.</p>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                            {techStaffList.map(staff => {
                                const staffClasses = schedules.filter(s => s.staff_id === staff.id && s.status === 'assigned' && s.start_date === selectedDateStr);
                                const isFree = staffClasses.length === 0;

                                return (
                                    <div key={staff.id} className="p-5 border border-slate-100 rounded-2xl bg-slate-50/50 hover:shadow-md transition-all relative overflow-hidden">
                                        <span className={cn(
                                            "absolute top-4 right-4 text-[10px] font-bold px-2 py-0.5 rounded-full border",
                                            isFree 
                                                ? "bg-emerald-50 text-emerald-700 border-emerald-100"
                                                : "bg-amber-50 text-amber-700 border-amber-100"
                                        )}>
                                            {isFree ? "Free" : `Taking ${staffClasses.length} Class(es)`}
                                        </span>

                                        <div className="flex items-center gap-3 mb-4">
                                            <div className="h-10 w-10 bg-sky-50 text-sky-600 border border-sky-100 font-bold text-sm uppercase rounded-xl flex items-center justify-center shrink-0">
                                                {staff.name ? staff.name.charAt(0) : '?'}
                                            </div>
                                            <div>
                                                <h3 className="font-bold text-slate-900 text-sm">{staff.name}</h3>
                                                <p className="text-[10px] text-slate-400 font-medium truncate max-w-[140px]">{staff.email}</p>
                                            </div>
                                        </div>



                                        <div className="text-xs text-slate-500 font-medium flex items-center gap-1.5">
                                            <Clock size={12} className="text-slate-400" />
                                            Shift: {staff.shift_start ? staff.shift_start.slice(0, 5) : '10:00'} - {staff.shift_end ? staff.shift_end.slice(0, 5) : '18:00'}
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    </div>
                </>
            ) : (
                /* Student Assignment Table View */
                <div className="bg-white p-6 rounded-3xl border border-slate-100 shadow-sm animate-fadeIn">
                    <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 mb-6 pb-4 border-b border-slate-100">
                        <div>
                            <h2 className="text-xl font-extrabold text-slate-900">Student Class Assignments</h2>
                            <p className="text-slate-500 text-xs mt-0.5 font-semibold">List of all students. Select a staff member from the dropdown to assign them.</p>
                        </div>
                        
                        {/* Table Search Input */}
                        <div className="relative w-full sm:w-72">
                            <Search className="absolute left-3 top-2.5 text-slate-400" size={16} />
                            <input 
                                type="text" 
                                value={searchQuery}
                                onChange={e => setSearchQuery(e.target.value)}
                                placeholder="Search students, courses, staff..."
                                className="w-full pl-10 pr-4 py-2 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-sky-500/20 focus:border-sky-500 text-sm font-semibold text-slate-800 placeholder-slate-400"
                            />
                        </div>
                    </div>

                    <div className="overflow-x-auto rounded-2xl border border-slate-100">
                        <table className="w-full text-left border-collapse">
                            <thead>
                                <tr className="bg-slate-50/70 text-[11px] font-black text-slate-400 uppercase tracking-widest border-b border-slate-100">
                                    <th className="py-4 px-6">Student</th>
                                    <th className="py-4 px-6">Course</th>
                                    <th className="py-4 px-6 text-center">Assign Status</th>
                                    <th className="py-4 px-6">Assign To</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100 text-sm font-semibold text-slate-700">
                                {assignmentSchedules.map(sched => {
                                    const isAssigned = sched.status === 'assigned';
                                    
                                    return (
                                        <tr key={sched.id} className="hover:bg-slate-50/40 transition-colors group">
                                            <td className="py-4 px-6">
                                                <div>
                                                    <div className="font-extrabold text-slate-900">{sched.student_name}</div>
                                                    <div className="text-[11px] text-slate-400 mt-0.5 flex flex-wrap gap-x-2 gap-y-0.5">
                                                        {sched.start_date && (
                                                            <span className="flex items-center gap-1 font-bold">
                                                                <CalendarIcon size={10} className="text-slate-300" />
                                                                {sched.start_date}
                                                            </span>
                                                        )}
                                                        {sched.time_slot && (
                                                            <span className="flex items-center gap-1 font-bold">
                                                                <Clock size={10} className="text-slate-300" />
                                                                {sched.time_slot}
                                                            </span>
                                                        )}
                                                    </div>
                                                </div>
                                            </td>
                                            <td className="py-4 px-6">
                                                <span className="text-xs font-bold text-sky-600 bg-sky-50 border border-sky-100 px-2.5 py-1 rounded-md tracking-wide">
                                                    {sched.course}
                                                </span>
                                            </td>
                                            <td className="py-4 px-6 text-center">
                                                <span className={cn(
                                                    "inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold border",
                                                    isAssigned 
                                                        ? "bg-emerald-50 text-emerald-700 border-emerald-100" 
                                                        : "bg-amber-50 text-amber-700 border-amber-100 animate-pulse"
                                                )}>
                                                    {isAssigned ? (
                                                        <>
                                                            <CheckCircle2 size={12} className="text-emerald-500" />
                                                            Assigned
                                                        </>
                                                    ) : (
                                                        <>
                                                            <Clock size={12} className="text-amber-500" />
                                                            Pending Staff
                                                        </>
                                                    )}
                                                </span>
                                            </td>
                                            <td className="py-4 px-6">
                                                <div className="flex items-center gap-2">
                                                    <select
                                                        value={sched.staff_id || ""}
                                                        onChange={(e) => handleDirectAssign(sched.id, e.target.value)}
                                                        className="flex-1 bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs font-bold text-slate-700 focus:outline-none focus:ring-2 focus:ring-sky-500/20 focus:border-sky-500 cursor-pointer hover:border-slate-300 transition-all"
                                                    >
                                                        <option value="">Select Lecturer...</option>
                                                        {techStaffList.map(staff => (
                                                            <option key={staff.id} value={staff.id}>
                                                                {staff.name}
                                                            </option>
                                                        ))}
                                                    </select>
                                                    <button 
                                                        onClick={() => handleOpenEditModal(sched)}
                                                        className="p-2 border border-slate-200 bg-white hover:bg-slate-50 rounded-lg text-slate-500 hover:text-blue-600 transition-all hover:shadow-sm"
                                                        title="Schedule Details & Notes"
                                                    >
                                                        <Edit size={13} />
                                                    </button>
                                                </div>
                                            </td>
                                        </tr>
                                    );
                                })}

                                {assignmentSchedules.length === 0 && (
                                    <tr>
                                        <td colSpan={4} className="py-16 text-center text-slate-400">
                                            <BookOpen size={48} className="text-slate-200 mb-3 mx-auto" />
                                            <p className="text-xs font-semibold">No student schedules found matching your query.</p>
                                        </td>
                                    </tr>
                                )}
                            </tbody>
                        </table>
                    </div>
                </div>
            )}

            {/* SCHEDULE ADD/EDIT MODAL */}
            {isModalOpen && (
                <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-[100] p-4 backdrop-blur-sm">
                    <div className="bg-white rounded-2xl shadow-xl w-full max-w-lg overflow-hidden animate-fadeIn">
                        
                        <div className="p-6 border-b border-slate-100 flex justify-between items-center bg-sky-50/30">
                            <h2 className="text-xl font-bold text-sky-900">{editingSchedule ? 'Edit Timetable Schedule' : 'Add New Student Timetable'}</h2>
                            <button onClick={() => setIsModalOpen(false)} className="text-slate-400 hover:text-slate-600"><XCircle size={24} /></button>
                        </div>

                        <form onSubmit={handleFormSubmit} className="p-6 space-y-4">
                            <div>
                                <div className="flex items-center justify-between h-5 mb-2">
                                    <label className="text-xs font-bold text-slate-500 uppercase tracking-wider">Student Name</label>
                                </div>
                                <div className="relative flex items-center">
                                    <User className="absolute left-4 text-slate-400 pointer-events-none" size={18} />
                                    <input 
                                        type="text" 
                                        name="studentName" 
                                        required 
                                        value={formData.studentName} 
                                        onChange={handleInputChange} 
                                        disabled={isStudentFieldsDisabled}
                                        className={cn(
                                            "w-full pl-11 pr-4 h-12 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-sky-500/20 focus:border-sky-500 text-sm font-semibold text-slate-800 transition-all bg-white hover:border-slate-300 placeholder:text-slate-400/80",
                                            isStudentFieldsDisabled && "bg-slate-100 text-slate-500 cursor-not-allowed border-slate-200"
                                        )} 
                                        placeholder="e.g. Dinesh Kumar" 
                                    />
                                </div>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                <div>
                                    <div className="flex items-center justify-between h-5 mb-2">
                                        <label className="text-xs font-bold text-slate-500 uppercase tracking-wider">Course / Technology</label>
                                    </div>
                                    <select 
                                        name="course" 
                                        value={formData.course} 
                                        onChange={handleInputChange} 
                                        disabled={isStudentFieldsDisabled}
                                        className={cn(
                                            "w-full px-4 h-12 border border-slate-200 bg-white rounded-xl focus:outline-none focus:ring-2 focus:ring-sky-500/20 focus:border-sky-500 text-sm font-semibold cursor-pointer text-slate-800 hover:border-slate-300 transition-all",
                                            isStudentFieldsDisabled && "bg-slate-100 text-slate-500 cursor-not-allowed border-slate-200"
                                        )}
                                    >
                                        {courseOptions.map(cName => (
                                            <option key={cName} value={cName}>{cName}</option>
                                        ))}
                                    </select>
                                </div>

                                <div>
                                    <div className="flex items-center justify-between h-5 mb-2">
                                        <label className="text-xs font-bold text-slate-500 uppercase tracking-wider">Assign Lecturer</label>
                                        <span className="text-[10px] text-slate-400 font-semibold uppercase tracking-wider">Optional</span>
                                    </div>
                                    <select 
                                        name="staff_id" 
                                        value={formData.staff_id} 
                                        onChange={handleInputChange} 
                                        className="w-full px-4 h-12 border border-slate-200 bg-white rounded-xl focus:outline-none focus:ring-2 focus:ring-sky-500/20 focus:border-sky-500 text-sm font-semibold cursor-pointer text-slate-800 hover:border-slate-300 transition-all"
                                    >
                                        <option value="">Awaiting Mail Acceptance</option>
                                        {techStaffList.map(emp => (
                                            <option key={emp.id} value={emp.id}>{emp.name}</option>
                                        ))}
                                    </select>
                                </div>
                            </div>

                            <div>
                                <div className="flex items-center justify-between h-5 mb-2">
                                    <label className="text-xs font-bold text-slate-500 uppercase tracking-wider">Start Date</label>
                                </div>
                                <input 
                                    type="date" 
                                    name="start_date" 
                                    value={formData.start_date} 
                                    onChange={handleInputChange} 
                                    className="w-full px-4 h-12 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-sky-500/20 focus:border-sky-500 text-sm font-semibold text-slate-800 bg-white hover:border-slate-300 transition-all" 
                                />
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                <div>
                                    <div className="flex items-center justify-between h-5 mb-2">
                                        <label className="text-xs font-bold text-slate-500 uppercase tracking-wider">Start Time</label>
                                    </div>
                                    <input 
                                        type="time" 
                                        value={startTime} 
                                        onChange={(e) => setStartTime(e.target.value)} 
                                        className="w-full px-4 h-12 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-sky-500/20 focus:border-sky-500 text-sm font-semibold text-slate-800 bg-white hover:border-slate-300 transition-all cursor-pointer" 
                                    />
                                </div>

                                <div>
                                    <div className="flex justify-between items-center h-5 mb-2">
                                        <label className="text-xs font-bold text-slate-500 uppercase tracking-wider">End Time</label>
                                        {computedDuration && computedDuration !== 'Invalid range' && (
                                            <span className="text-[10px] text-sky-600 bg-sky-50 border border-sky-100 px-2.5 py-0.5 rounded-md font-bold tracking-wide animate-pulse">
                                                {computedDuration}
                                            </span>
                                        )}
                                    </div>
                                    <input 
                                        type="time" 
                                        value={endTime} 
                                        onChange={(e) => setEndTime(e.target.value)} 
                                        className={cn(
                                            "w-full px-4 h-12 border rounded-xl focus:outline-none focus:ring-2 focus:ring-sky-500/20 focus:border-sky-500 text-sm font-semibold text-slate-800 bg-white hover:border-slate-300 transition-all cursor-pointer",
                                            computedDuration === 'Invalid range' ? "border-red-300 focus:ring-red-500/20 focus:border-red-500" : "border-slate-200"
                                        )}
                                    />
                                </div>
                            </div>

                            <div>
                                <div className="flex items-center justify-between h-5 mb-2">
                                    <label className="text-xs font-bold text-slate-500 uppercase tracking-wider">Timetable Notes</label>
                                </div>
                                <textarea 
                                    name="notes" 
                                    value={formData.notes} 
                                    onChange={handleInputChange} 
                                    rows="3" 
                                    placeholder="Add any specific details regarding rooms, online meeting URLs, syllabus, etc." 
                                    className="w-full px-4 py-3 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-sky-500/20 focus:border-sky-500 text-sm font-semibold text-slate-800 resize-none bg-white hover:border-slate-300 transition-all placeholder:text-slate-400/80 min-h-[96px]"
                                />
                            </div>

                            <div className="flex justify-end space-x-3 pt-4 border-t border-slate-100">
                                <button 
                                    type="button" 
                                    onClick={() => setIsModalOpen(false)} 
                                    className="px-6 h-12 flex items-center justify-center text-slate-500 hover:text-slate-700 hover:bg-slate-50 rounded-xl transition-all font-semibold text-sm border border-slate-200 hover:border-slate-300"
                                >
                                    Cancel
                                </button>
                                <button 
                                    type="submit" 
                                    className="px-6 h-12 flex items-center justify-center bg-sky-600 hover:bg-sky-700 text-white rounded-xl font-bold transition-all shadow-md hover:shadow-lg text-sm"
                                >
                                    {editingSchedule ? 'Save Changes' : 'Publish & Dispatch Mail'}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* CUSTOM CONFIRMATION DIALOG */}
            {confirmDialog.isOpen && (
                <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-[110] p-4 backdrop-blur-sm">
                    <div className="bg-white rounded-2xl shadow-xl w-full max-w-sm overflow-hidden animate-fadeIn border border-slate-100">
                        <div className="p-6 text-center space-y-4">
                            <div className="w-12 h-12 rounded-full bg-red-50 border border-red-100 flex items-center justify-center mx-auto text-red-500">
                                <Trash2 size={24} />
                            </div>
                            <div className="space-y-1">
                                <h3 className="font-extrabold text-slate-900 text-lg">{confirmDialog.title}</h3>
                                <p className="text-slate-500 text-xs font-semibold">{confirmDialog.message}</p>
                            </div>
                        </div>
                        <div className="flex border-t border-slate-100 text-sm font-semibold">
                            <button 
                                onClick={() => setConfirmDialog(prev => ({ ...prev, isOpen: false }))}
                                className="flex-1 py-4 hover:bg-slate-50 text-slate-500 border-r border-slate-100 transition-colors"
                            >
                                Cancel
                            </button>
                            <button 
                                onClick={confirmDialog.onConfirm}
                                className="flex-1 py-4 hover:bg-red-50 text-red-600 transition-colors font-bold"
                            >
                                Delete
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* CUSTOM NOTIFICATION TOAST */}
            {notification.isOpen && (
                <div className="fixed bottom-6 right-6 z-[120] animate-slideUp">
                    <div className={cn(
                        "flex items-center gap-3 px-5 py-3.5 rounded-2xl border shadow-xl text-sm font-semibold pr-8 relative min-w-[280px]",
                        notification.type === 'success' ? "bg-emerald-50 border-emerald-100 text-emerald-800" :
                        notification.type === 'error' ? "bg-red-50 border-red-100 text-red-800" :
                        "bg-sky-50 border-sky-100 text-sky-800"
                    )}>
                        {notification.type === 'success' ? (
                            <CheckCircle2 className="text-emerald-500 shrink-0" size={18} />
                        ) : notification.type === 'error' ? (
                            <XCircle className="text-red-500 shrink-0" size={18} />
                        ) : (
                            <AlertCircle className="text-sky-500 shrink-0" size={18} />
                        )}
                        <p>{notification.message}</p>
                        <button 
                            onClick={() => setNotification(prev => ({ ...prev, isOpen: false }))}
                            className="absolute top-3 right-3 text-slate-400 hover:text-slate-600"
                        >
                            <XCircle size={14} />
                        </button>
                    </div>
                </div>
            )}

            <style dangerouslySetInnerHTML={{__html: `
                @keyframes slideUp {
                    from { transform: translateY(100px); opacity: 0; }
                    to { transform: translateY(0); opacity: 1; }
                }
                .animate-slideUp {
                    animation: slideUp 0.3s cubic-bezier(0.16, 1, 0.3, 1) forwards;
                }
            `}} />
        </div>
    );
};

export default TechTeamPortal;
