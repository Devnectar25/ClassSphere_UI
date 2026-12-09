import type { MockCategoryDataset } from './types';

export const KARATE_MOCK: MockCategoryDataset = {
    category: 'karate',
    dashboard: {
        heroTitle: '12 karateka eligible for grading',
        heroSubtitle: 'Winter Kyu Belt Grading is scheduled for Sunday, 20 Dec. Review attendance & kata readiness.',
        heroCtaLabel: 'Open Belt Grading',
        heroCtaRoute: '/dashboard/belt-grading',
        cards: [
            { label: 'Fees Collected', value: '₹1,86,000', delta: '+11% vs last month', tone: 'emerald' },
            { label: 'Pending Dues', value: '₹18,000', delta: '6 invoices due', tone: 'amber' },
            { label: 'Active Karateka', value: '96', delta: '12 grading-ready', tone: 'indigo' },
            { label: 'Dojo Classes Today', value: '5', delta: '2 sensei on mat', tone: 'cyan' },
        ],
        feeTrend: [
            { month: 'Jul', collected: 152000, pending: 21000 },
            { month: 'Aug', collected: 160000, pending: 19000 },
            { month: 'Sep', collected: 168000, pending: 16000 },
            { month: 'Oct', collected: 174000, pending: 20000 },
            { month: 'Nov', collected: 179000, pending: 17500 },
            { month: 'Dec', collected: 186000, pending: 18000 },
        ],
        breakdownTitle: 'Karateka by Belt',
        breakdown: [
            { name: 'White / Yellow', count: 34 },
            { name: 'Orange / Green', count: 28 },
            { name: 'Blue / Purple', count: 18 },
            { name: 'Brown Belt', count: 10 },
            { name: 'Black Dan', count: 6 },
        ],
        todaySessionsTitle: "Today's Dojo Classes",
        todaySessions: [
            { id: 'kc1', title: 'Little Dragons White-Yellow', time: '04:30 – 05:30 PM', instructor: 'Sensei Kenji Rao', room: 'Main Dojo Mat 1', count: '18/20 karateka' },
            { id: 'kc2', title: 'Shotokan Kata & Bunkai', time: '05:45 – 07:00 PM', instructor: 'Sensei Harish Shetty', room: 'Main Dojo Mat 1', count: '22/24 karateka' },
            { id: 'kc3', title: 'Kumite Sparring Squad', time: '07:15 – 08:30 PM', instructor: 'Sensei Kenji Rao', room: 'Mat 2 (Padded)', count: '14/16 karateka' },
        ],
        upcomingTitle: 'Upcoming Gradings & Tournaments',
        upcomingItems: [
            { id: 'ku1', title: 'Winter Kyu Belt Grading', date: 'Sun, 20 Dec • 09:00 AM', meta: '12 Eligible • Main Dojo', status: 'Ready' },
            { id: 'ku2', title: 'All-India Shotokan Open', date: 'Sat, 26 Dec • 08:30 AM', meta: 'Kata & Kumite • Koramangala Indoor', status: 'Entries Open' },
        ],
    },
    sections: {
        branches: [
            { id: 'kb1', name: 'Koramangala Honbu Dojo', code: 'DOJO-01', address: '80 Feet Rd, Koramangala', phone: '+91 98452 11001', manager: 'Sensei Kenji Rao', athletes: 62, facilities: 2, status: 'Active' },
            { id: 'kb2', name: 'Whitefield Tatami Studio', code: 'DOJO-02', address: 'ITPL Main Rd, Whitefield', phone: '+91 98452 11002', manager: 'Sensei Harish Shetty', athletes: 34, facilities: 1, status: 'Active' },
        ],
        programs: [
            { id: 'kp1', name: 'Kids Shotokan Foundation', style: 'Shotokan', beltRange: 'White → Green', ageGroup: '6–11 yrs', classType: 'Group Dojo', sensei: 'Sensei Kenji Rao', schedule: 'Tue/Thu/Sat 4:30 PM', fee: '₹2,400/mo', enrolled: 24, capacity: 25, status: 'Active' },
            { id: 'kp2', name: 'Intermediate Kata & Kumite', style: 'Shotokan', beltRange: 'Blue → Brown', ageGroup: '12–17 yrs', classType: 'Squad', sensei: 'Sensei Harish Shetty', schedule: 'Mon/Wed/Fri 5:45 PM', fee: '₹3,000/mo', enrolled: 19, capacity: 22, status: 'Active' },
            { id: 'kp3', name: 'Adult Kyokushin & Self-Defence', style: 'Kyokushin', beltRange: 'All Belts', ageGroup: '18+ yrs', classType: 'Evening Conditioning', sensei: 'Sensei Priya Nair', schedule: 'Mon/Wed/Fri 7:30 PM', fee: '₹3,200/mo', enrolled: 16, capacity: 20, status: 'Active' },
            { id: 'kp4', name: 'Black Belt Dan Prep', style: 'Shotokan', beltRange: 'Brown → 1st Dan', ageGroup: '14+ yrs', classType: 'Masterclass', sensei: 'Sensei Kenji Rao', schedule: 'Sat/Sun 7:00 AM', fee: '₹4,000/mo', enrolled: 10, capacity: 12, status: 'Active' },
        ],
        batches: [
            { id: 'kd1', session: 'Little Dragons White-Yellow', program: 'Kids Shotokan Foundation', sensei: 'Sensei Kenji Rao', facility: 'Main Dojo Mat 1', day: 'Tue / Thu / Sat', time: '04:30 – 05:30 PM', karateka: '18 / 20', status: 'On Track' },
            { id: 'kd2', session: 'Kata & Bunkai Intermediate', program: 'Intermediate Kata & Kumite', sensei: 'Sensei Harish Shetty', facility: 'Main Dojo Mat 1', day: 'Mon / Wed / Fri', time: '05:45 – 07:00 PM', karateka: '22 / 24', status: 'On Track' },
            { id: 'kd3', session: 'Kumite Sparring Squad', program: 'Black Belt Dan Prep', sensei: 'Sensei Kenji Rao', facility: 'Mat 2', day: 'Sat / Sun', time: '07:00 – 08:30 AM', karateka: '14 / 16', status: 'On Track' },
        ],
        students: [
            { id: 'ks1', name: 'Riya Deshpande', age: 11, style: 'Shotokan', belt: 'Green Belt', timeAtBelt: '7 months', attendance: '95%', feeStatus: 'Paid' },
            { id: 'ks2', name: 'Arjun Kulkarni', age: 14, style: 'Shotokan', belt: 'Brown Belt', timeAtBelt: '11 months', attendance: '92%', feeStatus: 'Paid' },
            { id: 'ks3', name: 'Tanvi Bhat', age: 9, style: 'Shotokan', belt: 'Yellow Belt', timeAtBelt: '5 months', attendance: '89%', feeStatus: 'Due' },
            { id: 'ks4', name: 'Siddharth Menon', age: 16, style: 'Shotokan', belt: 'Blue Belt', timeAtBelt: '8 months', attendance: '96%', feeStatus: 'Paid' },
            { id: 'ks5', name: 'Neha Joshi', age: 22, style: 'Kyokushin', belt: 'Orange Belt', timeAtBelt: '6 months', attendance: '87%', feeStatus: 'Paid' },
            { id: 'ks6', name: 'Devansh Patel', age: 13, style: 'Shotokan', belt: 'Purple Belt', timeAtBelt: '9 months', attendance: '93%', feeStatus: 'Paid' },
        ],
        guardians: [
            { id: 'kg1', name: 'Meenakshi Deshpande', phone: '+91 98801 33001', email: 'meenakshi@example.in', linked: 'Riya Deshpande (Green Belt)', relation: 'Mother' },
            { id: 'kg2', name: 'Prakash Kulkarni', phone: '+91 98801 33002', email: 'prakash.k@example.in', linked: 'Arjun Kulkarni (Brown Belt)', relation: 'Father' },
        ],
        staff: [
            { id: 'kst1', name: 'Sensei Kenji Rao', specialty: '5th Dan Shotokan • Chief Instructor', branch: 'Koramangala Honbu Dojo', phone: '+91 99002 10001', activeClasses: 3, status: 'Active' },
            { id: 'kst2', name: 'Sensei Harish Shetty', specialty: '3rd Dan Shotokan • Kata Coach', branch: 'Whitefield Tatami Studio', phone: '+91 99002 10002', activeClasses: 2, status: 'Active' },
            { id: 'kst3', name: 'Sensei Priya Nair', specialty: '2nd Dan Kyokushin • Self-Defence', branch: 'Koramangala Honbu Dojo', phone: '+91 99002 10003', activeClasses: 2, status: 'Active' },
        ],
        beltRanks: [
            { id: 'br1', rank: 1, belt: 'White Belt', kyu: '10th Kyu', minMonths: '3 months', requiredKata: 'Kihon Basics' },
            { id: 'br2', rank: 2, belt: 'Yellow Belt', kyu: '9th Kyu', minMonths: '4 months', requiredKata: 'Taikyoku Shodan' },
            { id: 'br3', rank: 3, belt: 'Orange Belt', kyu: '8th Kyu', minMonths: '4 months', requiredKata: 'Heian Shodan' },
            { id: 'br4', rank: 4, belt: 'Green Belt', kyu: '7th Kyu', minMonths: '6 months', requiredKata: 'Heian Nidan' },
            { id: 'br5', rank: 5, belt: 'Blue Belt', kyu: '6th Kyu', minMonths: '6 months', requiredKata: 'Heian Sandan' },
            { id: 'br6', rank: 6, belt: 'Purple Belt', kyu: '4th Kyu', minMonths: '8 months', requiredKata: 'Heian Yondan' },
            { id: 'br7', rank: 7, belt: 'Brown Belt', kyu: '1st–3rd Kyu', minMonths: '10 months', requiredKata: 'Bassai Dai' },
            { id: 'br8', rank: 8, belt: 'Black Belt', kyu: '1st Dan+', minMonths: '18 months', requiredKata: 'Kanku Dai' },
        ],
        beltGrading: [
            { id: 'bg1', karateka: 'Riya Deshpande', currentBelt: 'Green Belt', targetBelt: 'Blue Belt', attendance: '95%', sensei: 'Sensei Kenji Rao', result: 'Eligible' },
            { id: 'bg2', karateka: 'Tanvi Bhat', currentBelt: 'Yellow Belt', targetBelt: 'Orange Belt', attendance: '89%', sensei: 'Sensei Kenji Rao', result: 'Eligible' },
            { id: 'bg3', karateka: 'Siddharth Menon', currentBelt: 'Blue Belt', targetBelt: 'Purple Belt', attendance: '96%', sensei: 'Sensei Harish Shetty', result: 'Eligible' },
            { id: 'bg4', karateka: 'Arjun Kulkarni', currentBelt: 'Brown Belt', targetBelt: 'Black Belt', attendance: '92%', sensei: 'Sensei Kenji Rao', result: 'Eligible' },
        ],
        tournaments: [
            { id: 'kt1', name: 'All-India Shotokan Open', eventType: 'Kata & Kumite', date: '2026-12-26', venue: 'Koramangala Indoor', medalsWon: '4 Gold, 3 Silver', status: 'Entries Open' },
            { id: 'kt2', name: 'South Zone Inter-Dojo Cup', eventType: 'Team Kumite', date: '2026-11-15', venue: 'Mysuru', medalsWon: '6 Gold, 5 Bronze', status: 'Completed' },
        ],
        uniforms: [
            { id: 'ku1', item: 'Heavyweight Cotton Gi (White)', size: '140cm / 160cm', stock: 28, issued: 19, price: '₹1,850', status: 'In Stock' },
            { id: 'ku2', item: 'WKF Approved Shin & Instep Guards', size: 'M / L', stock: 14, issued: 10, price: '₹1,400', status: 'In Stock' },
            { id: 'ku3', item: 'Kumite Chest Protector', size: 'S / M', stock: 8, issued: 6, price: '₹2,200', status: 'Low Stock' },
        ],
        attendance: [
            { id: 'ka1', karateka: 'Riya Deshpande', class: 'Kata & Bunkai Intermediate', date: '2026-12-08', status: 'Present' },
            { id: 'ka2', karateka: 'Arjun Kulkarni', class: 'Kumite Sparring Squad', date: '2026-12-08', status: 'Present' },
            { id: 'ka3', karateka: 'Tanvi Bhat', class: 'Little Dragons White-Yellow', date: '2026-12-08', status: 'Present' },
        ],
        fees: [
            { id: 'kf1', name: 'Junior Dojo Monthly', billing: 'Monthly', amount: '₹2,400', features: '3 classes/week + dojo access', activeCount: 42 },
            { id: 'kf2', name: 'Quarterly Squad & Grading', billing: 'Quarterly', amount: '₹7,200', features: 'Unlimited classes + 1 grading fee', activeCount: 38 },
        ],
        invoices: [
            { id: 'INV-KR-201', karateka: 'Riya Deshpande', plan: 'Quarterly Squad', amount: '₹7,200', dueDate: '2026-12-05', status: 'Paid' },
            { id: 'INV-KR-202', karateka: 'Tanvi Bhat', plan: 'Junior Dojo Monthly', amount: '₹2,400', dueDate: '2026-12-10', status: 'Due' },
        ],
        certificates: [
            { id: 'kc1', karateka: 'Riya Deshpande', title: '7th Kyu Green Belt Certificate', issuedOn: '2026-05-12', sensei: 'Sensei Kenji Rao', status: 'Issued' },
            { id: 'kc2', karateka: 'Arjun Kulkarni', title: '1st Kyu Brown Belt Certificate', issuedOn: '2026-01-18', sensei: 'Sensei Kenji Rao', status: 'Issued' },
        ],
        reports: [
            { id: 'kr1', metric: 'Grading Pass Rate', value: '94%', period: 'Last 2 Gradings', trend: '+3%' },
            { id: 'kr2', metric: 'Average Mat Attendance', value: '91.5%', period: 'December 2026', trend: '+1.8%' },
        ],
        settings: [
            { id: 'kset1', key: 'Belt Ladder', value: 'White → Yellow → Orange → Green → Blue → Purple → Brown → Black Dan', group: 'Dojo Rules' },
            { id: 'kset2', key: 'Min Attendance for Grading', value: '85%', group: 'Grading Rules' },
        ],
    },
};
