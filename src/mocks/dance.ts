import type { MockCategoryDataset } from './types';

export const DANCE_MOCK: MockCategoryDataset = {
    category: 'dance',
    dashboard: {
        heroTitle: 'Annual Show rehearsals start Monday',
        heroSubtitle: '118 dancers across 6 batches are assigned to Winter Showcase 2026. Finalize costume fittings this week.',
        heroCtaLabel: 'View Performances',
        heroCtaRoute: '/dashboard/performances',
        cards: [
            { label: 'Fees Collected', value: '₹2,10,000', delta: '+12% vs last month', tone: 'emerald' },
            { label: 'Pending Dues', value: '₹24,000', delta: '8 invoices due', tone: 'amber' },
            { label: 'Active Students', value: '118', delta: '5 styles running', tone: 'indigo' },
            { label: 'Batches Today', value: '6', delta: 'Across 2 studios', tone: 'cyan' },
        ],
        feeTrend: [
            { month: 'Jul', collected: 175000, pending: 22000 },
            { month: 'Aug', collected: 184000, pending: 26000 },
            { month: 'Sep', collected: 190000, pending: 19000 },
            { month: 'Oct', collected: 198000, pending: 25000 },
            { month: 'Nov', collected: 204000, pending: 21000 },
            { month: 'Dec', collected: 210000, pending: 24000 },
        ],
        breakdownTitle: 'Students by Style',
        breakdown: [
            { name: 'Bharatanatyam', count: 36 },
            { name: 'Contemporary', count: 28 },
            { name: 'Hip-Hop', count: 26 },
            { name: 'Kathak', count: 16 },
            { name: 'Ballet', count: 12 },
        ],
        todaySessionsTitle: "Today's Dance Batches",
        todaySessions: [
            { id: 'dc1', title: 'Bharatanatyam Adavu & Abhinaya', time: '04:00 – 05:15 PM', instructor: 'Guru Kavitha Iyer', room: 'Studio A (Wood)', count: '18/20 students' },
            { id: 'dc2', title: 'Contemporary Floorwork', time: '05:30 – 06:45 PM', instructor: 'Choreographer Rhea Sen', room: 'Studio B (Mirrored)', count: '16/18 students' },
            { id: 'dc3', title: 'Hip-Hop Choreography Crew', time: '07:00 – 08:15 PM', instructor: 'Choreographer Zaid Khan', room: 'Studio B (Mirrored)', count: '20/22 students' },
        ],
        upcomingTitle: 'Upcoming Shows & Grade Exams',
        upcomingItems: [
            { id: 'du1', title: 'Winter Showcase Annual Show', date: 'Sun, 27 Dec • 06:00 PM', meta: 'Chowdiah Memorial Hall • 64 dancers', status: 'Rehearsals' },
            { id: 'du2', title: 'Trinity & ISTD Grade 4 Exam', date: 'Sat, 09 Jan • 10:00 AM', meta: '14 Candidates • Studio A', status: 'Registered' },
        ],
    },
    sections: {
        branches: [
            { id: 'db1', name: 'Sadashivanagar Dance Conservatory', code: 'DNC-01', address: '12th Main, Sadashivanagar', phone: '+91 98453 55001', manager: 'Guru Kavitha Iyer', athletes: 74, facilities: 3, status: 'Active' },
            { id: 'db2', name: 'Indiranagar Movement Loft', code: 'DNC-02', address: '12th Main, HAL 2nd Stage', phone: '+91 98453 55002', manager: 'Rhea Sen', athletes: 44, facilities: 2, status: 'Active' },
        ],
        programs: [
            { id: 'dp1', name: 'Bharatanatyam Kalakshetra Track', style: 'Bharatanatyam', level: 'Intermediate', ageGroup: '8–16 yrs', examBoard: 'Prayag Sangeet', choreographer: 'Guru Kavitha Iyer', schedule: 'Tue/Thu 4:00 PM', fee: '₹2,800/mo', enrolled: 18, capacity: 20, status: 'Active' },
            { id: 'dp2', name: 'Contemporary & Modern Fusion', style: 'Contemporary', level: 'Intermediate', ageGroup: '12–22 yrs', examBoard: 'ISTD', choreographer: 'Rhea Sen', schedule: 'Mon/Wed/Fri 5:30 PM', fee: '₹3,400/mo', enrolled: 16, capacity: 18, status: 'Active' },
            { id: 'dp3', name: 'Urban Hip-Hop & Groove', style: 'Hip-Hop', level: 'All Levels', ageGroup: '10–24 yrs', examBoard: 'Internal Crew', choreographer: 'Zaid Khan', schedule: 'Tue/Thu/Sat 7:00 PM', fee: '₹3,000/mo', enrolled: 20, capacity: 22, status: 'Active' },
            { id: 'dp4', name: 'Kathak Lucknow Gharana', style: 'Kathak', level: 'Beginner', ageGroup: '7–15 yrs', examBoard: 'Akhil Bharatiya', choreographer: 'Guru Kavitha Iyer', schedule: 'Sat/Sun 10:00 AM', fee: '₹2,600/mo', enrolled: 16, capacity: 18, status: 'Active' },
        ],
        batches: [
            { id: 'dbat1', session: 'Bharatanatyam Adavu Batch', program: 'Bharatanatyam Kalakshetra Track', choreographer: 'Guru Kavitha Iyer', facility: 'Studio A', day: 'Tue / Thu', time: '04:00 – 05:15 PM', students: '18 / 20', status: 'On Track' },
            { id: 'dbat2', session: 'Contemporary Floorwork', program: 'Contemporary & Modern Fusion', choreographer: 'Rhea Sen', facility: 'Studio B', day: 'Mon / Wed / Fri', time: '05:30 – 06:45 PM', students: '16 / 18', status: 'On Track' },
            { id: 'dbat3', session: 'Hip-Hop Performance Crew', program: 'Urban Hip-Hop & Groove', choreographer: 'Zaid Khan', facility: 'Studio B', day: 'Tue / Thu / Sat', time: '07:00 – 08:15 PM', students: '20 / 22', status: 'On Track' },
        ],
        students: [
            { id: 'ds1', name: 'Aditi Subramanian', age: 13, style: 'Bharatanatyam', level: 'Intermediate', grade: 'Grade 4', attendance: '96%', feeStatus: 'Paid' },
            { id: 'ds2', name: 'Maya Deshmukh', age: 16, style: 'Contemporary', level: 'Advanced', grade: 'ISTD Level 3', attendance: '93%', feeStatus: 'Paid' },
            { id: 'ds3', name: 'Nikhil Rao', age: 15, style: 'Hip-Hop', level: 'Intermediate', grade: 'Crew Lead', attendance: '90%', feeStatus: 'Due' },
            { id: 'ds4', name: 'Shruti Nair', age: 11, style: 'Kathak', level: 'Beginner', grade: 'Prarambhik', attendance: '94%', feeStatus: 'Paid' },
            { id: 'ds5', name: 'Zoya Merchant', age: 18, style: 'Contemporary', level: 'Advanced', grade: 'ISTD Level 4', attendance: '91%', feeStatus: 'Paid' },
        ],
        guardians: [
            { id: 'dg1', name: 'Latha Subramanian', phone: '+91 98454 66001', email: 'latha.s@example.in', linked: 'Aditi Subramanian', relation: 'Mother' },
            { id: 'dg2', name: 'Vikram Deshmukh', phone: '+91 98454 66002', email: 'vikram.d@example.in', linked: 'Maya Deshmukh', relation: 'Father' },
        ],
        staff: [
            { id: 'dst1', name: 'Guru Kavitha Iyer', specialty: 'Bharatanatyam & Kathak', branch: 'Sadashivanagar Conservatory', phone: '+91 99003 10001', activeBatches: 3, status: 'Active' },
            { id: 'dst2', name: 'Rhea Sen', specialty: 'Contemporary & Ballet', branch: 'Indiranagar Movement Loft', phone: '+91 99003 10002', activeBatches: 2, status: 'Active' },
            { id: 'dst3', name: 'Zaid Khan', specialty: 'Hip-Hop & Street Choreography', branch: 'Indiranagar Movement Loft', phone: '+91 99003 10003', activeBatches: 2, status: 'Active' },
        ],
        performances: [
            { id: 'pf1', event: 'Winter Showcase 2026', date: '2026-12-27', venue: 'Chowdiah Memorial Hall', participants: 64, rehearsals: 'Mon/Wed/Fri 6 PM', costumes: '58/64 Fitted', status: 'Rehearsals' },
            { id: 'pf2', event: 'Navarasa Classical Evening', date: '2027-01-18', venue: 'Seva Sadan', participants: 28, rehearsals: 'Sat 4 PM', costumes: '20/28 Fitted', status: 'Planning' },
        ],
        videoAssignments: [
            { id: 'va1', student: 'Aditi Subramanian', assignment: 'Alarippu Tala Sequence', submittedOn: '2026-12-06', rating: '4.8 / 5', feedback: 'Crisp mudras and steady aramandi posture', status: 'Reviewed' },
            { id: 'va2', student: 'Nikhil Rao', assignment: '8-Count Isolation Combo', submittedOn: '2026-12-07', rating: 'Pending', feedback: 'Awaiting choreographer review', status: 'Pending' },
        ],
        gradeExams: [
            { id: 'ge1', exam: 'ISTD Contemporary Grade 4', board: 'ISTD UK', date: '2027-01-09', candidates: 14, status: 'Registered' },
            { id: 'ge2', exam: 'Prayag Bharatanatyam Madhyama', board: 'Prayag Sangeet', date: '2027-02-14', candidates: 12, status: 'Prep Ongoing' },
        ],
        costumes: [
            { id: 'cs1', costume: 'Kanchipuram Bharatanatyam Set (Red/Gold)', size: 'S / M / L', stock: 24, assigned: 18, status: 'Ready' },
            { id: 'cs2', costume: 'Contemporary Flow Dress (Teal)', size: 'M / L', stock: 18, assigned: 15, status: 'In Alteration' },
        ],
        attendance: [
            { id: 'da1', student: 'Aditi Subramanian', batch: 'Bharatanatyam Adavu', date: '2026-12-08', status: 'Present' },
            { id: 'da2', student: 'Maya Deshmukh', batch: 'Contemporary Floorwork', date: '2026-12-08', status: 'Present' },
        ],
        fees: [
            { id: 'df1', name: 'Classical Monthly Plan', billing: 'Monthly', amount: '₹2,800', features: '2 classes/week + stage prep', activeCount: 52 },
            { id: 'df2', name: 'All-Style Studio Pass', billing: 'Quarterly', amount: '₹9,500', features: 'Any 2 styles + rehearsal access', activeCount: 44 },
        ],
        invoices: [
            { id: 'INV-DN-301', student: 'Aditi Subramanian', plan: 'Classical Monthly', amount: '₹2,800', dueDate: '2026-12-05', status: 'Paid' },
            { id: 'INV-DN-302', student: 'Nikhil Rao', plan: 'Urban Hip-Hop', amount: '₹3,000', dueDate: '2026-12-10', status: 'Due' },
        ],
        certificates: [
            { id: 'dcrt1', student: 'Maya Deshmukh', title: 'ISTD Contemporary Grade 3 Distinction', issuedOn: '2026-10-22', choreographer: 'Rhea Sen', status: 'Issued' },
        ],
        reports: [
            { id: 'dr1', metric: 'Show Rehearsal Attendance', value: '93%', period: 'Winter Showcase', trend: '+5%' },
            { id: 'dr2', metric: 'Video Assignment Completion', value: '88%', period: 'Last 14 days', trend: '+4%' },
        ],
        settings: [
            { id: 'dset1', key: 'Supported Dance Styles', value: 'Bharatanatyam, Kathak, Contemporary, Hip-Hop, Ballet', group: 'Curriculum' },
            { id: 'dset2', key: 'Exam Boards', value: 'ISTD, Trinity, Prayag Sangeet', group: 'Certification' },
        ],
    },
};
