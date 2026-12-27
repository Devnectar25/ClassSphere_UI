import type { MockCategoryDataset } from './types';

export const CREATIVE_MOCK: MockCategoryDataset = {
    category: 'creative',
    dashboard: {
        heroTitle: 'Weekend Pottery Workshop: 4 seats left',
        heroSubtitle: '16 of 20 seats booked for Saturday Wheel-Throwing & Glazing. Material kits are prepped for 14 learners.',
        heroCtaLabel: 'Manage Material Kits',
        heroCtaRoute: '/dashboard/material-kits',
        cards: [
            { label: 'Fees Collected', value: '₹98,000', delta: '+15% vs last month', tone: 'emerald' },
            { label: 'Pending Dues', value: '₹9,000', delta: '3 invoices due', tone: 'amber' },
            { label: 'Active Learners', value: '58', delta: '42 portfolio pieces', tone: 'indigo' },
            { label: 'Workshops This Week', value: '3', delta: 'Across 2 studios', tone: 'cyan' },
        ],
        feeTrend: [
            { month: 'Jul', collected: 74000, pending: 8500 },
            { month: 'Aug', collected: 81000, pending: 9000 },
            { month: 'Sep', collected: 84000, pending: 7500 },
            { month: 'Oct', collected: 89000, pending: 10000 },
            { month: 'Nov', collected: 93000, pending: 8000 },
            { month: 'Dec', collected: 98000, pending: 9000 },
        ],
        breakdownTitle: 'Learners by Medium',
        breakdown: [
            { name: 'Watercolour & Acrylic', count: 20 },
            { name: 'Pottery & Clay', count: 16 },
            { name: 'Digital Illustration', count: 12 },
            { name: 'Charcoal & Sketching', count: 10 },
        ],
        todaySessionsTitle: "This Week's Workshops & Batches",
        todaySessions: [
            { id: 'cs1', title: 'Botanical Watercolour Study', time: 'Tue 04:30 – 06:30 PM', instructor: 'Mentor Anjali Menon', room: 'Sunlit Studio 1', count: '14/16 learners' },
            { id: 'cs2', title: 'Weekend Pottery Workshop', time: 'Sat 10:00 AM – 01:00 PM', instructor: 'Mentor Kabir Bose', room: 'Kiln & Wheel Room', count: '16/20 learners' },
            { id: 'cs3', title: 'Procreate Character Design', time: 'Sat 03:00 – 05:00 PM', instructor: 'Mentor Devika Rao', room: 'Digital Lab', count: '10/12 learners' },
        ],
        upcomingTitle: 'Upcoming Exhibitions & Critiques',
        upcomingItems: [
            { id: 'cu1', title: 'Winter Open Studio Exhibition', date: 'Sun, 20 Dec • 11:00 AM', meta: '36 Curated Works • Gallery Hall', status: 'Curation' },
            { id: 'cu2', title: 'Portfolio Review for NID/NIFT Prep', date: 'Wed, 23 Dec • 04:00 PM', meta: '8 Applicants • Studio 1', status: 'Scheduled' },
        ],
    },
    sections: {
        branches: [
            { id: 'cb1', name: 'Lavelle Road Art Atelier', code: 'ART-01', address: '14 Lavelle Rd, Bengaluru', phone: '+91 98457 99001', manager: 'Mentor Anjali Menon', athletes: 38, facilities: 3, status: 'Active' },
            { id: 'cb2', name: 'JP Nagar Ceramic & Design Loft', code: 'ART-02', address: '2nd Phase, JP Nagar', phone: '+91 98457 99002', manager: 'Mentor Kabir Bose', athletes: 20, facilities: 2, status: 'Active' },
        ],
        programs: [
            { id: 'cp1', name: 'Botanical Watercolour & Gouache', medium: 'Watercolour', format: '8-Week Course', level: 'Beginner–Inter', ageGroup: '12+ yrs', materials: 'Included', kitFee: '₹1,200', fee: '₹4,500', enrolled: 14, capacity: 16, status: 'Active' },
            { id: 'cp2', name: 'Weekend Pottery Workshop', medium: 'Ceramics / Clay', format: 'Weekend Workshop', level: 'All Levels', ageGroup: '14+ yrs', materials: 'Clay + Firing', kitFee: '₹900', fee: '₹2,800', enrolled: 16, capacity: 20, status: 'Active' },
            { id: 'cp3', name: 'Procreate & Digital Illustration', medium: 'Digital Art', format: '10-Week Course', level: 'Intermediate', ageGroup: '13–22 yrs', materials: 'iPad Lab', kitFee: '₹0', fee: '₹5,800', enrolled: 10, capacity: 12, status: 'Active' },
            { id: 'cp4', name: 'Charcoal Portraiture & Anatomy', medium: 'Charcoal', format: '6-Week Studio', level: 'Intermediate', ageGroup: '15+ yrs', materials: 'Kit Optional', kitFee: '₹650', fee: '₹3,900', enrolled: 10, capacity: 14, status: 'Active' },
        ],
        batches: [
            { id: 'cbat1', session: 'Botanical Watercolour Studio', program: 'Botanical Watercolour & Gouache', mentor: 'Mentor Anjali Menon', facility: 'Sunlit Studio 1', day: 'Tue / Thu', time: '04:30 – 06:30 PM', learners: '14 / 16', status: 'On Track' },
            { id: 'cbat2', session: 'Wheel-Throwing & Glazing', program: 'Weekend Pottery Workshop', mentor: 'Mentor Kabir Bose', facility: 'Kiln & Wheel Room', day: 'Saturday', time: '10:00 AM – 01:00 PM', learners: '16 / 20', status: '4 Seats Left' },
            { id: 'cbat3', session: 'Digital Character Lab', program: 'Procreate & Digital Illustration', mentor: 'Mentor Devika Rao', facility: 'Digital Lab', day: 'Saturday', time: '03:00 – 05:00 PM', learners: '10 / 12', status: 'On Track' },
        ],
        students: [
            { id: 'cst1', name: 'Meera Krishnan', age: 15, medium: 'Watercolour', level: 'Intermediate', portfolioCount: 9, feeStatus: 'Paid' },
            { id: 'cst2', name: 'Advait Deshmukh', age: 17, medium: 'Digital Art', level: 'Advanced', portfolioCount: 14, feeStatus: 'Paid' },
            { id: 'cst3', name: 'Roshni Kapoor', age: 24, medium: 'Ceramics / Clay', level: 'Beginner', portfolioCount: 4, feeStatus: 'Due' },
            { id: 'cst4', name: 'Yashwant Rao', age: 16, medium: 'Charcoal', level: 'Intermediate', portfolioCount: 7, feeStatus: 'Paid' },
        ],
        guardians: [
            { id: 'cg1', name: 'Padma Krishnan', phone: '+91 98458 11001', email: 'padma.k@example.in', linked: 'Meera Krishnan (Watercolour)', relation: 'Mother' },
            { id: 'cg2', name: 'Nitin Deshmukh', phone: '+91 98458 11002', email: 'nitin.d@example.in', linked: 'Advait Deshmukh (Digital Art)', relation: 'Father' },
        ],
        staff: [
            { id: 'cm1', name: 'Mentor Anjali Menon', specialty: 'Watercolour & Fine Arts • MFA', branch: 'Lavelle Road Art Atelier', phone: '+91 99005 10001', activeBatches: 2, status: 'Active' },
            { id: 'cm2', name: 'Mentor Kabir Bose', specialty: 'Ceramics & Sculpture', branch: 'JP Nagar Ceramic Loft', phone: '+91 99005 10002', activeBatches: 2, status: 'Active' },
            { id: 'cm3', name: 'Mentor Devika Rao', specialty: 'Digital Illustration & Design', branch: 'Lavelle Road Art Atelier', phone: '+91 99005 10003', activeBatches: 1, status: 'Active' },
        ],
        portfolio: [
            { id: 'po1', title: 'Monsoon Hibiscus Study', learner: 'Meera Krishnan', medium: 'Watercolour on Arches 300gsm', mentorFeedback: 'Lovely wet-on-wet petal gradients', status: 'Exhibition Pick' },
            { id: 'po2', title: 'Stoneware Tea Set (3 pcs)', learner: 'Roshni Kapoor', medium: 'Speckled Clay + Celadon Glaze', mentorFeedback: 'Even wall thickness, ready for kiln', status: 'Kiln Fired' },
            { id: 'po3', title: 'Cyberpunk Market Alley', learner: 'Advait Deshmukh', medium: 'Procreate Digital', mentorFeedback: 'Strong atmospheric lighting & perspective', status: 'Reviewed' },
        ],
        exhibitions: [
            { id: 'ex1', title: 'Winter Open Studio Exhibition', date: '2026-12-20', venue: 'Lavelle Road Gallery Hall', artworks: 36, status: 'Curation' },
            { id: 'ex2', title: 'Clay & Fire Ceramic Pop-Up', date: '2027-01-17', venue: 'JP Nagar Loft', artworks: 24, status: 'Planning' },
        ],
        materialKits: [
            { id: 'mk1', kit: 'Watercolour Starter Kit (12 pans + 2 brushes + pad)', workshop: 'Botanical Watercolour', needed: 16, ready: 14, status: '2 To Prep' },
            { id: 'mk2', kit: 'Pottery Clay & Tool Apron Kit (2kg stoneware)', workshop: 'Weekend Pottery Workshop', needed: 20, ready: 14, status: '6 To Prep' },
            { id: 'mk3', kit: 'Willow Charcoal & Kneaded Eraser Set', workshop: 'Charcoal Portraiture', needed: 14, ready: 14, status: 'Ready' },
        ],
        attendance: [
            { id: 'ca1', learner: 'Meera Krishnan', batch: 'Botanical Watercolour Studio', date: '2026-12-08', status: 'Present' },
            { id: 'ca2', learner: 'Advait Deshmukh', batch: 'Digital Character Lab', date: '2026-12-08', status: 'Present' },
        ],
        fees: [
            { id: 'cf1', name: '8-Week Fine Arts Course', billing: 'Course', amount: '₹4,500', features: '16 studio hours + exhibition entry', activeCount: 28 },
            { id: 'cf2', name: 'Weekend Workshop Pass', billing: 'One-Time', amount: '₹2,800', features: '3-hr guided session + clay & firing', activeCount: 16 },
        ],
        invoices: [
            { id: 'INV-CR-501', learner: 'Meera Krishnan', plan: '8-Week Fine Arts', amount: '₹4,500', dueDate: '2026-12-04', status: 'Paid' },
            { id: 'INV-CR-502', learner: 'Roshni Kapoor', plan: 'Weekend Pottery + Kit', amount: '₹3,700', dueDate: '2026-12-10', status: 'Due' },
        ],
        certificates: [
            { id: 'ccrt1', learner: 'Advait Deshmukh', title: 'NID/NIFT Portfolio Readiness Distinction', issuedOn: '2026-11-12', mentor: 'Mentor Devika Rao', status: 'Issued' },
        ],
        reports: [
            { id: 'cr1', metric: 'Workshop Seat Fill Rate', value: '86%', period: 'December 2026', trend: '+8%' },
            { id: 'cr2', metric: 'Material Kit Readiness', value: '84%', period: 'This Week', trend: '+12%' },
        ],
        settings: [
            { id: 'cset1', key: 'Enabled Mediums', value: 'Watercolour, Acrylic, Ceramics/Pottery, Charcoal, Digital Art', group: 'Atelier' },
            { id: 'cset2', key: 'Include Material Kit Fee by Default', value: 'Enabled for Workshops', group: 'Billing' },
        ],
    },
};
