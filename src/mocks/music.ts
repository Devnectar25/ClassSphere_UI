import type { MockCategoryDataset } from './types';

export const MUSIC_MOCK: MockCategoryDataset = {
    category: 'music',
    dashboard: {
        heroTitle: '9 lesson packs about to run out',
        heroSubtitle: 'Learners with ≤ 2 lessons remaining in their pack. Send top-up links before their next weekly slot.',
        heroCtaLabel: 'Review Lesson Packs',
        heroCtaRoute: '/dashboard/fees',
        cards: [
            { label: 'Fees Collected', value: '₹1,64,000', delta: '+9% vs last month', tone: 'emerald' },
            { label: 'Pending Dues', value: '₹15,500', delta: '5 invoices due', tone: 'amber' },
            { label: 'Active Learners', value: '74', delta: '9 packs low', tone: 'indigo' },
            { label: 'Lessons Today', value: '22', delta: '1-on-1 & group slots', tone: 'cyan' },
        ],
        feeTrend: [
            { month: 'Jul', collected: 138000, pending: 14000 },
            { month: 'Aug', collected: 144000, pending: 16500 },
            { month: 'Sep', collected: 149000, pending: 13000 },
            { month: 'Oct', collected: 154000, pending: 17000 },
            { month: 'Nov', collected: 159000, pending: 14500 },
            { month: 'Dec', collected: 164000, pending: 15500 },
        ],
        breakdownTitle: 'Learners by Instrument',
        breakdown: [
            { name: 'Piano', count: 24 },
            { name: 'Guitar', count: 20 },
            { name: 'Vocals', count: 16 },
            { name: 'Violin', count: 8 },
            { name: 'Drums', count: 6 },
        ],
        todaySessionsTitle: "Today's Lesson Slots",
        todaySessions: [
            { id: 'ms1', title: '1-on-1 Classical Piano Grade 4', time: '04:00 – 04:45 PM', instructor: 'Nandini Rao', room: 'Room 1 (Upright Piano)', count: '1/1 learner' },
            { id: 'ms2', title: 'Acoustic & Fingerstyle Guitar', time: '05:00 – 06:00 PM', instructor: 'Rohan Nazareth', room: 'Room 3 (Ensemble)', count: '4/4 learners' },
            { id: 'ms3', title: 'Hindustani Classical Vocals', time: '06:15 – 07:15 PM', instructor: 'Pandit Vivek Joshi', room: 'Studio Tanpura', count: '6/6 learners' },
        ],
        upcomingTitle: 'Upcoming Recitals & Grade Exams',
        upcomingItems: [
            { id: 'mu1', title: 'Winter Acoustic Recital', date: 'Sat, 19 Dec • 05:30 PM', meta: '18 Performers • Conservatory Hall', status: 'Lineup Set' },
            { id: 'mu2', title: 'Trinity & ABRSM Practicals', date: 'Sun, 10 Jan • 09:00 AM', meta: '21 Candidates • Online & Center', status: 'Entries Submitted' },
        ],
    },
    sections: {
        branches: [
            { id: 'mb1', name: 'Malleshwaram Music Conservatory', code: 'MUS-01', address: '8th Cross, Malleshwaram', phone: '+91 98455 77001', manager: 'Nandini Rao', athletes: 48, facilities: 6, status: 'Active' },
            { id: 'mb2', name: 'HSR Sound & Rhythm Studio', code: 'MUS-02', address: '27th Main, HSR Layout', phone: '+91 98455 77002', manager: 'Rohan Nazareth', athletes: 26, facilities: 4, status: 'Active' },
        ],
        programs: [
            { id: 'mp1', name: 'Trinity Piano Graded Track', instrument: 'Piano', genre: 'Western Classical', grade: 'Initial – Grade 6', format: '1-on-1', lessonLength: '45 mins', fee: '₹7,200 / 12 pack', enrolled: 24, capacity: 28, status: 'Active' },
            { id: 'mp2', name: 'Rock & Fingerstyle Guitar', instrument: 'Guitar', genre: 'Contemporary / Rock', grade: 'Grade 1 – 5', format: 'Small Group (4)', lessonLength: '60 mins', fee: '₹4,800 / 8 pack', enrolled: 20, capacity: 24, status: 'Active' },
            { id: 'mp3', name: 'Hindustani & Semi-Classical Vocals', instrument: 'Vocals', genre: 'Hindustani Classical', grade: 'Prarambhik – Visharad', format: 'Group (6)', lessonLength: '60 mins', fee: '₹3,600 / mo', enrolled: 16, capacity: 18, status: 'Active' },
            { id: 'mp4', name: 'Carnatic Violin Ensemble', instrument: 'Violin', genre: 'Carnatic', grade: 'Level 1 – 4', format: '1-on-1', lessonLength: '45 mins', fee: '₹6,600 / 12 pack', enrolled: 8, capacity: 12, status: 'Active' },
        ],
        batches: [
            { id: 'ml1', slot: 'Tue 4:00 PM', instructor: 'Nandini Rao', instrument: 'Piano', learner: 'Aarohi Kulkarni', room: 'Room 1', status: 'Booked' },
            { id: 'ml2', slot: 'Tue 5:00 PM', instructor: 'Nandini Rao', instrument: 'Piano', learner: 'Open Slot', room: 'Room 1', status: 'Available' },
            { id: 'ml3', slot: 'Wed 5:00 PM', instructor: 'Rohan Nazareth', instrument: 'Guitar', learner: 'Group Batch (4/4)', room: 'Room 3', status: 'Booked' },
            { id: 'ml4', slot: 'Thu 6:00 PM', instructor: 'Pandit Vivek Joshi', instrument: 'Vocals', learner: 'Open Slot', room: 'Studio Tanpura', status: 'Available' },
        ],
        students: [
            { id: 'mst1', name: 'Aarohi Kulkarni', age: 12, instrument: 'Piano', grade: 'Grade 4', packBalance: '2 / 12', feeStatus: 'Due' },
            { id: 'mst2', name: 'Karan Mehta', age: 15, instrument: 'Guitar', grade: 'Grade 3', packBalance: '6 / 8', feeStatus: 'Paid' },
            { id: 'mst3', name: 'Ira Sengupta', age: 14, instrument: 'Vocals', grade: 'Madhyama 1', packBalance: '9 / 12', feeStatus: 'Paid' },
            { id: 'mst4', name: 'Neelakrishnan S', age: 11, instrument: 'Violin', grade: 'Level 2', packBalance: '1 / 12', feeStatus: 'Due' },
            { id: 'mst5', name: 'Tara Bhatia', age: 17, instrument: 'Drums', grade: 'Grade 5', packBalance: '8 / 12', feeStatus: 'Paid' },
        ],
        guardians: [
            { id: 'mg1', name: 'Smita Kulkarni', phone: '+91 98456 88001', email: 'smita.k@example.in', linked: 'Aarohi Kulkarni (Piano)', relation: 'Mother' },
            { id: 'mg2', name: 'Deepak Mehta', phone: '+91 98456 88002', email: 'deepak.m@example.in', linked: 'Karan Mehta (Guitar)', relation: 'Father' },
        ],
        staff: [
            { id: 'mf1', name: 'Nandini Rao', specialty: 'Piano • LTCL Trinity', branch: 'Malleshwaram Conservatory', phone: '+91 99004 10001', weeklySlots: 18, status: 'Active' },
            { id: 'mf2', name: 'Rohan Nazareth', specialty: 'Guitar & Music Production', branch: 'HSR Sound Studio', phone: '+91 99004 10002', weeklySlots: 16, status: 'Active' },
            { id: 'mf3', name: 'Pandit Vivek Joshi', specialty: 'Hindustani Vocals', branch: 'Malleshwaram Conservatory', phone: '+91 99004 10003', weeklySlots: 12, status: 'Active' },
        ],
        practiceLog: [
            { id: 'pl1', learner: 'Aarohi Kulkarni', piece: 'Bach Invention No. 4', minutes: '210 mins/wk', streak: '12 days', mentorNote: 'Keep left-hand tempo steady', status: 'Logged' },
            { id: 'pl2', learner: 'Karan Mehta', piece: 'Blackbird Fingerstyle', minutes: '165 mins/wk', streak: '7 days', mentorNote: 'Clean thumb independence', status: 'Logged' },
        ],
        gradeExams: [
            { id: 'mge1', exam: 'Trinity Piano Grade 4', board: 'Trinity College London', date: '2027-01-10', candidates: 11, status: 'Registered' },
            { id: 'mge2', exam: 'ABRSM Guitar Grade 3', board: 'ABRSM', date: '2027-01-24', candidates: 10, status: 'Prep Ongoing' },
        ],
        recitals: [
            { id: 'rc1', title: 'Winter Acoustic Recital', date: '2026-12-19', venue: 'Conservatory Hall', performers: 18, accompanist: 'Nandini Rao', status: 'Confirmed' },
            { id: 'rc2', title: 'Raga & Rhythm Evening', date: '2027-01-15', venue: 'HSR Studio', performers: 12, accompanist: 'Pandit Vivek Joshi', status: 'Planning' },
        ],
        instrumentRental: [
            { id: 'ir1', instrument: 'Yamaha P-125 Digital Piano', rentedTo: 'Aarohi Kulkarni', monthlyFee: '₹1,500/mo', dueBack: '2027-02-01', status: 'Rented' },
            { id: 'ir2', instrument: 'Fender Acoustic FA-125', rentedTo: 'Available in Vault', monthlyFee: '₹900/mo', dueBack: '—', status: 'Available' },
            { id: 'ir3', instrument: '4/4 Student Violin Kit', rentedTo: 'Neelakrishnan S', monthlyFee: '₹800/mo', dueBack: '2027-01-15', status: 'Rented' },
        ],
        attendance: [
            { id: 'ma1', learner: 'Aarohi Kulkarni', slot: 'Tue 4:00 PM Piano', date: '2026-12-08', packChange: '-1 lesson (2 left)', status: 'Present' },
            { id: 'ma2', learner: 'Karan Mehta', slot: 'Wed 5:00 PM Guitar', date: '2026-12-08', packChange: '-1 lesson (6 left)', status: 'Present' },
        ],
        fees: [
            { id: 'mfe1', name: '12-Lesson 1-on-1 Pack', billing: 'Per Pack', amount: '₹7,200', features: '12 × 45 min private lessons + recital', activeCount: 38 },
            { id: 'mfe2', name: '8-Lesson Group Pack', billing: 'Per Pack', amount: '₹4,800', features: '8 × 60 min ensemble lessons', activeCount: 24 },
        ],
        invoices: [
            { id: 'INV-MS-401', learner: 'Aarohi Kulkarni', plan: '12-Lesson Pack Renewal', amount: '₹7,200', dueDate: '2026-12-11', status: 'Due' },
            { id: 'INV-MS-402', learner: 'Karan Mehta', plan: '8-Lesson Group Pack', amount: '₹4,800', dueDate: '2026-12-02', status: 'Paid' },
        ],
        certificates: [
            { id: 'mc1', learner: 'Aarohi Kulkarni', title: 'Trinity Piano Grade 3 Merit', issuedOn: '2026-08-19', instructor: 'Nandini Rao', status: 'Issued' },
        ],
        reports: [
            { id: 'mr1', metric: 'Lesson Pack Utilization', value: '92%', period: 'Last 30 days', trend: '+3.4%' },
            { id: 'mr2', metric: 'Exam Distinction Rate', value: '78%', period: '2026 Cohort', trend: '+6%' },
        ],
        settings: [
            { id: 'mset1', key: 'Supported Instruments', value: 'Piano, Guitar, Vocals, Violin, Drums', group: 'Conservatory' },
            { id: 'mset2', key: 'Auto-deduct Pack on Attendance', value: 'Enabled (-1 lesson per Present)', group: 'Lesson Packs' },
        ],
    },
};
