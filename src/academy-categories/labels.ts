'use client';

import { useMemo } from 'react';
import { useAcademyCategory, useOptionalAcademyCategory } from './CategoryContext';
import type { CategoryKey } from './config';

export interface CategoryLabels {
    // Core terms (singular / plural / lowercase)
    course: string;
    courses: string;
    courseLower: string;
    coursesLower: string;
    batch: string;
    batches: string;
    batchLower: string;
    batchesLower: string;
    student: string;
    students: string;
    studentLower: string;
    studentsLower: string;
    studentIdPrefix: string;
    teacher: string;
    teachers: string;
    teacherLower: string;
    teachersLower: string;
    subject: string;
    subjects: string;
    subjectLower: string;
    subjectsLower: string;
    session: string;
    sessions: string;
    sessionLower: string;
    sessionsLower: string;
    level: string;
    standard: string;
    board: string;
    syllabus: string;
    exam: string;
    exams: string;
    marks: string;
    homework: string;
    tuitionFee: string;
    classroom: string;

    // Sidebar labels (same routes, same order, same icons)
    navDashboard: string;
    navBranches: string;
    navCourses: string;
    navBatches: string;
    navStudents: string;
    navIdCards: string;
    navGuardians: string;
    navFees: string;
    navInvoices: string;
    navPayments: string;
    navAttendance: string;
    navTests: string;
    navNotices: string;
    navAchievements: string;
    navStaff: string;
    navReports: string;
    navSettings: string;

    // Dashboard
    dashActiveStudents: string;
    dashClassesToday: string;
    dashScheduledBatchSessions: string;
    dashBatchCapacity: string;
    dashNewStudentsThisMonth: string;

    // Branches
    branchesSubtitle: string;
    branchesCoursesInBranch: string;
    branchesManageCourses: string;
    branchesNoCoursesAssigned: string;

    // Courses
    coursesPageTitle: string;
    coursesPageSubtitle: string;
    coursesCreateButton: string;
    coursesCreateFirstButton: string;
    coursesSearchPlaceholder: string;
    coursesEmptyState: string;
    coursesCreatedToast: string;
    coursesUpdatedToast: string;
    coursesDeletedToast: string;
    coursesColCourse: string;
    coursesColCategory: string;
    coursesColLevel: string;
    coursesColFee: string;
    coursesColBatches: string;

    // Batches
    batchesPageTitle: string;
    batchesPageSubtitle: string;
    batchesCreateButton: string;
    batchesSearchPlaceholder: string;
    batchesEmptyState: string;
    batchesColBatch: string;
    batchesColCourse: string;
    batchesColTeacher: string;
    batchesColClassroom: string;
    batchesColStudents: string;

    // Students
    studentsPageTitle: string;
    studentsPageSubtitle: string;
    studentsCreateButton: string;
    studentsSearchPlaceholder: string;
    studentsEmptyState: string;
    studentsColStudent: string;
    studentsColStandard: string;
    studentsColBatch: string;

    // Attendance
    attendancePageTitle: string;
    attendancePageSubtitle: string;

    // Tests & Results
    testsPageTitle: string;
    testsPageSubtitle: string;
    testsSearchPlaceholder: string;
    testsColSubjects: string;
    testsMarksSavedToast: string;

    // Fees / Invoices / Payments / Notices / Achievements / Staff / Reports / Settings / Guardians / ID Cards
    feesPageTitle: string;
    feesPageSubtitle: string;
    invoicesPageTitle: string;
    invoicesPageSubtitle: string;
    paymentsPageTitle: string;
    paymentsPageSubtitle: string;
    noticesPageTitle: string;
    noticesPageSubtitle: string;
    achievementsPageTitle: string;
    achievementsPageSubtitle: string;
    guardiansPageTitle: string;
    guardiansPageSubtitle: string;
    staffPageTitle: string;
    staffPageSubtitle: string;
    idCardsPageTitle: string;
    idCardsPageSubtitle: string;
    reportsPageTitle: string;
    reportsPageSubtitle: string;
    settingsPageTitle: string;
    settingsPageSubtitle: string;

    // Dropdown option overrides (undefined for tuition = keep exact existing options)
    subjectOptions?: string[];
    levelOptions?: string[];
    standardOptions?: string[];
    boardOptions?: string[];
}

export const TUITION_LABELS: CategoryLabels = {
    course: 'Course',
    courses: 'Courses',
    courseLower: 'course',
    coursesLower: 'courses',
    batch: 'Batch',
    batches: 'Batches',
    batchLower: 'batch',
    batchesLower: 'batches',
    student: 'Student',
    students: 'Students',
    studentLower: 'student',
    studentsLower: 'students',
    studentIdPrefix: 'STUD',
    teacher: 'Teacher',
    teachers: 'Teachers',
    teacherLower: 'teacher',
    teachersLower: 'teachers',
    subject: 'Subject',
    subjects: 'Subjects',
    subjectLower: 'subject',
    subjectsLower: 'subjects',
    session: 'Class',
    sessions: 'Classes',
    sessionLower: 'class',
    sessionsLower: 'classes',
    level: 'Level',
    standard: 'Standard / Class',
    board: 'Board',
    syllabus: 'Syllabus',
    exam: 'Exam / Test',
    exams: 'Exams & Tests',
    marks: 'Marks / Result',
    homework: 'Homework',
    tuitionFee: 'Tuition Fee',
    classroom: 'Classroom',

    navDashboard: 'Dashboard',
    navBranches: 'Branches',
    navCourses: 'Courses',
    navBatches: 'Batches & Schedule',
    navStudents: 'Students',
    navIdCards: 'Student ID Cards',
    navGuardians: 'Guardians',
    navFees: 'Dues',
    navInvoices: 'Invoice',
    navPayments: 'Payments',
    navAttendance: 'Attendance',
    navTests: 'Tests & Results',
    navNotices: 'Notices & Events',
    navAchievements: 'Achievements',
    navStaff: 'Users & Roles',
    navReports: 'Reports',
    navSettings: 'Settings',

    dashActiveStudents: 'Active Students',
    dashClassesToday: 'Classes Today',
    dashScheduledBatchSessions: 'Scheduled batch sessions',
    dashBatchCapacity: 'Batch Capacity',
    dashNewStudentsThisMonth: 'New students this month',

    branchesSubtitle: 'Campuses, classrooms, managers and capacity',
    branchesCoursesInBranch: 'COURSES IN THIS BRANCH',
    branchesManageCourses: 'Manage Courses',
    branchesNoCoursesAssigned: 'No courses assigned to this branch yet.',

    coursesPageTitle: 'Courses',
    coursesPageSubtitle: 'Course catalogue with subjects, tuition and enrollment',
    coursesCreateButton: 'Create Course',
    coursesCreateFirstButton: 'Create First Course',
    coursesSearchPlaceholder: 'Search courses, codes, subjects...',
    coursesEmptyState: 'No courses created yet.',
    coursesCreatedToast: 'Course created successfully',
    coursesUpdatedToast: 'Course updated successfully',
    coursesDeletedToast: 'Course deleted',
    coursesColCourse: 'Course',
    coursesColCategory: 'Category',
    coursesColLevel: 'Level',
    coursesColFee: 'Fee',
    coursesColBatches: 'Batches',

    batchesPageTitle: 'Batches & Schedule',
    batchesPageSubtitle: 'Batch rosters, instructors, capacity and the weekly timetable',
    batchesCreateButton: 'Create Batch',
    batchesSearchPlaceholder: 'Search batches, courses, instructors...',
    batchesEmptyState: 'No batches created yet.',
    batchesColBatch: 'Batch',
    batchesColCourse: 'Course',
    batchesColTeacher: 'Teacher',
    batchesColClassroom: 'Classroom',
    batchesColStudents: 'Students',

    studentsPageTitle: 'Students',
    studentsPageSubtitle: 'Student directory, enrollment, guardians and academic status',
    studentsCreateButton: 'Add Student',
    studentsSearchPlaceholder: 'Search students, admission no, phone...',
    studentsEmptyState: 'No students enrolled yet.',
    studentsColStudent: 'Student',
    studentsColStandard: 'Standard',
    studentsColBatch: 'Batch',

    attendancePageTitle: 'Attendance',
    attendancePageSubtitle: 'Daily session attendance register and parent notifications',

    testsPageTitle: 'Tests & Results',
    testsPageSubtitle: 'Schedule tests by subject, record marks and publish report cards to parents',
    testsSearchPlaceholder: 'Search tests, batches, subjects...',
    testsColSubjects: 'Subjects',
    testsMarksSavedToast: 'Marks saved. Totals, grades and ranks are updated.',

    feesPageTitle: 'Dues',
    feesPageSubtitle: 'Collect fees, follow up on overdue payments and set up fee plans',
    invoicesPageTitle: 'Invoice',
    invoicesPageSubtitle: 'Track student invoices, due dates and overdue balances',
    paymentsPageTitle: 'Payments',
    paymentsPageSubtitle: 'Fee receipts, payment modes and transaction history',
    noticesPageTitle: 'Notices & Events',
    noticesPageSubtitle: 'Announcements, circulars and upcoming academy events',
    achievementsPageTitle: 'Achievements',
    achievementsPageSubtitle: 'Celebrate and showcase student accomplishments',
    guardiansPageTitle: 'Guardians',
    guardiansPageSubtitle: 'Parent & guardian contacts linked to students',
    staffPageTitle: 'Users & Roles',
    staffPageSubtitle: 'Manage teachers, branch managers and staff permissions',
    idCardsPageTitle: 'Student ID Cards',
    idCardsPageSubtitle: 'Issue, verify and print student identity cards',
    reportsPageTitle: 'Reports',
    reportsPageSubtitle: 'Enrollment, attendance and fee collection analytics',
    settingsPageTitle: 'Settings',
    settingsPageSubtitle: 'Academy profile, branding and system preferences',
};

interface CoreTermSpec {
    course: string;
    courses: string;
    batch: string;
    batches: string;
    student: string;
    students: string;
    teacher: string;
    teachers: string;
    subject: string;
    subjects: string;
    session: string;
    sessions: string;
    level: string;
    standard: string;
    board: string;
    syllabus: string;
    exam: string;
    exams: string;
    marks: string;
    homework: string;
    tuitionFee: string;
    classroom: string;
    subjectOptions: string[];
    levelOptions: string[];
    standardOptions: string[];
    boardOptions: string[];
}

const AGE_GROUPS = ['Under 6', '6–8', '9–12', '13–16', '17–18', 'Adults (19+)', 'All Ages'];

function buildLabelsFromTerms(spec: CoreTermSpec): CategoryLabels {
    const courseLower = spec.course.toLowerCase();
    const coursesLower = spec.courses.toLowerCase();
    const batchLower = spec.batch.toLowerCase();
    const batchesLower = spec.batches.toLowerCase();
    const studentLower = spec.student.toLowerCase();
    const studentsLower = spec.students.toLowerCase();
    const teacherLower = spec.teacher.toLowerCase();
    const teachersLower = spec.teachers.toLowerCase();
    const subjectLower = spec.subject.toLowerCase();
    const subjectsLower = spec.subjects.toLowerCase();
    const sessionLower = spec.session.toLowerCase();
    const sessionsLower = spec.sessions.toLowerCase();

    return {
        ...spec,
        courseLower,
        coursesLower,
        batchLower,
        batchesLower,
        studentLower,
        studentsLower,
        // Music is told by its program word: its students are no longer called "Learner"
        studentIdPrefix: spec.course === 'Music Program' ? 'MUSIC' : (spec.student === 'Athlete' || spec.course === 'Program') ? 'ATHLETE' : spec.student === 'Karateka' ? 'KARATE' : spec.student === 'Learner' ? 'ART' : 'DANCE',
        teacherLower,
        teachersLower,
        subjectLower,
        subjectsLower,
        sessionLower,
        sessionsLower,

        navDashboard: 'Dashboard',
        navBranches: 'Branches',
        navCourses: spec.courses,
        navBatches: `${spec.batches} & Schedule`,
        navStudents: spec.students,
        navIdCards: `${spec.student} ID Cards`,
        navGuardians: 'Guardians',
        navFees: 'Dues',
        navInvoices: 'Invoice',
        navPayments: 'Payments',
        navAttendance: 'Attendance',
        navTests: spec.exams,
        navNotices: 'Notices & Events',
        navAchievements: 'Achievements',
        navStaff: `${spec.teachers} & Roles`,
        navReports: 'Reports',
        navSettings: 'Settings',

        dashActiveStudents: `Active ${spec.students}`,
        dashClassesToday: `${spec.sessions} Today`,
        dashScheduledBatchSessions: `Scheduled ${sessionsLower}`,
        dashBatchCapacity: `${spec.batch} Capacity`,
        dashNewStudentsThisMonth: `New ${studentsLower} this month`,

        branchesSubtitle: `Centers, ${spec.classroom.toLowerCase()}s, managers and capacity`,
        branchesCoursesInBranch: `${spec.courses.toUpperCase()} IN THIS BRANCH`,
        branchesManageCourses: `Manage ${spec.courses}`,
        branchesNoCoursesAssigned: `No ${coursesLower} assigned to this branch yet.`,

        coursesPageTitle: spec.courses,
        coursesPageSubtitle: `${spec.course} catalogue with ${subjectsLower}, fees and enrollment`,
        coursesCreateButton: `Create ${spec.course}`,
        coursesCreateFirstButton: `Create First ${spec.course}`,
        coursesSearchPlaceholder: `Search ${coursesLower}, codes, ${subjectsLower}...`,
        coursesEmptyState: `No ${coursesLower} created yet.`,
        coursesCreatedToast: `${spec.course} created successfully`,
        coursesUpdatedToast: `${spec.course} updated successfully`,
        coursesDeletedToast: `${spec.course} deleted`,
        coursesColCourse: spec.course,
        coursesColCategory: spec.subject,
        coursesColLevel: spec.level,
        coursesColFee: spec.tuitionFee,
        coursesColBatches: spec.batches,

        batchesPageTitle: `${spec.batches} & Schedule`,
        batchesPageSubtitle: `${spec.batch} rosters, ${teachersLower}, capacity and the weekly timetable`,
        batchesCreateButton: `Create ${spec.batch}`,
        batchesSearchPlaceholder: `Search ${batchesLower}, ${coursesLower}, ${teachersLower}...`,
        batchesEmptyState: `No ${batchesLower} created yet.`,
        batchesColBatch: spec.batch,
        batchesColCourse: spec.course,
        batchesColTeacher: spec.teacher,
        batchesColClassroom: spec.classroom,
        batchesColStudents: spec.students,

        studentsPageTitle: spec.students,
        studentsPageSubtitle: `${spec.student} directory, enrollment, guardians and progress status`,
        studentsCreateButton: `Add ${spec.student}`,
        studentsSearchPlaceholder: `Search ${studentsLower}, ID, phone...`,
        studentsEmptyState: `No ${studentsLower} enrolled yet.`,
        studentsColStudent: spec.student,
        studentsColStandard: spec.standard,
        studentsColBatch: spec.batch,

        attendancePageTitle: 'Attendance',
        attendancePageSubtitle: `Daily ${sessionLower} attendance register and parent notifications`,

        testsPageTitle: spec.exams,
        testsPageSubtitle: `Schedule ${spec.exams.toLowerCase()} by ${subjectLower}, record ${spec.marks.toLowerCase()} and publish reports`,
        testsSearchPlaceholder: `Search ${spec.exams.toLowerCase()}, ${batchesLower}, ${subjectsLower}...`,
        testsColSubjects: spec.subjects,
        testsMarksSavedToast: `${spec.marks} saved and rankings updated.`,

        feesPageTitle: 'Dues',
        feesPageSubtitle: `Collect ${spec.tuitionFee.toLowerCase()}s, follow up on overdue payments and set up fee plans`,
        invoicesPageTitle: 'Invoice',
        invoicesPageSubtitle: `Track ${studentLower} invoices, due dates and overdue balances`,
        paymentsPageTitle: 'Payments',
        paymentsPageSubtitle: 'Fee receipts, payment modes and transaction history',
        noticesPageTitle: 'Notices & Events',
        noticesPageSubtitle: 'Announcements, circulars and upcoming academy events',
        achievementsPageTitle: 'Achievements',
        achievementsPageSubtitle: `Celebrate and showcase ${studentLower} accomplishments`,
        guardiansPageTitle: 'Guardians',
        guardiansPageSubtitle: `Parent & guardian contacts linked to ${studentsLower}`,
        staffPageTitle: `${spec.teachers} & Roles`,
        staffPageSubtitle: `Manage ${teachersLower}, branch managers and staff permissions`,
        idCardsPageTitle: `${spec.student} ID Cards`,
        idCardsPageSubtitle: `Issue, verify and print ${studentLower} identity cards`,
        reportsPageTitle: 'Reports',
        reportsPageSubtitle: 'Enrollment, attendance and fee collection analytics',
        settingsPageTitle: 'Settings',
        settingsPageSubtitle: 'Academy profile, branding and system preferences',
    };
}

export const CATEGORY_LABELS: Record<CategoryKey, CategoryLabels> = {
    tuition: TUITION_LABELS,
    sports: buildLabelsFromTerms({
        course: 'Program',
        courses: 'Programs',
        batch: 'Training Batch',
        batches: 'Training Batches',
        student: 'Student',
        students: 'Students',
        teacher: 'Coach',
        teachers: 'Coaches',
        subject: 'Sport',
        subjects: 'Sports',
        session: 'Training Session',
        sessions: 'Training Sessions',
        level: 'Skill Level',
        standard: 'Age Group',
        board: 'Federation / Association',
        syllabus: 'Training Plan',
        exam: 'Assessment',
        exams: 'Assessments',
        marks: 'Performance Score',
        homework: 'Practice Drill',
        tuitionFee: 'Training Fee',
        classroom: 'Ground / Court',
        subjectOptions: ['Cricket', 'Football', 'Badminton', 'Basketball', 'Volleyball', 'Tennis', 'Table Tennis', 'Swimming', 'Athletics', 'Skating', 'Chess', 'Gym', 'Yoga', 'Zumba', 'Other'],
        levelOptions: ['Beginner', 'Intermediate', 'Advanced'],
        standardOptions: AGE_GROUPS,
        boardOptions: ['District Association', 'State Association', 'National Federation', 'None'],
    }),
    karate: buildLabelsFromTerms({
        course: 'Training Program',
        courses: 'Training Programs',
        batch: 'Dojo Class',
        batches: 'Dojo Classes',
        student: 'Karateka',
        students: 'Karateka',
        teacher: 'Sensei',
        teachers: 'Senseis',
        subject: 'Style',
        subjects: 'Styles',
        session: 'Dojo Session',
        sessions: 'Dojo Sessions',
        level: 'Belt Level',
        standard: 'Age Group',
        board: 'Federation',
        syllabus: 'Belt Syllabus',
        exam: 'Belt Grading',
        exams: 'Belt Gradings',
        marks: 'Grading Result',
        homework: 'Practice Kata',
        tuitionFee: 'Training Fee',
        classroom: 'Dojo',
        subjectOptions: ['Shotokan', 'Goju-Ryu', 'Kyokushin', 'Wado-Ryu', 'Taekwondo', 'Judo', 'Kickboxing', 'Kung Fu', 'Self-Defence', 'Other'],
        levelOptions: ['White', 'Yellow', 'Orange', 'Green', 'Blue', 'Purple', 'Brown', 'Black'],
        standardOptions: AGE_GROUPS,
        boardOptions: ['KIF', 'WKF', 'Independent'],
    }),
    dance: buildLabelsFromTerms({
        course: 'Dance Program',
        courses: 'Dance Programs',
        batch: 'Batch',
        batches: 'Batches',
        student: 'Student',
        students: 'Students',
        teacher: 'Choreographer',
        teachers: 'Choreographers',
        subject: 'Dance Style',
        subjects: 'Dance Styles',
        session: 'Dance Class',
        sessions: 'Dance Classes',
        level: 'Level',
        standard: 'Age Group',
        board: 'Exam Board',
        syllabus: 'Syllabus',
        exam: 'Grade Exam',
        exams: 'Assessments',
        marks: 'Exam Result',
        homework: 'Practice Routine',
        tuitionFee: 'Class Fee',
        classroom: 'Studio',
        subjectOptions: ['Bharatanatyam', 'Kathak', 'Odissi', 'Kuchipudi', 'Garba / Folk', 'Bollywood', 'Hip-Hop', 'Contemporary', 'Salsa', 'Ballet', 'Other'],
        levelOptions: ['Beginner', 'Intermediate', 'Advanced'],
        standardOptions: AGE_GROUPS,
        boardOptions: ['Gandharva', 'Prayag Sangeet Samiti', 'None'],
    }),
    music: buildLabelsFromTerms({
        course: 'Music Program',
        courses: 'Music Programs',
        batch: 'Lesson Batch',
        batches: 'Lesson Batches',
        student: 'Student',
        students: 'Students',
        teacher: 'Instructor',
        teachers: 'Instructors',
        subject: 'Instrument',
        subjects: 'Instruments',
        session: 'Lesson',
        sessions: 'Lessons',
        level: 'Grade',
        standard: 'Age Group',
        board: 'Exam Board',
        syllabus: 'Syllabus',
        exam: 'Grade Exam',
        exams: 'Assessments',
        marks: 'Exam Result',
        homework: 'Practice Task',
        tuitionFee: 'Lesson Fee',
        classroom: 'Music Room',
        subjectOptions: ['Guitar', 'Piano / Keyboard', 'Violin', 'Drums', 'Tabla', 'Flute', 'Sitar', 'Ukulele', 'Hindustani Vocal', 'Carnatic Vocal', 'Western Vocal', 'Other'],
        levelOptions: ['Grade 1', 'Grade 2', 'Grade 3', 'Grade 4', 'Grade 5', 'Grade 6', 'Grade 7', 'Grade 8'],
        standardOptions: AGE_GROUPS,
        boardOptions: ['Trinity', 'ABRSM', 'Rockschool', 'Gandharva', 'None'],
    }),
    creative: buildLabelsFromTerms({
        course: 'Course',
        courses: 'Courses',
        batch: 'Batch',
        batches: 'Batches',
        student: 'Learner',
        students: 'Learners',
        teacher: 'Mentor',
        teachers: 'Mentors',
        subject: 'Art Medium',
        subjects: 'Art Mediums',
        session: 'Art Session',
        sessions: 'Art Sessions',
        level: 'Skill Level',
        standard: 'Age Group',
        board: 'Certification',
        syllabus: 'Course Plan',
        exam: 'Assessment',
        exams: 'Assessments',
        marks: 'Review Score',
        homework: 'Practice Work',
        tuitionFee: 'Course Fee',
        classroom: 'Studio',
        subjectOptions: ['Painting', 'Sketching', 'Watercolour', 'Acrylic / Oil', 'Pottery / Clay', 'Calligraphy', 'Mandala', 'Resin Art', 'Craft', 'Photography', 'Digital Art', 'Other'],
        levelOptions: ['Beginner', 'Intermediate', 'Advanced'],
        standardOptions: AGE_GROUPS,
        boardOptions: ['None', 'Certificate Course'],
    }),
};

export function useLabels(): CategoryLabels {
    const category = useOptionalAcademyCategory()?.category ?? 'tuition';
    return useMemo(() => CATEGORY_LABELS[category] ?? TUITION_LABELS, [category]);
}

/** Formats stored invoice/fee designations so non-tuition academies (e.g. sports) show Training Fee instead of Tuition Fee. */
export function formatFeeDesignation(designation: string | null | undefined, category?: string, fallback?: string): string {
    const raw = (designation ?? '').trim();
    if (!raw) return fallback || 'Tuition Fee';
    // The academy's own fee word, as on invoices and receipts (lib/fee-documents docDesignation): a music academy's
    // installment reads "… Lesson" everywhere, not "… Lesson" on the receipt and "… Tuition" on the Dues page (QA B-17)
    const fee = (category && CATEGORY_LABELS[category as CategoryKey]?.tuitionFee) || 'Tuition Fee';
    const word = fee.replace(/\s*fee$/i, '') || 'Tuition';
    if (word.toLowerCase() === 'tuition') return raw;
    return raw
        .replace(/\bTuition\s+Fee\b/gi, fee)
        .replace(/\bTuition\b/gi, word);
}
