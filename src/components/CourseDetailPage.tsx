import React, { useState, useEffect } from 'react';
import { motion } from 'motion/react';
import {
  ArrowLeft,
  BookOpen,
  Calendar,
  Clock,
  Video,
  FileText,
  CheckCircle2,
  Sparkles,
  Bot,
  Send,
  ChevronDown,
  ChevronUp,
  Lock,
  FileDown,
  Globe,
  UserCheck,
  Upload,
  ExternalLink,
  ClipboardCheck,
  Award,
  Users,
  Play,
  Star,
  MessageSquare,
  Trash2,
  LogIn,
  ArrowUpRight,
} from 'lucide-react';
import confetti from 'canvas-confetti';
import type {
  AcademicAssessment,
  CalendarEvent,
  Course,
  CourseReview,
  EnrollmentIntakePayload,
  StudentSubmission,
  User,
} from '../types';
import {
  formatScheduleWithUSReference,
  formatToLocalTime,
  getUserTimezoneShort,
} from '../utils/timezone';
import { resolveMediaSrc } from '../assets/fallbacks';
import {
  getAuthHeaders,
  parseApiJsonResponse,
  readApiResponseJson,
} from '../services/firebaseService';
import { CourseRecordingsWorkspace } from './CourseRecordingsWorkspace';
import { AssignmentSubmissionBox } from './AssignmentSubmissionBox';
import { ModuleQuizRunner } from './ModuleQuizRunner';
import { CourseCertificateCard } from './CourseCertificateCard';
import { SymbolicAvatar } from './SymbolicAvatar';
import { StarRatingDisplay, StarRatingInput } from './StarRating';
import {
  findQuizForModule,
  getCourseModuleProgress,
  loadCompletedModuleIds,
  saveCompletedModuleIds,
  resolveAssessmentTitle,
  MODULE_COMPLETION_EVENT,
} from '../utils/moduleQuizHelper';

function getSafeHttpUrl(rawUrl?: string | null): string {
  const trimmed = String(rawUrl || '').trim();
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:' ? trimmed : '';
  } catch {
    return '';
  }
}

interface CourseDetailPageProps {
  course: Course | null;
  events?: CalendarEvent[];
  currentUser: User | null;
  customLogoUrl?: string;
  onBackToCourses: () => void;
  onEnrollWithIntake: (
    courseId: string,
    intake: EnrollmentIntakePayload
  ) => Promise<void>;
  onJoinClassWithAttendance: (courseId: string, scheduleId: string) => void;
  onJoinEventMeeting?: (ev: CalendarEvent) => void;
  onStartMeeting?: (info: {
    title: string;
    courseId: string;
    courseTitle: string;
    scheduleId: string;
    instructorName: string;
    meetingId: string;
    meetingPasscode?: string;
    joinUrl?: string;
  }) => void;
  onNavigateToPortal: () => void;
  onNavigateToRegistration?: (course: Course) => void;
  onRefreshData?: () => void;
  courseReviews?: CourseReview[];
  onSaveCourseReview?: (courseId: string, rating: number, comment: string) => Promise<void>;
  onDeleteCourseReview?: (courseId: string, reviewId: string) => Promise<void>;
  onSelectInstructor?: (instructorId: string, instructorName: string) => void;
  onNavigateAuth?: (mode: 'signin' | 'signup') => void;
}

export const CourseDetailPage: React.FC<CourseDetailPageProps> = ({
  course,
  events = [],
  currentUser,
  customLogoUrl,
  onBackToCourses,
  onEnrollWithIntake,
  onJoinClassWithAttendance,
  onJoinEventMeeting,
  onStartMeeting,
  onNavigateToPortal,
  onNavigateToRegistration,
  onRefreshData,
  courseReviews = [],
  onSaveCourseReview,
  onDeleteCourseReview,
  onSelectInstructor,
  onNavigateAuth,
}) => {
  const [activeTab, setActiveTab] = useState<
    'recordings' | 'syllabus' | 'schedules' | 'materials' | 'assignments' | 'reviews' | 'tutor'
  >('recordings');
  const [expandedModules, setExpandedModules] = useState<Record<string, boolean>>({});
  const [enrollDrawerOpen, setEnrollDrawerOpen] = useState(false);
  const [isEnrolling, setIsEnrolling] = useState(false);
  const [enrollmentSuccess, setEnrollmentSuccess] = useState(false);
  const [enrollError, setEnrollError] = useState<string | null>(null);

  // SeerahVerse Structured Enrollment Intake Form State
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phoneWhatsApp, setPhoneWhatsApp] = useState('');
  const [age, setAge] = useState('');
  const [gender, setGender] = useState<'male' | 'female'>('male');
  const [country, setCountry] = useState('');
  const [city, setCity] = useState('');
  const [educationBackground, setEducationBackground] = useState('');
  const [preferredLanguage, setPreferredLanguage] = useState<
    'English' | 'Urdu' | 'Hindi' | 'Bi-lingual' | 'Kashmiri'
  >('English');
  const [motivation, setMotivation] = useState('');

  // Embedded AI Tutor state
  const [tutorQuery, setTutorQuery] = useState('');
  const [tutorMessages, setTutorMessages] = useState<
    Array<{ sender: 'user' | 'tutor'; text: string }>
  >([]);
  const [isAskingTutor, setIsAskingTutor] = useState(false);

  // Student assignment submissions & post-module quiz state
  const [mySubmissions, setMySubmissions] = useState<StudentSubmission[]>([]);
  const [loadingSubmissions, setLoadingSubmissions] = useState(false);
  const [activeAssignmentTarget, setActiveAssignmentTarget] = useState<Pick<
    AcademicAssessment,
    'id' | 'title' | 'type' | 'points' | 'allowFileUpload'
  > | null>(null);
  const [completedModuleIds, setCompletedModuleIds] = useState<string[]>([]);
  const [activeModuleQuiz, setActiveModuleQuiz] = useState<AcademicAssessment | null>(null);

  // Course Review Form State
  const [reviewRating, setReviewRating] = useState<number>(5);
  const [reviewComment, setReviewComment] = useState<string>('');
  const [isSubmittingReview, setIsSubmittingReview] = useState<boolean>(false);
  const [reviewStatus, setReviewStatus] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  useEffect(() => {
    if (currentUser) {
      setFullName(`${currentUser.firstName} ${currentUser.lastName}`.trim());
      setEmail(currentUser.email || '');
      setGender(currentUser.gender === 'female' ? 'female' : 'male');
    }
  }, [currentUser?.id, currentUser?.email]);

  useEffect(() => {
    if (!currentUser?.id || !course?.id) {
      setMySubmissions([]);
      setCompletedModuleIds([]);
      return;
    }
    setCompletedModuleIds(loadCompletedModuleIds(currentUser.id, course.id));

    const handleSyncCompletion = (ev: Event) => {
      const detail = (ev as CustomEvent<{ studentId: string; courseId: string; moduleIds: string[] }>).detail;
      if (detail?.studentId === currentUser.id && detail?.courseId === course.id) {
        setCompletedModuleIds(detail.moduleIds);
      }
    };
    window.addEventListener(MODULE_COMPLETION_EVENT, handleSyncCompletion);

    let active = true;
    setLoadingSubmissions(true);
    (async () => {
      try {
        const headers = await getAuthHeaders();
        const res = await fetch('/api/submissions/me', {
          headers,
          credentials: 'include',
        });
        if (res.ok && active) {
          const parsed = await parseApiJsonResponse<StudentSubmission[]>(res);
          if (Array.isArray(parsed.data)) {
            setMySubmissions(parsed.data);
          }
        }
      } catch {
        // Ignore transient network errors
      } finally {
        if (active) setLoadingSubmissions(false);
      }
    })();
    return () => {
      active = false;
      window.removeEventListener(MODULE_COMPLETION_EVENT, handleSyncCompletion);
    };
  }, [currentUser?.id, course?.id]);

  useEffect(() => {
    setActiveAssignmentTarget(null);
    setActiveModuleQuiz(null);
    setReviewStatus(null);
  }, [course?.id]);

  const currentCourseReviews = React.useMemo(() => {
    if (!course?.id) return [];
    return courseReviews
      .filter((r) => r.courseId === course.id)
      .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());
  }, [courseReviews, course?.id]);

  const myCourseReview = React.useMemo(() => {
    if (!currentUser?.id) return null;
    return currentCourseReviews.find((r) => r.authorId === currentUser.id) || null;
  }, [currentCourseReviews, currentUser?.id]);

  const averageCourseRating = React.useMemo(() => {
    if (currentCourseReviews.length === 0) return 0;
    const sum = currentCourseReviews.reduce((acc, r) => acc + (Number(r.rating) || 0), 0);
    return Number((sum / currentCourseReviews.length).toFixed(1));
  }, [currentCourseReviews]);

  useEffect(() => {
    if (myCourseReview) {
      setReviewRating(myCourseReview.rating);
      setReviewComment(myCourseReview.comment);
    } else {
      setReviewRating(5);
      setReviewComment('');
    }
    setReviewStatus(null);
  }, [course?.id, myCourseReview?.id]);

  if (!course) {
    return (
      <div className="max-w-4xl mx-auto px-4 py-16 text-center space-y-4">
        <h2 className="text-xl font-bold text-slate-900 dark:text-white">
          Course Not Found
        </h2>
        <button
          type="button"
          onClick={onBackToCourses}
          className="px-4 py-2 rounded-xl bg-[#00F2FE] text-slate-950 font-bold text-xs"
        >
          Back to Course Catalog
        </button>
      </div>
    );
  }

  const isEnrolled = currentUser
    ? course.enrolledStudentIds.includes(currentUser.id)
    : false;
  const isStaff = currentUser?.role === 'admin' || currentUser?.role === 'teacher';
  const visibleVideoArchives = (course.videoArchives || []).filter(
    (r) => isStaff || r.approvalStatus !== 'pending'
  );
  const courseSubmissions = mySubmissions.filter((s) => s.courseId === course.id);

  const courseMeetings = (() => {
    const items: Array<{
      key: string;
      id: string;
      kind: 'schedule' | 'event';
      eventObj?: CalendarEvent;
      title: string;
      instructorName: string;
      dateStr?: string;
      dayOfWeek?: string;
      timeUtc: string;
      sourceTimezone?: string;
      sourceTime?: string;
      durationMinutes: number;
      joinUrl?: string;
      meetingId: string;
      passcode?: string;
      isLiveNow?: boolean;
    }> = [];
    const seenRooms = new Set<string>();
    (course.schedules || []).forEach((sch) => {
      seenRooms.add((sch.zoomMeetingId || sch.zoomJoinUrl || sch.id).replace(/\s+/g, ''));
      items.push({
        key: `sch-${sch.id}`,
        id: sch.id,
        kind: 'schedule',
        title: sch.title,
        instructorName: sch.instructorName || course.instructorName,
        dateStr: sch.dateStr,
        dayOfWeek: sch.dayOfWeek,
        timeUtc: sch.timeUtc,
        sourceTimezone: sch.sourceTimezone,
        sourceTime: sch.sourceTime,
        durationMinutes: sch.durationMinutes || 90,
        joinUrl: sch.zoomJoinUrl,
        meetingId: sch.zoomMeetingId,
        passcode: sch.zoomPasscode,
        isLiveNow: sch.isLiveNow,
      });
    });
    events
      .filter((ev) => !ev.isDerived && ev.courseId === course.id && Boolean(ev.joinUrl || ev.meetingId))
      .forEach((ev) => {
        const norm = (ev.meetingId || ev.joinUrl || ev.id).replace(/\s+/g, '');
        if (seenRooms.has(norm)) return;
        seenRooms.add(norm);
        items.push({
          key: `ev-${ev.id}`,
          id: ev.id,
          kind: 'event',
          eventObj: ev,
          title: ev.title,
          instructorName: ev.instructorName || course.instructorName,
          dateStr: ev.dateStr,
          dayOfWeek: ev.dayOfWeek,
          timeUtc: ev.startUtc || ev.timeUtc || '',
          sourceTimezone: ev.sourceTimezone,
          sourceTime: ev.sourceTime,
          durationMinutes: ev.durationMinutes || 90,
          joinUrl: ev.joinUrl,
          meetingId: ev.meetingId || 'SANCTUARY',
          passcode: ev.meetingPasscode,
          isLiveNow: ev.isLiveNow,
        });
      });
    return items;
  })();
  const primaryCourseMeeting = courseMeetings[0];
  const courseZoomLink =
    getSafeHttpUrl(course.zoomLink) || getSafeHttpUrl(primaryCourseMeeting?.joinUrl);

  // Live SeerahVerse-style cohort seat math
  const maxSpots = Math.max(1, course.maxSpots ?? 50);
  const enrolledCount = course.enrolledStudentIds.length;
  const spotsAvailable = Math.max(0, maxSpots - enrolledCount);
  const seatFillPct = Math.min(100, Math.round((enrolledCount / maxSpots) * 100));
  const lowSpotsThreshold = Math.max(5, Math.floor(maxSpots * 0.2));
  const isBatchFull = spotsAvailable === 0;
  const deadlineMs = course.enrollmentDeadlineUtc
    ? Date.parse(course.enrollmentDeadlineUtc)
    : NaN;
  const hasDeadline = !Number.isNaN(deadlineMs);
  const isDeadlinePassed = hasDeadline && Date.now() > deadlineMs;
  const formattedDeadline = hasDeadline
    ? formatToLocalTime(course.enrollmentDeadlineUtc!)
    : null;
  const courseDurationLabel = course.durationLabel || '12 Weeks';
  const isRegistrationBlocked = (isBatchFull || isDeadlinePassed) && !isStaff;

  const seatStatusLabel = isDeadlinePassed
    ? 'Time Limit Closed'
    : isBatchFull
    ? 'Batch Full'
    : spotsAvailable <= lowSpotsThreshold
    ? 'Filling Fast'
    : 'Seats Open';
  const seatTextTone =
    isBatchFull || isDeadlinePassed
      ? 'text-rose-600 dark:text-rose-400'
      : spotsAvailable <= lowSpotsThreshold
      ? 'text-amber-600 dark:text-amber-400'
      : 'text-emerald-600 dark:text-emerald-400';
  const seatBarColor =
    isBatchFull || isDeadlinePassed
      ? 'bg-rose-500'
      : spotsAvailable <= lowSpotsThreshold
      ? 'bg-amber-500'
      : 'bg-emerald-500';

  const isModuleOpen = (id: string, idx: number) =>
    expandedModules[id] !== undefined ? expandedModules[id] : idx === 0;

  const toggleModule = (id: string, idx: number) => {
    setExpandedModules((prev) => ({
      ...prev,
      [id]: !(prev[id] !== undefined ? prev[id] : idx === 0),
    }));
  };

  const handleOpenEnrollmentForm = () => {
    if (onNavigateToRegistration) {
      onNavigateToRegistration(course);
      return;
    }
    setEnrollError(null);
    setEnrollDrawerOpen(true);
  };

  const handleSubmitEnrollment = async (e: React.FormEvent) => {
    e.preventDefault();
    setEnrollError(null);
    if (!fullName.trim() || !email.trim()) {
      setEnrollError('Please enter your Full Name and Email Address to complete enrollment.');
      return;
    }

    setIsEnrolling(true);
    try {
      await onEnrollWithIntake(course.id, {
        courseId: course.id,
        studentId: currentUser?.id,
        fullName: fullName.trim(),
        email: email.trim().toLowerCase(),
        phoneWhatsApp: phoneWhatsApp.trim(),
        age: age.trim(),
        gender,
        country: country.trim(),
        city: city.trim(),
        educationBackground: educationBackground.trim(),
        preferredLanguage,
        motivation: motivation.trim(),
      });
      setEnrollDrawerOpen(false);
      setEnrollmentSuccess(true);
      setActiveTab('recordings');
      confetti({
        particleCount: 85,
        spread: 72,
        origin: { y: 0.6 },
        colors: ['#00F2FE', '#10B981', '#38BDF8'],
      });
      setTimeout(() => setEnrollmentSuccess(false), 7000);
    } catch (err: unknown) {
      setEnrollError(
        err instanceof Error ? err.message : 'Unable to process enrollment right now.'
      );
    } finally {
      setIsEnrolling(false);
    }
  };

  const handleAskTutor = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tutorQuery.trim() || isAskingTutor) return;

    const userText = tutorQuery.trim();
    setTutorMessages((prev) => [...prev, { sender: 'user', text: userText }]);
    setTutorQuery('');
    setIsAskingTutor(true);

    try {
      const res = await fetch('/api/ai/tutor', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          courseTitle: course.title,
          moduleContext: course.modules,
          query: userText,
        }),
      });
      const data = await readApiResponseJson<{ answer?: string }>(res);
      setTutorMessages((prev) => [
        ...prev,
        {
          sender: 'tutor',
          text:
            data?.answer ||
            'Thank you for your question. Please review the syllabus modules.',
        },
      ]);
    } catch {
      setTutorMessages((prev) => [
        ...prev,
        {
          sender: 'tutor',
          text: 'I am temporarily unable to reach the knowledge base. Please check back shortly.',
        },
      ]);
    } finally {
      setIsAskingTutor(false);
    }
  };

  if (enrollDrawerOpen) {
    return (
      <section className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
        <div className="flex items-center justify-between gap-4">
          <button
            type="button"
            onClick={() => setEnrollDrawerOpen(false)}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-[#0284C7] dark:hover:border-[#00F2FE] transition-colors whitespace-nowrap"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back to {course.code} Overview</span>
          </button>
          <span className="text-xs font-mono text-[#0284C7] dark:text-[#00F2FE]">
            Cohort Admission
          </span>
        </div>

        <div className="w-full rounded-3xl bg-white dark:bg-[#0A192F] border border-slate-200 dark:border-slate-700 shadow-lg overflow-hidden">
          <div className="p-6 sm:p-8 bg-gradient-to-r from-[#0F2942] to-[#0A192F] text-white border-b border-slate-800">
            <div className="text-xs font-mono uppercase tracking-wider text-[#00F2FE]">
              Cohort Admission &amp; Enrollment · {course.code}
            </div>
            <h1 className="text-xl sm:text-2xl font-extrabold mt-1">
              Enroll in {course.title}
            </h1>
            <p className="text-xs sm:text-sm text-slate-300 mt-1">
              Complete your student intake profile to unlock all class recordings, downloadable PDFs, and live cohort classrooms.
            </p>
          </div>

          <div className="px-6 sm:px-8 py-4 bg-slate-50 dark:bg-slate-950/75 border-b border-slate-200 dark:border-slate-800 grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
            <div>
              <div className="text-[10px] font-mono uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Students Enrolled
              </div>
              <div className="text-sm font-bold text-slate-900 dark:text-white font-mono tabular-nums mt-0.5">
                {enrolledCount} of {maxSpots}
              </div>
            </div>
            <div>
              <div className="text-[10px] font-mono uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Spots Available
              </div>
              <div className={`text-sm font-bold font-mono tabular-nums mt-0.5 ${seatTextTone}`}>
                {spotsAvailable} Remaining ({seatStatusLabel})
              </div>
            </div>
            <div>
              <div className="text-[10px] font-mono uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Tuition &amp; Fee
              </div>
              <div className="text-sm font-bold text-emerald-600 dark:text-emerald-400 font-mono tabular-nums mt-0.5">
                Free ($0 — Waived)
              </div>
            </div>
          </div>

          <form onSubmit={handleSubmitEnrollment} className="p-6 sm:p-8 space-y-4 text-xs sm:text-sm">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Full Name <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="e.g. Zayd Farooq"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:border-[#00F2FE]"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Email Address <span className="text-rose-500">*</span>
                </label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:border-[#00F2FE]"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Phone / WhatsApp Number (Optional)
                </label>
                <input
                  type="tel"
                  value={phoneWhatsApp}
                  onChange={(e) => setPhoneWhatsApp(e.target.value)}
                  placeholder="+1 555 234 5678 (optional)"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:border-[#00F2FE]"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Age
                  </label>
                  <input
                    type="number"
                    min={10}
                    max={99}
                    value={age}
                    onChange={(e) => setAge(e.target.value)}
                    placeholder="24"
                    className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:border-[#00F2FE]"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Cohort Track <span className="text-rose-500">*</span>
                  </label>
                  <select
                    value={gender}
                    onChange={(e) =>
                      setGender(e.target.value === 'female' ? 'female' : 'male')
                    }
                    className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:border-[#00F2FE]"
                  >
                    <option value="male">Brothers</option>
                    <option value="female">Sisters</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Country
                </label>
                <input
                  type="text"
                  value={country}
                  onChange={(e) => setCountry(e.target.value)}
                  placeholder="e.g. United Kingdom"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:border-[#00F2FE]"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  City
                </label>
                <input
                  type="text"
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  placeholder="e.g. London"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:border-[#00F2FE]"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Educational Background
                </label>
                <input
                  type="text"
                  value={educationBackground}
                  onChange={(e) => setEducationBackground(e.target.value)}
                  placeholder="High School / University / Alimiyyah"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:border-[#00F2FE]"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Preferred Instruction Language
                </label>
                <select
                  value={preferredLanguage}
                  onChange={(e) => setPreferredLanguage(e.target.value as any)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:border-[#00F2FE]"
                >
                  <option value="English">English</option>
                  <option value="Urdu">Urdu</option>
                  <option value="Hindi">Hindi</option>
                  <option value="Bi-lingual">Bi-lingual</option>
                  <option value="Kashmiri">Kashmiri</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Learning Goals &amp; Prior Study (Optional)
              </label>
              <textarea
                rows={3}
                value={motivation}
                onChange={(e) => setMotivation(e.target.value)}
                placeholder="Share any relevant background or questions for Instructor Mustaqeem Shaikh..."
                className="w-full p-3.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:border-[#00F2FE]"
              />
            </div>

            {enrollError && (
              <div className="p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/70 border border-rose-200 dark:border-rose-500/40 text-xs text-rose-700 dark:text-rose-300">
                {enrollError}
              </div>
            )}

            <div className="pt-3 flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 dark:border-slate-800">
              <div className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                <Globe className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                <span>No payment or transfer required · Free ($0) instant admission</span>
              </div>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => setEnrollDrawerOpen(false)}
                  className="px-4 py-2.5 rounded-xl text-xs font-medium text-slate-600 dark:text-slate-300 whitespace-nowrap"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isEnrolling || (isBatchFull && !isStaff)}
                  className="px-6 py-2.5 rounded-xl text-xs font-bold text-slate-950 bg-gradient-to-r from-[#00F2FE] to-[#10B981] hover:brightness-110 transition-all shadow-md flex items-center gap-2 disabled:opacity-50 whitespace-nowrap"
                >
                  <UserCheck className="w-4 h-4" />
                  {isEnrolling
                    ? 'Confirming Free Enrollment...'
                    : isBatchFull && !isStaff
                    ? 'Batch Full (0 Spots)'
                    : 'Complete Free Enrollment ($0)'}
                </button>
              </div>
            </div>
          </form>
        </div>
      </section>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
      {/* Top Back Navigation */}
      <div className="flex items-center justify-between gap-4">
        <button
          type="button"
          onClick={onBackToCourses}
          className="inline-flex items-center gap-2 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:text-[#0284C7] dark:hover:text-[#00F2FE] transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to All Courses</span>
        </button>

        <div className="text-xs font-mono text-slate-500 dark:text-slate-400">
          {course.code} · {course.level} Track
        </div>
      </div>

      {/* SeerahVerse-Inspired Course Overview Hero */}
      <section className="rounded-3xl bg-white dark:bg-gradient-to-br dark:from-[#0F2942]/90 dark:via-[#0A192F] dark:to-[#071120] border border-slate-200 dark:border-slate-800 shadow-xl overflow-hidden">
        {/* Hero Split Body */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 p-6 sm:p-8 lg:p-10 items-stretch">
          {/* Course Narrative & Primary Action */}
          <div className="lg:col-span-7 flex flex-col justify-between space-y-5">
            <div className="space-y-4">
              <div className="flex flex-wrap items-center gap-2 text-xs font-mono">
                <span className="text-[#0284C7] dark:text-[#00F2FE] font-bold">
                  {course.code}
                </span>
                <span className="text-slate-400" aria-hidden="true">·</span>
                <span className="text-slate-600 dark:text-slate-300">{course.level} Level</span>
                <span className="text-slate-400" aria-hidden="true">·</span>
                <span className="text-emerald-600 dark:text-emerald-400 font-semibold">
                  {course.status}
                </span>
                <span className="text-slate-400" aria-hidden="true">·</span>
                <span className="text-slate-500 dark:text-slate-400">Free Tuition Cohort</span>
                {currentCourseReviews.length > 0 && (
                  <>
                    <span className="text-slate-400" aria-hidden="true">·</span>
                    <button
                      type="button"
                      onClick={() => setActiveTab('reviews')}
                      className="inline-flex items-center gap-1 hover:underline"
                    >
                      <StarRatingDisplay
                        rating={averageCourseRating}
                        size="xs"
                        reviewCount={currentCourseReviews.length}
                      />
                    </button>
                  </>
                )}
              </div>

              <h1 className="text-2xl sm:text-3xl lg:text-4xl font-extrabold text-slate-900 dark:text-white tracking-tight leading-tight text-balance">
                {course.title}
              </h1>

              {course.subtitle && (
                <p className="text-sm sm:text-base font-semibold text-[#0284C7] dark:text-[#00F2FE] leading-snug">
                  {course.subtitle}
                </p>
              )}

              <p className="text-sm sm:text-base text-slate-600 dark:text-slate-300 leading-relaxed max-w-2xl">
                {course.description}
              </p>
            </div>

            {/* Primary CTA Buttons */}
            <div className="pt-2 flex flex-wrap items-center gap-3">
              {isEnrolled ? (
                <>
                  <span className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-bold bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/40 whitespace-nowrap">
                    <CheckCircle2 className="w-4 h-4" />
                    Enrolled Cohort Member
                  </span>
                  {courseZoomLink ? (
                    <a
                      href={courseZoomLink}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-5 py-2.5 rounded-xl text-xs font-bold text-slate-950 bg-gradient-to-r from-[#00F2FE] to-[#10B981] hover:brightness-110 transition-all shadow-md inline-flex items-center gap-1.5 whitespace-nowrap"
                    >
                      <Video className="w-4 h-4" />
                      <span>Join Live Class</span>
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  ) : primaryCourseMeeting ? (
                    <button
                      type="button"
                      onClick={() => {
                        if (primaryCourseMeeting.eventObj && onJoinEventMeeting) {
                          onJoinEventMeeting(primaryCourseMeeting.eventObj);
                        } else {
                          onJoinClassWithAttendance(course.id, primaryCourseMeeting.id);
                        }
                      }}
                      className="px-5 py-2.5 rounded-xl text-xs font-bold text-slate-950 bg-gradient-to-r from-[#00F2FE] to-[#10B981] hover:brightness-110 transition-all shadow-md inline-flex items-center gap-1.5 whitespace-nowrap"
                    >
                      <Video className="w-4 h-4" />
                      <span>Join Class Meeting</span>
                    </button>
                  ) : null}
                  <button
                    type="button"
                    onClick={onNavigateToPortal}
                    className="px-5 py-2.5 rounded-xl text-xs font-bold text-[#0284C7] dark:text-[#00F2FE] bg-sky-50 dark:bg-slate-900 border border-sky-200 dark:border-slate-700 hover:brightness-110 transition-all whitespace-nowrap"
                  >
                    Open Student Portal →
                  </button>
                </>
              ) : isRegistrationBlocked ? (
                <button
                  type="button"
                  disabled
                  className="px-6 py-3 rounded-xl text-xs sm:text-sm font-bold text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-500/40 cursor-not-allowed flex items-center gap-2 whitespace-nowrap"
                >
                  <Lock className="w-4 h-4" />
                  {isDeadlinePassed
                    ? 'Enrollment Time Limit Passed'
                    : 'Batch Full (0 Spots Available)'}
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleOpenEnrollmentForm}
                  className="px-6 py-3 rounded-xl text-xs sm:text-sm font-bold text-slate-950 bg-gradient-to-r from-[#00F2FE] to-[#10B981] hover:brightness-110 transition-all shadow-[0_0_20px_rgba(0,242,254,0.3)] flex items-center gap-2 whitespace-nowrap"
                >
                  <Sparkles className="w-4 h-4" />
                  Register for Course — {course.tuitionLabel || 'Free ($0)'}
                </button>
              )}

              {(isEnrolled || isStaff) ? (
                <button
                  type="button"
                  onClick={() => setActiveTab('recordings')}
                  className="px-5 py-2.5 rounded-xl text-xs font-semibold text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-900/90 hover:bg-slate-200 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-700 transition-colors flex items-center gap-2 whitespace-nowrap"
                >
                  <Video className="w-4 h-4 text-[#0284C7] dark:text-[#00F2FE]" />
                  <span>View Recordings ({visibleVideoArchives.length})</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => onSelectInstructor?.(course.instructorId, course.instructorName)}
                  className="px-5 py-2.5 rounded-xl text-xs font-semibold text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-900/90 hover:bg-slate-200 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-700 transition-colors flex items-center gap-2 whitespace-nowrap"
                >
                  <UserCheck className="w-4 h-4 text-[#0284C7] dark:text-[#00F2FE]" />
                  <span>Instructor: {course.instructorName}</span>
                </button>
              )}
            </div>
          </div>

          {/* Course Visual Preview Card */}
          <div className="lg:col-span-5 flex flex-col justify-center">
            <div className="relative aspect-video lg:h-full min-h-[210px] rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-700/80 shadow-lg bg-slate-950">
              <img
                src={resolveMediaSrc(course.thumbnail, 'course')}
                alt={course.title}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/10 to-black/25" />
              <div className="absolute bottom-3 left-4 right-4 flex items-center justify-between text-[11px] font-mono text-white">
                <span className="tabular-nums">{courseDurationLabel} · {course.modules.length} Modules</span>
                <span className="text-[#00F2FE] tabular-nums">
                  {visibleVideoArchives.length} Recordings
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Full-Width SeerahVerse-Style Stat Boxes: Students Enrolled, Spots, Teacher, Duration & Tuition */}
        <div className="border-t border-slate-200 dark:border-slate-800 bg-slate-50/90 dark:bg-slate-950/65 px-6 sm:px-8 lg:px-10 py-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4 items-stretch">
            <div className="p-3.5 rounded-2xl bg-white dark:bg-slate-900/80 border border-slate-200 dark:border-slate-800">
              <div className="text-[11px] font-mono uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Students Enrolled
              </div>
              <div className="text-lg font-extrabold text-slate-900 dark:text-white font-mono tabular-nums mt-0.5">
                {enrolledCount}{' '}
                <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  / {maxSpots} cap
                </span>
              </div>
              <div className="mt-1.5 h-1.5 w-full rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all duration-300 ${seatBarColor}`}
                  style={{ width: `${seatFillPct}%` }}
                />
              </div>
            </div>

            <div className="p-3.5 rounded-2xl bg-white dark:bg-slate-900/80 border border-slate-200 dark:border-slate-800">
              <div className="text-[11px] font-mono uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Spots Available
              </div>
              <div className={`text-lg font-extrabold font-mono tabular-nums mt-0.5 ${seatTextTone}`}>
                {spotsAvailable}{' '}
                <span className="text-xs font-semibold">· {seatStatusLabel}</span>
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                {seatFillPct}% Cohort Capacity
              </div>
            </div>

            <button
              type="button"
              onClick={() => onSelectInstructor?.(course.instructorId, course.instructorName)}
              className="p-3.5 rounded-2xl bg-white dark:bg-slate-900/80 border border-slate-200 dark:border-slate-800 hover:border-[#0284C7]/60 dark:hover:border-[#00F2FE]/60 text-left transition-all group"
            >
              <div className="text-[11px] font-mono uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center justify-between gap-1">
                <span>Faculty Teacher</span>
                <ArrowUpRight className="w-3.5 h-3.5 text-[#0284C7] dark:text-[#00F2FE]" />
              </div>
              <div className="text-sm font-extrabold text-slate-900 dark:text-white group-hover:text-[#0284C7] dark:group-hover:text-[#00F2FE] mt-1 truncate">
                {course.instructorName}
              </div>
              <div className="text-[11px] font-mono text-[#0284C7] dark:text-[#00F2FE] mt-0.5">
                View Profile &amp; Bio →
              </div>
            </button>

            <div className="p-3.5 rounded-2xl bg-white dark:bg-slate-900/80 border border-slate-200 dark:border-slate-800">
              <div className="text-[11px] font-mono uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Duration &amp; Language
              </div>
              <div className="text-sm font-extrabold text-slate-900 dark:text-white mt-0.5 tabular-nums">
                {courseDurationLabel} · {course.totalLectures} Lectures
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                {course.language || 'English / Bilingual'}
                {formattedDeadline ? ` · Cutoff ${formattedDeadline.localTimeStr}` : ''}
              </div>
            </div>

            <div className="p-3.5 rounded-2xl bg-white dark:bg-slate-900/80 border border-slate-200 dark:border-slate-800">
              <div className="text-[11px] font-mono uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Program Tuition Fee
              </div>
              <div className="text-lg font-extrabold text-emerald-600 dark:text-emerald-400 font-mono tabular-nums mt-0.5">
                {course.tuitionLabel || 'Free ($0)'}
              </div>
              <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                {course.tuitionNote || 'Full Institutional Waiver'}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* SeerahVerse-Style Deep Course Explanation, Outcomes, Prerequisites, Sources & Schedule Boxes */}
      <section className="rounded-3xl bg-white dark:bg-slate-900/75 border border-slate-200 dark:border-slate-800 p-6 sm:p-8 shadow-sm space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-4">
          <div>
            <div className="text-[11px] font-mono uppercase tracking-wider text-[#0284C7] dark:text-[#00F2FE] font-semibold">
              Course Prospectus &amp; Academic Dossier
            </div>
            <h2 className="text-lg sm:text-xl font-extrabold text-slate-900 dark:text-white tracking-tight mt-0.5">
              About This Program, Curriculum Scope &amp; Requirements
            </h2>
          </div>
          <span className="text-xs font-mono text-slate-500 dark:text-slate-400 tabular-nums">
            {course.totalLectures} Lectures · {courseDurationLabel} · {course.tuitionLabel || 'Free ($0)'}
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-5 text-xs sm:text-sm">
          <div className="p-5 rounded-2xl bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-800 space-y-2.5">
            <div className="flex items-center gap-2 font-bold text-slate-900 dark:text-white">
              <BookOpen className="w-4 h-4 text-[#0284C7] dark:text-[#00F2FE]" />
              <span>Course Explanation &amp; Thesis</span>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed whitespace-pre-line">
              {course.extendedOverview ||
                `${course.description} Taught with primary classical texts, chronological synthesis, and guided contextual reflection led by ${course.instructorName}.`}
            </p>
            {course.targetAudience && (
              <div className="pt-2 border-t border-slate-200 dark:border-slate-800 text-xs text-slate-600 dark:text-slate-300">
                <span className="font-bold text-slate-900 dark:text-white">Who Should Attend: </span>
                {course.targetAudience}
              </div>
            )}
          </div>

          <div className="p-5 rounded-2xl bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-800 space-y-2.5">
            <div className="flex items-center gap-2 font-bold text-slate-900 dark:text-white">
              <Award className="w-4 h-4 text-[#10B981]" />
              <span>Core Learning Outcomes</span>
            </div>
            <ul className="space-y-1.5 text-xs text-slate-600 dark:text-slate-300">
              {(course.outcomes && course.outcomes.length > 0
                ? course.outcomes
                : course.modules.slice(0, 4).map((m) => m.title).length > 0
                ? course.modules.slice(0, 4).map((m) => m.title)
                : [
                    'Master foundational concepts and primary text analysis',
                    'Apply methodology through supervised exercises',
                    'Complete structured assessments with faculty feedback',
                  ]
              ).map((item, i) => (
                <li key={i} className="flex items-start gap-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5 text-[#10B981] shrink-0 mt-0.5" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="p-5 rounded-2xl bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-800 space-y-2.5">
            <div className="flex items-center gap-2 font-bold text-slate-900 dark:text-white">
              <Users className="w-4 h-4 text-amber-500" />
              <span>Cohort Facts, Tuition &amp; Teacher</span>
            </div>
            <div className="text-xs text-slate-600 dark:text-slate-300 space-y-1.5">
              <div className="flex justify-between gap-2">
                <span className="text-slate-500 dark:text-slate-400">Instructor:</span>
                <button
                  type="button"
                  onClick={() => onSelectInstructor?.(course.instructorId, course.instructorName)}
                  className="font-semibold text-[#0284C7] dark:text-[#00F2FE] hover:underline text-right"
                >
                  {course.instructorName}
                </button>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-slate-500 dark:text-slate-400">Enrolled / Cap:</span>
                <span className="font-mono font-semibold text-slate-900 dark:text-white tabular-nums">
                  {enrolledCount} / {maxSpots} Students
                </span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-slate-500 dark:text-slate-400">Tuition Fee:</span>
                <span className="font-mono font-bold text-emerald-600 dark:text-emerald-400">
                  {course.tuitionLabel || 'Free ($0 · Waived)'}
                </span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-slate-500 dark:text-slate-400">Instruction Language:</span>
                <span className="font-semibold text-slate-900 dark:text-white">
                  {course.language || 'English'}
                </span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-slate-500 dark:text-slate-400">Cohort Duration:</span>
                <span className="font-semibold text-slate-900 dark:text-white">{courseDurationLabel}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-slate-500 dark:text-slate-400">Registration Status:</span>
                <span className={`font-semibold ${seatTextTone}`}>
                  {isDeadlinePassed ? 'Deadline Passed' : isBatchFull ? 'Full' : 'Open'}
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Second Row of Admin-Authored Rich Info Boxes */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-5 text-xs sm:text-sm">
          <div className="p-5 rounded-2xl bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-800 space-y-2">
            <div className="flex items-center gap-2 font-bold text-slate-900 dark:text-white">
              <ClipboardCheck className="w-4 h-4 text-[#0284C7] dark:text-[#00F2FE]" />
              <span>Prerequisites &amp; Readiness</span>
            </div>
            <ul className="space-y-1.5 text-xs text-slate-600 dark:text-slate-300">
              {(course.prerequisites && course.prerequisites.length > 0
                ? course.prerequisites
                : [
                    'Open to committed seekers with consistent weekly attendance',
                    'Ability to follow English academic commentary and take structured notes',
                    'Dedicated study notebook & respectful digital classroom adab',
                  ]
              ).map((req, idx) => (
                <li key={idx} className="flex items-start gap-1.5">
                  <span className="text-[#0284C7] dark:text-[#00F2FE] font-bold">•</span>
                  <span>{req}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="p-5 rounded-2xl bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-800 space-y-2">
            <div className="flex items-center gap-2 font-bold text-slate-900 dark:text-white">
              <FileText className="w-4 h-4 text-emerald-500" />
              <span>Textbooks &amp; Primary Sources</span>
            </div>
            <ul className="space-y-1.5 text-xs text-slate-600 dark:text-slate-300">
              {(course.textbooksAndSources && course.textbooksAndSources.length > 0
                ? course.textbooksAndSources
                : [
                    'Academy curated study packets & lecture PDFs included upon enrollment',
                    'Annotated classical texts introduced stage by stage',
                    'Structured post-module review guides & reading excerpts',
                  ]
              ).map((book, idx) => (
                <li key={idx} className="flex items-start gap-1.5">
                  <span className="text-emerald-500 font-bold">•</span>
                  <span>{book}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="p-5 rounded-2xl bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-800 space-y-2">
            <div className="flex items-center gap-2 font-bold text-slate-900 dark:text-white">
              <Clock className="w-4 h-4 text-amber-500" />
              <span>Weekly Rhythm &amp; Certification</span>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              {course.scheduleSummary ||
                (primaryCourseMeeting
                  ? (() => {
                      const fmt = formatScheduleWithUSReference({
                        timeUtcOrIso: primaryCourseMeeting.timeUtc,
                        dayOfWeek: primaryCourseMeeting.dayOfWeek,
                        dateStr: primaryCourseMeeting.dateStr,
                        sourceTimezone: primaryCourseMeeting.sourceTimezone,
                        sourceTime: primaryCourseMeeting.sourceTime,
                        durationMinutes: primaryCourseMeeting.durationMinutes || 90,
                        targetTimezone: currentUser?.timezone,
                      });
                      return `Weekly live sessions synced from American Reference Time (${fmt.usFormatted}) to your local country time (${fmt.studentFormatted}).`;
                    })()
                  : 'Weekly faculty-led sessions with structured recordings and guided reviews.')}
            </p>
            <div className="pt-2 border-t border-slate-200 dark:border-slate-800 text-xs text-slate-600 dark:text-slate-300">
              <span className="font-bold text-slate-900 dark:text-white">Certificate: </span>
              {course.certificationPolicy ||
                'Official Deen Hijrah Academia Completion Certificate unlocked upon finishing all syllabus modules & assessments.'}
            </div>
          </div>
        </div>
      </section>

      {/* SeerahVerse-Inspired 4-Step Free Enrollment Process */}
      <section className="rounded-3xl bg-white dark:bg-slate-900/75 border border-slate-200 dark:border-slate-800 p-6 sm:p-8 shadow-sm space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-4">
          <div>
            <div className="text-[11px] font-mono uppercase tracking-wider text-[#0284C7] dark:text-[#00F2FE] font-semibold">
              Cohort Admission Workflow
            </div>
            <h2 className="text-lg sm:text-xl font-extrabold text-slate-900 dark:text-white tracking-tight mt-0.5">
              How Free Enrollment Works
            </h2>
          </div>

          {!isEnrolled && !isRegistrationBlocked && (
            <button
              type="button"
              onClick={handleOpenEnrollmentForm}
              className="px-4 py-2 rounded-xl text-xs font-bold text-slate-950 bg-[#00F2FE] hover:brightness-110 transition-all whitespace-nowrap shrink-0 self-start sm:self-auto"
            >
              Open Registration Page ($0 Fee) →
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[
            {
              step: '01',
              title: 'Verify Seat Availability',
              detail: `${spotsAvailable} of ${maxSpots} cohort spots currently available (${enrolledCount} enrolled).`,
            },
            {
              step: '02',
              title: 'Submit Intake Application',
              detail: 'Enter your contact details, Brothers/Sisters track, educational background, and preferred language.',
            },
            {
              step: '03',
              title: 'Tuition Fee: Free ($0)',
              detail: 'Full institutional fee waiver — zero payment, no bank transfer, and no receipt verification required.',
            },
            {
              step: '04',
              title: 'Instant Cohort Access',
              detail: 'Immediately unlock private lecture recordings, worksheets, live Zoom rooms, and homework review.',
            },
          ].map((item) => (
            <div
              key={item.step}
              className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-800 space-y-2"
            >
              <div className="text-xs font-mono font-bold text-[#0284C7] dark:text-[#00F2FE] tabular-nums">
                Step {item.step}
              </div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                {item.title}
              </h3>
              <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                {item.detail}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* Post-Enrollment Unlock Banner */}
      {enrollmentSuccess && (
        <motion.div
          initial={{ opacity: 0, y: -10 }}
          animate={{ opacity: 1, y: 0 }}
          className="p-4 rounded-2xl bg-emerald-50 dark:bg-emerald-950/80 border border-emerald-200 dark:border-emerald-500/50 text-xs sm:text-sm text-emerald-800 dark:text-emerald-200 flex items-center gap-3 shadow-sm"
        >
          <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0" />
          <span>
            Enrollment confirmed! All cohort class recordings, Supplementary PDFs, and live classroom rooms are now unlocked for this course.
          </span>
        </motion.div>
      )}

      {/* STRICT ENROLLMENT GATE: Only enrolled cohort members (and faculty/admin) see the Course Sections Nav Bar */}
      {(isEnrolled || isStaff) ? (
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Sticky Rail: Section Switcher & 2x2 Bento Course Facts */}
        <aside className="lg:col-span-3 space-y-5 lg:sticky lg:top-20">
          {/* Course Navigation Tiles (2-col on mobile, vertical rail on desktop) */}
          <div className="rounded-2xl bg-white dark:bg-slate-900/75 border border-slate-200 dark:border-slate-800 p-3 space-y-2 shadow-sm">
            <div className="px-2 pt-1 pb-2 border-b border-slate-100 dark:border-slate-800 text-[11px] font-mono uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Course Sections
            </div>

            <div className="grid grid-cols-2 lg:grid-cols-1 gap-1.5">
              {[
                {
                  key: 'recordings',
                  label: 'Recordings',
                  sub: `${visibleVideoArchives.length} Videos`,
                  icon: Video,
                },
                {
                  key: 'materials',
                  label: 'Materials & PDFs',
                  sub: `${course.materials.length} Packets`,
                  icon: FileText,
                },
                {
                  key: 'syllabus',
                  label: 'Syllabus & Stages',
                  sub: `${course.modules.length} Modules`,
                  icon: BookOpen,
                },
                {
                  key: 'schedules',
                  label: 'Live Classes',
                  sub: `${courseMeetings.length} Scheduled`,
                  icon: Calendar,
                },
                {
                  key: 'assignments',
                  label: 'Assignments',
                  sub: `${course.assignments.length} Tasks`,
                  icon: ClipboardCheck,
                },
                {
                  key: 'reviews',
                  label: 'Course Reviews',
                  sub:
                    currentCourseReviews.length > 0
                      ? `${averageCourseRating.toFixed(1)} ★ (${currentCourseReviews.length})`
                      : 'Rate Course',
                  icon: Star,
                },
                {
                  key: 'tutor',
                  label: 'Course AI Tutor',
                  sub: 'Interactive Q&A',
                  icon: Bot,
                },
              ].map((tab) => {
                const Icon = tab.icon;
                const isActive = activeTab === tab.key;
                return (
                  <button
                    key={tab.key}
                    type="button"
                    onClick={() => setActiveTab(tab.key as any)}
                    className={`w-full p-2.5 rounded-xl text-left transition-all flex items-center gap-2.5 border ${
                      isActive
                        ? 'bg-sky-50 dark:bg-[#00F2FE]/15 border-[#0284C7] dark:border-[#00F2FE]/60 text-slate-950 dark:text-white shadow-sm'
                        : 'bg-transparent border-transparent text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800/60 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    <div
                      className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                        isActive
                          ? 'bg-[#0284C7] dark:bg-[#00F2FE] text-white dark:text-slate-950'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      <Icon className="w-4 h-4" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-bold truncate">{tab.label}</div>
                      <div className="text-[10px] font-mono opacity-75 truncate tabular-nums">
                        {tab.sub}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 2x2 Course Overview Bento Cards */}
          <div className="grid grid-cols-2 gap-2.5 text-xs">
            <div className="p-3.5 rounded-2xl bg-white dark:bg-slate-900/75 border border-slate-200 dark:border-slate-800">
              <div className="text-[10px] font-mono uppercase text-slate-500 dark:text-slate-400">
                Students Enrolled
              </div>
              <div className="font-bold text-slate-900 dark:text-white mt-1 font-mono tabular-nums">
                {enrolledCount} / {maxSpots}
              </div>
            </div>

            <div className="p-3.5 rounded-2xl bg-white dark:bg-slate-900/75 border border-slate-200 dark:border-slate-800">
              <div className="text-[10px] font-mono uppercase text-slate-500 dark:text-slate-400">
                Spots Available
              </div>
              <div className={`font-bold mt-1 font-mono tabular-nums ${seatTextTone}`}>
                {spotsAvailable} ({seatStatusLabel})
              </div>
            </div>

            <button
              type="button"
              onClick={() => onSelectInstructor?.(course.instructorId, course.instructorName)}
              className="p-3.5 rounded-2xl bg-white dark:bg-slate-900/75 border border-slate-200 dark:border-slate-800 hover:border-[#0284C7]/60 dark:hover:border-[#00F2FE]/60 text-left transition-all group"
            >
              <div className="text-[10px] font-mono uppercase text-slate-500 dark:text-slate-400 flex items-center justify-between gap-1">
                <span>Instructor</span>
                <ArrowUpRight className="w-3 h-3 text-[#0284C7] dark:text-[#00F2FE] opacity-70 group-hover:opacity-100" />
              </div>
              <div className="font-bold text-slate-900 dark:text-white group-hover:text-[#0284C7] dark:group-hover:text-[#00F2FE] mt-1 leading-snug transition-colors">
                {course.instructorName}
              </div>
              <div className="text-[10px] font-mono text-[#0284C7] dark:text-[#00F2FE] mt-0.5">
                View Bio &amp; Review →
              </div>
            </button>

            <div className="p-3.5 rounded-2xl bg-white dark:bg-slate-900/75 border border-slate-200 dark:border-slate-800">
              <div className="text-[10px] font-mono uppercase text-slate-500 dark:text-slate-400">
                Tuition Fee
              </div>
              <div className="font-bold text-emerald-600 dark:text-emerald-400 mt-1 leading-snug font-mono tabular-nums">
                {course.tuitionLabel || 'Free ($0)'}
              </div>
            </div>
          </div>
        </aside>

        {/* Right Main Course Stage */}
        <div className="lg:col-span-9 min-w-0 space-y-6">

      {/* TAB 1: SourceCode Academy 2-Zone Recordings Workspace */}
      {activeTab === 'recordings' && (
        <CourseRecordingsWorkspace
          course={{ ...course, videoArchives: visibleVideoArchives }}
          isEnrolled={isEnrolled}
          isAdmin={currentUser?.role === 'admin'}
          isStaff={isStaff}
          viewerEmail={currentUser?.email}
          customLogoUrl={customLogoUrl}
          onEnroll={handleOpenEnrollmentForm}
        />
      )}

      {/* TAB 2: Progressive Syllabus Modules & Post-Module Auto-Graded Quizzes */}
      {activeTab === 'syllabus' && (() => {
        const moduleProgress = getCourseModuleProgress(
          course,
          completedModuleIds,
          courseSubmissions
        );
        return (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
            <span>{course.modules.length} Structured Curriculum Stages</span>
            <span className="font-mono tabular-nums">
              {moduleProgress.completedCount} / {moduleProgress.totalCount} Completed · Post-Module Quizzes Enabled
            </span>
          </div>

          {/* Inline Module Assessment Runner */}
          {(isEnrolled || isStaff) && activeModuleQuiz && currentUser && (
            <ModuleQuizRunner
              courseId={course.id}
              courseCode={course.code}
              courseTitle={course.title}
              assessment={activeModuleQuiz}
              studentId={currentUser.id}
              studentName={`${currentUser.firstName} ${currentUser.lastName}`.trim()}
              existingSubmission={courseSubmissions.find(
                (s) => s.assessmentId === activeModuleQuiz.id
              )}
              onSubmitted={(sub) => {
                setMySubmissions((prev) => [
                  sub,
                  ...prev.filter((existing) => existing.id !== sub.id),
                ]);
              }}
              onClose={() => setActiveModuleQuiz(null)}
              onViewTranscript={onNavigateToPortal}
              onRefreshData={onRefreshData}
            />
          )}

          {course.modules.length > 0 ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-start">
              {course.modules.map((module, idx) => {
                const expanded = isModuleOpen(module.id, idx);
                const moduleQuiz = findQuizForModule(course, module, idx);
                const quizSubmission = courseSubmissions.find(
                  (s) => s.assessmentId === moduleQuiz.id
                );
                const isCompleted =
                  completedModuleIds.includes(module.id) || Boolean(quizSubmission);

                const handleToggleComplete = () => {
                  if (!currentUser?.id) return;
                  const nextIds = isCompleted
                    ? completedModuleIds.filter((id) => id !== module.id)
                    : [...completedModuleIds, module.id];
                  setCompletedModuleIds(
                    saveCompletedModuleIds(currentUser.id, course.id, nextIds)
                  );
                };

                const handleCompleteAndLaunchQuiz = () => {
                  if (currentUser?.id && !isCompleted) {
                    const nextIds = [...completedModuleIds, module.id];
                    setCompletedModuleIds(
                      saveCompletedModuleIds(currentUser.id, course.id, nextIds)
                    );
                  }
                  setActiveModuleQuiz(moduleQuiz);
                };

                return (
                  <div
                    key={module.id}
                    className="rounded-2xl bg-white dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 overflow-hidden shadow-sm"
                  >
                    <button
                      type="button"
                      onClick={() => toggleModule(module.id, idx)}
                      className="w-full p-5 flex items-center justify-between text-left hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors gap-3"
                    >
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono text-[#0284C7] dark:text-[#00F2FE] font-semibold">
                          <span>
                            Stage {String(idx + 1).padStart(2, '0')} · {module.lecturesCount} Lectures
                          </span>
                          {isCompleted && (
                            <span className="text-emerald-600 dark:text-emerald-400">
                              · Completed
                            </span>
                          )}
                        </div>
                        <h3 className="text-base font-bold text-slate-900 dark:text-white mt-0.5 leading-snug">
                          {module.title}
                        </h3>
                      </div>
                      {expanded ? (
                        <ChevronUp className="w-4 h-4 text-slate-400 shrink-0" />
                      ) : (
                        <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
                      )}
                    </button>

                    {expanded && (
                      <div className="px-5 pb-5 pt-2 border-t border-slate-100 dark:border-slate-800/70 space-y-3 text-xs sm:text-sm">
                        <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
                          {module.description}
                        </p>

                        {module.learningObjectives && module.learningObjectives.length > 0 && (
                          <div>
                            <div className="font-bold text-slate-900 dark:text-white mb-1.5 text-xs">
                              Learning Objectives:
                            </div>
                            <ul className="space-y-1 text-slate-600 dark:text-slate-400 pl-4 list-disc text-xs">
                              {module.learningObjectives.map((obj, i) => (
                                <li key={i}>{obj}</li>
                              ))}
                            </ul>
                          </div>
                        )}

                        {module.instructorNotes && (
                          <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 text-xs">
                            <span className="font-bold text-emerald-600 dark:text-emerald-400">
                              Instructor Note:{' '}
                            </span>
                            {module.instructorNotes}
                          </div>
                        )}
                      </div>
                    )}

                    {/* Post-Module Completion & Auto-Graded Quiz Bar */}
                    <div className="px-5 py-3.5 border-t border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 flex flex-wrap items-center justify-between gap-2.5 text-xs">
                      <div className="min-w-0">
                        <div className="font-semibold text-slate-800 dark:text-slate-200 truncate">
                          {moduleQuiz.title}
                        </div>
                        <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                          {moduleQuiz.quizQuestions?.length || 0} Questions · {moduleQuiz.points} pts
                          {quizSubmission && (
                            <span className="ml-1.5 font-bold text-emerald-600 dark:text-emerald-400">
                              · Score: {quizSubmission.grade ?? quizSubmission.quizScore ?? 0}/
                              {quizSubmission.maxPoints}
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        {isEnrolled || isStaff ? (
                          <>
                            <button
                              type="button"
                              onClick={handleToggleComplete}
                              className={`px-3 py-1.5 rounded-lg text-[11px] font-semibold border transition-colors inline-flex items-center gap-1 whitespace-nowrap ${
                                isCompleted
                                  ? 'bg-emerald-50 dark:bg-emerald-950/60 border-emerald-300 dark:border-emerald-700/60 text-emerald-700 dark:text-emerald-300'
                                  : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                              }`}
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              <span>{isCompleted ? 'Completed' : 'Mark Complete'}</span>
                            </button>
                            <button
                              type="button"
                              onClick={handleCompleteAndLaunchQuiz}
                              className="px-3.5 py-1.5 rounded-lg text-[11px] font-bold text-slate-950 bg-gradient-to-r from-[#00F2FE] to-[#10B981] hover:brightness-110 transition-all inline-flex items-center gap-1.5 whitespace-nowrap"
                            >
                              <Play className="w-3 h-3" />
                              <span>
                                {quizSubmission
                                  ? 'View Result / Retake'
                                  : isCompleted
                                  ? 'Take Module Quiz'
                                  : 'Complete & Take Quiz'}
                              </span>
                            </button>
                          </>
                        ) : (
                          <button
                            type="button"
                            onClick={handleOpenEnrollmentForm}
                            className="px-3 py-1.5 rounded-lg text-[11px] font-semibold text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/30 inline-flex items-center gap-1 whitespace-nowrap"
                          >
                            <Lock className="w-3 h-3" />
                            <span>Enroll Free to Unlock Quiz</span>
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="p-10 text-center bg-white dark:bg-slate-900/40 rounded-2xl border border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400 text-xs">
              Modules will be published shortly by {course.instructorName}.
            </div>
          )}

          {currentUser && (isEnrolled || isStaff) && (
            <CourseCertificateCard
              student={currentUser}
              course={course}
              progress={moduleProgress}
              submissions={courseSubmissions}
            />
          )}
        </div>
        );
      })()}

      {/* TAB 3: Live Schedules */}
      {activeTab === 'schedules' && (
        <div className="space-y-4">
          <div className="p-4 bg-white dark:bg-slate-900/80 rounded-2xl border border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2 text-slate-700 dark:text-slate-300">
              <Clock className="w-4 h-4 text-[#0284C7] dark:text-[#00F2FE]" />
              <span>
                Your Country Timezone:{' '}
                <strong className="font-mono text-slate-900 dark:text-white">
                  {currentUser?.timezone || getUserTimezoneShort()}
                </strong>
              </span>
            </div>
            <span className="text-[11px] text-emerald-600 dark:text-emerald-400 font-semibold">
              American Class Anchor · Auto-Converted to Your Country
            </span>
          </div>

          {courseZoomLink && (isEnrolled || isStaff) && (
            <div className="p-5 rounded-2xl bg-sky-50 dark:bg-slate-900/90 border border-sky-200 dark:border-[#00F2FE]/30 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-sm">
              <div className="space-y-1">
                <div className="text-xs font-mono uppercase tracking-wider text-[#0284C7] dark:text-[#00F2FE] font-bold flex items-center gap-1.5">
                  <Video className="w-4 h-4" />
                  <span>Course Zoom Classroom</span>
                </div>
                <h4 className="text-sm font-bold text-slate-900 dark:text-white">
                  {course.title} — Direct Live Class Link
                </h4>
                <p className="text-xs text-slate-600 dark:text-slate-300">
                  Instructor: {course.instructorName}
                </p>
              </div>
              <a
                href={courseZoomLink}
                target="_blank"
                rel="noopener noreferrer"
                className="px-5 py-2.5 rounded-xl text-xs font-bold text-slate-950 bg-gradient-to-r from-[#00F2FE] to-[#10B981] hover:brightness-110 transition-all shadow-md inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0"
              >
                <Video className="w-4 h-4" />
                <span>Join Live Class</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            </div>
          )}

          {courseMeetings.length > 0 ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {courseMeetings.map((sch) => {
                const dual = formatScheduleWithUSReference({
                  timeUtcOrIso: sch.timeUtc,
                  dayOfWeek: sch.dayOfWeek,
                  dateStr: sch.dateStr,
                  sourceTimezone: sch.sourceTimezone,
                  sourceTime: sch.sourceTime,
                  durationMinutes: sch.durationMinutes || 90,
                  isLiveNow: sch.isLiveNow,
                  targetTimezone: currentUser?.timezone,
                });
                const resolvedMeetingUrl = getSafeHttpUrl(sch.joinUrl) || getSafeHttpUrl(course.zoomLink);
                const hasExtZoom = Boolean(resolvedMeetingUrl);
                return (
                  <div
                    key={sch.key}
                    className="p-5 rounded-2xl bg-white dark:bg-slate-900/75 border border-slate-200 dark:border-slate-800 flex flex-col justify-between gap-4 shadow-sm"
                  >
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-sm font-bold text-slate-900 dark:text-white">
                          {sch.title}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase font-mono ${
                            dual.windowStatus === 'live'
                              ? 'bg-rose-500/15 text-rose-600 dark:text-rose-400'
                              : dual.windowStatus === 'opening_soon'
                              ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                              : 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400'
                          }`}
                        >
                          {dual.countdownLabel}
                        </span>
                      </div>
                      <div className="text-xs text-emerald-600 dark:text-emerald-400 font-medium">
                        Instructor: {sch.instructorName || course.instructorName}
                      </div>
                      <div className="text-xs font-mono text-slate-700 dark:text-slate-200">
                        <span className="text-[#0284C7] dark:text-[#00F2FE] font-bold">
                          Your Time: {dual.localDayStr} ({sch.dateStr || dual.localDateStr}) · {dual.localTimeStr}
                        </span>{' '}
                        <span className="text-[11px] text-slate-500">({dual.studentTzShort})</span>
                      </div>
                      <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                        US Reference: {dual.usFormatted} · {sch.durationMinutes || 90} mins · ID: {sch.meetingId}
                        {sch.passcode ? ` · PIN: ${sch.passcode}` : ''}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {isStaff && onStartMeeting && (
                        <button
                          type="button"
                          onClick={() =>
                            onStartMeeting({
                              title: sch.title,
                              courseId: course.id,
                              courseTitle: course.title,
                              scheduleId: sch.id,
                              instructorName: sch.instructorName || course.instructorName,
                              meetingId: sch.meetingId,
                              meetingPasscode: sch.passcode,
                              joinUrl: resolvedMeetingUrl || sch.joinUrl,
                            })
                          }
                          className="px-4 py-2 rounded-xl text-xs font-bold text-slate-950 bg-amber-400 hover:bg-amber-300 transition-all flex items-center gap-1.5"
                        >
                          <Video className="w-3.5 h-3.5" />
                          Start Meeting (Host)
                        </button>
                      )}
                      {isEnrolled || isStaff ? (
                        <>
                          {hasExtZoom && resolvedMeetingUrl && (
                            <a
                              href={resolvedMeetingUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="px-4 py-2 rounded-xl text-xs font-bold text-slate-950 bg-gradient-to-r from-[#00F2FE] to-[#10B981] hover:brightness-110 transition-all inline-flex items-center gap-1.5 whitespace-nowrap"
                            >
                              <Video className="w-3.5 h-3.5" />
                              <span>Join Live Class</span>
                              <ExternalLink className="w-3.5 h-3.5" />
                            </a>
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              if (sch.kind === 'event' && sch.eventObj && onJoinEventMeeting) {
                                onJoinEventMeeting(sch.eventObj);
                              } else {
                                onJoinClassWithAttendance(course.id, sch.id);
                              }
                            }}
                            className={
                              hasExtZoom
                                ? 'px-3 py-2 rounded-xl text-xs font-semibold text-[#0284C7] dark:text-[#00F2FE] bg-sky-50 dark:bg-slate-800 border border-sky-200 dark:border-slate-700 inline-flex items-center gap-1.5 whitespace-nowrap'
                                : 'px-4 py-2 rounded-xl text-xs font-bold text-slate-950 bg-gradient-to-r from-[#00F2FE] to-[#10B981] hover:brightness-110 transition-all flex items-center gap-1.5 whitespace-nowrap'
                            }
                          >
                            <Video className="w-3.5 h-3.5" />
                            <span>
                              {hasExtZoom
                                ? 'Open Portal Classroom'
                                : dual.isLiveOrOpening
                                ? 'Join Live Now'
                                : 'Join Meeting'}
                            </span>
                          </button>
                        </>
                      ) : (
                        <button
                          type="button"
                          onClick={handleOpenEnrollmentForm}
                          className="px-4 py-2 rounded-xl text-xs font-semibold text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/30 flex items-center gap-1.5"
                        >
                          <Lock className="w-3.5 h-3.5" />
                          Enroll Free to Join Live
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          ) : !courseZoomLink ? (
            <div className="p-10 text-center bg-white dark:bg-slate-900/40 rounded-2xl border border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400 text-xs">
              No live sessions scheduled currently.
            </div>
          ) : null}
        </div>
      )}

      {/* TAB 4: Supplementary PDFs & Reading Materials (2-Column Split Grid) */}
      {activeTab === 'materials' && (
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-5 items-start">
          {/* Column 1: Lecture Supplementary Worksheets */}
          <div className="p-5 rounded-2xl bg-white dark:bg-slate-900/75 border border-slate-200 dark:border-slate-800 space-y-3 shadow-sm">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-2.5">
              <div className="text-xs font-bold text-[#0284C7] dark:text-[#00F2FE] uppercase tracking-wider font-mono">
                Lecture Supplementary PDFs
              </div>
              <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                {visibleVideoArchives.filter((rec) => rec.supplementaryPdfUrl || rec.supplementaryPdfName).length} Files
              </span>
            </div>

            {visibleVideoArchives.some(
              (rec) => rec.supplementaryPdfUrl || rec.supplementaryPdfName
            ) ? (
              <div className="space-y-2.5">
                {visibleVideoArchives
                  .filter((rec) => rec.supplementaryPdfUrl || rec.supplementaryPdfName)
                  .map((rec) => {
                    const canDownload = Boolean(
                      (isEnrolled || isStaff || rec.isOrientation) && rec.supplementaryPdfUrl
                    );
                    return (
                      <div
                        key={`supp-${rec.id}`}
                        className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="w-9 h-9 rounded-xl bg-sky-50 dark:bg-[#00F2FE]/10 flex items-center justify-center text-[#0284C7] dark:text-[#00F2FE] shrink-0">
                            <FileText className="w-4 h-4" />
                          </div>
                          <div className="min-w-0">
                            <div className="font-bold text-slate-900 dark:text-white truncate">
                              {rec.supplementaryPdfName || `${rec.title} — Supplementary PDF`}
                            </div>
                            <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                              Attached to: {rec.title}
                            </div>
                          </div>
                        </div>

                        {canDownload ? (
                          <a
                            href={`${rec.supplementaryPdfUrl}${
                              rec.supplementaryPdfUrl!.includes('?') ? '&' : '?'
                            }download=1`}
                            download={rec.supplementaryPdfName || 'supplementary-materials.pdf'}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="px-3.5 py-2 rounded-xl bg-gradient-to-r from-[#00F2FE] to-[#10B981] text-slate-950 font-bold text-xs inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
                          >
                            <FileDown className="w-3.5 h-3.5" />
                            Download PDF
                          </a>
                        ) : (
                          <button
                            type="button"
                            onClick={handleOpenEnrollmentForm}
                            className="px-3.5 py-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-amber-700 dark:text-amber-300 font-semibold text-xs inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
                          >
                            <Lock className="w-3.5 h-3.5" />
                            Enroll Free
                          </button>
                        )}
                      </div>
                    );
                  })}
              </div>
            ) : (
              <div className="py-8 text-center text-xs text-slate-500 dark:text-slate-400">
                No lecture worksheets attached to recordings yet.
              </div>
            )}
          </div>

          {/* Column 2: Curriculum Study Packets */}
          <div className="p-5 rounded-2xl bg-white dark:bg-slate-900/75 border border-slate-200 dark:border-slate-800 space-y-3 shadow-sm">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-2.5">
              <div className="text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider font-mono">
                Curriculum Study Packets
              </div>
              <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                {course.materials.length} Files
              </span>
            </div>

            {course.materials.length > 0 ? (
              <div className="space-y-2.5">
                {course.materials.map((mat) => (
                  <div
                    key={mat.id}
                    className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 text-xs"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-9 h-9 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 flex items-center justify-center text-[#0284C7] dark:text-[#00F2FE] shrink-0">
                        <FileText className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <div className="font-bold text-slate-900 dark:text-white truncate">
                          {mat.title}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">
                          {mat.fileType.toUpperCase()} · {mat.size}
                        </div>
                      </div>
                    </div>
                    <a
                      href={
                        !mat.fileUrl || mat.fileUrl.startsWith('#')
                          ? `/api/courses/${encodeURIComponent(
                              course.id
                            )}/materials/${encodeURIComponent(mat.id)}/download`
                          : mat.fileUrl
                      }
                      download
                      className="px-3.5 py-2 rounded-xl bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 font-semibold whitespace-nowrap shrink-0"
                    >
                      Download
                    </a>
                  </div>
                ))}
              </div>
            ) : (
              <div className="py-8 text-center text-xs text-slate-500 dark:text-slate-400">
                No study packets uploaded yet for this course.
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 5: Assignments & Instructor Review Submissions */}
      {activeTab === 'assignments' && (
        <div className="space-y-6">
          {/* Header Strip */}
          <div className="p-5 rounded-2xl bg-white dark:bg-slate-900/80 border border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-sm">
            <div>
              <div className="text-[11px] font-mono uppercase tracking-wider text-[#0284C7] dark:text-[#00F2FE] font-bold">
                Instructor Review &amp; Feedback
              </div>
              <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white mt-0.5">
                Course Assignments &amp; Homework Submissions
              </h2>
              <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">
                Upload completed assignment files (PDF, Word, Slides, Images, ZIP) or share external links (Google Docs, Drive, GitHub) for review by {course.instructorName}.
              </p>
            </div>

            {isEnrolled || isStaff ? (
              <button
                type="button"
                onClick={() =>
                  setActiveAssignmentTarget({
                    id: 'general-coursework',
                    title: 'Coursework / Practice Submission',
                    type: 'homework',
                    points: 100,
                    allowFileUpload: true,
                  })
                }
                className="px-4 py-2.5 rounded-xl text-xs font-bold text-slate-950 bg-gradient-to-r from-[#00F2FE] to-[#10B981] hover:brightness-110 transition-all shadow-sm inline-flex items-center gap-2 whitespace-nowrap shrink-0"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>Submit Coursework File or Link</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={handleOpenEnrollmentForm}
                className="px-4 py-2.5 rounded-xl text-xs font-bold text-slate-950 bg-gradient-to-r from-[#00F2FE] to-[#10B981] hover:brightness-110 transition-all shadow-sm inline-flex items-center gap-2 whitespace-nowrap shrink-0"
              >
                <Lock className="w-3.5 h-3.5" />
                <span>Enroll Free to Submit</span>
              </button>
            )}
          </div>

          {/* Non-Enrolled Lock Notice */}
          {!isEnrolled && !isStaff && (
            <div className="p-5 rounded-2xl bg-amber-50 dark:bg-amber-950/35 border border-amber-200 dark:border-amber-500/40 flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-xs">
              <div className="flex items-start gap-3">
                <Lock className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                <div>
                  <div className="font-bold text-slate-900 dark:text-white">
                    Enrollment Required to Submit Assignments
                  </div>
                  <p className="text-slate-600 dark:text-slate-300 mt-0.5">
                    Free cohort registration unlocks file uploads, external link submissions, and direct instructor grading for {course.title}.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={handleOpenEnrollmentForm}
                className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs whitespace-nowrap shrink-0"
              >
                Enroll Free to Submit Assignments
              </button>
            </div>
          )}

          {/* Active Inline Quiz Runner */}
          {(isEnrolled || isStaff) && activeModuleQuiz && currentUser && (
            <ModuleQuizRunner
              courseId={course.id}
              courseCode={course.code}
              courseTitle={course.title}
              assessment={activeModuleQuiz}
              studentId={currentUser.id}
              studentName={`${currentUser.firstName} ${currentUser.lastName}`.trim()}
              existingSubmission={courseSubmissions.find(
                (s) => s.assessmentId === activeModuleQuiz.id
              )}
              onSubmitted={(sub) => {
                setMySubmissions((prev) => [
                  sub,
                  ...prev.filter((existing) => existing.id !== sub.id),
                ]);
              }}
              onClose={() => setActiveModuleQuiz(null)}
              onViewTranscript={onNavigateToPortal}
              onRefreshData={onRefreshData}
            />
          )}

          {/* Active Inline Submission Form */}
          {(isEnrolled || isStaff) && activeAssignmentTarget && currentUser && (
            <AssignmentSubmissionBox
              courseId={course.id}
              assessment={activeAssignmentTarget}
              studentId={currentUser.id}
              studentName={`${currentUser.firstName} ${currentUser.lastName}`.trim()}
              onSubmitted={(sub) => {
                setMySubmissions((prev) => [
                  sub,
                  ...prev.filter((existing) => existing.id !== sub.id),
                ]);
              }}
              onCancel={() => setActiveAssignmentTarget(null)}
              onRefreshData={onRefreshData}
            />
          )}

          {/* Assigned Homework, Quizzes & Exams Bento Grid */}
          <div className={course.assignments.length > 0 ? 'grid grid-cols-1 xl:grid-cols-2 gap-4' : ''}>
            {course.assignments.length > 0 ? (
              course.assignments.map((ass) => {
                const due = formatToLocalTime(ass.dueDateUtc);
                const latestSub = courseSubmissions.find((s) => s.assessmentId === ass.id);
                const isExternalSubmissionUrl = Boolean(
                  latestSub?.fileUrl &&
                    /^https?:\/\//i.test(latestSub.fileUrl) &&
                    !latestSub.fileUrl.includes('/api/docs/')
                );

                return (
                  <div
                    key={ass.id}
                    className="p-5 rounded-2xl bg-white dark:bg-slate-900/75 border border-slate-200 dark:border-slate-800 flex flex-col justify-between gap-4 shadow-sm"
                  >
                    <div className="space-y-1.5 min-w-0">
                      <div className="flex flex-wrap items-center gap-2 text-xs font-mono">
                        <span className="uppercase px-2 py-0.5 rounded bg-sky-500/15 text-[#0284C7] dark:text-[#00F2FE] font-bold">
                          {ass.type === 'pop_quiz'
                            ? 'Animated Quiz'
                            : ass.type === 'exam'
                            ? 'Timed Exam'
                            : ass.type.replace('_', ' ')}
                        </span>
                        <span className="text-emerald-600 dark:text-emerald-400 font-semibold">
                          {ass.points} Points
                        </span>
                        {ass.durationMinutes ? (
                          <span className="text-amber-600 dark:text-amber-300">
                            · {ass.durationMinutes} min timer
                          </span>
                        ) : null}
                        {latestSub && (
                          <span className="px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 font-bold text-[11px]">
                            {latestSub.status === 'graded'
                              ? `Graded: ${latestSub.grade ?? latestSub.quizScore ?? 0}/${latestSub.maxPoints}`
                              : 'Submitted for Review'}
                          </span>
                        )}
                      </div>

                      <h3 className="text-base font-bold text-slate-900 dark:text-white">
                        {ass.title}
                      </h3>

                      <p className="text-xs text-slate-600 dark:text-slate-300 max-w-2xl leading-relaxed">
                        {ass.description}
                      </p>

                      <div className="text-[11px] text-slate-500 dark:text-slate-400 font-mono">
                        Due: {due.localTimeStr} ({due.localDayStr}) · {due.timezoneLabel}
                      </div>

                      {ass.attachments && ass.attachments.length > 0 && (
                        <div className="flex flex-wrap gap-2 pt-1">
                          {ass.attachments.map((att, idx) => (
                            <a
                              key={idx}
                              href={`${att.url}${att.url.includes('?') ? '&' : '?'}download=1`}
                              download={att.name}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-[11px] font-semibold text-[#0284C7] dark:text-[#00F2FE]"
                            >
                              <FileDown className="w-3 h-3" />
                              <span>Worksheet: {att.name}</span>
                            </a>
                          ))}
                        </div>
                      )}

                      {latestSub?.fileUrl && (
                        <div className="pt-1">
                          <a
                            href={
                              isExternalSubmissionUrl
                                ? latestSub.fileUrl
                                : `${latestSub.fileUrl}${
                                    latestSub.fileUrl.includes('?') ? '&' : '?'
                                  }download=1`
                            }
                            download={!isExternalSubmissionUrl ? latestSub.fileName || true : undefined}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-700/60 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300"
                          >
                            {isExternalSubmissionUrl ? (
                              <ExternalLink className="w-3 h-3" />
                            ) : (
                              <FileDown className="w-3 h-3" />
                            )}
                            <span>
                              Your Submission: {latestSub.fileName || latestSub.fileUrl}
                            </span>
                          </a>
                        </div>
                      )}

                      {latestSub?.feedback && (
                        <div className="p-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-xs text-emerald-800 dark:text-emerald-300 mt-1">
                          <strong>Instructor Feedback:</strong> {latestSub.feedback}
                        </div>
                      )}
                    </div>

                    <div className="shrink-0 flex flex-wrap items-center gap-2">
                      {isEnrolled || isStaff ? (
                        ass.type === 'pop_quiz' || ass.type === 'exam' ? (
                          <button
                            type="button"
                            onClick={() => {
                              setActiveAssignmentTarget(null);
                              setActiveModuleQuiz(ass);
                            }}
                            className="px-4 py-2.5 rounded-xl text-xs font-bold text-slate-950 bg-gradient-to-r from-[#00F2FE] to-[#10B981] hover:brightness-110 transition-all inline-flex items-center gap-1.5 whitespace-nowrap"
                          >
                            <Play className="w-3.5 h-3.5" />
                            <span>
                              {latestSub
                                ? 'View Result / Retake'
                                : ass.type === 'exam'
                                ? 'Start Timed Exam'
                                : 'Take Auto-Graded Quiz'}
                            </span>
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              setActiveModuleQuiz(null);
                              setActiveAssignmentTarget(ass);
                            }}
                            className="px-4 py-2.5 rounded-xl text-xs font-bold text-slate-800 dark:text-slate-100 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 transition-colors inline-flex items-center gap-1.5 whitespace-nowrap"
                          >
                            <Upload className="w-3.5 h-3.5 text-[#0284C7] dark:text-[#00F2FE]" />
                            <span>{latestSub ? 'Resubmit File / Link' : 'Submit File / Link'}</span>
                          </button>
                        )
                      ) : (
                        <button
                          type="button"
                          onClick={handleOpenEnrollmentForm}
                          className="px-4 py-2 rounded-xl text-xs font-semibold text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/30 inline-flex items-center gap-1.5 whitespace-nowrap"
                        >
                          <Lock className="w-3.5 h-3.5" />
                          <span>Enroll Free to Submit</span>
                        </button>
                      )}
                    </div>
                  </div>
                );
              })
            ) : (
              <div className="p-8 text-center rounded-2xl bg-white dark:bg-slate-900/50 border border-slate-200 dark:border-slate-800 space-y-3">
                <p className="text-xs text-slate-600 dark:text-slate-400">
                  No formal deadlines posted yet for this course — enrolled students can still upload coursework files or share links anytime for instructor review.
                </p>
                {(isEnrolled || isStaff) && !activeAssignmentTarget && (
                  <button
                    type="button"
                    onClick={() =>
                      setActiveAssignmentTarget({
                        id: 'general-coursework',
                        title: 'Coursework / Practice Submission',
                        type: 'homework',
                        points: 100,
                        allowFileUpload: true,
                      })
                    }
                    className="px-4 py-2 rounded-xl text-xs font-bold text-slate-950 bg-[#00F2FE] hover:brightness-110 inline-flex items-center gap-1.5"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    <span>Upload Coursework or Link Now</span>
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Student Submission History for This Course */}
          {(isEnrolled || isStaff) && (courseSubmissions.length > 0 || loadingSubmissions) && (
            <div className="p-5 rounded-2xl bg-white dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider font-mono text-slate-700 dark:text-slate-300">
                  <Award className="w-4 h-4 text-[#0284C7] dark:text-[#00F2FE]" />
                  <span>Your Submitted Work for {course.code}</span>
                </div>
                <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                  {courseSubmissions.length} Submission{courseSubmissions.length === 1 ? '' : 's'}
                </span>
              </div>

              {loadingSubmissions && courseSubmissions.length === 0 ? (
                <div className="text-xs text-slate-500 dark:text-slate-400">
                  Loading your submissions...
                </div>
              ) : (
                <div className="grid grid-cols-1 xl:grid-cols-2 gap-3">
                  {courseSubmissions.map((sub) => {
                    const subTitle = resolveAssessmentTitle(course, sub.assessmentId);
                    const isExternalUrl = Boolean(
                      sub.fileUrl &&
                        /^https?:\/\//i.test(sub.fileUrl) &&
                        !sub.fileUrl.includes('/api/docs/')
                    );

                    return (
                      <div
                        key={sub.id}
                        className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-800 flex flex-col justify-between gap-3 text-xs"
                      >
                        <div className="space-y-1 min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-bold text-slate-900 dark:text-white">
                              {subTitle}
                            </span>
                            <span
                              className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded ${
                                sub.status === 'graded'
                                  ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                                  : 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                              }`}
                            >
                              {sub.status === 'graded'
                                ? `Graded: ${sub.grade ?? sub.quizScore ?? 0}/${sub.maxPoints}`
                                : 'Pending Instructor Review'}
                            </span>
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400 font-mono">
                            Submitted {new Date(sub.submittedAt).toLocaleString()}
                          </div>
                          {sub.content && (
                            <p className="text-xs text-slate-600 dark:text-slate-300 whitespace-pre-wrap">
                              {sub.content}
                            </p>
                          )}
                          {sub.feedback && (
                            <div className="text-xs text-emerald-700 dark:text-emerald-300">
                              <strong>Instructor Feedback:</strong> {sub.feedback}
                            </div>
                          )}
                        </div>

                        {sub.fileUrl && (
                          <a
                            href={
                              isExternalUrl
                                ? sub.fileUrl
                                : `${sub.fileUrl}${sub.fileUrl.includes('?') ? '&' : '?'}download=1`
                            }
                            download={!isExternalUrl ? sub.fileName || true : undefined}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-semibold text-[#0284C7] dark:text-[#00F2FE] hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
                          >
                            {isExternalUrl ? (
                              <ExternalLink className="w-3.5 h-3.5" />
                            ) : (
                              <FileDown className="w-3.5 h-3.5" />
                            )}
                            <span>{sub.fileName || (isExternalUrl ? 'Open Link' : 'Download File')}</span>
                          </a>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* TAB 6: Course AI Tutor (2-Column Study Deck + Live Chat) */}
      {activeTab === 'tutor' && (
        <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-stretch">
          <div className="md:col-span-4 p-4 rounded-2xl bg-white dark:bg-slate-900/75 border border-slate-200 dark:border-slate-800 space-y-3 text-xs">
            <div className="font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-[#0284C7] dark:text-[#00F2FE]" />
              <span>Quick Study Prompts</span>
            </div>
            <p className="text-slate-500 dark:text-slate-400 leading-relaxed">
              Pick a starter question below or ask anything about {course.title}.
            </p>
            <div className="space-y-2">
              {[
                `Summarize the key goals of ${course.title}`,
                'Which classical texts or prerequisites should I review first?',
                'Explain how the syllabus modules build week by week',
              ].map((prompt, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => setTutorQuery(prompt)}
                  className="w-full p-2.5 rounded-xl bg-slate-50 dark:bg-slate-950/80 hover:bg-sky-50 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-800 text-left text-slate-700 dark:text-slate-300 transition-colors"
                >
                  {prompt}
                </button>
              ))}
            </div>
          </div>

          <div className="md:col-span-8 flex flex-col h-[400px] bg-white dark:bg-slate-950/80 rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden shadow-sm">
            <div className="p-3.5 bg-slate-50 dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs">
              <div className="flex items-center gap-2 text-slate-900 dark:text-slate-200">
                <Bot className="w-4 h-4 text-[#0284C7] dark:text-[#00F2FE]" />
                <span className="font-bold">Course AI Tutor</span>
              </div>
              <span className="text-[11px] text-slate-500 font-mono truncate max-w-[200px]">
                {course.title}
              </span>
            </div>

            <div className="flex-1 p-4 overflow-y-auto space-y-3 text-xs">
              <div className="flex justify-start">
                <div className="max-w-[85%] p-3.5 rounded-2xl bg-slate-100 dark:bg-slate-900 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-800">
                  Assalamu Alaykum! Ask any question about &quot;{course.title}&quot;, its syllabus modules, or recommended classical sources.
                </div>
              </div>
              {tutorMessages.map((msg, i) => (
                <div
                  key={i}
                  className={`flex ${msg.sender === 'user' ? 'justify-end' : 'justify-start'}`}
                >
                  <div
                    className={`max-w-[85%] p-3.5 rounded-2xl ${
                      msg.sender === 'user'
                        ? 'bg-[#0284C7]/15 dark:bg-[#00F2FE]/20 text-slate-900 dark:text-slate-100 border border-[#0284C7]/30 dark:border-[#00F2FE]/40'
                        : 'bg-slate-100 dark:bg-slate-900 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-800'
                    }`}
                  >
                    {msg.text}
                  </div>
                </div>
              ))}
              {isAskingTutor && (
                <div className="text-slate-500 text-xs italic flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-[#0284C7] dark:text-[#00F2FE] animate-spin" />
                  Consulting course syllabus context...
                </div>
              )}
            </div>

            <form
              onSubmit={handleAskTutor}
              className="p-3 border-t border-slate-200 dark:border-slate-800 flex items-center gap-2"
            >
              <input
                type="text"
                value={tutorQuery}
                onChange={(e) => setTutorQuery(e.target.value)}
                placeholder="Ask a question about this course syllabus..."
                className="flex-1 px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-slate-200 placeholder-slate-400 focus:outline-none focus:border-[#00F2FE]"
              />
              <button
                type="submit"
                disabled={isAskingTutor || !tutorQuery.trim()}
                className="px-4 py-2.5 rounded-xl bg-[#00F2FE] hover:brightness-110 text-slate-950 font-bold text-xs flex items-center gap-1 disabled:opacity-50"
              >
                <Send className="w-3.5 h-3.5" />
              </button>
            </form>
          </div>
        </div>
      )}

      {/* TAB 7: Student Course Reviews & Instructor Rating Shortcut */}
      {activeTab === 'reviews' && (
        <div className="space-y-6">
          {/* Rating Summary + Faculty Review Shortcut */}
          <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
            <div className="md:col-span-7 p-6 rounded-2xl bg-white dark:bg-slate-900/75 border border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-5 shadow-sm">
              <div className="space-y-1.5">
                <div className="text-[11px] font-mono uppercase tracking-wider text-[#0284C7] dark:text-[#00F2FE] font-semibold">
                  Student Course Evaluations
                </div>
                <div className="flex items-baseline gap-3">
                  <span className="text-3xl sm:text-4xl font-extrabold text-slate-900 dark:text-white font-mono tabular-nums">
                    {currentCourseReviews.length > 0 ? averageCourseRating.toFixed(1) : '—'}
                  </span>
                  <span className="text-xs font-mono text-slate-500 dark:text-slate-400">
                    out of 5 · {currentCourseReviews.length}{' '}
                    {currentCourseReviews.length === 1 ? 'Review' : 'Reviews'}
                  </span>
                </div>
                <StarRatingDisplay
                  rating={averageCourseRating}
                  size="md"
                  showNumeric={false}
                />
              </div>

              <div className="flex-1 max-w-[220px] space-y-1">
                {[5, 4, 3, 2, 1].map((starLevel) => {
                  const count = currentCourseReviews.filter(
                    (r) => Math.round(r.rating) === starLevel
                  ).length;
                  const pct =
                    currentCourseReviews.length > 0
                      ? Math.round((count / currentCourseReviews.length) * 100)
                      : 0;
                  return (
                    <div key={starLevel} className="flex items-center gap-2 text-[11px] font-mono">
                      <span className="w-6 text-slate-600 dark:text-slate-300 tabular-nums">
                        {starLevel}★
                      </span>
                      <div className="flex-1 h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                        <div
                          className="h-full rounded-full bg-amber-400"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                      <span className="w-6 text-right text-slate-500 dark:text-slate-400 tabular-nums">
                        {count}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="md:col-span-5 p-6 rounded-2xl bg-slate-50 dark:bg-slate-900/75 border border-slate-200 dark:border-slate-800 flex flex-col justify-between gap-4">
              <div>
                <div className="text-[11px] font-mono uppercase tracking-wider text-amber-600 dark:text-amber-300 font-semibold">
                  Course Instructor
                </div>
                <div className="text-base font-bold text-slate-900 dark:text-white mt-0.5">
                  {course.instructorName}
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-400 mt-1 leading-relaxed">
                  Read {course.instructorName}&apos;s full faculty biography or leave a dedicated instructor review.
                </p>
              </div>
              <button
                type="button"
                onClick={() => onSelectInstructor?.(course.instructorId, course.instructorName)}
                className="w-full px-4 py-2.5 rounded-xl text-xs font-bold text-[#0284C7] dark:text-[#00F2FE] bg-white dark:bg-slate-950 hover:bg-sky-50 dark:hover:bg-slate-800 border border-[#0284C7]/35 dark:border-[#00F2FE]/40 transition-colors inline-flex items-center justify-center gap-1.5"
              >
                <span>Open Faculty Profile &amp; Review Instructor</span>
                <ArrowUpRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* Student Course Review Submission / Edit Form */}
          {currentUser ? (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!onSaveCourseReview) return;
                const trimmed = reviewComment.trim();
                if (!trimmed) {
                  setReviewStatus({
                    type: 'error',
                    text: 'Please share a brief comment about this course.',
                  });
                  return;
                }
                setIsSubmittingReview(true);
                setReviewStatus(null);
                try {
                  await onSaveCourseReview(course.id, reviewRating, trimmed);
                  setReviewStatus({
                    type: 'success',
                    text: myCourseReview
                      ? 'Your course review has been updated.'
                      : 'Thank you! Your course review is now published.',
                  });
                } catch (err) {
                  setReviewStatus({
                    type: 'error',
                    text:
                      err instanceof Error
                        ? err.message
                        : 'Unable to publish course review right now.',
                  });
                } finally {
                  setIsSubmittingReview(false);
                }
              }}
              className="p-6 rounded-2xl bg-white dark:bg-slate-900/75 border border-slate-200 dark:border-slate-800 space-y-4 shadow-sm"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <MessageSquare className="w-4 h-4 text-[#0284C7] dark:text-[#00F2FE]" />
                  <span>
                    {myCourseReview ? 'Update Your Course Review' : 'Leave a Student Course Review'}
                  </span>
                </h3>
                {isEnrolled && (
                  <span className="inline-flex items-center gap-1 text-[11px] font-mono font-semibold text-emerald-600 dark:text-emerald-400">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>Verified Enrolled Student</span>
                  </span>
                )}
              </div>

              <div>
                <label className="block text-[11px] font-mono uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1.5">
                  Star Rating
                </label>
                <StarRatingInput
                  value={reviewRating}
                  onChange={setReviewRating}
                  disabled={isSubmittingReview}
                />
              </div>

              <div>
                <label className="block text-[11px] font-mono uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1.5">
                  Written Review
                </label>
                <textarea
                  value={reviewComment}
                  onChange={(e) => setReviewComment(e.target.value)}
                  rows={3}
                  maxLength={1500}
                  disabled={isSubmittingReview}
                  placeholder={`Share how ${course.title} helped your learning journey...`}
                  className="w-full px-4 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-xs sm:text-sm text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:border-[#00F2FE]"
                />
                <div className="mt-1 text-[11px] font-mono text-slate-400 text-right tabular-nums">
                  {reviewComment.length} / 1500
                </div>
              </div>

              {reviewStatus && (
                <div
                  className={`p-3 rounded-xl text-xs font-medium border ${
                    reviewStatus.type === 'success'
                      ? 'bg-emerald-50 dark:bg-emerald-950/60 border-emerald-200 dark:border-emerald-700/60 text-emerald-700 dark:text-emerald-300'
                      : 'bg-rose-50 dark:bg-rose-950/60 border-rose-200 dark:border-rose-700/60 text-rose-700 dark:text-rose-300'
                  }`}
                >
                  {reviewStatus.text}
                </div>
              )}

              <div className="flex flex-wrap items-center justify-end gap-2">
                {myCourseReview && onDeleteCourseReview && (
                  <button
                    type="button"
                    disabled={isSubmittingReview}
                    onClick={() => {
                      setIsSubmittingReview(true);
                      void onDeleteCourseReview(course.id, myCourseReview.id)
                        .then(() => {
                          setReviewComment('');
                          setReviewRating(5);
                          setReviewStatus({
                            type: 'success',
                            text: 'Your course review was removed.',
                          });
                        })
                        .catch((err) =>
                          setReviewStatus({
                            type: 'error',
                            text:
                              err instanceof Error
                                ? err.message
                                : 'Unable to delete review.',
                          })
                        )
                        .finally(() => setIsSubmittingReview(false));
                    }}
                    className="px-3.5 py-2 rounded-xl text-xs font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/50 border border-rose-200 dark:border-rose-800/60 inline-flex items-center gap-1.5"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Delete Review</span>
                  </button>
                )}
                <button
                  type="submit"
                  disabled={isSubmittingReview}
                  className="px-5 py-2.5 rounded-xl text-xs font-bold text-slate-950 bg-gradient-to-r from-[#00F2FE] to-[#10B981] hover:brightness-110 transition-all inline-flex items-center gap-1.5 disabled:opacity-50"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>
                    {isSubmittingReview
                      ? 'Saving...'
                      : myCourseReview
                      ? 'Update Course Review'
                      : 'Submit Course Review'}
                  </span>
                </button>
              </div>
            </form>
          ) : (
            <div className="p-5 rounded-2xl bg-white dark:bg-slate-900/75 border border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="text-xs sm:text-sm text-slate-600 dark:text-slate-300">
                Sign in with your student account to rate and review <strong className="text-slate-900 dark:text-white">{course.title}</strong>.
              </div>
              {onNavigateAuth && (
                <button
                  type="button"
                  onClick={() => onNavigateAuth('signin')}
                  className="px-4 py-2 rounded-xl text-xs font-bold text-slate-950 bg-[#00F2FE] hover:brightness-110 transition-all inline-flex items-center gap-1.5 shrink-0 self-start sm:self-auto"
                >
                  <LogIn className="w-3.5 h-3.5" />
                  <span>Sign In to Review</span>
                </button>
              )}
            </div>
          )}

          {/* Published Student Reviews List */}
          {currentCourseReviews.length > 0 ? (
            <div className="space-y-3">
              {currentCourseReviews.map((rev) => {
                const canDelete =
                  currentUser &&
                  (currentUser.id === rev.authorId || currentUser.role === 'admin');
                return (
                  <div
                    key={rev.id}
                    className="p-5 rounded-2xl bg-white dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 space-y-2.5 shadow-sm"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <SymbolicAvatar
                          gender={rev.authorGender}
                          name={rev.authorName}
                          avatarUrl={rev.authorAvatar}
                          size="sm"
                        />
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white truncate">
                              {rev.authorName}
                            </span>
                            {rev.isVerifiedEnrollment && (
                              <span className="inline-flex items-center gap-1 text-[10px] font-mono font-semibold text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 border border-emerald-500/30 px-2 py-0.5 rounded-full">
                                <CheckCircle2 className="w-3 h-3" />
                                Verified Enrolled
                              </span>
                            )}
                          </div>
                          <div className="flex items-center gap-2 mt-0.5 text-[11px] font-mono text-slate-400">
                            <StarRatingDisplay rating={rev.rating} size="xs" showNumeric={false} />
                            <span>
                              · {new Date(rev.updatedAt || rev.createdAt).toLocaleDateString()}
                            </span>
                          </div>
                        </div>
                      </div>
                      {canDelete && onDeleteCourseReview && (
                        <button
                          type="button"
                          onClick={() => void onDeleteCourseReview(course.id, rev.id)}
                          title="Delete review"
                          className="p-1.5 rounded-lg text-slate-400 hover:text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors shrink-0"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                    <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed whitespace-pre-line">
                      {rev.comment}
                    </p>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="p-8 text-center rounded-2xl bg-white dark:bg-slate-900/50 border border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
              No course reviews submitted yet. Be the first learner to share your thoughts on {course.title}.
            </div>
          )}
        </div>
      )}
        </div>
      </div>
      ) : (
        /* Unenrolled Visitor Showcase (Course Sections Navigation Bar Hidden Until Enrolled) */
        <div className="space-y-6">
          {/* Public Syllabus Stage Preview */}
          <section className="rounded-3xl bg-white dark:bg-slate-900/75 border border-slate-200 dark:border-slate-800 p-6 sm:p-8 shadow-sm space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-4">
              <div>
                <div className="text-[11px] font-mono uppercase tracking-wider text-[#0284C7] dark:text-[#00F2FE] font-semibold">
                  Curriculum Preview
                </div>
                <h2 className="text-lg sm:text-xl font-extrabold text-slate-900 dark:text-white tracking-tight mt-0.5">
                  Syllabus Stages ({course.modules.length} Modules)
                </h2>
              </div>
              <span className="text-xs font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                {course.totalLectures} Lectures Total
              </span>
            </div>

            {course.modules.length > 0 ? (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {course.modules.map((mod, idx) => (
                  <div
                    key={mod.id}
                    className="p-5 rounded-2xl bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-800 space-y-2"
                  >
                    <div className="text-[11px] font-mono font-bold text-[#0284C7] dark:text-[#00F2FE] tabular-nums">
                      Stage {String(idx + 1).padStart(2, '0')} · {mod.lecturesCount} Lectures
                    </div>
                    <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white">
                      {mod.title}
                    </h3>
                    <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                      {mod.description}
                    </p>
                    {mod.learningObjectives && mod.learningObjectives.length > 0 && (
                      <ul className="space-y-1 pt-1 text-xs text-slate-500 dark:text-slate-400 pl-4 list-disc">
                        {mod.learningObjectives.slice(0, 3).map((obj, i) => (
                          <li key={i}>{obj}</li>
                        ))}
                      </ul>
                    )}
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Structured syllabus stages will be published by {course.instructorName}.
              </p>
            )}
          </section>

          {/* Student Reviews Preview (Read-Only) */}
          {currentCourseReviews.length > 0 && (
            <section className="rounded-3xl bg-white dark:bg-slate-900/75 border border-slate-200 dark:border-slate-800 p-6 sm:p-8 shadow-sm space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-3">
                <div>
                  <div className="text-[11px] font-mono uppercase tracking-wider text-amber-500 font-semibold">
                    Student Feedback
                  </div>
                  <h2 className="text-lg font-extrabold text-slate-900 dark:text-white mt-0.5">
                    Verified Learner Reviews
                  </h2>
                </div>
                <div className="flex items-center gap-2 text-xs font-mono text-slate-600 dark:text-slate-300">
                  <StarRatingDisplay rating={averageCourseRating} size="sm" reviewCount={currentCourseReviews.length} />
                </div>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {currentCourseReviews.slice(0, 4).map((rev) => (
                  <div
                    key={rev.id}
                    className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-800 space-y-2 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-slate-900 dark:text-white">{rev.authorName}</span>
                      <StarRatingDisplay rating={rev.rating} size="xs" showNumeric={false} />
                    </div>
                    <p className="text-slate-600 dark:text-slate-300 leading-relaxed line-clamp-3">
                      {rev.comment}
                    </p>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Enrollment Unlock Notice */}
          <section className="rounded-3xl bg-gradient-to-br from-sky-50 via-white to-emerald-50 dark:from-[#0F2942] dark:via-[#0A192F] dark:to-emerald-950/40 border border-[#0284C7]/30 dark:border-[#00F2FE]/35 p-6 sm:p-8 shadow-lg flex flex-col lg:flex-row lg:items-center justify-between gap-6">
            <div className="space-y-2 max-w-2xl">
              <div className="inline-flex items-center gap-2 text-[11px] font-mono uppercase tracking-wider text-[#0284C7] dark:text-[#00F2FE] font-bold">
                <Lock className="w-3.5 h-3.5" />
                <span>Course Navigation &amp; Student Workspace Unlocked Upon Enrollment</span>
              </div>
              <h3 className="text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-white tracking-tight">
                Enroll Free to Unlock Recordings, Materials, Live Classes &amp; Certificate
              </h3>
              <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                Once enrolled, your private Course Sections bar unlocks immediately with {visibleVideoArchives.length} Recordings, {course.materials.length} Study Materials &amp; PDFs, Interactive Syllabus Quizzes, Live Zoom Classrooms, Assignment Submissions, and your Completion Certificate.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3 shrink-0">
              {!isRegistrationBlocked && (
                <button
                  type="button"
                  onClick={handleOpenEnrollmentForm}
                  className="px-6 py-3 rounded-xl text-xs sm:text-sm font-bold text-slate-950 bg-gradient-to-r from-[#00F2FE] to-[#10B981] hover:brightness-110 transition-all shadow-md inline-flex items-center gap-2 whitespace-nowrap"
                >
                  <Sparkles className="w-4 h-4" />
                  <span>Enroll Free Now ($0)</span>
                </button>
              )}
              {!currentUser && onNavigateAuth && (
                <button
                  type="button"
                  onClick={() => onNavigateAuth('signin')}
                  className="px-5 py-3 rounded-xl text-xs sm:text-sm font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-2 whitespace-nowrap"
                >
                  <LogIn className="w-4 h-4 text-[#0284C7] dark:text-[#00F2FE]" />
                  <span>Sign In</span>
                </button>
              )}
            </div>
          </section>
        </div>
      )}
    </div>
  );
};
