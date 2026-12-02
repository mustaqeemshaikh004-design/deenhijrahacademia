import { useState, useEffect, useRef, useCallback, useMemo, lazy, Suspense } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Navbar,
  DEFAULT_SEERAHVERSE_LINKS,
  resolvePublicNavLinks,
} from './components/Navbar';
import { CursorSpotlight } from './components/CursorSpotlight';
import { LogoPreloader } from './components/LogoPreloader';
import { NavigationLoader, type ProfileLoaderPreview } from './components/NavigationLoader';
import { HeroBanner } from './components/HeroBanner';
import { CourseCatalog } from './components/CourseCatalog';
const CourseDetailPage = lazy(() =>
  import('./components/CourseDetailPage').then((m) => ({ default: m.CourseDetailPage }))
);
const CourseRegistrationPage = lazy(() =>
  import('./components/CourseRegistrationPage').then((m) => ({ default: m.CourseRegistrationPage }))
);
import { PreRegisterSection } from './components/PreRegisterSection';
import { CounselingSection } from './components/CounselingSection';
import { EventsPinBoard } from './components/EventsPinBoard';
const AuthView = lazy(() => import('./components/AuthView').then((m) => ({ default: m.AuthView })));
const StudentPortal = lazy(() =>
  import('./components/StudentPortal').then((m) => ({ default: m.StudentPortal }))
);
const AdminPortal = lazy(() =>
  import('./components/AdminPortal').then((m) => ({ default: m.AdminPortal }))
);
const TeacherPortal = lazy(() =>
  import('./components/TeacherPortal').then((m) => ({ default: m.TeacherPortal }))
);
import { LiveClassroomModal, LiveSessionContext } from './components/LiveClassroomModal';
import { CommunityHub } from './components/CommunityHub';
import { AcademicCalendar } from './components/AcademicCalendar';
import { ArticlesBlog, BlogArticlePage } from './components/ArticlesBlog';
import { AboutSection } from './components/AboutSection';
import { FacultySection } from './components/FacultySection';
import { FacultyProfileModal } from './components/FacultyProfileModal';
import { ContactSection } from './components/ContactSection';
import { LibrarySection, type CreateLibraryResourcePayload } from './components/LibrarySection';
import { NavigationAIAssistant } from './components/NavigationAIAssistant';
import { AccountSettingsModal } from './components/AccountSettingsModal';
import { useFirebase } from './contexts/FirebaseContext';
import type {
  User,
  Course,
  PlatformSettings,
  CommunityPost,
  ChatMessage,
  ModerationLog,
  CalendarEvent,
  BlogPost,
  StudentSubjectProgress,
  CustomNavItem,
  CompletedVideoArchive,
  PostComment,
  EnrollmentIntakePayload,
  InAppNotification,
  FacultyProfile,
  CourseReview,
  InstructorReview,
  LibraryResource,
} from './types';
import { getUserTimezone, setSavedTimezonePreference } from './utils/timezone';
import { findCourseBySlugOrId, toCourseSlug } from './utils/courseSlug';
import { auth, getFirebaseIdToken, signOut } from './firebase';
import {
  CHANCELLOR_EMAIL,
  syncUserProfileToFirestore,
  syncCourseToFirestore,
  deleteCourseFromFirestore,
  reconcileFirestoreCourses,
  deleteRecordingFromFirestore,
  enrollStudentInFirestore,
  syncSettingsToFirestore,
  syncEventToFirestore,
  deleteEventFromFirestore,
  syncBlogPostToFirestore,
  syncLibraryResourceToFirestore,
  deleteLibraryResourceFromFirestore,
  createCommunityPostInFirestore,
  addCommunityCommentInFirestore,
  toggleCommunityLikeInFirestore,
  createChatMessageInFirestore,
  saveCourseReviewToFirestore,
  deleteCourseReviewFromFirestore,
  saveInstructorReviewToFirestore,
  deleteInstructorReviewFromFirestore,
  subscribeToPlatformSettings,
  subscribeToCourses,
  subscribeToEnrolledCourseRecordings,
  subscribeToEvents,
  subscribeToBlogPosts,
  subscribeToLibraryResources,
  subscribeToCommunityPosts,
  subscribeToChatMessages,
  subscribeToCourseReviews,
  subscribeToInstructorReviews,
  subscribeToUserAccount,
  subscribeToUserPreferences,
  saveUserThemePreferenceToFirestore,
  saveUserThemePreferenceToServer,
  sanitizeReadNotificationIds,
  saveReadNotificationsToFirestore,
  saveReadNotificationsToServer,
  getStoredSessionToken,
  setStoredSessionToken,
  getStoredCachedUser,
  setStoredCachedUser,
  SESSION_STORAGE_KEY,
  CACHED_USER_KEY,
  getAuthHeaders,
  parseApiJsonResponse,
  readApiResponseJson,
  buildVerifiedUserFromFirebase,
} from './services/firebaseService';

const BUILT_IN_TABS = new Set([
  'home',
  'courses',
  'library',
  'course-detail',
  'course-registration',
  'pre-register',
  'counseling',
  'blogs',
  'blog-detail',
  'faculty',
  'faculty-profile',
  'about',
  'contact',
  'schedule',
  'events',
  'events-board',
  'account-settings',
  'student-portal',
  'teacher-portal',
  'admin-portal',
  'classroom',
  'community',
  'signin',
  'signup',
]);

function getInitialRouteFromUrl(): {
  tab: string;
  blogId: string | null;
  courseId: string | null;
  courseSlug: string | null;
  roomCode: string | null;
  signupType: 'student' | 'instructor';
} {
  try {
    const url = new URL(window.location.href);
    const pathname = url.pathname.replace(/\/+$/, '') || '/';
    const params = url.searchParams;
    const blogParam = params.get('blog');
    const courseParam = params.get('course');
    const tabParam = params.get('tab');
    const roomParam = params.get('room');
    const typeParam = params.get('type');
    const signupType: 'student' | 'instructor' =
      typeParam && typeParam.trim().toLowerCase() === 'instructor' ? 'instructor' : 'student';

    if (pathname === '/signup') {
      return {
        tab: 'signup',
        blogId: null,
        courseId: null,
        courseSlug: null,
        roomCode: null,
        signupType,
      };
    }

    if (pathname === '/signin') {
      return {
        tab: 'signin',
        blogId: null,
        courseId: null,
        courseSlug: null,
        roomCode: null,
        signupType: 'student',
      };
    }

    if (pathname === '/course-registration') {
      return {
        tab: 'course-registration',
        blogId: null,
        courseId: courseParam && courseParam.trim() ? courseParam.trim() : null,
        courseSlug: null,
        roomCode: null,
        signupType: 'student',
      };
    }

    if (pathname.startsWith('/course/')) {
      const rawSlug = pathname.slice('/course/'.length);
      let decodedSlug = rawSlug;
      try {
        decodedSlug = decodeURIComponent(rawSlug);
      } catch {
        decodedSlug = rawSlug;
      }
      return {
        tab: 'course-detail',
        blogId: null,
        courseId: courseParam && courseParam.trim() ? courseParam.trim() : null,
        courseSlug: decodedSlug.trim() || null,
        roomCode: null,
        signupType: 'student',
      };
    }

    if (blogParam && blogParam.trim()) {
      return {
        tab: 'blog-detail',
        blogId: blogParam.trim(),
        courseId: null,
        courseSlug: null,
        roomCode: null,
        signupType: 'student',
      };
    }
    if (tabParam && tabParam.trim() === 'course-registration' && courseParam && courseParam.trim()) {
      return {
        tab: 'course-registration',
        blogId: null,
        courseId: courseParam.trim(),
        courseSlug: null,
        roomCode: null,
        signupType: 'student',
      };
    }
    if (courseParam && courseParam.trim()) {
      return {
        tab: 'course-detail',
        blogId: null,
        courseId: courseParam.trim(),
        courseSlug: null,
        roomCode: null,
        signupType: 'student',
      };
    }
    if (tabParam && tabParam.trim()) {
      return {
        tab: tabParam.trim(),
        blogId: null,
        courseId: null,
        courseSlug: null,
        roomCode: roomParam && roomParam.trim() ? roomParam.trim() : null,
        signupType,
      };
    }
  } catch {
    // Ignore URL parse error
  }
  return {
    tab: 'home',
    blogId: null,
    courseId: null,
    courseSlug: null,
    roomCode: null,
    signupType: 'student',
  };
}

function updateBrowserUrl(
  tab: string,
  blogId?: string | null,
  courseId?: string | null,
  options?: {
    courseTitle?: string;
    signupType?: 'student' | 'instructor';
    replace?: boolean;
  }
) {
  try {
    const url = new URL(window.location.href);
    url.searchParams.delete('room');
    url.searchParams.delete('blog');
    url.searchParams.delete('course');
    url.searchParams.delete('tab');
    url.searchParams.delete('type');

    if (tab === 'signup') {
      url.pathname = '/signup';
      url.searchParams.set('type', options?.signupType === 'instructor' ? 'Instructor' : 'Student');
    } else if (tab === 'signin') {
      url.pathname = '/signin';
    } else if (tab === 'course-registration' && courseId) {
      url.pathname = '/course-registration';
      url.searchParams.set('course', courseId);
    } else if (tab === 'course-detail' && (courseId || options?.courseTitle)) {
      const slug = toCourseSlug(options?.courseTitle || courseId || 'course');
      url.pathname = `/course/${encodeURIComponent(slug)}`;
      if (courseId) {
        url.searchParams.set('course', courseId);
      }
    } else if (tab === 'blog-detail' && blogId) {
      url.pathname = '/';
      url.searchParams.set('tab', 'blog-detail');
      url.searchParams.set('blog', blogId);
    } else if (tab && tab !== 'home') {
      url.pathname = '/';
      url.searchParams.set('tab', tab);
    } else {
      url.pathname = '/';
    }

    const stateObj = {
      tab,
      blogId: blogId || null,
      courseId: courseId || null,
      signupType: options?.signupType || 'student',
    };
    if (options?.replace) {
      window.history.replaceState(stateObj, '', url.toString());
    } else {
      window.history.pushState(stateObj, '', url.toString());
    }
  } catch {
    // Ignore restricted history API in opaque origins
  }
}

async function parseJsonIfOk<T>(res: Response | null | undefined): Promise<T | null> {
  if (!res || !res.ok) return null;
  const parsed = await parseApiJsonResponse<T>(res);
  return parsed.ok && parsed.isJson ? parsed.data : null;
}

async function readApiError(res: Response, fallback: string): Promise<string> {
  const parsed = await parseApiJsonResponse<{ error?: string }>(res, fallback);
  if (parsed.data?.error && typeof parsed.data.error === 'string') {
    return parsed.data.error;
  }
  return parsed.errorMessage || `${fallback} (HTTP ${res.status})`;
}

export default function App() {
  const initialRouteRef = useRef(getInitialRouteFromUrl());
  const pendingRoomCodeRef = useRef<string | null>(initialRouteRef.current.roomCode);
  const navTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [preloaderFinished, setPreloaderFinished] = useState(false);
  const [activeTab, setActiveTab] = useState<string>(() =>
    initialRouteRef.current.tab === 'classroom' ? 'home' : initialRouteRef.current.tab
  );
  const [selectedBlogId, setSelectedBlogId] = useState<string | null>(() => initialRouteRef.current.blogId);
  const [selectedCourseId, setSelectedCourseId] = useState<string | null>(() => initialRouteRef.current.courseId);
  const [pendingCourseSlug, setPendingCourseSlug] = useState<string | null>(() => initialRouteRef.current.courseSlug);
  const [signupType, setSignupType] = useState<'student' | 'instructor'>(() => initialRouteRef.current.signupType);
  const [activeLiveSession, setActiveLiveSession] = useState<LiveSessionContext | null>(null);
  const [articlesLoaded, setArticlesLoaded] = useState(false);
  const [isNavigating, setIsNavigating] = useState(false);
  const [navigatingTarget, setNavigatingTarget] = useState('Destination');
  const [navigatingSubtitle, setNavigatingSubtitle] = useState('Synchronizing scholastic chamber...');
  const [navigatingProfile, setNavigatingProfile] = useState<ProfileLoaderPreview | null>(null);

  const buildProfilePreview = (u: User | null | undefined): ProfileLoaderPreview | null => {
    if (!u) return null;
    const roleLabel =
      u.role === 'admin'
        ? 'Chancellor Account'
        : u.role === 'teacher'
        ? 'Faculty Teacher Account'
        : 'Student Scholar Profile';
    return {
      name: `${u.firstName} ${u.lastName}`.trim() || 'Academy Member',
      roleLabel,
      avatarUrl: u.avatarUrl,
      gender: u.gender,
    };
  };

  // Firebase Auth Readiness & Firestore Context
  const {
    firebaseUser,
    isAuthReady,
    isVerifiedUser,
    firestoreErrorMessage,
    isQuotaExceeded,
    quotaUpgradeUrl,
    quotaPricingUrl,
    reportFirestoreError,
    clearFirestoreError,
  } = useFirebase();

  // Theme state: dark / light (synced with Firebase & user preferences across devices)
  const [theme, setTheme] = useState<'dark' | 'light'>(() => {
    try {
      const cachedUser = getStoredSessionToken() ? getStoredCachedUser() : null;
      if (cachedUser?.preferredTheme === 'light' || cachedUser?.preferredTheme === 'dark') {
        return cachedUser.preferredTheme;
      }
      const saved = localStorage.getItem('dha_theme');
      if (saved === 'light' || saved === 'dark') return saved;
    } catch {
      // Ignore storage errors
    }
    return 'dark';
  });

  useEffect(() => {
    if (theme === 'dark') {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
    try {
      localStorage.setItem('dha_theme', theme);
    } catch {
      // Ignore storage errors
    }
  }, [theme]);

  const applySyncedTheme = useCallback((nextTheme: 'dark' | 'light') => {
    setTheme(nextTheme);
    setCurrentUser((prev) => {
      if (!prev || prev.preferredTheme === nextTheme) return prev;
      const updated = { ...prev, preferredTheme: nextTheme };
      setStoredCachedUser(updated);
      return updated;
    });
  }, []);

  const toggleTheme = () => {
    const nextTheme: 'dark' | 'light' = theme === 'dark' ? 'light' : 'dark';
    setTheme(nextTheme);

    const activeUser = currentUserRef.current;
    if (activeUser && !isTesterModeRef.current) {
      const updatedUser: User = { ...activeUser, preferredTheme: nextTheme };
      currentUserRef.current = updatedUser;
      setCurrentUser(updatedUser);
      setStoredCachedUser(updatedUser);

      if (isVerifiedUser && firebaseUser) {
        saveUserThemePreferenceToFirestore(nextTheme).catch(reportFirestoreError);
      }
      void saveUserThemePreferenceToServer(activeUser.id, nextTheme, activeUser.email);
    }
  };

  // Application Data States (Hydrate synchronously from cached user snapshot when session token exists)
  const [currentUser, setCurrentUser] = useState<User | null>(() =>
    getStoredSessionToken() ? getStoredCachedUser() : null
  );
  const currentUserRef = useRef<User | null>(currentUser);
  useEffect(() => {
    currentUserRef.current = currentUser;
  }, [currentUser]);
  const syncedUidRef = useRef<string | null>(null);
  const firestorePostIdsRef = useRef<Set<string>>(new Set());

  const [readNotificationIds, setReadNotificationIds] = useState<string[]>(() => {
    const cached = getStoredSessionToken() ? getStoredCachedUser() : null;
    if (Array.isArray(cached?.readNotificationIds)) {
      return sanitizeReadNotificationIds(cached.readNotificationIds);
    }
    if (cached?.id) {
      try {
        const saved = localStorage.getItem(`dha_read_notifs_${cached.id}`);
        if (saved) return sanitizeReadNotificationIds(JSON.parse(saved));
      } catch {
        // Ignore storage error
      }
    }
    return [];
  });

  useEffect(() => {
    if (!currentUser?.id) {
      setReadNotificationIds([]);
      return;
    }
    let merged = Array.isArray(currentUser.readNotificationIds)
      ? currentUser.readNotificationIds
      : [];
    try {
      const localRaw = localStorage.getItem(`dha_read_notifs_${currentUser.id}`);
      if (localRaw) {
        const parsed = JSON.parse(localRaw);
        if (Array.isArray(parsed)) {
          merged = [...merged, ...parsed];
        }
      }
    } catch {
      // Ignore storage error
    }
    setReadNotificationIds(sanitizeReadNotificationIds(merged));
  }, [currentUser?.id, currentUser?.readNotificationIds]);

  const applySyncedReadNotifications = useCallback((fbReadIds: string[]) => {
    setReadNotificationIds((prev) => {
      const merged = sanitizeReadNotificationIds([...prev, ...fbReadIds]);
      if (merged.length === prev.length && merged.every((id, idx) => id === prev[idx])) {
        return prev;
      }
      const active = currentUserRef.current;
      if (active?.id) {
        try {
          localStorage.setItem(`dha_read_notifs_${active.id}`, JSON.stringify(merged));
        } catch {
          // Ignore storage error
        }
        const updatedUser = { ...active, readNotificationIds: merged };
        currentUserRef.current = updatedUser;
        setCurrentUser(updatedUser);
        setStoredCachedUser(updatedUser);
      }
      return merged;
    });
  }, []);

  const [courses, setCourses] = useState<Course[]>([]);
  const [users, setUsers] = useState<User[]>([]);
  const [communityPosts, setCommunityPosts] = useState<CommunityPost[]>([]);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [moderationLogs, setModerationLogs] = useState<ModerationLog[]>([]);
  const [calendarEvents, setCalendarEvents] = useState<CalendarEvent[]>([]);
  const [articles, setArticles] = useState<BlogPost[]>([]);
  const [libraryResources, setLibraryResources] = useState<LibraryResource[]>([]);
  const [facultyProfiles, setFacultyProfiles] = useState<FacultyProfile[]>([]);
  const [courseReviews, setCourseReviews] = useState<CourseReview[]>([]);
  const [instructorReviews, setInstructorReviews] = useState<InstructorReview[]>([]);
  const [selectedFacultyProfile, setSelectedFacultyProfile] = useState<FacultyProfile | null>(null);
  const [settings, setSettings] = useState<PlatformSettings>({
    heroMode: 'video',
    heroVideoUrl: '',
    heroPosterUrl: 'fallback://hero',
    heroImageUrl: 'fallback://hero',
    heroHeadline: 'Pursue Sacred Knowledge with Rigor & Elegance',
    heroSubheadline: 'A sanctuary of classical Islamic scholarship engineered with immersive real-time classrooms, automated Zoom lecture archives, and global timezone intelligence.',
    customLogoUrl: '',
    customNavItems: DEFAULT_SEERAHVERSE_LINKS,
  });

  // Page Navigation & Viewer States
  const [accountSettingsTab, setAccountSettingsTab] = useState<'timezone' | 'password'>('timezone');
  const [isTesterMode, setIsTesterMode] = useState(false);
  const isTesterModeRef = useRef(false);
  useEffect(() => {
    isTesterModeRef.current = isTesterMode;
  }, [isTesterMode]);
  const backendCourseIdsRef = useRef<Set<string>>(new Set());
  const hasBackendCoursesRef = useRef(false);
  const [savedAdminUser, setSavedAdminUser] = useState<User | null>(null);
  const [adminSessionToken, setAdminSessionToken] = useState<string | null>(() => {
    const stored = getStoredSessionToken();
    return stored || null;
  });
  const [toastNotice, setToastNotice] = useState<{
    kind: 'info' | 'error' | 'success';
    message: string;
    linkUrl?: string;
    linkLabel?: string;
  } | null>(null);

  const showToast = (
    kind: 'info' | 'error' | 'success',
    message: string,
    linkUrl?: string,
    linkLabel?: string
  ) => {
    setToastNotice({ kind, message, linkUrl, linkLabel });
    if (!linkUrl) {
      setTimeout(() => {
        setToastNotice((prev) => (prev?.message === message ? null : prev));
      }, 6000);
    }
  };

  // Real-time Student Viewer Mode (When Admin/Teacher clicks on a student in the roster)
  const [viewerStudentId, setViewerStudentId] = useState<string | null>(null);
  const [viewerStudent, setViewerStudent] = useState<User | undefined>(undefined);
  const [viewerProgress, setViewerProgress] = useState<StudentSubjectProgress | undefined>(undefined);

  // Initial Data Fetch (passes auth headers and restricts admin endpoints to verified admins)
  const fetchData = async (overrideUser?: User | null) => {
    try {
      const headers = await getAuthHeaders();
      const effectiveUser = overrideUser !== undefined ? overrideUser : currentUserRef.current;
      const isAdminViewer = effectiveUser?.role === 'admin' && !isTesterModeRef.current;

      const [
        coursesRes,
        postsRes,
        chatRes,
        calRes,
        blogRes,
        libraryRes,
        settingsRes,
        facultyRes,
        courseRevRes,
        instructorRevRes,
        usersRes,
        modRes,
      ] = await Promise.all([
        fetch('/api/courses', { headers, credentials: 'include' }),
        fetch('/api/community/posts'),
        fetch('/api/chat/messages'),
        fetch('/api/calendar/events'),
        fetch('/api/blogs'),
        fetch('/api/library'),
        fetch('/api/settings'),
        fetch('/api/faculty'),
        fetch('/api/reviews/courses'),
        fetch('/api/reviews/instructors'),
        isAdminViewer ? fetch('/api/users', { headers }) : Promise.resolve(null),
        isAdminViewer ? fetch('/api/admin/moderation-logs', { headers }) : Promise.resolve(null),
      ]);

      const [
        coursesData,
        usersData,
        postsData,
        chatData,
        modData,
        calData,
        blogData,
        libraryData,
        facultyData,
        courseRevData,
        instructorRevData,
        loadedSettings,
      ] = await Promise.all([
        parseJsonIfOk<Course[]>(coursesRes),
        isAdminViewer ? parseJsonIfOk<User[]>(usersRes) : Promise.resolve(null),
        parseJsonIfOk<CommunityPost[]>(postsRes),
        parseJsonIfOk<ChatMessage[]>(chatRes),
        isAdminViewer ? parseJsonIfOk<ModerationLog[]>(modRes) : Promise.resolve(null),
        parseJsonIfOk<CalendarEvent[]>(calRes),
        parseJsonIfOk<BlogPost[]>(blogRes),
        parseJsonIfOk<LibraryResource[]>(libraryRes),
        parseJsonIfOk<FacultyProfile[]>(facultyRes),
        parseJsonIfOk<CourseReview[]>(courseRevRes),
        parseJsonIfOk<InstructorReview[]>(instructorRevRes),
        parseJsonIfOk<PlatformSettings>(settingsRes),
      ]);

      if (Array.isArray(coursesData)) {
        backendCourseIdsRef.current = new Set(coursesData.map((c) => c.id));
        hasBackendCoursesRef.current = true;
        setCourses(coursesData);
        reconcileFirestoreCourses(coursesData.map((c) => c.id)).catch(reportFirestoreError);
      }
      if (Array.isArray(usersData)) {
        setUsers(usersData);
        if (!isTesterModeRef.current) {
          setCurrentUser((prev) => {
            if (!prev) return prev;
            const fresh = usersData.find(
              (u) => u.id === prev.id || u.email.toLowerCase() === prev.email.toLowerCase()
            );
            if (
              fresh &&
              (fresh.avatarUrl !== prev.avatarUrl ||
                fresh.firstName !== prev.firstName ||
                fresh.lastName !== prev.lastName ||
                fresh.role !== prev.role)
            ) {
              setStoredCachedUser(fresh);
              return fresh;
            }
            return prev;
          });
        }
      } else if (!isAdminViewer) {
        setUsers([]);
      }
      if (Array.isArray(postsData)) setCommunityPosts(postsData);
      if (Array.isArray(chatData)) setChatMessages(chatData);
      if (Array.isArray(modData)) {
        setModerationLogs(modData);
      } else if (!isAdminViewer) {
        setModerationLogs([]);
      }
      if (Array.isArray(calData)) setCalendarEvents(calData);
      if (Array.isArray(blogData)) {
        setArticles(blogData);
      }
      setArticlesLoaded(true);
      if (Array.isArray(libraryData)) {
        setLibraryResources((prev) => {
          const byId = new Map(prev.map((item) => [item.id, item]));
          libraryData.forEach((item) => byId.set(item.id, item));
          return Array.from(byId.values()).sort(
            (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
          );
        });
      }
      if (Array.isArray(facultyData)) {
        setFacultyProfiles(facultyData);
      }
      if (Array.isArray(courseRevData)) {
        setCourseReviews((prev) => {
          const byId = new Map(prev.map((r) => [r.id, r]));
          courseRevData.forEach((r) => byId.set(r.id, r));
          return Array.from(byId.values()).sort(
            (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
          );
        });
      }
      if (Array.isArray(instructorRevData)) {
        setInstructorReviews((prev) => {
          const byId = new Map(prev.map((r) => [r.id, r]));
          instructorRevData.forEach((r) => byId.set(r.id, r));
          return Array.from(byId.values()).sort(
            (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
          );
        });
      }
      if (loadedSettings && typeof loadedSettings === 'object') {
        const rawVideo = loadedSettings.heroVideoUrl || '';
        const sanitizedVideo =
          rawVideo.includes('mixkit.co') ||
          rawVideo.includes('commondatastorage.googleapis.com/gtv-videos-bucket/sample')
            ? ''
            : rawVideo;
        setSettings({
          ...loadedSettings,
          heroVideoUrl: sanitizedVideo,
        });
      }
    } catch (e) {
      setArticlesLoaded(true);
      console.error('Initial fetch error:', e);
    }
  };

  useEffect(() => {
    void fetchData();

    const restoreSession = async () => {
      const token = getStoredSessionToken();
      try {
        const headers = await getAuthHeaders();
        const res = await fetch('/api/auth/session', {
          credentials: 'include',
          headers,
        });
        const parsed = await parseApiJsonResponse<{
          authenticated?: boolean;
          user?: User;
          adminSessionToken?: string;
          sessionToken?: string;
          isAdmin?: boolean;
        }>(res);
        if (parsed.ok && parsed.isJson && parsed.data) {
          const data = parsed.data;
          if (data.authenticated && data.user) {
            setCurrentUser(data.user);
            setStoredCachedUser(data.user);
            if (data.user.timezone) {
              setSavedTimezonePreference(data.user.timezone);
            }
            if (
              !isTesterModeRef.current &&
              (data.user.preferredTheme === 'dark' || data.user.preferredTheme === 'light')
            ) {
              setTheme(data.user.preferredTheme);
            }
            const activeToken = data.adminSessionToken || data.sessionToken || token;
            if (activeToken) {
              setStoredSessionToken(activeToken);
            }
            if (data.isAdmin || data.user.role === 'admin') {
              setSavedAdminUser(data.user);
              setAdminSessionToken(activeToken || null);
            }
            void fetchData(data.user);
          } else if (!isTesterModeRef.current && !auth.currentUser && (token || getStoredCachedUser())) {
            setStoredSessionToken(null);
            setStoredCachedUser(null);
            setAdminSessionToken(null);
            setCurrentUser(null);
          }
        }
      } catch (err) {
        console.error('Session restore warning:', err);
      }
    };
    void restoreSession();

    const handleStorageSync = (e: StorageEvent) => {
      if (e.key === 'dha_theme' && (e.newValue === 'light' || e.newValue === 'dark')) {
        setTheme(e.newValue);
      }
      if (e.key === SESSION_STORAGE_KEY || e.key === CACHED_USER_KEY) {
        const tok = getStoredSessionToken();
        const cached = getStoredCachedUser();
        if (!tok && !cached) {
          setCurrentUser(null);
          setSavedAdminUser(null);
          setAdminSessionToken(null);
        } else if (cached) {
          setCurrentUser(cached);
          if (tok) setAdminSessionToken(tok);
        } else if (tok) {
          void restoreSession();
        }
      }
    };
    window.addEventListener('storage', handleStorageSync);

    const handlePopState = () => {
      const next = getInitialRouteFromUrl();
      setActiveTab(next.tab);
      setSelectedBlogId(next.blogId);
      setSelectedCourseId(next.courseId);
      setPendingCourseSlug(next.courseSlug);
      setSignupType(next.signupType);
    };
    window.addEventListener('popstate', handlePopState);

    return () => {
      window.removeEventListener('storage', handleStorageSync);
      window.removeEventListener('popstate', handlePopState);
      if (navTimeoutRef.current) clearTimeout(navTimeoutRef.current);
    };
  }, []);

  // Resolve course slug routes (/course/<slug>) once courses load
  useEffect(() => {
    if (!selectedCourseId && pendingCourseSlug && courses.length > 0) {
      const matched = findCourseBySlugOrId(courses, pendingCourseSlug);
      if (matched) {
        setSelectedCourseId(matched.id);
      }
    }
  }, [courses, pendingCourseSlug, selectedCourseId]);

  // Synchronize Firebase authenticated identity cleanly after isAuthReady
  useEffect(() => {
    if (!isAuthReady) return;
    if (!firebaseUser || !firebaseUser.emailVerified) {
      syncedUidRef.current = null;
      return;
    }
    if (isTesterModeRef.current) return;
    if (syncedUidRef.current === firebaseUser.uid) return;

    syncedUidRef.current = firebaseUser.uid;
    let active = true;
    const parts = (firebaseUser.displayName || 'Scholar User').split(' ');
    const isChancellor = firebaseUser.email?.toLowerCase() === CHANCELLOR_EMAIL;

    void syncUserProfileToFirestore({
      id: firebaseUser.uid,
      firstName: parts[0] || 'Scholar',
      lastName: parts.slice(1).join(' ') || 'User',
      email: firebaseUser.email || '',
      role: isChancellor ? 'admin' : 'student',
      gender: 'male',
      avatarUrl: firebaseUser.photoURL || undefined,
      createdAt: new Date().toISOString(),
    }).catch((err) => {
      if (active) reportFirestoreError(err);
    });

    // If interactive AuthView flow already synced this UID, just load admin data without duplicate POST
    if (currentUserRef.current?.id === firebaseUser.uid) {
      void fetchData(currentUserRef.current);
      return () => {
        active = false;
      };
    }

    (async () => {
      let syncedUser: User | null = null;
      let syncedToken = '';
      try {
        const idToken = await firebaseUser.getIdToken();
        const sqlRes = await fetch('/api/auth/google-callback', {
          method: 'POST',
          credentials: 'include',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${idToken}`,
          },
          body: JSON.stringify({
            firstName: parts[0] || 'Scholar',
            lastName: parts.slice(1).join(' ') || 'User',
            avatarUrl: firebaseUser.photoURL || undefined,
          }),
        });
        if (!active) return;
        const parsed = await parseApiJsonResponse<{
          user?: User;
          adminSessionToken?: string;
          sessionToken?: string;
        }>(sqlRes);
        if (parsed.ok && parsed.isJson && parsed.data?.user) {
          syncedUser = parsed.data.user;
          syncedToken = parsed.data.adminSessionToken || parsed.data.sessionToken || '';
        }
      } catch (err) {
        console.warn('Firebase backend sync fallback active:', err);
      }

      if (!active) return;
      const finalUser = syncedUser || buildVerifiedUserFromFirebase(firebaseUser);
      if (syncedToken) {
        setStoredSessionToken(syncedToken);
      }
      setCurrentUser(finalUser);
      setStoredCachedUser(finalUser);
      if (finalUser.timezone) {
        setSavedTimezonePreference(finalUser.timezone);
      }
      if (
        finalUser.preferredTheme === 'dark' ||
        finalUser.preferredTheme === 'light'
      ) {
        setTheme(finalUser.preferredTheme);
      }
      if (finalUser.role === 'admin') {
        setSavedAdminUser(finalUser);
        setAdminSessionToken(syncedToken || null);
      } else {
        setSavedAdminUser(null);
        setAdminSessionToken(null);
      }
      void fetchData(finalUser);
    })();

    return () => {
      active = false;
    };
  }, [isAuthReady, firebaseUser?.uid, reportFirestoreError]);

  // Real-time Firestore onSnapshot listeners (Strictly gated on isAuthReady && isVerifiedUser)
  useEffect(() => {
    if (!isAuthReady || !isVerifiedUser || !firebaseUser) return;

    const unsubs = [
      subscribeToPlatformSettings(
        (fbSettings) => {
          setSettings((prev) => ({
            ...prev,
            ...fbSettings,
            customNavItems:
              fbSettings.customNavItems && fbSettings.customNavItems.length > 0
                ? fbSettings.customNavItems
                : prev.customNavItems,
          }));
        },
        reportFirestoreError
      ),
      subscribeToCourses(
        (fbCourses) => {
          if (hasBackendCoursesRef.current) {
            reconcileFirestoreCourses(Array.from(backendCourseIdsRef.current)).catch(
              reportFirestoreError
            );
          }
          setCourses((prev) => {
            const byId = new Map(prev.map((c) => [c.id, c]));
            fbCourses.forEach((fc) => {
              if (!fc.id) return;
              const existing = byId.get(fc.id);
              if (existing) {
                byId.set(fc.id, { ...existing, ...fc });
              } else if (!hasBackendCoursesRef.current || backendCourseIdsRef.current.has(fc.id)) {
                byId.set(fc.id, {
                  id: fc.id,
                  code: fc.code || 'DHA-101',
                  title: fc.title || 'Course',
                  description: fc.description || '',
                  instructorId: fc.instructorId || 'admin-mustaqeem',
                  instructorName: fc.instructorName || 'Mustaqeem Shaikh',
                  status: fc.status || 'Open for Enrollment',
                  level: fc.level || 'Beginner',
                  thumbnail: fc.thumbnail || 'fallback://course',
                  modules: [],
                  schedules: [],
                  videoArchives: [],
                  materials: [],
                  assignments: [],
                  enrolledStudentIds: [],
                  totalLectures: fc.totalLectures || 12,
                });
              }
            });
            return Array.from(byId.values());
          });
        },
        reportFirestoreError
      ),
      subscribeToEvents(
        (fbEvents) => {
          setCalendarEvents((prev) => {
            const derivedOnly = prev.filter((ev) => ev.isDerived);
            const byId = new Map(
              prev.filter((ev) => !ev.isDerived).map((ev) => [ev.id, ev])
            );
            fbEvents.forEach((ev) => byId.set(ev.id, ev));
            return [...Array.from(byId.values()), ...derivedOnly];
          });
        },
        reportFirestoreError
      ),
      subscribeToBlogPosts(
        (fbPosts) => {
          setArticles((prev) => {
            const byId = new Map(prev.map((a) => [a.id, a]));
            fbPosts.forEach((p) => byId.set(p.id, p));
            const merged = Array.from(byId.values());
            merged.sort(
              (a, b) => new Date(b.publishedAt).getTime() - new Date(a.publishedAt).getTime()
            );
            return merged;
          });
          setArticlesLoaded(true);
        },
        reportFirestoreError
      ),
      subscribeToLibraryResources(
        (fbItems) => {
          setLibraryResources((prev) => {
            const byId = new Map(prev.map((item) => [item.id, item]));
            fbItems.forEach((item) => byId.set(item.id, item));
            return Array.from(byId.values()).sort(
              (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
            );
          });
        },
        reportFirestoreError
      ),
      subscribeToCommunityPosts(
        (fbPosts) => {
          firestorePostIdsRef.current = new Set(fbPosts.map((p) => p.id));
          setCommunityPosts((prev) => {
            const byId = new Map(prev.map((p) => [p.id, p]));
            fbPosts.forEach((fp) => {
              const existing = byId.get(fp.id);
              byId.set(
                fp.id,
                existing
                  ? {
                      ...existing,
                      ...fp,
                      likes: Math.max(fp.likes, existing.likes),
                      likedByUserIds: existing.likedByUserIds,
                      comments: existing.comments,
                    }
                  : fp
              );
            });
            const merged = Array.from(byId.values());
            merged.sort(
              (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
            );
            return merged;
          });
        },
        reportFirestoreError
      ),
      subscribeToChatMessages(
        (fbMsgs) => {
          setChatMessages((prev) => {
            const byId = new Map(prev.map((m) => [m.id, m]));
            fbMsgs.forEach((m) => byId.set(m.id, m));
            const merged = Array.from(byId.values());
            merged.sort(
              (a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime()
            );
            return merged;
          });
        },
        reportFirestoreError
      ),
      subscribeToCourseReviews(
        (fbReviews) => {
          setCourseReviews((prev) => {
            const byId = new Map(prev.map((r) => [r.id, r]));
            fbReviews.forEach((r) => byId.set(r.id, r));
            return Array.from(byId.values()).sort(
              (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
            );
          });
        },
        reportFirestoreError
      ),
      subscribeToInstructorReviews(
        (fbReviews) => {
          setInstructorReviews((prev) => {
            const byId = new Map(prev.map((r) => [r.id, r]));
            fbReviews.forEach((r) => byId.set(r.id, r));
            return Array.from(byId.values()).sort(
              (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
            );
          });
        },
        reportFirestoreError
      ),
      subscribeToUserAccount(
        firebaseUser.uid,
        (patch) => {
          if (isTesterModeRef.current) return;
          setCurrentUser((prev) => {
            if (!prev || prev.id !== firebaseUser.uid) return prev;
            const next = { ...prev, ...patch };
            setStoredCachedUser(next);
            return next;
          });
        },
        reportFirestoreError
      ),
      subscribeToUserPreferences(
        firebaseUser.uid,
        (fbTheme) => {
          if (isTesterModeRef.current) return;
          applySyncedTheme(fbTheme);
        },
        reportFirestoreError,
        (fbReadIds) => {
          if (isTesterModeRef.current) return;
          applySyncedReadNotifications(fbReadIds);
        }
      ),
    ];

    return () => {
      unsubs.forEach((u) => u());
    };
  }, [
    isAuthReady,
    isVerifiedUser,
    firebaseUser?.uid,
    reportFirestoreError,
    applySyncedTheme,
    applySyncedReadNotifications,
  ]);

  // Real-time Firestore listener for recordings added to enrolled courses
  const enrolledCourseIdsKey = useMemo(() => {
    if (!currentUser?.id) return '';
    return courses
      .filter((c) => Array.isArray(c.enrolledStudentIds) && c.enrolledStudentIds.includes(currentUser.id))
      .map((c) => c.id)
      .sort()
      .join(',');
  }, [courses, currentUser?.id]);

  useEffect(() => {
    if (!isAuthReady || !isVerifiedUser || !firebaseUser || !enrolledCourseIdsKey) return;
    const ids = enrolledCourseIdsKey.split(',').filter(Boolean);
    if (ids.length === 0) return;

    return subscribeToEnrolledCourseRecordings(
      ids,
      (courseId, fbRecordings) => {
        setCourses((prev) =>
          prev.map((course) => {
            if (course.id !== courseId) return course;
            const existingById = new Map((course.videoArchives || []).map((r) => [r.id, r]));
            let changed = false;
            for (const fbRec of fbRecordings) {
              const existing = existingById.get(fbRec.id);
              if (!existing) {
                existingById.set(fbRec.id, fbRec);
                changed = true;
              } else if (
                existing.title !== fbRec.title ||
                existing.recordedAt !== fbRec.recordedAt ||
                existing.thumbnailUrl !== fbRec.thumbnailUrl ||
                existing.supplementaryPdfName !== fbRec.supplementaryPdfName ||
                existing.isOrientation !== fbRec.isOrientation
              ) {
                existingById.set(fbRec.id, {
                  ...existing,
                  title: fbRec.title,
                  duration: fbRec.duration,
                  recordedAt: fbRec.recordedAt,
                  thumbnailUrl: fbRec.thumbnailUrl || existing.thumbnailUrl,
                  teaserUrl: fbRec.teaserUrl ?? existing.teaserUrl,
                  teaserStoragePath: fbRec.teaserStoragePath ?? existing.teaserStoragePath,
                  supplementaryPdfUrl: fbRec.supplementaryPdfUrl ?? existing.supplementaryPdfUrl,
                  supplementaryPdfName: fbRec.supplementaryPdfName ?? existing.supplementaryPdfName,
                  supplementaryPdfStoragePath:
                    fbRec.supplementaryPdfStoragePath ?? existing.supplementaryPdfStoragePath,
                  isOrientation: fbRec.isOrientation,
                  fileSize: fbRec.fileSize || existing.fileSize,
                });
                changed = true;
              }
            }
            if (!changed) return course;
            return {
              ...course,
              videoArchives: Array.from(existingById.values()),
            };
          })
        );
      },
      reportFirestoreError
    );
  }, [isAuthReady, isVerifiedUser, firebaseUser?.uid, enrolledCourseIdsKey, reportFirestoreError]);

  // Lightweight background refresh when signed in so email/password students receive new recording & pinned event alerts
  useEffect(() => {
    if (!currentUser?.id) return;
    const refreshFeeds = async () => {
      if (document.visibilityState !== 'visible') return;
      try {
        const headers = await getAuthHeaders();
        const [coursesRes, calRes] = await Promise.all([
          fetch('/api/courses', { headers, credentials: 'include' }),
          fetch('/api/calendar/events'),
        ]);
        const parsedCourses = await parseJsonIfOk<Course[]>(coursesRes);
        if (parsedCourses) {
          backendCourseIdsRef.current = new Set(parsedCourses.map((c) => c.id));
          hasBackendCoursesRef.current = true;
          setCourses(parsedCourses);
        }
        const parsedCal = await parseJsonIfOk<CalendarEvent[]>(calRes);
        if (parsedCal) {
          setCalendarEvents(parsedCal);
        }
      } catch {
        // Non-fatal background sync
      }
    };
    const interval = setInterval(() => {
      void refreshFeeds();
    }, 20000);
    const onFocus = () => {
      void refreshFeeds();
    };
    window.addEventListener('focus', onFocus);
    return () => {
      clearInterval(interval);
      window.removeEventListener('focus', onFocus);
    };
  }, [currentUser?.id]);

  // Synchronize dynamic browser tab favicon with Academy Custom Logo
  useEffect(() => {
    const iconHref = settings.customLogoUrl?.trim() ? settings.customLogoUrl.trim() : '/favicon.svg';
    const rels = ['icon', 'shortcut icon', 'apple-touch-icon'];
    rels.forEach((rel) => {
      let link = document.querySelector<HTMLLinkElement>(`link[rel="${rel}"]`);
      if (!link) {
        link = document.createElement('link');
        link.rel = rel;
        document.head.appendChild(link);
      }
      link.href = iconHref;
    });
  }, [settings.customLogoUrl]);

  // Resolve classroom deep links (?tab=classroom&room=...) once data & user are ready
  useEffect(() => {
    const roomCode = pendingRoomCodeRef.current;
    if (!roomCode || !preloaderFinished) return;
    if (!currentUser) return;

    const cleanRoom = roomCode.replace(/\s+/g, '').toLowerCase();
    const matchedEvent = calendarEvents.find(
      (ev) =>
        ev.id.toLowerCase() === cleanRoom ||
        (ev.meetingId || '').replace(/\s+/g, '').toLowerCase() === cleanRoom
    );
    if (matchedEvent) {
      pendingRoomCodeRef.current = null;
      const isStaffUser = currentUser.role === 'admin' || currentUser.role === 'teacher';
      setActiveLiveSession({
        mode: isStaffUser ? 'host' : 'student',
        title: matchedEvent.title,
        courseId: matchedEvent.courseId,
        courseTitle: matchedEvent.courseTitle,
        eventId: matchedEvent.id,
        instructorName: matchedEvent.instructorName || 'Mustaqeem Shaikh',
        meetingId: matchedEvent.meetingId || matchedEvent.id,
        meetingPasscode: matchedEvent.meetingPasscode,
        joinUrl: matchedEvent.joinUrl,
      });
      setActiveTab('classroom');
      return;
    }

    for (const c of courses) {
      const sch = c.schedules.find(
        (s) =>
          s.id.toLowerCase() === cleanRoom ||
          (s.zoomMeetingId || '').replace(/\s+/g, '').toLowerCase() === cleanRoom
      );
      if (sch) {
        pendingRoomCodeRef.current = null;
        const isStaffUser = currentUser.role === 'admin' || currentUser.role === 'teacher';
        setActiveLiveSession({
          mode: isStaffUser ? 'host' : 'student',
          title: sch.title,
          courseId: c.id,
          courseTitle: c.title,
          scheduleId: sch.id,
          instructorName: c.instructorName || 'Mustaqeem Shaikh',
          meetingId: sch.zoomMeetingId,
          meetingPasscode: sch.zoomPasscode,
          joinUrl: sch.zoomJoinUrl,
        });
        setActiveTab('classroom');
        return;
      }
    }
  }, [preloaderFinished, currentUser, calendarEvents, courses]);

  // Fast Themed Navigation Loader Trigger (650ms)
  const handleNavigateWithLoader = (
    targetTab: string,
    nextSignupType?: 'student' | 'instructor'
  ) => {
    const resolvedSignupType =
      targetTab === 'signup' ? nextSignupType || signupType || 'student' : 'student';
    if (
      targetTab === activeTab &&
      targetTab !== 'blog-detail' &&
      targetTab !== 'course-detail' &&
      targetTab !== 'course-registration' &&
      targetTab !== 'faculty-profile' &&
      targetTab !== 'classroom' &&
      !(targetTab === 'signup' && nextSignupType && nextSignupType !== signupType)
    ) {
      return;
    }
    if (viewerStudentId) {
      handleExitViewerMode();
    }
    if (navTimeoutRef.current) {
      clearTimeout(navTimeoutRef.current);
    }
    const isProfilePortal =
      targetTab === 'student-portal' ||
      targetTab === 'teacher-portal' ||
      targetTab === 'admin-portal';
    const match = settings.customNavItems?.find((n) => n.key === targetTab);
    const readableName =
      targetTab === 'student-portal'
        ? 'Student Profile & Dashboard'
        : targetTab === 'teacher-portal'
        ? 'Faculty Teacher Profile'
        : targetTab === 'admin-portal'
        ? 'Chancellor Profile'
        : targetTab === 'blogs'
        ? 'Scholastic Articles'
        : targetTab === 'library'
        ? 'Academic Library & Resources'
        : targetTab === 'blog-detail'
        ? 'Scholastic Article'
        : targetTab === 'course-detail'
        ? 'Course Overview'
        : targetTab === 'course-registration'
        ? 'Free Cohort Registration'
        : targetTab === 'events-board'
        ? 'Academy Notice Board'
        : targetTab === 'faculty-profile'
        ? 'Faculty Scholar Profile'
        : targetTab === 'account-settings'
        ? 'Account & Timezone Preferences'
        : targetTab === 'classroom'
        ? 'Live Sanctuary Classroom'
        : targetTab === 'signup'
        ? resolvedSignupType === 'instructor'
          ? 'Instructor Sign Up'
          : 'Student Sign Up'
        : targetTab === 'signin'
        ? 'Academy Sign In'
        : targetTab === 'pre-register'
        ? 'Cohort Pre-Registration'
        : targetTab === 'counseling'
        ? 'Academic Counseling'
        : match?.label || targetTab;
    setNavigatingProfile(
      isProfilePortal ? buildProfilePreview(currentUserRef.current || currentUser) : null
    );
    setNavigatingSubtitle(
      isProfilePortal
        ? 'Loading profile...'
        : 'Preparing your academy view...'
    );
    setNavigatingTarget(readableName);
    setIsNavigating(true);

    navTimeoutRef.current = setTimeout(() => {
      if (targetTab === 'signup') {
        setSignupType(resolvedSignupType);
      }
      setActiveTab(targetTab);
      if (targetTab !== 'blog-detail') {
        setSelectedBlogId(null);
      }
      if (targetTab !== 'course-detail' && targetTab !== 'course-registration') {
        setSelectedCourseId(null);
        setPendingCourseSlug(null);
      }
      updateBrowserUrl(targetTab, null, null, {
        signupType: resolvedSignupType,
      });
      setIsNavigating(false);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }, isProfilePortal ? 900 : 820);
  };

  // Course Click -> Fast Loading Sign -> Open Dedicated SeerahVerse Course Detail Page
  const handleOpenCoursePage = (course: Course) => {
    if (activeTab === 'course-detail' && selectedCourseId === course.id) return;
    if (navTimeoutRef.current) {
      clearTimeout(navTimeoutRef.current);
    }
    setNavigatingProfile(null);
    setNavigatingTarget(course.title);
    setNavigatingSubtitle('Loading curriculum, orientation & cohort explanation...');
    setIsNavigating(true);

    navTimeoutRef.current = setTimeout(() => {
      setSelectedCourseId(course.id);
      setPendingCourseSlug(toCourseSlug(course.title));
      setActiveTab('course-detail');
      updateBrowserUrl('course-detail', null, course.id, {
        courseTitle: course.title,
      });
      setIsNavigating(false);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }, 800);
  };

  // Register CTA -> Dedicated Free ($0) Course Registration Route (/course-registration?course=<id>)
  const handleOpenCourseRegistration = (course: Course) => {
    if (activeTab === 'course-registration' && selectedCourseId === course.id) return;
    if (navTimeoutRef.current) {
      clearTimeout(navTimeoutRef.current);
    }
    setNavigatingProfile(null);
    setNavigatingTarget(`Register: ${course.title}`);
    setNavigatingSubtitle('Preparing free $0 cohort admission sheet...');
    setIsNavigating(true);

    navTimeoutRef.current = setTimeout(() => {
      setSelectedCourseId(course.id);
      setPendingCourseSlug(toCourseSlug(course.title));
      setActiveTab('course-registration');
      updateBrowserUrl('course-registration', null, course.id, {
        courseTitle: course.title,
      });
      setIsNavigating(false);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }, 760);
  };

  // Blog Click -> Fast Loading Sign -> Open Dedicated Full-Page Blog Reader
  const handleOpenBlogWithLoader = (article: BlogPost) => {
    if (activeTab === 'blog-detail' && selectedBlogId === article.id) return;
    if (navTimeoutRef.current) {
      clearTimeout(navTimeoutRef.current);
    }
    setNavigatingProfile(null);
    setNavigatingTarget(article.title);
    setNavigatingSubtitle('Opening full scholastic article...');
    setIsNavigating(true);

    navTimeoutRef.current = setTimeout(() => {
      setSelectedBlogId(article.id);
      setActiveTab('blog-detail');
      updateBrowserUrl('blog-detail', article.id, null);
      setIsNavigating(false);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }, 800);
  };

  // Handlers
  const handleToggleStudentTester = () => {
    if (!isTesterMode) {
      const studentTester = users.find((u) => u.role === 'student') || {
        id: 'student-tester',
        firstName: 'Zayd',
        lastName: 'Farooq',
        email: 'zayd.farooq@deenhijrahacademia.edu',
        role: 'student' as const,
        gender: 'male' as const,
        createdAt: new Date().toISOString(),
      };
      if (currentUser?.role === 'admin') {
        setSavedAdminUser(currentUser);
      }
      if (navTimeoutRef.current) {
        clearTimeout(navTimeoutRef.current);
      }
      setNavigatingProfile(buildProfilePreview(studentTester));
      setNavigatingTarget('Student Profile');
      setNavigatingSubtitle('Loading profile...');
      setIsNavigating(true);

      navTimeoutRef.current = setTimeout(() => {
        setCurrentUser(studentTester);
        currentUserRef.current = studentTester;
        setIsTesterMode(true);
        setActiveTab('student-portal');
        setIsNavigating(false);
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }, 740);
    } else {
      if (savedAdminUser) {
        setCurrentUser(savedAdminUser);
        currentUserRef.current = savedAdminUser;
      } else {
        const admin = users.find((u) => u.role === 'admin');
        if (admin) {
          setCurrentUser(admin);
          currentUserRef.current = admin;
        }
      }
      setIsTesterMode(false);
      setActiveTab('home');
    }
  };

  const handleEnrollCourseWithIntake = async (
    courseId: string,
    intake: EnrollmentIntakePayload
  ) => {
    const headers = await getAuthHeaders({ 'Content-Type': 'application/json' });
    const res = await fetch(`/api/courses/${courseId}/enroll`, {
      method: 'POST',
      headers,
      credentials: 'include',
      body: JSON.stringify({
        ...intake,
        studentId: currentUserRef.current?.id,
      }),
    });
    if (!res.ok) {
      const msg = await readApiError(res, 'Failed to enroll in course');
      showToast('error', msg);
      throw new Error(msg);
    }
    const data = await readApiResponseJson<{
      user?: User;
      course?: Course;
      sessionToken?: string;
    }>(res, 'Failed to enroll in course');
    let effectiveUser = currentUserRef.current;

    if (data?.sessionToken) {
      setStoredSessionToken(data.sessionToken);
    }
    if (data?.user) {
      setStoredCachedUser(data.user);
      setCurrentUser(data.user);
      currentUserRef.current = data.user;
      effectiveUser = data.user;
    }
    const enrolledTz = data?.user?.timezone || intake.timezone;
    if (enrolledTz) {
      setSavedTimezonePreference(enrolledTz);
    }

    if (data?.course) {
      setCourses((prev) =>
        prev.map((c) => (c.id === courseId ? { ...c, ...data.course } : c))
      );
    } else if (effectiveUser) {
      setCourses((prev) =>
        prev.map((c) =>
          c.id === courseId && !c.enrolledStudentIds.includes(effectiveUser!.id)
            ? { ...c, enrolledStudentIds: [...c.enrolledStudentIds, effectiveUser!.id] }
            : c
        )
      );
    }

    const idToken = await getFirebaseIdToken();
    if (idToken) {
      fetch(`/api/sql/courses/${courseId}/enroll`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
      }).catch(console.error);
    }
    const targetCourse = courses.find((c) => c.id === courseId);
    if (targetCourse && firebaseUser?.emailVerified) {
      enrollStudentInFirestore(targetCourse).catch(reportFirestoreError);
    }
    await fetchData(effectiveUser);
    showToast(
      'success',
      `Enrollment confirmed for ${targetCourse?.title || 'your course'}! Schedule synced to ${enrolledTz || getUserTimezone()}.`
    );
  };

  const handleEnrollCourse = async (courseId: string) => {
    const targetCourse = courses.find((c) => c.id === courseId);
    if (!currentUser) {
      if (targetCourse) {
        handleOpenCoursePage(targetCourse);
      } else {
        handleNavigateWithLoader('signup');
      }
      return;
    }
    await handleEnrollCourseWithIntake(courseId, {
      courseId,
      studentId: currentUser.id,
      fullName: `${currentUser.firstName} ${currentUser.lastName}`.trim(),
      email: currentUser.email,
      gender: currentUser.gender,
      timezone: currentUser.timezone || getUserTimezone(),
    });
  };

  const handleStartMeeting = async (session: LiveSessionContext) => {
    setActiveLiveSession({ ...session, mode: 'host' });
    handleNavigateWithLoader('classroom');
    try {
      const headers = await getAuthHeaders({ 'Content-Type': 'application/json' });
      await fetch('/api/meetings/start', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          courseId: session.courseId,
          scheduleId: session.scheduleId,
          eventId: session.eventId,
          meetingId: session.meetingId,
        }),
      });
      await fetchData();
    } catch (e) {
      console.error('Start meeting telemetry warning:', e);
    }
  };

  const handleJoinClassWithAttendance = async (courseId: string, scheduleId: string) => {
    if (!currentUser) {
      handleNavigateWithLoader('signin');
      return;
    }
    const targetCourse = courses.find((c) => c.id === courseId);
    const targetSch = targetCourse?.schedules.find((s) => s.id === scheduleId);

    setActiveLiveSession({
      mode: currentUser.role === 'admin' || currentUser.role === 'teacher' ? 'host' : 'student',
      title: targetSch?.title || targetCourse?.title || 'Live Cohort Class',
      courseId,
      courseTitle: targetCourse?.title,
      scheduleId,
      instructorName: targetSch?.instructorName || targetCourse?.instructorName || 'Mustaqeem Shaikh',
      meetingId: targetSch?.zoomMeetingId || `DHA-${scheduleId.slice(-6)}`,
      meetingPasscode: targetSch?.zoomPasscode || '78699',
      joinUrl: targetCourse?.zoomLink || targetSch?.zoomJoinUrl,
      timeUtcOrIso: targetSch?.timeUtc,
      dayOfWeek: targetSch?.dayOfWeek,
      sourceTimezone: targetSch?.sourceTimezone,
      sourceTime: targetSch?.sourceTime,
    });
    handleNavigateWithLoader('classroom');

    try {
      const headers = await getAuthHeaders({ 'Content-Type': 'application/json' });
      const res = await fetch('/api/attendance/join', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          courseId,
          scheduleId,
          studentId: currentUser.id,
          studentName: `${currentUser.firstName} ${currentUser.lastName}`,
          timezoneDetected: currentUser.timezone || getUserTimezone(),
        }),
      });
      if (res.ok) {
        await fetchData();
        showToast('success', 'Attendance recorded in your local timezone. Welcome to the live class.');
      }
    } catch (e) {
      console.error(e);
    }
  };

  const handleJoinEventMeeting = async (ev: CalendarEvent) => {
    if (!currentUser) {
      handleNavigateWithLoader('signin');
      return;
    }
    setActiveLiveSession({
      mode: currentUser.role === 'admin' || currentUser.role === 'teacher' ? 'host' : 'student',
      title: ev.title,
      courseId: ev.courseId,
      courseTitle: ev.courseTitle,
      eventId: ev.id,
      instructorName: ev.instructorName || 'Mustaqeem Shaikh',
      meetingId: ev.meetingId || ev.id,
      meetingPasscode: ev.meetingPasscode || '78699',
      joinUrl: ev.joinUrl,
      timeUtcOrIso: ev.startUtc || ev.timeUtc,
      dayOfWeek: ev.dayOfWeek,
      sourceTimezone: ev.sourceTimezone,
      sourceTime: ev.sourceTime,
    });
    handleNavigateWithLoader('classroom');

    if (ev.courseId) {
      try {
        const headers = await getAuthHeaders({ 'Content-Type': 'application/json' });
        await fetch('/api/attendance/join', {
          method: 'POST',
          headers,
          body: JSON.stringify({
            courseId: ev.courseId,
            scheduleId: ev.id,
            studentId: currentUser.id,
            studentName: `${currentUser.firstName} ${currentUser.lastName}`,
            timezoneDetected: currentUser.timezone || getUserTimezone(),
          }),
        });
      } catch {
        // Non-fatal
      }
    }
    showToast('success', `Joined "${ev.title}" with ${ev.instructorName || 'Mustaqeem Shaikh'}.`);
  };

  const handleStartEventMeeting = async (ev: CalendarEvent) => {
    await handleStartMeeting({
      mode: 'host',
      title: ev.title,
      courseId: ev.courseId,
      courseTitle: ev.courseTitle,
      eventId: ev.id,
      instructorName: ev.instructorName || 'Mustaqeem Shaikh',
      meetingId: ev.meetingId || ev.id,
      meetingPasscode: ev.meetingPasscode,
      joinUrl: ev.joinUrl,
      timeUtcOrIso: ev.startUtc || ev.timeUtc,
      dayOfWeek: ev.dayOfWeek,
      sourceTimezone: ev.sourceTimezone,
      sourceTime: ev.sourceTime,
    });
  };

  const handleOpenStudentViewer = async (courseId: string, studentId: string) => {
    try {
      const headers = await getAuthHeaders();
      const res = await fetch(`/api/student-viewer/${courseId}/${studentId}`, { headers });
      if (res.ok) {
        const data = await readApiResponseJson<{
          student: User;
          progress: StudentSubjectProgress;
        }>(res, 'Unable to open student portal view');
        if (navTimeoutRef.current) {
          clearTimeout(navTimeoutRef.current);
        }
        setNavigatingProfile(buildProfilePreview(data.student));
        setNavigatingTarget('Student Profile');
        setNavigatingSubtitle('Loading profile...');
        setIsNavigating(true);

        navTimeoutRef.current = setTimeout(() => {
          setViewerStudentId(studentId);
          setViewerStudent(data.student);
          setViewerProgress(data.progress);
          setActiveTab('student-portal');
          setIsNavigating(false);
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }, 740);
      } else {
        const msg = await readApiError(res, 'Unable to open student portal view');
        showToast('error', msg);
      }
    } catch (e) {
      console.error(e);
    }
  };

  const handleExitViewerMode = () => {
    setViewerStudentId(null);
    setViewerStudent(undefined);
    setViewerProgress(undefined);
    setActiveTab('admin-portal');
  };

  const handleSeedSampleCourse = async () => {
    const headers = await getAuthHeaders();
    const res = await fetch('/api/courses/seed-sample', { method: 'POST', headers });
    if (!res.ok) {
      const msg = await readApiError(res, 'Failed to seed sample course');
      showToast('error', msg);
      throw new Error(msg);
    }
    const data = await readApiResponseJson<{ course?: Course }>(res, 'Failed to seed sample course');
    if (data.course) {
      syncCourseToFirestore(data.course).catch(reportFirestoreError);
    }
    await fetchData();
    showToast('success', 'Sample course added and persisted.');
    setActiveTab('courses');
  };

  const handleCreateCourse = async (courseData: Partial<Course>) => {
    const headers = await getAuthHeaders({ 'Content-Type': 'application/json' });
    const res = await fetch('/api/courses', {
      method: 'POST',
      headers,
      body: JSON.stringify(courseData),
    });
    if (!res.ok) {
      const msg = await readApiError(res, 'Failed to publish course');
      showToast('error', msg);
      throw new Error(msg);
    }
    const created = await readApiResponseJson<Course>(res, 'Failed to publish course');
    backendCourseIdsRef.current.add(created.id);
    hasBackendCoursesRef.current = true;
    syncCourseToFirestore(created).catch(reportFirestoreError);
    await fetchData();
    showToast('success', `Course "${created.title}" published and saved.`);
  };

  const handleUpdateCourse = async (courseId: string, patch: Partial<Course>) => {
    const headers = await getAuthHeaders({ 'Content-Type': 'application/json' });
    const res = await fetch(`/api/courses/${courseId}`, {
      method: 'PUT',
      headers,
      body: JSON.stringify(patch),
    });
    if (!res.ok) {
      const msg = await readApiError(res, 'Failed to update course details');
      showToast('error', msg);
      throw new Error(msg);
    }
    const updated = await readApiResponseJson<Course>(res, 'Failed to update course details');
    syncCourseToFirestore(updated).catch(reportFirestoreError);
    await fetchData();
    showToast('success', `Course "${updated.title}" updated and saved.`);
  };

  const handleDeleteCourse = async (courseId: string) => {
    const headers = await getAuthHeaders();
    const res = await fetch(`/api/courses/${courseId}`, {
      method: 'DELETE',
      headers,
    });
    if (!res.ok) {
      const msg = await readApiError(res, 'Failed to delete course');
      showToast('error', msg);
      throw new Error(msg);
    }
    backendCourseIdsRef.current.delete(courseId);
    deleteCourseFromFirestore(courseId).catch(reportFirestoreError);
    await fetchData();
    showToast('success', 'Course permanently deleted.');
  };

  const handleDeleteUser = async (userId: string) => {
    const headers = await getAuthHeaders();
    const res = await fetch(`/api/users/${userId}`, {
      method: 'DELETE',
      headers,
    });
    if (!res.ok) {
      const msg = await readApiError(res, 'Failed to delete user');
      showToast('error', msg);
      throw new Error(msg);
    }
    await fetchData();
    showToast('success', 'Member account removed.');
  };

  const handleAddRecording = async (
    courseId: string,
    recData: {
      id?: string;
      title: string;
      videoUrl: string;
      storagePath?: string;
      teaserUrl?: string;
      teaserStoragePath?: string;
      thumbnailUrl: string;
      thumbnailStoragePath?: string;
      supplementaryPdfUrl?: string;
      supplementaryPdfName?: string;
      supplementaryPdfStoragePath?: string;
      duration: string;
      isOrientation: boolean;
      fileSize?: string;
    }
  ) => {
    const headers = await getAuthHeaders({ 'Content-Type': 'application/json' });
    const res = await fetch(`/api/courses/${courseId}/recordings`, {
      method: 'POST',
      headers,
      body: JSON.stringify(recData),
    });
    if (!res.ok) {
      const msg = await readApiError(res, 'Failed to save lecture recording');
      showToast('error', msg);
      throw new Error(msg);
    }
    const savedRec = await readApiResponseJson<CompletedVideoArchive>(
      res,
      'Failed to save lecture recording'
    );
    setCourses((prev) =>
      prev.map((c) =>
        c.id === courseId
          ? {
              ...c,
              videoArchives: [
                ...(c.videoArchives || []).filter((r) => r.id !== savedRec.id),
                savedRec,
              ],
            }
          : c
      )
    );
    const targetCourse = courses.find((c) => c.id === courseId);
    if (targetCourse) {
      syncCourseToFirestore({
        ...targetCourse,
        videoArchives: [
          ...(targetCourse.videoArchives || []).filter((r) => r.id !== savedRec.id),
          savedRec,
        ],
      }).catch(reportFirestoreError);
    }
    await fetchData();
    showToast('success', `Recording "${savedRec.title}" published and saved permanently.`);
  };

  const handleUpdateRecording = async (
    courseId: string,
    recId: string,
    patch: Partial<CompletedVideoArchive>
  ) => {
    const headers = await getAuthHeaders({ 'Content-Type': 'application/json' });
    const res = await fetch(`/api/courses/${courseId}/recordings/${recId}`, {
      method: 'PATCH',
      headers,
      body: JSON.stringify(patch),
    });
    if (!res.ok) {
      const msg = await readApiError(res, 'Failed to update recording');
      showToast('error', msg);
      throw new Error(msg);
    }
    const updatedRec = await readApiResponseJson<CompletedVideoArchive>(
      res,
      'Failed to update recording'
    );
    setCourses((prev) =>
      prev.map((c) =>
        c.id === courseId
          ? {
              ...c,
              videoArchives: (c.videoArchives || []).map((r) =>
                r.id === recId ? updatedRec : r
              ),
            }
          : c
      )
    );
    const targetCourse = courses.find((c) => c.id === courseId);
    if (targetCourse) {
      syncCourseToFirestore({
        ...targetCourse,
        videoArchives: (targetCourse.videoArchives || []).map((r) =>
          r.id === recId ? updatedRec : r
        ),
      }).catch(reportFirestoreError);
    }
    await fetchData();
    showToast('success', `Recording "${updatedRec.title}" updated and saved.`);
  };

  const handleDeleteRecording = async (courseId: string, recId: string) => {
    const targetCourse = courses.find((c) => c.id === courseId);
    const targetRec = targetCourse?.videoArchives?.find((r) => r.id === recId);
    const headers = await getAuthHeaders();
    const res = await fetch(`/api/courses/${courseId}/recordings/${recId}`, {
      method: 'DELETE',
      headers,
    });
    if (!res.ok) {
      const msg = await readApiError(res, 'Failed to delete recording');
      showToast('error', msg);
      throw new Error(msg);
    }
    setCourses((prev) =>
      prev.map((c) =>
        c.id === courseId
          ? {
              ...c,
              videoArchives: (c.videoArchives || []).filter((r) => r.id !== recId),
            }
          : c
      )
    );
    deleteRecordingFromFirestore(courseId, recId, targetRec?.storagePath).catch(reportFirestoreError);
    await fetchData();
    showToast('success', 'Recording deleted.');
  };

  const handleUpdateNavItems = async (items: CustomNavItem[]) => {
    const headers = await getAuthHeaders({ 'Content-Type': 'application/json' });
    const res = await fetch('/api/settings/nav-items', {
      method: 'PATCH',
      headers,
      body: JSON.stringify({ navItems: items }),
    });
    if (!res.ok) {
      const msg = await readApiError(res, 'Failed to save navigation bar items');
      showToast('error', msg);
      throw new Error(msg);
    }
    const data = await readApiResponseJson<
      CustomNavItem[] | { customNavItems?: CustomNavItem[] }
    >(res, 'Failed to save navigation bar items');
    const updatedItems = Array.isArray(data) ? data : data.customNavItems || items;
    const nextSettings = { ...settings, customNavItems: updatedItems };
    setSettings(nextSettings);
    syncSettingsToFirestore(nextSettings).catch(reportFirestoreError);
    showToast('success', 'Navigation links updated and saved.');
  };

  const handleUpdateSettings = async (newSettings: Partial<PlatformSettings>) => {
    const headers = await getAuthHeaders({ 'Content-Type': 'application/json' });
    const res = await fetch('/api/settings', {
      method: 'PATCH',
      headers,
      body: JSON.stringify(newSettings),
    });
    if (!res.ok) {
      const msg = await readApiError(res, 'Failed to save platform settings');
      showToast('error', msg);
      throw new Error(msg);
    }
    const updated = await readApiResponseJson<PlatformSettings>(
      res,
      'Failed to save platform settings'
    );
    setSettings(updated);
    syncSettingsToFirestore(updated).catch(reportFirestoreError);
    showToast('success', 'Platform branding & hero settings saved.');
  };

  const handleCreateEvent = async (eventData: Partial<CalendarEvent>): Promise<CalendarEvent> => {
    const headers = await getAuthHeaders({ 'Content-Type': 'application/json' });
    const res = await fetch('/api/calendar/events', {
      method: 'POST',
      headers,
      body: JSON.stringify(eventData),
    });
    if (!res.ok) {
      const msg = await readApiError(res, 'Failed to pin event to poster board');
      showToast('error', msg);
      throw new Error(msg);
    }
    const created = await readApiResponseJson<CalendarEvent>(
      res,
      'Failed to pin event to poster board'
    );
    syncEventToFirestore(created).catch(reportFirestoreError);
    await fetchData();
    showToast('success', `Live class "${created.title}" scheduled with meeting link & pinned.`);
    return created;
  };

  const handleTogglePinEvent = async (id: string, pinned: boolean) => {
    const headers = await getAuthHeaders({ 'Content-Type': 'application/json' });
    const res = await fetch(`/api/calendar/events/${id}`, {
      method: 'PATCH',
      headers,
      body: JSON.stringify({ pinnedToBoard: pinned }),
    });
    if (!res.ok) {
      const msg = await readApiError(res, 'Failed to update event pin state');
      showToast('error', msg);
      throw new Error(msg);
    }
    const updated = await readApiResponseJson<CalendarEvent>(
      res,
      'Failed to update event pin state'
    );
    syncEventToFirestore(updated).catch(reportFirestoreError);
    await fetchData();
    showToast('success', pinned ? 'Event pinned to poster board.' : 'Event unpinned from poster board.');
  };

  const handleDeleteEvent = async (id: string) => {
    const headers = await getAuthHeaders();
    const res = await fetch(`/api/calendar/events/${id}`, {
      method: 'DELETE',
      headers,
    });
    if (!res.ok) {
      const msg = await readApiError(res, 'Failed to delete event');
      showToast('error', msg);
      throw new Error(msg);
    }
    deleteEventFromFirestore(id).catch(reportFirestoreError);
    await fetchData();
    showToast('success', 'Event deleted from poster board and schedule.');
  };

  const handleAddCommunityPost = async (
    content: string,
    category: 'announcement' | 'community',
    mediaUrl?: string
  ) => {
    if (!currentUser) return;
    const headers = await getAuthHeaders({ 'Content-Type': 'application/json' });
    const res = await fetch('/api/community/posts', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        authorId: currentUser.id,
        authorName: `${currentUser.firstName} ${currentUser.lastName}`,
        authorRole: currentUser.role,
        authorGender: currentUser.gender,
        authorAvatar: currentUser.avatarUrl,
        content,
        category,
        mediaUrl,
      }),
    });
    const data = await readApiResponseJson<CommunityPost & { error?: string }>(
      res,
      'Failed to publish post.'
    );
    createCommunityPostInFirestore(data).catch(reportFirestoreError);
    await fetchData();
  };

  const handleLikePost = async (postId: string) => {
    if (!currentUser) return;
    const headers = await getAuthHeaders({ 'Content-Type': 'application/json' });
    const res = await fetch(`/api/community/posts/${postId}/like`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ userId: currentUser.id }),
    });
    if (res.ok) {
      if (firestorePostIdsRef.current.has(postId)) {
        toggleCommunityLikeInFirestore(postId).catch(reportFirestoreError);
      }
      await fetchData();
    }
  };

  const handleAddComment = async (postId: string, content: string) => {
    if (!currentUser) return;
    const headers = await getAuthHeaders({ 'Content-Type': 'application/json' });
    const res = await fetch(`/api/community/posts/${postId}/comments`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        authorId: currentUser.id,
        authorName: `${currentUser.firstName} ${currentUser.lastName}`,
        authorRole: currentUser.role,
        authorGender: currentUser.gender,
        content,
      }),
    });
    const data = await readApiResponseJson<PostComment & { error?: string }>(
      res,
      'Failed to add comment.'
    );
    if (firestorePostIdsRef.current.has(postId)) {
      addCommunityCommentInFirestore(postId, data).catch(reportFirestoreError);
    }
    await fetchData();
  };

  const handleSendMessage = async (content: string, courseId?: string, channelId?: string) => {
    if (!currentUser) return;
    const headers = await getAuthHeaders({ 'Content-Type': 'application/json' });
    const res = await fetch('/api/chat/messages', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        courseId,
        channelId,
        senderId: currentUser.id,
        senderName: `${currentUser.firstName} ${currentUser.lastName}`,
        senderRole: currentUser.role,
        senderGender: currentUser.gender,
        content,
      }),
    });
    const data = await readApiResponseJson<ChatMessage & { error?: string }>(
      res,
      'Failed to send message.'
    );
    createChatMessageInFirestore(data).catch(reportFirestoreError);
    await fetchData();
  };

  const handleAddArticle = async (article: Partial<BlogPost>) => {
    const headers = await getAuthHeaders({ 'Content-Type': 'application/json' });
    const res = await fetch('/api/blogs', {
      method: 'POST',
      headers,
      body: JSON.stringify(article),
    });
    if (!res.ok) {
      const msg = await readApiError(res, 'Failed to publish blog article');
      showToast('error', msg);
      throw new Error(msg);
    }
    const created = await readApiResponseJson<BlogPost>(
      res,
      'Failed to publish blog article'
    );
    syncBlogPostToFirestore(created).catch(reportFirestoreError);
    await fetchData();
    showToast('success', 'Blog post published.');
  };

  const handleCreateLibraryResource = async (
    payload: CreateLibraryResourcePayload
  ): Promise<LibraryResource> => {
    const headers = await getAuthHeaders({ 'Content-Type': 'application/json' });
    const res = await fetch('/api/library', {
      method: 'POST',
      headers,
      credentials: 'include',
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      const msg = await readApiError(res, 'Failed to publish library resource');
      showToast('error', msg);
      throw new Error(msg);
    }
    const created = await readApiResponseJson<LibraryResource>(
      res,
      'Failed to publish library resource'
    );
    setLibraryResources((prev) => [created, ...prev.filter((item) => item.id !== created.id)]);
    syncLibraryResourceToFirestore(created).catch(reportFirestoreError);
    showToast('success', `"${created.title}" published to Academic Library.`);
    return created;
  };

  const handleDeleteLibraryResource = async (id: string, storagePath?: string) => {
    const headers = await getAuthHeaders();
    const res = await fetch(`/api/library/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      headers,
      credentials: 'include',
    });
    if (!res.ok) {
      const msg = await readApiError(res, 'Failed to delete library resource');
      showToast('error', msg);
      throw new Error(msg);
    }
    setLibraryResources((prev) => prev.filter((item) => item.id !== id));
    deleteLibraryResourceFromFirestore(id, storagePath).catch(reportFirestoreError);
    showToast('info', 'Library resource removed.');
  };

  const handleReviewModerationLog = async (logId: string) => {
    const headers = await getAuthHeaders();
    const res = await fetch(`/api/admin/moderation-logs/${logId}/review`, {
      method: 'PATCH',
      headers,
    });
    if (res.ok) {
      await fetchData();
    }
  };

  const handleOpenFacultyByInstructor = (instructorId: string, instructorName: string) => {
    const cleanName = (instructorName || '').trim().toLowerCase();
    const matched =
      facultyProfiles.find(
        (f) =>
          (instructorId && f.id === instructorId) ||
          (cleanName && f.fullName.trim().toLowerCase() === cleanName)
      ) || null;
    if (matched) {
      setSelectedFacultyProfile(matched);
      handleNavigateWithLoader('faculty-profile');
      return;
    }
    const displayName = instructorName?.trim() || 'Mustaqeem Shaikh';
    const nameParts = displayName.split(/\s+/);
    const isDirector = cleanName.includes('mustaqeem') || instructorId === 'admin-mustaqeem';
    setSelectedFacultyProfile({
      id: instructorId || `faculty-${displayName.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
      firstName: nameParts[0] || displayName,
      lastName: nameParts.slice(1).join(' '),
      fullName: displayName,
      title: isDirector ? 'Founding Director' : 'Course Instructor',
      roleLabel: isDirector
        ? 'Founding Director & Lead Academic Steward'
        : 'Academy Cohort Instructor & Mentor',
      specialty: isDirector
        ? 'Institutional Architecture, Seerah & Scholastic Oversight'
        : 'Classical Islamic Sciences & Guided Instruction',
      bio: isDirector
        ? 'Leading curriculum governance, academic admissions, live scholarly instruction, and digital classroom infrastructure for Deen Hijrah Academia.'
        : `Dedicated academy scholar guiding structured cohorts, primary text analysis, and student mastery reviews at Deen Hijrah Academia.`,
      qualifications: isDirector
        ? [
            'Founding Director & Academic Chancellor — Deen Hijrah Academia',
            'Curriculum Architect for Seerah & Classical Studies',
          ]
        : ['Certified Faculty Instructor — Deen Hijrah Academia'],
      email: isDirector ? 'faculty.director@deenhijrahacademia.edu' : undefined,
      gender: 'male',
      isVerifiedDirector: isDirector,
    });
    handleNavigateWithLoader('faculty-profile');
  };

  const handleSaveCourseReview = async (
    courseId: string,
    rating: number,
    comment: string
  ) => {
    const headers = await getAuthHeaders({ 'Content-Type': 'application/json' });
    const res = await fetch(`/api/courses/${courseId}/reviews`, {
      method: 'POST',
      headers,
      credentials: 'include',
      body: JSON.stringify({ rating, comment }),
    });
    if (!res.ok) {
      const msg = await readApiError(res, 'Failed to publish course review.');
      throw new Error(msg);
    }
    const saved = await readApiResponseJson<CourseReview>(
      res,
      'Failed to publish course review.'
    );
    setCourseReviews((prev) => [
      saved,
      ...prev.filter((r) => r.id !== saved.id),
    ]);
    saveCourseReviewToFirestore(saved).catch(reportFirestoreError);
    showToast('success', 'Course review saved!');
  };

  const handleDeleteCourseReview = async (courseId: string, reviewId: string) => {
    const headers = await getAuthHeaders();
    const res = await fetch(`/api/courses/${courseId}/reviews/${reviewId}`, {
      method: 'DELETE',
      headers,
      credentials: 'include',
    });
    if (!res.ok) {
      const msg = await readApiError(res, 'Failed to remove course review.');
      throw new Error(msg);
    }
    setCourseReviews((prev) => prev.filter((r) => r.id !== reviewId));
    deleteCourseReviewFromFirestore(courseId, reviewId).catch(reportFirestoreError);
    showToast('info', 'Course review removed.');
  };

  const handleSaveInstructorReview = async (payload: {
    instructorId: string;
    instructorName: string;
    rating: number;
    comment: string;
    courseId?: string;
    courseTitle?: string;
  }) => {
    const headers = await getAuthHeaders({ 'Content-Type': 'application/json' });
    const res = await fetch(`/api/instructors/${payload.instructorId}/reviews`, {
      method: 'POST',
      headers,
      credentials: 'include',
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      const msg = await readApiError(res, 'Failed to publish instructor review.');
      throw new Error(msg);
    }
    const saved = await readApiResponseJson<InstructorReview>(
      res,
      'Failed to publish instructor review.'
    );
    setInstructorReviews((prev) => [
      saved,
      ...prev.filter((r) => r.id !== saved.id),
    ]);
    saveInstructorReviewToFirestore(saved).catch(reportFirestoreError);
    showToast('success', 'Instructor review saved!');
  };

  const handleDeleteInstructorReview = async (
    instructorId: string,
    reviewId: string
  ) => {
    const headers = await getAuthHeaders();
    const res = await fetch(`/api/instructors/${instructorId}/reviews/${reviewId}`, {
      method: 'DELETE',
      headers,
      credentials: 'include',
    });
    if (!res.ok) {
      const msg = await readApiError(res, 'Failed to remove instructor review.');
      throw new Error(msg);
    }
    setInstructorReviews((prev) => prev.filter((r) => r.id !== reviewId));
    deleteInstructorReviewFromFirestore(instructorId, reviewId).catch(
      reportFirestoreError
    );
    showToast('info', 'Instructor review removed.');
  };

  const readNotificationIdSet = useMemo(() => new Set(readNotificationIds), [readNotificationIds]);

  const notifications = useMemo<InAppNotification[]>(() => {
    if (!currentUser?.id) return [];
    const items: InAppNotification[] = [];

    for (const course of courses) {
      if (!Array.isArray(course.enrolledStudentIds) || !course.enrolledStudentIds.includes(currentUser.id)) {
        continue;
      }
      for (const rec of course.videoArchives || []) {
        if (rec.approvalStatus === 'pending') continue;
        const id = `rec:${course.id}:${rec.id}`;
        items.push({
          id,
          type: 'recording',
          title: rec.title || 'New Lecture Recording',
          subtitle: `${course.code ? `${course.code} · ` : ''}${course.title}${rec.duration ? ` (${rec.duration})` : ''}`,
          timestamp: rec.recordedAt || new Date(0).toISOString(),
          courseId: course.id,
          recordingId: rec.id,
          read: readNotificationIdSet.has(id),
        });
      }
    }

    for (const ev of calendarEvents) {
      if (ev.isDerived || ev.pinnedToBoard === false) continue;
      const id = `evt:${ev.id}`;
      items.push({
        id,
        type: 'pinned_event',
        title: ev.title || 'Pinned Academy Event',
        subtitle: `${ev.courseTitle ? `${ev.courseTitle} · ` : ''}${ev.locationOrLabel || 'Campus Notice Board'}`,
        timestamp: ev.startUtc || new Date(0).toISOString(),
        eventId: ev.id,
        courseId: ev.courseId,
        read: readNotificationIdSet.has(id),
      });
    }

    items.sort((a, b) => {
      const tA = Date.parse(a.timestamp);
      const tB = Date.parse(b.timestamp);
      return (Number.isNaN(tB) ? 0 : tB) - (Number.isNaN(tA) ? 0 : tA);
    });
    return items;
  }, [currentUser?.id, courses, calendarEvents, readNotificationIdSet]);

  const unreadNotificationsCount = useMemo(
    () => notifications.filter((n) => !n.read).length,
    [notifications]
  );

  // Toast alert when a new recording or pinned event arrives during an active session
  const seenNotifSessionRef = useRef<{ userId: string | null; ids: Set<string>; initialized: boolean }>({
    userId: null,
    ids: new Set(),
    initialized: false,
  });

  useEffect(() => {
    const uid = currentUser?.id || null;
    if (!uid) {
      seenNotifSessionRef.current = { userId: null, ids: new Set(), initialized: false };
      return;
    }
    if (seenNotifSessionRef.current.userId !== uid) {
      seenNotifSessionRef.current = {
        userId: uid,
        ids: new Set(notifications.map((n) => n.id)),
        initialized: courses.length > 0 || calendarEvents.length > 0,
      };
      return;
    }
    if (!seenNotifSessionRef.current.initialized) {
      if (courses.length > 0 || calendarEvents.length > 0) {
        seenNotifSessionRef.current.ids = new Set(notifications.map((n) => n.id));
        seenNotifSessionRef.current.initialized = true;
      }
      return;
    }

    const newlyArrived = notifications.filter(
      (n) => !n.read && !seenNotifSessionRef.current.ids.has(n.id)
    );
    notifications.forEach((n) => seenNotifSessionRef.current.ids.add(n.id));
    if (newlyArrived.length > 0) {
      const latest = newlyArrived[0];
      showToast(
        'info',
        latest.type === 'recording'
          ? `New recording added: ${latest.title} (${latest.subtitle})`
          : `Event pinned: ${latest.title}`
      );
    }
  }, [currentUser?.id, notifications, courses.length, calendarEvents.length]);

  const persistReadNotificationIds = useCallback(
    (nextRawIds: string[]) => {
      const nextIds = sanitizeReadNotificationIds(nextRawIds);
      setReadNotificationIds(nextIds);

      const activeUser = currentUserRef.current;
      if (!activeUser?.id) return;

      try {
        localStorage.setItem(`dha_read_notifs_${activeUser.id}`, JSON.stringify(nextIds));
      } catch {
        // Ignore storage error
      }

      if (!isTesterModeRef.current) {
        const updatedUser: User = { ...activeUser, readNotificationIds: nextIds };
        currentUserRef.current = updatedUser;
        setCurrentUser(updatedUser);
        setStoredCachedUser(updatedUser);

        if (isVerifiedUser && firebaseUser) {
          saveReadNotificationsToFirestore(nextIds, theme).catch(reportFirestoreError);
        }
        void saveReadNotificationsToServer(activeUser.id, nextIds, activeUser.email);
      }
    },
    [firebaseUser, isVerifiedUser, reportFirestoreError, theme]
  );

  const handleNotificationClick = (notif: InAppNotification) => {
    if (!notif.read) {
      persistReadNotificationIds([...readNotificationIds, notif.id]);
    }
    if (notif.type === 'recording' && notif.courseId) {
      const targetCourse = courses.find((c) => c.id === notif.courseId);
      if (targetCourse) {
        handleOpenCoursePage(targetCourse);
        return;
      }
      handleNavigateWithLoader('student-portal');
      return;
    }
    if (notif.type === 'pinned_event') {
      handleNavigateWithLoader('events-board');
    }
  };

  const handleMarkAllNotificationsRead = () => {
    if (notifications.length === 0) return;
    persistReadNotificationIds([...readNotificationIds, ...notifications.map((n) => n.id)]);
  };

  const isLight = theme === 'light';
  const routeTransitionKey = `${activeTab}:${selectedCourseId || ''}:${selectedBlogId || ''}:${
    activeTab === 'signup' ? signupType : ''
  }`;
  const pinnedEventsCount = calendarEvents.filter(
    (ev) => !ev.isDerived && ev.pinnedToBoard !== false
  ).length;
  const activeCustomNavItem = !BUILT_IN_TABS.has(activeTab)
    ? settings.customNavItems?.find((item) => item.key === activeTab)
    : undefined;
  const selectedBlogArticle =
    selectedBlogId ? articles.find((a) => a.id === selectedBlogId) || null : null;
  const selectedCourseObj =
    (selectedCourseId ? courses.find((c) => c.id === selectedCourseId) || null : null) ||
    (pendingCourseSlug ? findCourseBySlugOrId(courses, pendingCourseSlug) : null);
  const publicNavLinks = resolvePublicNavLinks(settings.customNavItems);

  return (
    <div className={`min-h-screen transition-colors duration-200 relative selection:bg-[#0284C7]/20 dark:selection:bg-[#00F2FE]/20 selection:text-[#0284C7] dark:selection:text-[#00F2FE] ${
      isLight ? 'bg-slate-50 text-slate-900' : 'bg-[#071120] text-slate-100'
    }`}>
      {/* 1. Fast Theme-Aware Logo Preloader Splash */}
      {!preloaderFinished && (
        <LogoPreloader
          onComplete={() => setPreloaderFinished(true)}
          customLogoUrl={settings.customLogoUrl}
          theme={theme}
          onUploadCustomLogo={(logo) => {
            setSettings((prev) => ({ ...prev, customLogoUrl: logo }));
            if (currentUser?.role === 'admin' && !logo.startsWith('data:')) {
              void handleUpdateSettings({ customLogoUrl: logo }).catch(() => {});
            }
          }}
        />
      )}

      {/* Fast 650ms Theme-Aware Navigation & Profile Loader Overlay */}
      <NavigationLoader
        isLoading={isNavigating}
        targetTabName={navigatingTarget}
        subtitle={navigatingSubtitle}
        customLogoUrl={settings.customLogoUrl}
        theme={theme}
        profilePreview={navigatingProfile}
      />

      {/* 2. Interactive Cursor & Ambient Effects Spotlight */}
      <CursorSpotlight />

      {/* 3. Top Navigation Bar (No Admin or Portal links shown publicly) */}
      <Navbar
        currentUser={currentUser}
        activeTab={activeTab}
        setActiveTab={handleNavigateWithLoader}
        onOpenAuth={(mode) => {
          handleNavigateWithLoader(mode === 'signup' ? 'signup' : 'signin', 'student');
        }}
        onLogout={() => {
          const token = getStoredSessionToken();
          fetch('/api/auth/logout', {
            method: 'POST',
            credentials: 'include',
            headers: token
              ? {
                  'x-session-token': token,
                  'x-admin-session': token,
                }
              : {},
          }).catch(() => {});
          setStoredSessionToken(null);
          setStoredCachedUser(null);
          signOut(auth).catch(() => {});
          setCurrentUser(null);
          setSavedAdminUser(null);
          setAdminSessionToken(null);
          setIsTesterMode(false);
          setSelectedCourseId(null);
          setSelectedBlogId(null);
          updateBrowserUrl('home', null, null);
          setActiveTab('home');
          void fetchData(null);
        }}
        onOpenAccountSettings={(tab = 'timezone') => {
          setAccountSettingsTab(tab);
          handleNavigateWithLoader('account-settings');
        }}
        customLogoUrl={settings.customLogoUrl}
        customNavItems={settings.customNavItems}
        theme={theme}
        onToggleTheme={toggleTheme}
        notifications={notifications}
        unreadNotificationsCount={unreadNotificationsCount}
        onNotificationClick={handleNotificationClick}
        onMarkAllNotificationsRead={handleMarkAllNotificationsRead}
      />

      {/* 4. Active Main Content Route with Smooth Architectural Page Transitions */}
      <main className="relative z-10 overflow-x-hidden">
        <AnimatePresence mode="wait">
          <motion.div
            key={routeTransitionKey}
            initial={{ opacity: 0, y: 24, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -14, scale: 0.99 }}
            transition={{
              duration: 0.36,
              ease: [0.16, 1, 0.3, 1],
            }}
          >
        
        {/* TAB: HOME */}
        {activeTab === 'home' && (
          <>
            <HeroBanner
              settings={settings}
              courses={courses}
              customLogoUrl={settings.customLogoUrl}
              isAdmin={currentUser?.role === 'admin'}
              onSelectCourse={handleOpenCoursePage}
              onExploreCourses={() => {
                const el = document.getElementById('catalog-section');
                if (el) el.scrollIntoView({ behavior: 'smooth' });
              }}
              onOpenEnrollment={() => handleNavigateWithLoader('signup')}
              totalCoursesCount={courses.length}
              pinnedEventsCount={pinnedEventsCount}
              onOpenPinBoard={() => handleNavigateWithLoader('events-board')}
            />

            {/* Courses Catalog Section */}
            <div id="catalog-section">
              <CourseCatalog
                courses={courses}
                customLogoUrl={settings.customLogoUrl}
                onSelectCourse={handleOpenCoursePage}
                onOpenCreateCourse={() => handleNavigateWithLoader('admin-portal')}
                onSeedSampleCourse={handleSeedSampleCourse}
                onNavigateAuth={(mode) => handleNavigateWithLoader(mode)}
                isAdmin={currentUser?.role === 'admin'}
                courseReviews={courseReviews}
                onSelectInstructor={handleOpenFacultyByInstructor}
              />
            </div>

            {/* About Section */}
            <AboutSection />

            {/* Faculty Section */}
            <FacultySection
              facultyProfiles={facultyProfiles}
              courses={courses}
              instructorReviews={instructorReviews}
              onSelectFaculty={(prof) => {
                setSelectedFacultyProfile(prof);
                handleNavigateWithLoader('faculty-profile');
              }}
            />

            {/* Contact Section */}
            <ContactSection />
          </>
        )}

        {/* TAB: COURSES */}
        {activeTab === 'courses' && (
          <div className="py-6">
            <CourseCatalog
              courses={courses}
              customLogoUrl={settings.customLogoUrl}
              onSelectCourse={handleOpenCoursePage}
              onOpenCreateCourse={() => handleNavigateWithLoader('admin-portal')}
              onSeedSampleCourse={handleSeedSampleCourse}
              onNavigateAuth={(mode) => handleNavigateWithLoader(mode)}
              isAdmin={currentUser?.role === 'admin'}
              courseReviews={courseReviews}
              onSelectInstructor={handleOpenFacultyByInstructor}
            />
          </div>
        )}

        {/* TAB: ACADEMIC LIBRARY & RESOURCES */}
        {activeTab === 'library' && (
          <LibrarySection
            resources={libraryResources}
            courses={courses}
            currentUser={currentUser}
            onCreateResource={handleCreateLibraryResource}
            onDeleteResource={handleDeleteLibraryResource}
            onNavigateAuth={(mode) => handleNavigateWithLoader(mode)}
          />
        )}

        {/* TAB: COURSE DETAIL PAGE (SeerahVerse Overview + SourceCode Recordings Workspace + Intake Enrollment) */}
        {activeTab === 'course-detail' && (
          <Suspense fallback={<div className="min-h-[60vh]" />}>
            <CourseDetailPage
              course={selectedCourseObj}
              events={calendarEvents}
              currentUser={currentUser}
              customLogoUrl={settings.customLogoUrl}
              onBackToCourses={() => handleNavigateWithLoader('courses')}
              onEnrollWithIntake={handleEnrollCourseWithIntake}
              onJoinClassWithAttendance={handleJoinClassWithAttendance}
              onJoinEventMeeting={handleJoinEventMeeting}
              onStartMeeting={(info) => {
                void handleStartMeeting({
                  mode: 'host',
                  title: info.title,
                  courseId: info.courseId,
                  courseTitle: info.courseTitle,
                  scheduleId: info.scheduleId,
                  instructorName: info.instructorName,
                  meetingId: info.meetingId,
                  meetingPasscode: info.meetingPasscode,
                  joinUrl: info.joinUrl,
                });
              }}
              onNavigateToPortal={() => handleNavigateWithLoader('student-portal')}
              onNavigateToRegistration={handleOpenCourseRegistration}
              onRefreshData={fetchData}
              courseReviews={courseReviews}
              onSaveCourseReview={handleSaveCourseReview}
              onDeleteCourseReview={handleDeleteCourseReview}
              onSelectInstructor={handleOpenFacultyByInstructor}
              onNavigateAuth={(mode) => handleNavigateWithLoader(mode)}
            />
          </Suspense>
        )}

        {/* TAB: DEDICATED FREE COURSE REGISTRATION PAGE (/course-registration?course=<id>) */}
        {activeTab === 'course-registration' && (
          <Suspense fallback={<div className="min-h-[60vh]" />}>
            <CourseRegistrationPage
            course={selectedCourseObj}
            currentUser={currentUser}
            customLogoUrl={settings.customLogoUrl}
            onBackToCourse={handleOpenCoursePage}
            onBackToCourses={() => handleNavigateWithLoader('courses')}
            onEnrollWithIntake={handleEnrollCourseWithIntake}
            onAuthenticated={(u, token) => {
              setCurrentUser(u);
              currentUserRef.current = u;
              if (u.preferredTheme === 'dark' || u.preferredTheme === 'light') {
                setTheme(u.preferredTheme);
              }
              if (token) setAdminSessionToken(token);
              if (u.role === 'admin') setSavedAdminUser(u);
              void fetchData(u);
            }}
            onOpenStudentPortal={() => handleNavigateWithLoader('student-portal')}
          />
          </Suspense>
        )}

        {/* TAB: PRE-REGISTER */}
        {activeTab === 'pre-register' && (
          <PreRegisterSection
            courses={courses}
            currentUser={currentUser}
            onSelectCourse={handleOpenCoursePage}
          />
        )}

        {/* TAB: COUNSELING */}
        {activeTab === 'counseling' && <CounselingSection currentUser={currentUser} />}

        {/* TAB: BLOGS */}
        {activeTab === 'blogs' && (
          <ArticlesBlog
            articles={articles}
            currentUser={currentUser}
            onAddArticle={handleAddArticle}
            onSelectArticle={handleOpenBlogWithLoader}
            theme={theme}
          />
        )}

        {/* TAB: BLOG DETAIL FULL PAGE */}
        {activeTab === 'blog-detail' && (
          <BlogArticlePage
            article={selectedBlogArticle}
            allArticles={articles}
            isLoadingArticles={!articlesLoaded}
            onBackToBlogs={() => handleNavigateWithLoader('blogs')}
            onSelectArticle={handleOpenBlogWithLoader}
            theme={theme}
          />
        )}

        {/* TAB: FACULTY */}
        {activeTab === 'faculty' && (
          <FacultySection
            facultyProfiles={facultyProfiles}
            courses={courses}
            instructorReviews={instructorReviews}
            onSelectFaculty={(prof) => {
              setSelectedFacultyProfile(prof);
              handleNavigateWithLoader('faculty-profile');
            }}
          />
        )}

        {/* TAB: FACULTY PROFILE FULL PAGE */}
        {activeTab === 'faculty-profile' && (
          selectedFacultyProfile ? (
            <FacultyProfileModal
              faculty={selectedFacultyProfile}
              courses={courses}
              reviews={instructorReviews}
              currentUser={currentUser}
              onClose={() => {
                setSelectedFacultyProfile(null);
                handleNavigateWithLoader('faculty');
              }}
              onSelectCourse={handleOpenCoursePage}
              onSaveInstructorReview={handleSaveInstructorReview}
              onDeleteInstructorReview={handleDeleteInstructorReview}
              onNavigateAuth={(mode) => handleNavigateWithLoader(mode)}
            />
          ) : (
            <FacultySection
              facultyProfiles={facultyProfiles}
              courses={courses}
              instructorReviews={instructorReviews}
              onSelectFaculty={(prof) => {
                setSelectedFacultyProfile(prof);
                handleNavigateWithLoader('faculty-profile');
              }}
            />
          )
        )}

        {/* TAB: ABOUT */}
        {activeTab === 'about' && <AboutSection />}

        {/* TAB: CONTACT */}
        {activeTab === 'contact' && <ContactSection />}

        {/* TAB: SCHEDULE & EVENTS */}
        {(activeTab === 'schedule' || activeTab === 'events') && (
          <AcademicCalendar
            events={calendarEvents}
            courses={courses}
            onSelectCourse={handleOpenCoursePage}
            onOpenPinBoard={() => handleNavigateWithLoader('events-board')}
            isAdmin={currentUser?.role === 'admin'}
            isStaff={currentUser?.role === 'admin' || currentUser?.role === 'teacher'}
            onDeleteEvent={(id) => {
              void handleDeleteEvent(id).catch(() => {});
            }}
            onJoinEventMeeting={handleJoinEventMeeting}
            onStartEventMeeting={handleStartEventMeeting}
          />
        )}

        {/* TAB: ACADEMY NOTICE BOARD FULL PAGE */}
        {activeTab === 'events-board' && (
          <EventsPinBoard
            isOpen={true}
            events={calendarEvents}
            courses={courses}
            customLogoUrl={settings.customLogoUrl}
            isAdmin={currentUser?.role === 'admin'}
            isStaff={currentUser?.role === 'admin' || currentUser?.role === 'teacher'}
            onClose={() => handleNavigateWithLoader('events')}
            onSelectCourse={handleOpenCoursePage}
            onTogglePinEvent={handleTogglePinEvent}
            onDeleteEvent={handleDeleteEvent}
            onManageEvents={() =>
              handleNavigateWithLoader(
                currentUser?.role === 'teacher' ? 'teacher-portal' : 'admin-portal'
              )
            }
            onJoinEventMeeting={handleJoinEventMeeting}
            onStartEventMeeting={handleStartEventMeeting}
          />
        )}

        {/* TAB: ACCOUNT SETTINGS FULL PAGE */}
        {activeTab === 'account-settings' && (
          <AccountSettingsModal
            isOpen={true}
            initialTab={accountSettingsTab}
            currentUser={currentUser}
            onClose={() =>
              handleNavigateWithLoader(
                currentUser?.role === 'admin'
                  ? 'admin-portal'
                  : currentUser?.role === 'teacher'
                  ? 'teacher-portal'
                  : currentUser
                  ? 'student-portal'
                  : 'home'
              )
            }
            onUserUpdated={(updatedUser) => {
              setCurrentUser(updatedUser);
              currentUserRef.current = updatedUser;
              setStoredCachedUser(updatedUser);
              if (updatedUser.role === 'admin') {
                setSavedAdminUser(updatedUser);
              }
            }}
            onNotify={(kind, message) => showToast(kind, message)}
          />
        )}

        {/* TAB: LIVE SANCTUARY CLASSROOM FULL PAGE */}
        {activeTab === 'classroom' && (
          currentUser && activeLiveSession ? (
            <LiveClassroomModal
              session={activeLiveSession}
              currentUser={currentUser}
              courses={courses}
              onClose={() => {
                setActiveLiveSession(null);
                handleNavigateWithLoader(
                  currentUser.role === 'admin'
                    ? 'admin-portal'
                    : currentUser.role === 'teacher'
                    ? 'teacher-portal'
                    : 'student-portal'
                );
              }}
              onRecordingSaved={(courseId, rec) => {
                setCourses((prev) =>
                  prev.map((c) =>
                    c.id === courseId
                      ? { ...c, videoArchives: [...(c.videoArchives || []), rec] }
                      : c
                  )
                );
                void fetchData();
                showToast(
                  'success',
                  `Class recording "${rec.title}" saved to the Pending Recordings Box for review.`
                );
              }}
              onMeetingEnded={async (info) => {
                try {
                  const headers = await getAuthHeaders({ 'Content-Type': 'application/json' });
                  await fetch('/api/meetings/end', {
                    method: 'POST',
                    headers,
                    body: JSON.stringify(info),
                  });
                  await fetchData();
                } catch {
                  // Ignore non-fatal end telemetry
                }
              }}
            />
          ) : (
            <section className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-16">
              <div className="p-8 rounded-3xl bg-white dark:bg-[#0A192F]/90 border border-slate-200 dark:border-slate-800 shadow-lg space-y-4">
                <p className="text-xs font-mono uppercase tracking-wider text-[#0284C7] dark:text-[#00F2FE]">
                  Live Sanctuary Classroom
                </p>
                <h1 className="text-2xl font-extrabold tracking-tight text-slate-900 dark:text-white">
                  {currentUser ? 'Select a Live Class or Event to Join' : 'Sign In Required to Enter Classroom'}
                </h1>
                <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                  {currentUser
                    ? 'Open the Schedule & Events page or your Portal dashboard and select any live cohort session to launch the Live Sanctuary Classroom.'
                    : 'Please sign in with your academy student or faculty account before entering a live cohort room.'}
                </p>
                <div className="flex flex-wrap gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => handleNavigateWithLoader(currentUser ? 'schedule' : 'signin')}
                    className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-[#00F2FE] to-[#10B981] text-slate-950 font-bold text-xs whitespace-nowrap"
                  >
                    {currentUser ? 'Open Schedule & Events' : 'Sign In to Join'}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleNavigateWithLoader('home')}
                    className="px-4 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 font-semibold text-xs whitespace-nowrap"
                  >
                    Back to Home
                  </button>
                </div>
              </div>
            </section>
          )
        )}

        {/* TAB: STUDENT PORTAL */}
        {activeTab === 'student-portal' && (
          <Suspense fallback={<div className="min-h-[60vh]" />}>
            <StudentPortal
              currentUser={currentUser}
              courses={courses}
              events={calendarEvents}
              customLogoUrl={settings.customLogoUrl}
              theme={theme}
              onToggleTheme={toggleTheme}
              onJoinClassWithAttendance={handleJoinClassWithAttendance}
              onJoinEventMeeting={handleJoinEventMeeting}
              onEnroll={handleEnrollCourse}
              onBrowseCourses={() => handleNavigateWithLoader('courses')}
              onOpenCoursePage={handleOpenCoursePage}
              onOpenAccountSettings={(tab = 'timezone') => {
                setAccountSettingsTab(tab);
                handleNavigateWithLoader('account-settings');
              }}
              viewerStudentId={viewerStudentId || undefined}
              viewerStudent={viewerStudent}
              viewerProgress={viewerProgress}
              onExitViewerMode={handleExitViewerMode}
              onRefreshData={fetchData}
            />
          </Suspense>
        )}

        {/* TAB: TEACHER PORTAL */}
        {activeTab === 'teacher-portal' && (currentUser?.role === 'teacher' || currentUser?.role === 'admin') && (
          <Suspense fallback={<div className="min-h-[60vh]" />}>
            <TeacherPortal
              currentUser={currentUser}
              courses={courses}
              events={calendarEvents}
              customLogoUrl={settings.customLogoUrl}
              theme={theme}
              onToggleTheme={toggleTheme}
              onCoursesUpdated={(nextCourses) => {
                backendCourseIdsRef.current = new Set(nextCourses.map((c) => c.id));
                hasBackendCoursesRef.current = true;
                setCourses(nextCourses);
              }}
              onUpdateCourse={handleUpdateCourse}
              onCreateEvent={handleCreateEvent}
              onDeleteEvent={handleDeleteEvent}
              onStartMeeting={handleStartMeeting}
              onAddRecording={handleAddRecording}
              onUpdateRecording={handleUpdateRecording}
              onDeleteRecording={handleDeleteRecording}
              onSelectCourse={handleOpenCoursePage}
              onRefreshData={fetchData}
            />
          </Suspense>
        )}

        {/* TAB: ADMIN PORTAL */}
        {activeTab === 'admin-portal' && (
          <Suspense fallback={<div className="min-h-[60vh]" />}>
            <AdminPortal
              currentUser={currentUser}
              courses={courses}
              users={users}
              events={calendarEvents}
              moderationLogs={moderationLogs}
              settings={settings}
              onUpdateSettings={handleUpdateSettings}
              onCreateCourse={handleCreateCourse}
              onUpdateCourse={handleUpdateCourse}
              onDeleteCourse={handleDeleteCourse}
              onCoursesUpdated={(nextCourses) => {
                backendCourseIdsRef.current = new Set(nextCourses.map((c) => c.id));
                hasBackendCoursesRef.current = true;
                setCourses(nextCourses);
              }}
              onOpenStudentViewer={handleOpenStudentViewer}
              onReviewModerationLog={handleReviewModerationLog}
              onSeedSample={handleSeedSampleCourse}
              onToggleStudentTester={handleToggleStudentTester}
              onDeleteUser={handleDeleteUser}
              onAddRecording={handleAddRecording}
              onUpdateRecording={handleUpdateRecording}
              onDeleteRecording={handleDeleteRecording}
              onUpdateNavItems={handleUpdateNavItems}
              onCreateEvent={handleCreateEvent}
              onTogglePinEvent={handleTogglePinEvent}
              onDeleteEvent={handleDeleteEvent}
              onPreviewPinBoard={() => handleNavigateWithLoader('events-board')}
              onStartMeeting={handleStartMeeting}
              onRefreshData={fetchData}
              adminSessionToken={adminSessionToken}
            />
          </Suspense>
        )}

        {/* TAB: COMMUNITY */}
        {activeTab === 'community' && (
          <CommunityHub
            currentUser={currentUser}
            posts={communityPosts}
            chatMessages={chatMessages}
            courses={courses}
            onAddPost={handleAddCommunityPost}
            onLikePost={handleLikePost}
            onAddComment={handleAddComment}
            onSendMessage={handleSendMessage}
          />
        )}

        {/* TAB: SIGN IN / SIGN UP DEDICATED FULL VIEW (Seerahverse Layout + Firebase Login) */}
        {(activeTab === 'signin' || activeTab === 'signup') && (
          <Suspense fallback={<div className="min-h-[60vh]" />}>
            <AuthView
              initialMode={activeTab === 'signup' ? 'signup' : 'signin'}
              initialSignupType={signupType}
              onSignupTypeChange={(nextType) => {
                setSignupType(nextType);
                if (activeTab === 'signup') {
                  updateBrowserUrl('signup', null, null, {
                    signupType: nextType,
                    replace: true,
                  });
                }
              }}
              customLogoUrl={settings.customLogoUrl}
              onAuthenticated={(u, token) => {
                setCurrentUser(u);
                currentUserRef.current = u;
                if (u.preferredTheme === 'dark' || u.preferredTheme === 'light') {
                  setTheme(u.preferredTheme);
                }
                if (token) setAdminSessionToken(token);
                if (u.role === 'admin') setSavedAdminUser(u);
                void fetchData(u);
              }}
              onNavigateTab={(tab) => handleNavigateWithLoader(tab)}
            />
          </Suspense>
        )}

        {/* CUSTOM DYNAMIC NAV BAR SECTION FALLBACK */}
        {!BUILT_IN_TABS.has(activeTab) && (
          <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-14 space-y-6">
            <div className="p-8 rounded-3xl bg-white dark:bg-[#0A192F]/90 border border-slate-200 dark:border-slate-800 shadow-lg space-y-4">
              <p className="text-xs font-mono uppercase tracking-wider text-[#0284C7] dark:text-[#00F2FE]">
                Deen Hijrah Academia · Section
              </p>
              <h1 className="text-3xl font-extrabold tracking-tight text-slate-900 dark:text-white">
                {activeCustomNavItem?.label || activeTab}
              </h1>
              <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed max-w-2xl">
                Explore active cohort programs, pinned academy events, or open our published syllabus catalog below.
              </p>
              <div className="flex flex-wrap gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => handleNavigateWithLoader('courses')}
                  className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-[#00F2FE] to-[#10B981] text-slate-950 font-bold text-xs"
                >
                  Browse Courses
                </button>
                <button
                  type="button"
                  onClick={() => handleNavigateWithLoader('events-board')}
                  className="px-4 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 font-semibold text-xs"
                >
                  Open Events Pin Board
                </button>
              </div>
            </div>
            <CourseCatalog
              courses={courses}
              customLogoUrl={settings.customLogoUrl}
              onSelectCourse={handleOpenCoursePage}
              onOpenCreateCourse={() => handleNavigateWithLoader('admin-portal')}
              onSeedSampleCourse={handleSeedSampleCourse}
              onNavigateAuth={(mode) => handleNavigateWithLoader(mode)}
              isAdmin={currentUser?.role === 'admin'}
              courseReviews={courseReviews}
              onSelectInstructor={handleOpenFacultyByInstructor}
            />
          </div>
        )}
          </motion.div>
        </AnimatePresence>
      </main>

      {/* Firestore Error & Quota Limit Banner (Surfaces wrapped JSON errors or upgrade links) */}
      {firestoreErrorMessage && (
        <div className="fixed bottom-4 left-4 sm:left-6 z-50 max-w-md rounded-2xl p-4 shadow-2xl border backdrop-blur-xl bg-slate-950/95 border-rose-500/45 text-white text-xs space-y-2.5">
          <div className="flex items-start justify-between gap-3">
            <div className="space-y-1">
              <div className="font-bold text-rose-400">
                {isQuotaExceeded ? 'Cloud Firestore Quota Limit' : 'Cloud Firestore Synchronization Notice'}
              </div>
              <p className="text-slate-200 leading-relaxed">{firestoreErrorMessage}</p>
            </div>
            <button
              type="button"
              onClick={clearFirestoreError}
              className="text-slate-400 hover:text-white shrink-0"
              aria-label="Dismiss Firestore alert"
            >
              ✕
            </button>
          </div>
          {isQuotaExceeded && (
            <div className="flex flex-wrap gap-2 pt-0.5">
              <a
                href={quotaUpgradeUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center px-3 py-1.5 rounded-lg bg-amber-400 text-slate-950 font-bold hover:brightness-110 transition-all"
              >
                Upgrade Database in Console
              </a>
              <a
                href={quotaPricingUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-slate-200 font-semibold hover:border-amber-400/50 transition-colors"
              >
                Spark / Enterprise Quotas
              </a>
            </div>
          )}
        </div>
      )}

      {/* In-App Dismissible Toast Banner (Replaces browser alert/window.open) */}
      {toastNotice && (
        <div className="fixed bottom-20 left-4 sm:left-6 z-50 max-w-sm rounded-2xl p-4 shadow-2xl border backdrop-blur-xl bg-slate-950/95 border-[#00F2FE]/40 text-white text-xs space-y-2">
          <div className="flex items-start justify-between gap-3">
            <span
              className={`font-semibold ${
                toastNotice.kind === 'error'
                  ? 'text-rose-400'
                  : toastNotice.kind === 'success'
                  ? 'text-emerald-400'
                  : 'text-[#00F2FE]'
              }`}
            >
              {toastNotice.message}
            </span>
            <button
              type="button"
              onClick={() => setToastNotice(null)}
              className="text-slate-400 hover:text-white shrink-0"
              aria-label="Dismiss notification"
            >
              ✕
            </button>
          </div>
          {toastNotice.linkUrl && (
            <a
              href={toastNotice.linkUrl}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => setToastNotice(null)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-gradient-to-r from-[#00F2FE] to-[#10B981] text-slate-950 font-bold hover:brightness-110 transition-all"
            >
              <span>{toastNotice.linkLabel || 'Open Classroom Link'}</span>
            </a>
          )}
        </div>
      )}

      {/* Navigation AI Assistant */}
      <NavigationAIAssistant
        onNavigateTab={(tab) => handleNavigateWithLoader(tab)}
        userRole={currentUser?.role || 'student'}
      />

      {/* Organized Footer */}
      <footer className={`mt-20 border-t py-12 px-4 sm:px-6 lg:px-8 text-xs transition-colors ${
        isLight
          ? 'bg-white border-slate-200 text-slate-500'
          : 'bg-[#050C1A] border-slate-800/80 text-slate-400'
      }`}>
        <div className="max-w-7xl mx-auto grid grid-cols-1 md:grid-cols-12 gap-8">
          <div className="md:col-span-5 space-y-2.5">
            <div className="flex items-center gap-2">
              <span className={`text-sm font-extrabold tracking-tight ${isLight ? 'text-slate-900' : 'text-white'}`}>
                Deen Hijrah Academia
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono text-[#0284C7] dark:text-[#00F2FE]">deenhijrahacademia.com</span>
            </div>
            <p className="text-xs leading-relaxed max-w-sm">
              Classical Islamic scholarship with live cohorts, recorded lectures, study materials, and global timezone scheduling.
            </p>
          </div>

          <div className="md:col-span-3 space-y-2.5">
            <div className={`text-[11px] font-mono uppercase tracking-wider font-bold ${isLight ? 'text-slate-800' : 'text-slate-200'}`}>
              Learning
            </div>
            <div className="flex flex-col items-start gap-2">
              {(['courses', 'library', 'events', 'pre-register'] as const).map((key) => {
                const match = publicNavLinks.find((item) => item.key === key);
                const label =
                  match?.label ||
                  (key === 'events'
                    ? 'Events & Schedule'
                    : key === 'pre-register'
                    ? 'Pre-Register'
                    : key.charAt(0).toUpperCase() + key.slice(1));
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => handleNavigateWithLoader(key)}
                    className="hover:text-[#0284C7] dark:hover:text-[#00F2FE] transition-colors whitespace-nowrap"
                  >
                    {label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="md:col-span-4 space-y-2.5">
            <div className={`text-[11px] font-mono uppercase tracking-wider font-bold ${isLight ? 'text-slate-800' : 'text-slate-200'}`}>
              Academy &amp; Support
            </div>
            <div className="grid grid-cols-2 gap-2">
              {(['faculty', 'blogs', 'counseling', 'about', 'contact'] as const).map((key) => {
                const match = publicNavLinks.find((item) => item.key === key);
                const label =
                  match?.label ||
                  (key === 'blogs' ? 'Articles' : key.charAt(0).toUpperCase() + key.slice(1));
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => handleNavigateWithLoader(key)}
                    className="text-left hover:text-[#0284C7] dark:hover:text-[#00F2FE] transition-colors whitespace-nowrap"
                  >
                    {label}
                  </button>
                );
              })}
              {publicNavLinks
                .filter(
                  (item) =>
                    ![
                      'home',
                      'courses',
                      'library',
                      'events',
                      'pre-register',
                      'faculty',
                      'blogs',
                      'counseling',
                      'about',
                      'contact',
                    ].includes(item.key)
                )
                .map((item) => (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => handleNavigateWithLoader(item.key)}
                    className="text-left hover:text-[#0284C7] dark:hover:text-[#00F2FE] transition-colors whitespace-nowrap"
                  >
                    {item.label}
                  </button>
                ))}
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
}
