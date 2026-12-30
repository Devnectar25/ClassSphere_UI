export type CategoryKey = 'tuition' | 'dance' | 'karate' | 'music' | 'sports' | 'creative';

export interface SidebarItemConfig {
    label: string;
    icon: string;
    route: string;
    section: string;
    /** Part of another page (e.g. Teams & Matches inside Tournaments): known to the app, not listed in the sidebar */
    hidden?: boolean;
}

export interface SidebarGroupConfig {
    label: string;
    items: SidebarItemConfig[];
}

export interface FieldSchema {
    name: string;
    label: string;
    type: 'text' | 'number' | 'select' | 'boolean';
    options?: string[];
    required?: boolean;
    placeholder?: string;
}

export interface ColumnSchema {
    key: string;
    label: string;
    type?: 'text' | 'badge' | 'currency' | 'date' | 'progress';
}

export interface CategoryConfig {
    key: CategoryKey;
    label: string;
    tagline: string;
    subtitle: string;
    accentColor: string;
    accentSoft: string;
    icon: string;
    terminology: {
        student: string;
        studentPlural: string;
        program: string;
        programPlural: string;
        batch: string;
        batchPlural: string;
        instructor: string;
        instructorPlural: string;
        level: string;
        progress: string;
    };
    sidebar: SidebarGroupConfig[];
    dashboard: {
        heroText: string;
        heroSub: string;
        heroStats: [string, string];
        chart1Title: string;
        chart2Title: string;
        chart2Type: 'bar' | 'pie';
        list1Title: string;
        list2Title: string;
    };
    programFields: FieldSchema[];
    studentColumns: ColumnSchema[];
}

export const CATEGORIES: Record<CategoryKey, CategoryConfig> = {
    tuition: {
        key: 'tuition',
        label: 'Tuition / Coaching',
        tagline: 'STEM & Arts',
        subtitle: 'Tuition / Coaching Academy',
        accentColor: '#4F46E5',
        accentSoft: '#EEF2FF',
        icon: 'GraduationCap',
        terminology: {
            student: 'Student',
            studentPlural: 'Students',
            program: 'Course',
            programPlural: 'Courses',
            batch: 'Batch',
            batchPlural: 'Batches & Schedule',
            instructor: 'Instructor',
            instructorPlural: 'Instructors',
            level: 'Grade',
            progress: 'Tests & Results',
        },
        sidebar: [],
        dashboard: {
            heroText: '',
            heroSub: '',
            heroStats: ['', ''],
            chart1Title: '',
            chart2Title: '',
            chart2Type: 'pie',
            list1Title: '',
            list2Title: '',
        },
        programFields: [],
        studentColumns: [],
    },

    sports: {
        key: 'sports',
        label: 'Sports',
        tagline: 'Fitness & Team',
        subtitle: 'Sports Academy',
        accentColor: '#4F46E5',
        accentSoft: '#EEF2FF',
        icon: 'Trophy',
        terminology: {
            student: 'Student',
            studentPlural: 'Students',
            program: 'Program / Plan',
            programPlural: 'Programs & Plans',
            batch: 'Training Session',
            batchPlural: 'Training Sessions',
            instructor: 'Coach',
            instructorPlural: 'Coaches',
            level: 'Level',
            progress: 'Skill Assessments',
        },
        sidebar: [
            {
                label: 'CORE',
                items: [
                    { label: 'Dashboard', icon: 'LayoutDashboard', route: '/dashboard', section: 'dashboard' },
                    { label: 'Branches', icon: 'Building2', route: '/dashboard/branches', section: 'branches' },
                    { label: 'Programs & Plans', icon: 'BookOpen', route: '/dashboard/courses', section: 'programs' },
                    { label: 'Training Batches', icon: 'Calendar', route: '/dashboard/batches', section: 'sessions' },
                    { label: 'Students', icon: 'GraduationCap', route: '/dashboard/students', section: 'students' },
                    { label: 'Guardians', icon: 'Users', route: '/dashboard/guardians', section: 'guardians' },
                    { label: 'Coaches', icon: 'UserCog', route: '/dashboard/staff', section: 'instructors' },
                ],
            },
            {
                label: 'SPORTS',
                items: [
                    { label: 'Memberships', icon: 'ShieldCheck', route: '/dashboard/memberships', section: 'memberships' },
                    // Tournaments, teams and matches are one module (tabs on the Tournaments page)
                    { label: 'Tournaments & Matches', icon: 'Award', route: '/dashboard/tournaments', section: 'tournaments' },
                    { label: 'Teams & Matches', icon: 'Trophy', route: '/dashboard/teams-matches', section: 'teams-matches', hidden: true },
                    { label: 'Facility Booking', icon: 'MapPin', route: '/dashboard/facility-booking', section: 'facility-booking' },
                    { label: 'Attendance (QR)', icon: 'QrCode', route: '/dashboard/attendance', section: 'attendance' },
                    { label: 'Skill Assessments', icon: 'Star', route: '/dashboard/skill-assessments', section: 'skill-assessments' },
                    { label: 'Equipment', icon: 'Package', route: '/dashboard/equipment', section: 'equipment' },
                ],
            },
            {
                label: 'FINANCE',
                items: [
                    { label: 'Dues', icon: 'CreditCard', route: '/dashboard/fees', section: 'fees' },
                    { label: 'Invoice', icon: 'Receipt', route: '/dashboard/invoices', section: 'invoices' },
                    { label: 'Reports', icon: 'BarChart3', route: '/dashboard/reports', section: 'reports' },
                    { label: 'Settings', icon: 'Settings', route: '/dashboard/settings', section: 'settings' },
                ],
            },
        ],
        dashboard: {
            heroText: '6 memberships expire this week',
            heroSub: 'Review expiring student plans and today’s turf/court bookings',
            heroStats: ['142 Active Members', '8 Sessions Today'],
            chart1Title: 'Fee Collection Trend (6 Months)',
            chart2Title: 'Members by Sport',
            chart2Type: 'pie',
            list1Title: "Today's Training Sessions",
            list2Title: 'Upcoming Matches',
        },
        programFields: [
            { name: 'sport', label: 'Sport / Activity', type: 'select', options: ['Cricket', 'Football', 'Badminton', 'Tennis', 'Swimming', 'Yoga', 'Gym / CrossFit'], required: true },
            { name: 'programType', label: 'Program Type', type: 'select', options: ['Coaching', 'Membership', 'Personal Training', 'Camp'], required: true },
            { name: 'level', label: 'Level', type: 'select', options: ['Beginner', 'Intermediate', 'Competitive'], required: true },
            { name: 'ageGroup', label: 'Age Group', type: 'select', options: ['U-12', 'U-16', 'U-19', 'Adults', 'All Ages'], required: true },
            { name: 'facility', label: 'Facility', type: 'select', options: ['Turf Ground', 'Indoor Court', 'Swimming Pool', 'Fitness Studio'], required: true },
            { name: 'equipmentProvided', label: 'Equipment Provided', type: 'boolean' },
        ],
        studentColumns: [
            { key: 'name', label: 'Student', type: 'text' },
            { key: 'sport', label: 'Sport', type: 'badge' },
            { key: 'team', label: 'Team / Squad', type: 'text' },
            { key: 'membershipStatus', label: 'Membership', type: 'badge' },
            { key: 'expiryDate', label: 'Expiry', type: 'date' },
        ],
    },

    karate: {
        key: 'karate',
        label: 'Karate',
        tagline: 'Self-Defence',
        subtitle: 'Karate Academy',
        accentColor: '#4F46E5',
        accentSoft: '#EEF2FF',
        icon: 'Shield',
        terminology: {
            student: 'Karateka',
            studentPlural: 'Karateka',
            program: 'Training Program',
            programPlural: 'Training Programs',
            batch: 'Dojo Class',
            batchPlural: 'Dojo Classes',
            instructor: 'Sensei',
            instructorPlural: 'Senseis',
            level: 'Belt',
            progress: 'Belt Grading',
        },
        sidebar: [
            {
                label: 'CORE',
                items: [
                    { label: 'Dashboard', icon: 'LayoutDashboard', route: '/dashboard', section: 'dashboard' },
                    { label: 'Branches', icon: 'Building2', route: '/dashboard/branches', section: 'branches' },
                    { label: 'Training Programs', icon: 'BookOpen', route: '/dashboard/courses', section: 'programs' },
                    { label: 'Dojo Classes', icon: 'Calendar', route: '/dashboard/batches', section: 'sessions' },
                    { label: 'Karateka', icon: 'GraduationCap', route: '/dashboard/students', section: 'students' },
                    { label: 'Guardians', icon: 'Users', route: '/dashboard/guardians', section: 'guardians' },
                    { label: 'Senseis', icon: 'UserCog', route: '/dashboard/staff', section: 'instructors' },
                ],
            },
            {
                label: 'DOJO',
                items: [
                    { label: 'Belt Grading', icon: 'Award', route: '/dashboard/belt-grading', section: 'belt-grading' },
                    { label: 'Belt Ranks', icon: 'Shield', route: '/dashboard/belt-ranks', section: 'belt-ranks' },
                    { label: 'Tournaments', icon: 'Trophy', route: '/dashboard/tournaments', section: 'tournaments' },
                    { label: 'Attendance', icon: 'ClipboardList', route: '/dashboard/attendance', section: 'attendance' },
                    { label: 'Uniforms & Gear', icon: 'Package', route: '/dashboard/uniforms', section: 'uniforms' },
                    { label: 'Certificates', icon: 'FileCheck', route: '/dashboard/certificates', section: 'certificates', hidden: true },
                ],
            },
            {
                label: 'FINANCE',
                items: [
                    { label: 'Dues', icon: 'CreditCard', route: '/dashboard/fees', section: 'fees' },
                    { label: 'Invoice', icon: 'Receipt', route: '/dashboard/invoices', section: 'invoices' },
                    { label: 'Reports', icon: 'BarChart3', route: '/dashboard/reports', section: 'reports' },
                    { label: 'Settings', icon: 'Settings', route: '/dashboard/settings', section: 'settings' },
                ],
            },
        ],
        dashboard: {
            heroText: '12 karateka are eligible for the next grading',
            heroSub: 'Review attendance & belt tenure before Winter Kyu Examinations',
            heroStats: ['96 Active Karateka', '5 Dojo Classes Today'],
            chart1Title: 'Students by Belt Rank',
            chart2Title: 'Fee Collection Trend (6 Months)',
            chart2Type: 'bar',
            list1Title: 'Next Belt Grading Candidates',
            list2Title: 'Upcoming Tournaments',
        },
        programFields: [
            { name: 'style', label: 'Martial Art Style', type: 'select', options: ['Shotokan', 'Goju-Ryu', 'Kyokushin', 'Taekwondo', 'Judo', 'Kickboxing', 'Self-Defence'], required: true },
            { name: 'beltRange', label: 'Belt Range', type: 'text', required: true, placeholder: 'e.g. White → Green' },
            { name: 'ageGroup', label: 'Age Group', type: 'select', options: ['Junior (5-10)', 'Cadet (11-15)', 'Senior (16+)', 'All Ages'], required: true },
            { name: 'classType', label: 'Class Type', type: 'select', options: ['Regular', 'Self-Defence Workshop', 'Competition Squad'], required: true },
            { name: 'uniformFee', label: 'Uniform (Gi) Fee (₹)', type: 'number', placeholder: '1800' },
        ],
        studentColumns: [
            { key: 'name', label: 'Karateka', type: 'text' },
            { key: 'belt', label: 'Current Belt', type: 'badge' },
            { key: 'timeAtBelt', label: 'Time at Belt', type: 'text' },
            { key: 'attendancePct', label: 'Attendance %', type: 'progress' },
        ],
    },

    dance: {
        key: 'dance',
        label: 'Dance',
        tagline: 'Performing',
        subtitle: 'Dance Academy',
        accentColor: '#4F46E5',
        accentSoft: '#EEF2FF',
        icon: 'Music2',
        terminology: {
            student: 'Student',
            studentPlural: 'Students',
            program: 'Dance Program',
            programPlural: 'Dance Programs',
            batch: 'Batch & Workshop',
            batchPlural: 'Batches & Workshops',
            instructor: 'Choreographer',
            instructorPlural: 'Choreographers',
            level: 'Level',
            progress: 'Grade Exams',
        },
        sidebar: [
            {
                label: 'CORE',
                items: [
                    { label: 'Dashboard', icon: 'LayoutDashboard', route: '/dashboard', section: 'dashboard' },
                    { label: 'Branches', icon: 'Building2', route: '/dashboard/branches', section: 'branches' },
                    { label: 'Dance Programs', icon: 'BookOpen', route: '/dashboard/courses', section: 'programs' },
                    { label: 'Batches & Workshops', icon: 'Calendar', route: '/dashboard/batches', section: 'sessions' },
                    { label: 'Students', icon: 'GraduationCap', route: '/dashboard/students', section: 'students' },
                    { label: 'Guardians', icon: 'Users', route: '/dashboard/guardians', section: 'guardians' },
                    { label: 'Choreographers', icon: 'UserCog', route: '/dashboard/staff', section: 'instructors' },
                ],
            },
            {
                label: 'STUDIO',
                items: [
                    { label: 'Performances & Shows', icon: 'Sparkles', route: '/dashboard/performances', section: 'performances' },
                    { label: 'Performance Reviews', icon: 'Video', route: '/dashboard/video-assignments', section: 'video-assignments' },
                    { label: 'Grade Exams', icon: 'Award', route: '/dashboard/grade-exams', section: 'grade-exams' },
                    { label: 'Costumes', icon: 'Package', route: '/dashboard/costumes', section: 'costumes' },
                    { label: 'Attendance', icon: 'ClipboardList', route: '/dashboard/attendance', section: 'attendance' },
                    { label: 'Certificates', icon: 'FileCheck', route: '/dashboard/certificates', section: 'certificates', hidden: true },
                ],
            },
            {
                label: 'FINANCE',
                items: [
                    { label: 'Dues', icon: 'CreditCard', route: '/dashboard/fees', section: 'fees' },
                    { label: 'Invoice', icon: 'Receipt', route: '/dashboard/invoices', section: 'invoices' },
                    { label: 'Reports', icon: 'BarChart3', route: '/dashboard/reports', section: 'reports' },
                    { label: 'Settings', icon: 'Settings', route: '/dashboard/settings', section: 'settings' },
                ],
            },
        ],
        dashboard: {
            heroText: 'Annual Show rehearsals start Monday',
            heroSub: 'Track stage participants, costume readiness, and pending performance reviews',
            heroStats: ['118 Active Students', '6 Batches Today'],
            chart1Title: 'Fee Collection Trend (6 Months)',
            chart2Title: 'Students by Dance Style',
            chart2Type: 'pie',
            list1Title: 'Upcoming Performances & Shows',
            list2Title: 'Performance Reviews Pending',
        },
        programFields: [
            { name: 'style', label: 'Dance Style', type: 'select', options: ['Bharatanatyam', 'Kathak', 'Bollywood', 'Hip-Hop', 'Contemporary', 'Garba'], required: true },
            { name: 'level', label: 'Level', type: 'select', options: ['Beginner', 'Intermediate', 'Advanced'], required: true },
            { name: 'ageGroup', label: 'Age Group', type: 'select', options: ['Kids (5-11)', 'Teens (12-17)', 'Adults (18+)', 'All Ages'], required: true },
            { name: 'examBoard', label: 'Exam Board', type: 'select', options: ['Gandharva Mahavidyalaya', 'Prayag Sangeet Samiti', 'None'] },
            { name: 'costumeFee', label: 'Costume Fee (₹)', type: 'number', placeholder: '1800' },
        ],
        studentColumns: [
            { key: 'name', label: 'Student', type: 'text' },
            { key: 'style', label: 'Style', type: 'badge' },
            { key: 'level', label: 'Level', type: 'text' },
            { key: 'grade', label: 'Grade', type: 'badge' },
        ],
    },

    music: {
        key: 'music',
        label: 'Music',
        tagline: 'Instruments',
        subtitle: 'Music Academy',
        accentColor: '#4F46E5',
        accentSoft: '#EEF2FF',
        icon: 'Music',
        terminology: {
            student: 'Learner',
            studentPlural: 'Learners',
            program: 'Music Program',
            programPlural: 'Music Programs',
            batch: 'Lesson Slot',
            batchPlural: 'Lesson Slots',
            instructor: 'Instructor',
            instructorPlural: 'Instructors',
            level: 'Grade',
            progress: 'Grade Exams',
        },
        sidebar: [
            {
                label: 'CORE',
                items: [
                    { label: 'Dashboard', icon: 'LayoutDashboard', route: '/dashboard', section: 'dashboard' },
                    { label: 'Branches', icon: 'Building2', route: '/dashboard/branches', section: 'branches' },
                    { label: 'Music Programs', icon: 'BookOpen', route: '/dashboard/courses', section: 'programs' },
                    { label: 'Lesson Slots', icon: 'Calendar', route: '/dashboard/batches', section: 'sessions' },
                    { label: 'Learners', icon: 'GraduationCap', route: '/dashboard/students', section: 'students' },
                    { label: 'Guardians', icon: 'Users', route: '/dashboard/guardians', section: 'guardians' },
                    { label: 'Instructors', icon: 'UserCog', route: '/dashboard/staff', section: 'instructors' },
                ],
            },
            {
                label: 'MUSIC',
                items: [
                    { label: 'Practice Log', icon: 'Clock', route: '/dashboard/practice-log', section: 'practice-log' },
                    { label: 'Grade Exams', icon: 'Award', route: '/dashboard/grade-exams', section: 'grade-exams' },
                    { label: 'Recitals', icon: 'Sparkles', route: '/dashboard/recitals', section: 'recitals' },
                    { label: 'Instrument Rental', icon: 'Package', route: '/dashboard/instrument-rental', section: 'instrument-rental' },
                    { label: 'Attendance', icon: 'ClipboardList', route: '/dashboard/attendance', section: 'attendance' },
                    { label: 'Certificates', icon: 'FileCheck', route: '/dashboard/certificates', section: 'certificates', hidden: true },
                ],
            },
            {
                label: 'FINANCE',
                items: [
                    { label: 'Fees & Lesson Packs', icon: 'CreditCard', route: '/dashboard/fees', section: 'fees' },
                    { label: 'Invoice', icon: 'Receipt', route: '/dashboard/invoices', section: 'invoices' },
                    { label: 'Reports', icon: 'BarChart3', route: '/dashboard/reports', section: 'reports' },
                    { label: 'Settings', icon: 'Settings', route: '/dashboard/settings', section: 'settings' },
                ],
            },
        ],
        dashboard: {
            heroText: '9 lesson packs are about to run out',
            heroSub: 'Follow up on low pack balances, today’s 1-on-1 slots, and Trinity exams',
            heroStats: ['74 Active Learners', '22 Lessons Today'],
            chart1Title: 'Fee Collection Trend (6 Months)',
            chart2Title: 'Learners by Instrument',
            chart2Type: 'pie',
            list1Title: "Today's Lesson Slots",
            list2Title: 'Upcoming Grade Exams',
        },
        programFields: [
            { name: 'instrument', label: 'Instrument / Vocal', type: 'select', options: ['Guitar', 'Piano / Keyboard', 'Tabla', 'Violin', 'Drums', 'Flute', 'Hindustani Vocal', 'Western Vocal'], required: true },
            { name: 'genre', label: 'Genre', type: 'text', required: true, placeholder: 'Classical / Contemporary' },
            { name: 'grade', label: 'Grade (1–8)', type: 'select', options: ['Grade 1', 'Grade 2', 'Grade 3', 'Grade 4', 'Grade 5', 'Grade 6', 'Grade 7', 'Grade 8'], required: true },
            { name: 'format', label: 'Format', type: 'select', options: ['1-on-1', 'Group'], required: true },
            { name: 'lessonLength', label: 'Lesson Length', type: 'select', options: ['30 min', '45 min', '60 min'], required: true },
            { name: 'examBoard', label: 'Exam Board', type: 'select', options: ['Trinity', 'ABRSM', 'Rockschool', 'Gandharva', 'None'] },
        ],
        studentColumns: [
            { key: 'name', label: 'Learner', type: 'text' },
            { key: 'instrument', label: 'Instrument', type: 'badge' },
            { key: 'grade', label: 'Grade', type: 'text' },
            { key: 'packBalance', label: 'Pack Balance', type: 'badge' },
        ],
    },

    creative: {
        key: 'creative',
        label: 'Creative',
        tagline: 'Fine Arts',
        subtitle: 'Creative Academy',
        accentColor: '#4F46E5',
        accentSoft: '#EEF2FF',
        icon: 'Palette',
        terminology: {
            student: 'Learner',
            studentPlural: 'Learners',
            program: 'Course / Workshop',
            programPlural: 'Courses & Workshops',
            batch: 'Batch',
            batchPlural: 'Batches',
            instructor: 'Mentor',
            instructorPlural: 'Mentors',
            level: 'Level',
            progress: 'Portfolio & Gallery',
        },
        sidebar: [
            {
                label: 'CORE',
                items: [
                    { label: 'Dashboard', icon: 'LayoutDashboard', route: '/dashboard', section: 'dashboard' },
                    { label: 'Branches', icon: 'Building2', route: '/dashboard/branches', section: 'branches' },
                    { label: 'Courses & Workshops', icon: 'BookOpen', route: '/dashboard/courses', section: 'programs' },
                    { label: 'Batches', icon: 'Calendar', route: '/dashboard/batches', section: 'sessions' },
                    { label: 'Learners', icon: 'GraduationCap', route: '/dashboard/students', section: 'students' },
                    { label: 'Guardians', icon: 'Users', route: '/dashboard/guardians', section: 'guardians' },
                    { label: 'Mentors', icon: 'UserCog', route: '/dashboard/staff', section: 'instructors' },
                ],
            },
            {
                label: 'STUDIO',
                items: [
                    { label: 'Portfolio & Gallery', icon: 'Image', route: '/dashboard/portfolio', section: 'portfolio' },
                    { label: 'Exhibitions', icon: 'Sparkles', route: '/dashboard/exhibitions', section: 'exhibitions' },
                    { label: 'Material Kits', icon: 'Package', route: '/dashboard/material-kits', section: 'material-kits' },
                    { label: 'Attendance', icon: 'ClipboardList', route: '/dashboard/attendance', section: 'attendance' },
                    { label: 'Certificates', icon: 'FileCheck', route: '/dashboard/certificates', section: 'certificates', hidden: true },
                ],
            },
            {
                label: 'FINANCE',
                items: [
                    { label: 'Dues', icon: 'CreditCard', route: '/dashboard/fees', section: 'fees' },
                    { label: 'Invoice', icon: 'Receipt', route: '/dashboard/invoices', section: 'invoices' },
                    { label: 'Reports', icon: 'BarChart3', route: '/dashboard/reports', section: 'reports' },
                    { label: 'Settings', icon: 'Settings', route: '/dashboard/settings', section: 'settings' },
                ],
            },
        ],
        dashboard: {
            heroText: 'Weekend Pottery Workshop: 4 seats left',
            heroSub: 'Prepare studio material kits and review new learner artwork uploads',
            heroStats: ['58 Active Learners', '3 Workshops This Week'],
            chart1Title: 'Fee Collection Trend (6 Months)',
            chart2Title: 'Learners by Medium',
            chart2Type: 'pie',
            list1Title: 'Upcoming Workshops',
            list2Title: 'Material Kits to Prepare',
        },
        programFields: [
            { name: 'medium', label: 'Medium', type: 'select', options: ['Watercolour', 'Acrylic / Oil', 'Pottery / Clay', 'Sketching', 'Calligraphy', 'Mandala', 'Resin Art', 'Digital Art'], required: true },
            { name: 'format', label: 'Format', type: 'select', options: ['Course', 'Workshop'], required: true },
            { name: 'level', label: 'Level', type: 'select', options: ['Beginner', 'Intermediate', 'Advanced'], required: true },
            { name: 'ageGroup', label: 'Age Group', type: 'select', options: ['Kids (6-12)', 'Teens (13-17)', 'Adults (18+)', 'All Ages'], required: true },
            { name: 'materials', label: 'Materials', type: 'select', options: ['Included', 'Bring Your Own', 'Optional Kit'], required: true },
            { name: 'kitFee', label: 'Kit Fee (₹)', type: 'number', placeholder: '850' },
        ],
        studentColumns: [
            { key: 'name', label: 'Learner', type: 'text' },
            { key: 'medium', label: 'Medium', type: 'badge' },
            { key: 'level', label: 'Level', type: 'text' },
            { key: 'portfolioCount', label: 'Portfolio Count', type: 'badge' },
        ],
    },
};

export const CATEGORY_LIST: CategoryConfig[] = [
    CATEGORIES.tuition,
    CATEGORIES.sports,
    CATEGORIES.karate,
    CATEGORIES.dance,
    CATEGORIES.music,
    CATEGORIES.creative,
];

export function mapAcademyTypeToCategory(academyType?: string | null): CategoryKey {
    const val = (academyType || '').toLowerCase();
    if (!val) return 'tuition';
    if (val.includes('sport') || val.includes('fitness') || val.includes('yoga')) return 'sports';
    if (val.includes('dance')) return 'dance';
    if (val.includes('music')) return 'music';
    if (val.includes('karate') || val.includes('martial') || val.includes('self-defence')) return 'karate';
    if (val.includes('art') || val.includes('craft') || val.includes('creative')) return 'creative';
    return 'tuition';
}
