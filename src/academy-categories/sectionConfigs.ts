import type { NonTuitionCategory } from '@/mocks/types';
import { CATEGORIES } from './config';

export interface ColumnDef {
    key: string;
    label: string;
    kind?: 'text' | 'badge' | 'progress' | 'belt';
}

export interface FormFieldDef {
    key: string;
    label: string;
    type?: 'text' | 'number' | 'select' | 'date';
    options?: string[];
    placeholder?: string;
    required?: boolean;
    /** Optional conditional visibility based on another field's value (e.g. program type) */
    when?: { field: string; equals: string };
}

export interface RowActionDef {
    label: string;
    /** New status or patch applied on click */
    nextStatus?: string;
    statusField?: string;
    toastMessage: (rowName: string) => string;
}

export interface SectionPageConfig {
    title: string;
    subtitle: string;
    tabs?: string[];
    tabField?: string;
    columns: ColumnDef[];
    createLabel?: string;
    createFields?: FormFieldDef[];
    rowAction?: RowActionDef;
    emptyText: string;
    detailTabs?: string[];
}

const SHARED_BRANCH_COLS: ColumnDef[] = [
    { key: 'name', label: 'Branch' },
    { key: 'code', label: 'Code' },
    { key: 'address', label: 'Address' },
    { key: 'manager', label: 'Head' },
    { key: 'athletes', label: 'Active Count' },
    { key: 'status', label: 'Status', kind: 'badge' },
];

const SHARED_GUARDIAN_COLS: ColumnDef[] = [
    { key: 'name', label: 'Guardian' },
    { key: 'phone', label: 'Phone' },
    { key: 'email', label: 'Email' },
    { key: 'linked', label: 'Linked Learner' },
    { key: 'relation', label: 'Relation' },
];

const SHARED_INVOICE_COLS: ColumnDef[] = [
    { key: 'id', label: 'Invoice #' },
    { key: 'plan', label: 'Plan / Item' },
    { key: 'amount', label: 'Amount' },
    { key: 'dueDate', label: 'Due Date' },
    { key: 'status', label: 'Status', kind: 'badge' },
];

const SHARED_FEE_PLAN_COLS: ColumnDef[] = [
    { key: 'name', label: 'Plan Name' },
    { key: 'billing', label: 'Billing Cycle' },
    { key: 'amount', label: 'Fee' },
    { key: 'features', label: 'Includes' },
    { key: 'activeCount', label: 'Subscribers' },
];

const SHARED_CERT_COLS: ColumnDef[] = [
    { key: 'title', label: 'Certificate' },
    { key: 'issuedOn', label: 'Issued On' },
    { key: 'status', label: 'Status', kind: 'badge' },
];

const SHARED_REPORT_COLS: ColumnDef[] = [
    { key: 'metric', label: 'Metric' },
    { key: 'value', label: 'Value' },
    { key: 'period', label: 'Period' },
    { key: 'trend', label: 'Trend', kind: 'badge' },
];

const SHARED_SETTINGS_COLS: ColumnDef[] = [
    { key: 'group', label: 'Category' },
    { key: 'key', label: 'Setting' },
    { key: 'value', label: 'Configured Value' },
];

export function getSectionConfig(category: NonTuitionCategory, section: string): SectionPageConfig {
    const cat = CATEGORIES[category];
    const term = cat.terminology;

    const categorySpecific: Record<NonTuitionCategory, Record<string, Partial<SectionPageConfig>>> = {
        sports: {
            programs: {
                title: 'Programs & Plans',
                subtitle: 'Coaching squads, memberships, personal training packs & seasonal camps',
                tabs: ['All', 'Coaching', 'Membership', 'Personal Training', 'Camp', 'Drop-in'],
                tabField: 'type',
                columns: [
                    { key: 'name', label: 'Program' },
                    { key: 'sport', label: 'Sport' },
                    { key: 'type', label: 'Type', kind: 'badge' },
                    { key: 'level', label: 'Level' },
                    { key: 'ageGroup', label: 'Age Group' },
                    { key: 'coach', label: 'Coach' },
                    { key: 'schedule', label: 'Schedule' },
                    { key: 'price', label: 'Price' },
                    { key: 'enrolled', label: 'Enrolled', kind: 'progress' },
                    { key: 'status', label: 'Status', kind: 'badge' },
                ],
                createLabel: 'Create Program',
                createFields: [
                    { key: 'name', label: 'Program Name', required: true, placeholder: 'e.g. U-14 Badminton Squad' },
                    { key: 'sport', label: 'Sport', type: 'select', options: ['Badminton', 'Football', 'Cricket', 'Swimming', 'Tennis'] },
                    { key: 'type', label: 'Program Type', type: 'select', options: ['Coaching', 'Membership', 'Personal Training', 'Camp', 'Drop-in'] },
                    { key: 'validity', label: 'Membership Validity (days)', placeholder: '90', when: { field: 'type', equals: 'Membership' } },
                    { key: 'freezeAllowed', label: 'Freeze Allowed', type: 'select', options: ['Yes (15 days)', 'Yes (30 days)', 'No'], when: { field: 'type', equals: 'Membership' } },
                    { key: 'sessionsPerPack', label: 'Sessions per Pack', type: 'number', placeholder: '10', when: { field: 'type', equals: 'Personal Training' } },
                    { key: 'startDate', label: 'Camp Start Date', type: 'date', when: { field: 'type', equals: 'Camp' } },
                    { key: 'endDate', label: 'Camp End Date', type: 'date', when: { field: 'type', equals: 'Camp' } },
                    { key: 'coach', label: 'Coach', placeholder: 'Coach Vikram Rathore' },
                    { key: 'schedule', label: 'Schedule', placeholder: 'Mon/Wed/Fri 6:30 AM' },
                    { key: 'price', label: 'Price', placeholder: '₹4,500/mo' },
                    { key: 'capacity', label: 'Max Capacity', type: 'number', placeholder: '20' },
                ],
                detailTabs: ['Overview', 'Schedule', 'Athletes', 'Attendance'],
            },
            batches: {
                title: 'Training Sessions',
                subtitle: 'Weekly training schedule across courts, turfs and pool',
                columns: [
                    { key: 'session', label: 'Session' },
                    { key: 'program', label: 'Program' },
                    { key: 'coach', label: 'Coach' },
                    { key: 'facility', label: 'Facility' },
                    { key: 'day', label: 'Days' },
                    { key: 'time', label: 'Time' },
                    { key: 'athletes', label: 'Athletes' },
                    { key: 'status', label: 'Status', kind: 'badge' },
                ],
                createLabel: 'Add Session',
            },
            students: {
                title: 'Athletes',
                subtitle: 'Active athletes, squad placements, memberships & attendance',
                columns: [
                    { key: 'name', label: 'Name' },
                    { key: 'age', label: 'Age' },
                    { key: 'sport', label: 'Sport' },
                    { key: 'team', label: 'Team' },
                    { key: 'membership', label: 'Membership' },
                    { key: 'expiry', label: 'Expiry' },
                    { key: 'attendance', label: 'Attendance %' },
                    { key: 'feeStatus', label: 'Fee Status', kind: 'badge' },
                ],
                createLabel: 'Add Athlete',
                detailTabs: ['Profile', 'Membership', 'Skill Assessments', 'Invoices'],
            },
            memberships: {
                title: 'Memberships',
                subtitle: 'Track active, expiring, expired and paused athlete memberships',
                tabs: ['All', 'Active', 'Expiring', 'Expired', 'Paused'],
                tabField: 'status',
                columns: [
                    { key: 'athlete', label: 'Athlete' },
                    { key: 'plan', label: 'Plan' },
                    { key: 'sport', label: 'Sport' },
                    { key: 'start', label: 'Start Date' },
                    { key: 'expiry', label: 'Expiry Date' },
                    { key: 'fee', label: 'Fee' },
                    { key: 'status', label: 'Status', kind: 'badge' },
                ],
                rowAction: {
                    label: 'Renew',
                    statusField: 'status',
                    nextStatus: 'Active',
                    toastMessage: name => `Membership renewed for ${name}`,
                },
            },
            teamsMatches: {
                title: 'Teams & Matches',
                subtitle: 'Academy squads, rosters, fixtures & match scores',
                columns: [
                    { key: 'team', label: 'Team' },
                    { key: 'coach', label: 'Coach' },
                    { key: 'rosterCount', label: 'Roster' },
                    { key: 'nextFixture', label: 'Next Fixture' },
                    { key: 'score', label: 'Last Score' },
                    { key: 'status', label: 'Status', kind: 'badge' },
                ],
                rowAction: {
                    label: 'Log Score',
                    toastMessage: name => `Match scorecard updated for ${name}`,
                },
            },
            facilityBooking: {
                title: 'Facility Booking',
                subtitle: 'Court, turf & pool time-slot allocation',
                columns: [
                    { key: 'facility', label: 'Facility' },
                    { key: 'slot', label: 'Time Slot' },
                    { key: 'bookedBy', label: 'Booked By' },
                    { key: 'coach', label: 'Coach' },
                    { key: 'status', label: 'Status', kind: 'badge' },
                ],
                rowAction: {
                    label: 'Book Slot',
                    statusField: 'status',
                    nextStatus: 'Booked',
                    toastMessage: name => `Facility slot booked: ${name}`,
                },
            },
            skillAssessments: {
                title: 'Skill Assessments',
                subtitle: 'Coach ratings (1–5) for footwork, stamina & technique',
                columns: [
                    { key: 'athlete', label: 'Athlete' },
                    { key: 'sport', label: 'Sport' },
                    { key: 'footwork', label: 'Footwork (1–5)' },
                    { key: 'stamina', label: 'Stamina (1–5)' },
                    { key: 'technique', label: 'Technique (1–5)' },
                    { key: 'coach', label: 'Assessed By' },
                    { key: 'date', label: 'Date' },
                ],
                createLabel: 'New Assessment',
            },
            tournaments: {
                title: 'Tournaments',
                subtitle: 'Inter-academy & state tournament registrations',
                columns: [
                    { key: 'name', label: 'Tournament' },
                    { key: 'sport', label: 'Sport' },
                    { key: 'date', label: 'Date' },
                    { key: 'venue', label: 'Venue' },
                    { key: 'participants', label: 'Athletes' },
                    { key: 'status', label: 'Status', kind: 'badge' },
                ],
                createLabel: 'Add Tournament',
            },
            equipment: {
                title: 'Equipment Inventory',
                subtitle: 'Track rackets, balls, nets & gear issued to athletes',
                columns: [
                    { key: 'item', label: 'Item' },
                    { key: 'category', label: 'Category' },
                    { key: 'total', label: 'Total' },
                    { key: 'issued', label: 'Issued' },
                    { key: 'available', label: 'Available' },
                    { key: 'status', label: 'Status', kind: 'badge' },
                ],
                rowAction: {
                    label: 'Issue / Return',
                    toastMessage: name => `Updated inventory status for ${name}`,
                },
            },
        },
        karate: {
            programs: {
                title: 'Training Programs',
                subtitle: 'Martial arts styles, belt ranges, age groups & dojo classes',
                columns: [
                    { key: 'name', label: 'Training Program' },
                    { key: 'style', label: 'Style' },
                    { key: 'beltRange', label: 'Belt Range' },
                    { key: 'ageGroup', label: 'Age Group' },
                    { key: 'sensei', label: 'Sensei' },
                    { key: 'schedule', label: 'Schedule' },
                    { key: 'fee', label: 'Fee' },
                    { key: 'enrolled', label: 'Enrolled', kind: 'progress' },
                    { key: 'status', label: 'Status', kind: 'badge' },
                ],
                createLabel: 'Add Training Program',
            },
            batches: {
                title: 'Dojo Classes',
                subtitle: 'Daily mat schedule across Honbu & satellite dojos',
                columns: [
                    { key: 'session', label: 'Dojo Class' },
                    { key: 'program', label: 'Program' },
                    { key: 'sensei', label: 'Sensei' },
                    { key: 'facility', label: 'Mat' },
                    { key: 'day', label: 'Days' },
                    { key: 'time', label: 'Time' },
                    { key: 'karateka', label: 'Karateka' },
                    { key: 'status', label: 'Status', kind: 'badge' },
                ],
                createLabel: 'Add Dojo Class',
            },
            students: {
                title: 'Karateka',
                subtitle: 'Registered karateka, current belt ranks & mat attendance',
                columns: [
                    { key: 'name', label: 'Name' },
                    { key: 'age', label: 'Age' },
                    { key: 'style', label: 'Style' },
                    { key: 'belt', label: 'Current Belt', kind: 'belt' },
                    { key: 'timeAtBelt', label: 'Time at Belt' },
                    { key: 'attendance', label: 'Attendance %' },
                    { key: 'feeStatus', label: 'Fee Status', kind: 'badge' },
                ],
                createLabel: 'Register Karateka',
            },
            beltRanks: {
                title: 'Belt Ranks',
                subtitle: 'Official Kyu & Dan belt ladder from White Belt to Black Dan',
                columns: [
                    { key: 'rank', label: 'Rank #' },
                    { key: 'belt', label: 'Belt', kind: 'belt' },
                    { key: 'kyu', label: 'Kyu / Dan' },
                    { key: 'minMonths', label: 'Min Tenure' },
                    { key: 'requiredKata', label: 'Required Kata' },
                ],
            },
            beltGrading: {
                title: 'Belt Grading',
                subtitle: 'Eligible karateka for upcoming grading — promote & issue certificate',
                columns: [
                    { key: 'karateka', label: 'Karateka' },
                    { key: 'currentBelt', label: 'Current Belt', kind: 'belt' },
                    { key: 'targetBelt', label: 'Target Belt', kind: 'belt' },
                    { key: 'attendance', label: 'Attendance %' },
                    { key: 'sensei', label: 'Examiner' },
                    { key: 'result', label: 'Status', kind: 'badge' },
                ],
                rowAction: {
                    label: 'Promote',
                    statusField: 'result',
                    nextStatus: 'Promoted',
                    toastMessage: name => `${name} promoted & belt certificate generated!`,
                },
            },
            tournaments: {
                title: 'Tournaments',
                subtitle: 'Kata & Kumite championships and medal tally',
                columns: [
                    { key: 'name', label: 'Tournament' },
                    { key: 'eventType', label: 'Events' },
                    { key: 'date', label: 'Date' },
                    { key: 'venue', label: 'Venue' },
                    { key: 'medalsWon', label: 'Medals' },
                    { key: 'status', label: 'Status', kind: 'badge' },
                ],
                createLabel: 'Add Tournament',
            },
            uniforms: {
                title: 'Uniforms & Gear',
                subtitle: 'Gi, belts, shin guards & kumite protective gear stock',
                columns: [
                    { key: 'item', label: 'Item' },
                    { key: 'size', label: 'Sizes' },
                    { key: 'stock', label: 'In Stock' },
                    { key: 'issued', label: 'Issued' },
                    { key: 'price', label: 'Price' },
                    { key: 'status', label: 'Status', kind: 'badge' },
                ],
                rowAction: {
                    label: 'Issue Gear',
                    toastMessage: name => `Issued uniform/gear: ${name}`,
                },
            },
        },
        dance: {
            programs: {
                title: 'Dance Programs',
                subtitle: 'Classical, contemporary & urban dance styles with exam boards',
                columns: [
                    { key: 'name', label: 'Dance Program' },
                    { key: 'style', label: 'Style' },
                    { key: 'level', label: 'Level' },
                    { key: 'ageGroup', label: 'Age Group' },
                    { key: 'examBoard', label: 'Exam Board' },
                    { key: 'choreographer', label: 'Choreographer' },
                    { key: 'schedule', label: 'Schedule' },
                    { key: 'fee', label: 'Fee' },
                    { key: 'enrolled', label: 'Enrolled', kind: 'progress' },
                ],
                createLabel: 'Add Dance Program',
            },
            batches: {
                title: 'Batches & Studios',
                subtitle: 'Studio floor schedule and rehearsal timings',
                columns: [
                    { key: 'session', label: 'Batch' },
                    { key: 'program', label: 'Program' },
                    { key: 'choreographer', label: 'Choreographer' },
                    { key: 'facility', label: 'Studio' },
                    { key: 'day', label: 'Days' },
                    { key: 'time', label: 'Time' },
                    { key: 'students', label: 'Students' },
                    { key: 'status', label: 'Status', kind: 'badge' },
                ],
            },
            students: {
                title: 'Dance Students',
                subtitle: 'Students, dance styles, grades & attendance',
                columns: [
                    { key: 'name', label: 'Name' },
                    { key: 'age', label: 'Age' },
                    { key: 'style', label: 'Style' },
                    { key: 'level', label: 'Level' },
                    { key: 'grade', label: 'Grade' },
                    { key: 'attendance', label: 'Attendance %' },
                    { key: 'feeStatus', label: 'Fee Status', kind: 'badge' },
                ],
                createLabel: 'Enroll Student',
            },
            performances: {
                title: 'Performances & Shows',
                subtitle: 'Stage showcases, participant counts, rehearsals & costume readiness',
                columns: [
                    { key: 'event', label: 'Show / Event' },
                    { key: 'date', label: 'Date' },
                    { key: 'venue', label: 'Venue' },
                    { key: 'participants', label: 'Dancers' },
                    { key: 'rehearsals', label: 'Rehearsals' },
                    { key: 'costumes', label: 'Costumes' },
                    { key: 'status', label: 'Status', kind: 'badge' },
                ],
                createLabel: 'Add Performance',
            },
            videoAssignments: {
                title: 'Video Assignments',
                subtitle: 'Student choreography submissions with choreographer feedback & rating',
                columns: [
                    { key: 'student', label: 'Student' },
                    { key: 'assignment', label: 'Assignment' },
                    { key: 'submittedOn', label: 'Submitted' },
                    { key: 'rating', label: 'Rating' },
                    { key: 'feedback', label: 'Feedback' },
                    { key: 'status', label: 'Status', kind: 'badge' },
                ],
                rowAction: {
                    label: 'Approve Review',
                    statusField: 'status',
                    nextStatus: 'Reviewed',
                    toastMessage: name => `Video assignment reviewed for ${name}`,
                },
            },
            gradeExams: {
                title: 'Grade Exams',
                subtitle: 'ISTD, Trinity & classical board examination cohorts',
                columns: [
                    { key: 'exam', label: 'Exam' },
                    { key: 'board', label: 'Board' },
                    { key: 'date', label: 'Exam Date' },
                    { key: 'candidates', label: 'Candidates' },
                    { key: 'status', label: 'Status', kind: 'badge' },
                ],
            },
            costumes: {
                title: 'Costumes & Props',
                subtitle: 'Stage costume inventory & fitting tracker',
                columns: [
                    { key: 'costume', label: 'Costume Set' },
                    { key: 'size', label: 'Sizes' },
                    { key: 'stock', label: 'Total' },
                    { key: 'assigned', label: 'Assigned' },
                    { key: 'status', label: 'Status', kind: 'badge' },
                ],
                rowAction: {
                    label: 'Mark Ready',
                    statusField: 'status',
                    nextStatus: 'Ready',
                    toastMessage: name => `Marked costume ready: ${name}`,
                },
            },
        },
        music: {
            programs: {
                title: 'Music Programs',
                subtitle: 'Instrumental & vocal tracks with 1-on-1 or ensemble formats',
                columns: [
                    { key: 'name', label: 'Music Program' },
                    { key: 'instrument', label: 'Instrument' },
                    { key: 'genre', label: 'Genre' },
                    { key: 'grade', label: 'Grades' },
                    { key: 'format', label: 'Format' },
                    { key: 'lessonLength', label: 'Length' },
                    { key: 'fee', label: 'Fee' },
                    { key: 'enrolled', label: 'Enrolled', kind: 'progress' },
                ],
                createLabel: 'Add Music Program',
            },
            batches: {
                title: 'Lesson Slots',
                subtitle: 'Instructor × day slot calendar — book open 1-on-1 or group slots',
                columns: [
                    { key: 'slot', label: 'Day & Time' },
                    { key: 'instructor', label: 'Instructor' },
                    { key: 'instrument', label: 'Instrument' },
                    { key: 'learner', label: 'Learner / Batch' },
                    { key: 'room', label: 'Room' },
                    { key: 'status', label: 'Status', kind: 'badge' },
                ],
                rowAction: {
                    label: 'Book Slot',
                    statusField: 'status',
                    nextStatus: 'Booked',
                    toastMessage: name => `Lesson slot booked: ${name}`,
                },
            },
            students: {
                title: 'Learners',
                subtitle: 'Music learners, instruments, grades & lesson pack balances',
                columns: [
                    { key: 'name', label: 'Name' },
                    { key: 'age', label: 'Age' },
                    { key: 'instrument', label: 'Instrument' },
                    { key: 'grade', label: 'Grade' },
                    { key: 'packBalance', label: 'Pack Balance' },
                    { key: 'feeStatus', label: 'Fee Status', kind: 'badge' },
                ],
                createLabel: 'Add Learner',
            },
            practiceLog: {
                title: 'Practice Log',
                subtitle: 'Weekly home practice minutes, streaks & instructor notes',
                columns: [
                    { key: 'learner', label: 'Learner' },
                    { key: 'piece', label: 'Repertoire / Piece' },
                    { key: 'minutes', label: 'Weekly Practice' },
                    { key: 'streak', label: 'Streak' },
                    { key: 'mentorNote', label: 'Instructor Note' },
                    { key: 'status', label: 'Status', kind: 'badge' },
                ],
            },
            gradeExams: {
                title: 'Grade Exams',
                subtitle: 'Trinity College London & ABRSM graded practicals',
                columns: [
                    { key: 'exam', label: 'Exam' },
                    { key: 'board', label: 'Board' },
                    { key: 'date', label: 'Date' },
                    { key: 'candidates', label: 'Candidates' },
                    { key: 'status', label: 'Status', kind: 'badge' },
                ],
            },
            recitals: {
                title: 'Recitals',
                subtitle: 'Student concerts, acoustic evenings & accompanist assignments',
                columns: [
                    { key: 'title', label: 'Recital' },
                    { key: 'date', label: 'Date' },
                    { key: 'venue', label: 'Venue' },
                    { key: 'performers', label: 'Performers' },
                    { key: 'accompanist', label: 'Accompanist' },
                    { key: 'status', label: 'Status', kind: 'badge' },
                ],
                createLabel: 'Schedule Recital',
            },
            instrumentRental: {
                title: 'Instrument Rental',
                subtitle: 'Academy pianos, guitars & violins rented to learners',
                columns: [
                    { key: 'instrument', label: 'Instrument' },
                    { key: 'rentedTo', label: 'Rented To' },
                    { key: 'monthlyFee', label: 'Monthly Fee' },
                    { key: 'dueBack', label: 'Return Due' },
                    { key: 'status', label: 'Status', kind: 'badge' },
                ],
                rowAction: {
                    label: 'Mark Returned',
                    statusField: 'status',
                    nextStatus: 'Available',
                    toastMessage: name => `Updated rental status for ${name}`,
                },
            },
        },
        creative: {
            programs: {
                title: 'Courses & Workshops',
                subtitle: 'Studio courses, weekend workshops, materials & kit fees',
                columns: [
                    { key: 'name', label: 'Course / Workshop' },
                    { key: 'medium', label: 'Medium' },
                    { key: 'format', label: 'Format' },
                    { key: 'level', label: 'Level' },
                    { key: 'materials', label: 'Materials' },
                    { key: 'kitFee', label: 'Kit Fee' },
                    { key: 'fee', label: 'Fee' },
                    { key: 'enrolled', label: 'Seats', kind: 'progress' },
                ],
                createLabel: 'Add Course / Workshop',
            },
            batches: {
                title: 'Studio Batches',
                subtitle: 'Weekly studio sessions and workshop schedules',
                columns: [
                    { key: 'session', label: 'Session' },
                    { key: 'program', label: 'Course / Workshop' },
                    { key: 'mentor', label: 'Mentor' },
                    { key: 'facility', label: 'Studio' },
                    { key: 'day', label: 'Day' },
                    { key: 'time', label: 'Time' },
                    { key: 'learners', label: 'Seats' },
                    { key: 'status', label: 'Status', kind: 'badge' },
                ],
            },
            students: {
                title: 'Learners',
                subtitle: 'Art learners, chosen mediums, levels & portfolio counts',
                columns: [
                    { key: 'name', label: 'Name' },
                    { key: 'age', label: 'Age' },
                    { key: 'medium', label: 'Medium' },
                    { key: 'level', label: 'Level' },
                    { key: 'portfolioCount', label: 'Portfolio Works' },
                    { key: 'feeStatus', label: 'Fee Status', kind: 'badge' },
                ],
                createLabel: 'Add Learner',
            },
            portfolio: {
                title: 'Portfolio & Gallery',
                subtitle: 'Curated student artworks with mentor critiques',
                columns: [
                    { key: 'title', label: 'Artwork Title' },
                    { key: 'learner', label: 'Learner' },
                    { key: 'medium', label: 'Medium' },
                    { key: 'mentorFeedback', label: 'Mentor Feedback' },
                    { key: 'status', label: 'Status', kind: 'badge' },
                ],
                rowAction: {
                    label: 'Feature in Exhibition',
                    statusField: 'status',
                    nextStatus: 'Exhibition Pick',
                    toastMessage: name => `Featured "${name}" in upcoming exhibition`,
                },
            },
            exhibitions: {
                title: 'Exhibitions',
                subtitle: 'Open studio shows, ceramic pop-ups & curated artworks',
                columns: [
                    { key: 'title', label: 'Exhibition' },
                    { key: 'date', label: 'Date' },
                    { key: 'venue', label: 'Venue' },
                    { key: 'artworks', label: 'Artworks' },
                    { key: 'status', label: 'Status', kind: 'badge' },
                ],
                createLabel: 'Add Exhibition',
            },
            materialKits: {
                title: 'Material Kits',
                subtitle: 'Workshop supply kits to prepare & mark ready',
                columns: [
                    { key: 'kit', label: 'Material Kit' },
                    { key: 'workshop', label: 'Workshop' },
                    { key: 'needed', label: 'Needed' },
                    { key: 'ready', label: 'Ready' },
                    { key: 'status', label: 'Status', kind: 'badge' },
                ],
                rowAction: {
                    label: 'Mark Ready',
                    statusField: 'status',
                    nextStatus: 'Ready',
                    toastMessage: name => `Material kit marked ready: ${name}`,
                },
            },
        },
    };

    const custom = categorySpecific[category]?.[section];
    if (custom) {
        return {
            title: custom.title ?? section,
            subtitle: custom.subtitle ?? `${cat.label} ${section}`,
            tabs: custom.tabs,
            tabField: custom.tabField,
            columns: custom.columns ?? [{ key: 'name', label: 'Name' }],
            createLabel: custom.createLabel,
            createFields: custom.createFields,
            rowAction: custom.rowAction,
            emptyText: custom.emptyText ?? `No ${section} records found yet.`,
            detailTabs: custom.detailTabs,
        };
    }

    // Shared sections tailored to each category's terminology
    switch (section) {
        case 'branches':
            return {
                title: 'Branches',
                subtitle: `Manage ${cat.label.toLowerCase()} centers, facilities & branch heads`,
                columns: SHARED_BRANCH_COLS,
                createLabel: 'Add Branch',
                createFields: [
                    { key: 'name', label: 'Branch Name', required: true },
                    { key: 'code', label: 'Code', required: true },
                    { key: 'address', label: 'Address' },
                    { key: 'manager', label: 'Branch Head' },
                ],
                emptyText: 'No branches configured yet.',
            };
        case 'guardians':
            return {
                title: 'Guardians',
                subtitle: `Parent & emergency contacts for ${term.studentPlural.toLowerCase()}`,
                columns: SHARED_GUARDIAN_COLS,
                createLabel: 'Add Guardian',
                createFields: [
                    { key: 'name', label: 'Guardian Name', required: true },
                    { key: 'phone', label: 'Phone', required: true },
                    { key: 'email', label: 'Email' },
                    { key: 'linked', label: `Linked ${term.student}` },
                    { key: 'relation', label: 'Relation' },
                ],
                emptyText: 'No guardians recorded yet.',
            };
        case 'staff':
            return {
                title: term.instructorPlural,
                subtitle: `${term.instructorPlural}, specialties & active schedules`,
                columns: [
                    { key: 'name', label: term.instructor },
                    { key: 'specialty', label: 'Specialty' },
                    { key: 'branch', label: 'Branch' },
                    { key: 'phone', label: 'Phone' },
                    { key: 'status', label: 'Status', kind: 'badge' },
                ],
                createLabel: `Add ${term.instructor}`,
                createFields: [
                    { key: 'name', label: `${term.instructor} Name`, required: true },
                    { key: 'specialty', label: 'Specialty', required: true },
                    { key: 'branch', label: 'Branch' },
                    { key: 'phone', label: 'Phone' },
                ],
                emptyText: `No ${term.instructorPlural.toLowerCase()} added yet.`,
            };
        case 'attendance':
            return {
                title: 'Attendance',
                subtitle: `Mark daily ${term.batch.toLowerCase()} attendance & auto-sync records`,
                columns: [
                    { key: Object.keys({ athlete: 1 })[0], label: term.student },
                    { key: 'date', label: 'Date' },
                    { key: 'status', label: 'Status', kind: 'badge' },
                ],
                rowAction: {
                    label: 'Mark Present',
                    statusField: 'status',
                    nextStatus: 'Present',
                    toastMessage: name => `Attendance saved as Present for ${name}`,
                },
                emptyText: 'No attendance entries for today yet.',
            };
        case 'fees':
            return {
                title: 'Fees & Plans',
                subtitle: `Pricing tiers & ${category === 'music' ? 'lesson packs' : 'fee plans'} for ${cat.label}`,
                columns: SHARED_FEE_PLAN_COLS,
                createLabel: 'Create Plan',
                createFields: [
                    { key: 'name', label: 'Plan Name', required: true },
                    { key: 'billing', label: 'Billing Cycle', type: 'select', options: ['Monthly', 'Quarterly', 'Per Pack', 'One-Time'] },
                    { key: 'amount', label: 'Amount', required: true, placeholder: '₹4,000' },
                    { key: 'features', label: 'Includes' },
                ],
                emptyText: 'No fee plans created yet.',
            };
        case 'invoices':
            return {
                title: 'Invoices & Dues',
                subtitle: 'Track paid, due & overdue invoices and record payments',
                tabs: ['All', 'Paid', 'Due', 'Overdue'],
                tabField: 'status',
                columns: SHARED_INVOICE_COLS,
                rowAction: {
                    label: 'Record Payment',
                    statusField: 'status',
                    nextStatus: 'Paid',
                    toastMessage: name => `Payment recorded for ${name}`,
                },
                emptyText: 'No invoices found.',
            };
        case 'certificates':
            return {
                title: 'Certificates',
                subtitle: `Issued ${term.progress.toLowerCase()} & achievement certificates`,
                columns: SHARED_CERT_COLS,
                createLabel: 'Issue Certificate',
                emptyText: 'No certificates issued yet.',
            };
        case 'reports':
            return {
                title: 'Reports & Analytics',
                subtitle: `Key performance metrics for ${cat.label}`,
                columns: SHARED_REPORT_COLS,
                emptyText: 'No report metrics available.',
            };
        case 'settings':
            return {
                title: 'Academy Settings',
                subtitle: `Configure ${cat.label} terminology, rules & defaults`,
                columns: SHARED_SETTINGS_COLS,
                emptyText: 'No settings configured.',
            };
        default:
            return {
                title: section.replace(/([A-Z])/g, ' $1').replace(/^./, s => s.toUpperCase()),
                subtitle: `${cat.label} management`,
                columns: [
                    { key: 'name', label: 'Name' },
                    { key: 'status', label: 'Status', kind: 'badge' },
                ],
                emptyText: `No records found for ${section}.`,
            };
    }
}
