import React, { useState, useEffect } from 'react';
import {
  Mail,
  GraduationCap,
  FileText,
  Layout,
  FileCheck,
  Calendar,
  CheckSquare,
  Users,
  ExternalLink,
  Send,
  Plus,
  RefreshCw,
  Sparkles,
  AlertCircle,
  CheckCircle2,
  Lock,
  LogOut,
  FolderOpen,
  ArrowRight,
  BookOpen,
  Share2,
} from 'lucide-react';
import {
  signInWithWorkspace,
  getWorkspaceAccessToken,
  logoutWorkspace,
  listRecentGmailMessages,
  sendEmailViaGmail,
  listClassroomCourses,
  createClassroomAssignment,
  postClassroomAnnouncement,
  exportQuizToGoogleDoc,
  getGoogleDocContent,
  exportQuizToGoogleSlides,
  exportQuizToGoogleForm,
  addStudySessionToCalendar,
  listUpcomingCalendarEvents,
  addStudyTaskToGoogleTasks,
  listGoogleTasks,
  listGoogleContacts,
  listWorkspaceFiles,
  GmailMessageSummary,
  ClassroomCourse,
  ContactPerson,
  TaskItem,
  DriveWorkspaceFile,
} from '../services/googleWorkspaceService';
import { QuizResponse, UserStats } from '../types/quiz';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { soundFx } from '../utils/audio';

interface GoogleWorkspaceHubProps {
  currentQuiz: QuizResponse | null;
  userStats: UserStats;
  onLaunchQuizFromText?: (text: string, title?: string) => void;
}

export type WorkspaceTab =
  | 'gmail'
  | 'classroom'
  | 'docs'
  | 'slides'
  | 'forms'
  | 'calendar'
  | 'tasks'
  | 'contacts';

export const GoogleWorkspaceHub: React.FC<GoogleWorkspaceHubProps> = ({
  currentQuiz,
  userStats,
  onLaunchQuizFromText,
}) => {
  const { user } = useAuth();
  const { currentAccentConfig } = useTheme();

  // Auth & Connection State
  const [token, setToken] = useState<string | null>(() => getWorkspaceAccessToken());
  const [isConnecting, setIsConnecting] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('gmail');

  // Status banners & feedback
  const [statusMessage, setStatusMessage] = useState<{
    type: 'success' | 'error' | 'info';
    text: string;
    link?: { url: string; label: string };
  } | null>(null);
  const [isActionLoading, setIsActionLoading] = useState(false);

  // Destructive/Mutating Action Confirmation Modal State
  const [confirmDialog, setConfirmDialog] = useState<{
    isOpen: boolean;
    title: string;
    description: string;
    confirmLabel: string;
    onConfirm: () => void;
  } | null>(null);

  // 1. Gmail State
  const [emailTo, setEmailTo] = useState('');
  const [emailSubject, setEmailSubject] = useState('');
  const [emailBody, setEmailBody] = useState('');
  const [recentEmails, setRecentEmails] = useState<GmailMessageSummary[]>([]);
  const [isLoadingEmails, setIsLoadingEmails] = useState(false);

  // 2. Classroom State
  const [courses, setCourses] = useState<ClassroomCourse[]>([]);
  const [selectedCourseId, setSelectedCourseId] = useState<string>('');
  const [assignmentTitle, setAssignmentTitle] = useState('');
  const [assignmentPoints, setAssignmentPoints] = useState(100);
  const [announcementText, setAnnouncementText] = useState('');
  const [isLoadingCourses, setIsLoadingCourses] = useState(false);

  // 3. Docs State
  const [docImportUrl, setDocImportUrl] = useState('');
  const [recentDocs, setRecentDocs] = useState<DriveWorkspaceFile[]>([]);
  const [lastExportedDoc, setLastExportedDoc] = useState<{ url: string; title: string } | null>(null);

  // 4. Slides State
  const [recentSlides, setRecentSlides] = useState<DriveWorkspaceFile[]>([]);
  const [lastExportedSlides, setLastExportedSlides] = useState<{ url: string; title: string } | null>(null);

  // 5. Forms State
  const [lastExportedForm, setLastExportedForm] = useState<{ responderUri: string; editUri: string; title: string } | null>(null);

  // 6. Calendar State
  const [calSummary, setCalSummary] = useState('');
  const [calDate, setCalDate] = useState('');
  const [calTime, setCalTime] = useState('16:00');
  const [upcomingEvents, setUpcomingEvents] = useState<any[]>([]);

  // 7. Tasks State
  const [taskTitle, setTaskTitle] = useState('');
  const [taskNotes, setTaskNotes] = useState('');
  const [taskList, setTaskList] = useState<TaskItem[]>([]);

  // 8. Contacts State
  const [contacts, setContacts] = useState<ContactPerson[]>([]);

  // Initialize defaults from current quiz
  useEffect(() => {
    if (currentQuiz) {
      setEmailSubject(`Quiz-Me! Academic Report: ${currentQuiz.quiz_title}`);
      setEmailBody(
        `Hi there,\n\nHere is the study summary and assessment results for "${currentQuiz.quiz_title}".\n\n` +
          `Difficulty: ${currentQuiz.difficulty}\n` +
          `Total Questions: ${currentQuiz.questions.length}\n` +
          `Player Level: Level ${userStats.level} | Streak: ${userStats.streak} Days\n\n` +
          `Review takeaways:\n${currentQuiz.study_guide?.key_takeaways?.map((t, i) => `${i + 1}. ${t}`).join('\n') || 'Practice consistently for peak mastery.'}\n\n` +
          `Best regards,\nQuiz-Me! Progression Suite`
      );
      setAssignmentTitle(`Quiz-Me! Assignment: ${currentQuiz.quiz_title}`);
      setCalSummary(`Revision: ${currentQuiz.quiz_title}`);
      setTaskTitle(`Revise ${currentQuiz.quiz_title} topics`);
    } else {
      setEmailSubject('Quiz-Me! Academic Study Certificate');
      setEmailBody(
        `Hi,\n\nSharing my latest Quiz-Me! learning achievements.\n\nLevel: ${userStats.level}\nTotal XP: ${userStats.xp}\nStreak: ${userStats.streak} days\nAccuracy: ${userStats.totalQuestions > 0 ? Math.round((userStats.totalCorrect / userStats.totalQuestions) * 100) : 100}%\n\nKeep learning!`
      );
      setCalSummary('Quiz-Me! Daily Academic Drill');
      setTaskTitle('Complete daily Quiz-Me! study quest');
    }
    const today = new Date();
    today.setDate(today.getDate() + 1);
    setCalDate(today.toISOString().split('T')[0]);
  }, [currentQuiz, userStats]);

  // Load contextual data when token is available or tab changes
  useEffect(() => {
    if (!token) return;

    if (activeTab === 'gmail') {
      setIsLoadingEmails(true);
      listRecentGmailMessages(token)
        .then((msgs) => setRecentEmails(msgs))
        .catch((err) => console.warn('Notice loading emails:', err.message))
        .finally(() => setIsLoadingEmails(false));
    } else if (activeTab === 'classroom') {
      setIsLoadingCourses(true);
      listClassroomCourses(token)
        .then((list) => {
          setCourses(list);
          if (list.length > 0 && !selectedCourseId) {
            setSelectedCourseId(list[0].id);
          }
        })
        .catch((err) => console.warn('Notice loading courses:', err.message))
        .finally(() => setIsLoadingCourses(false));
    } else if (activeTab === 'docs') {
      listWorkspaceFiles(token, 'docs')
        .then((files) => setRecentDocs(files))
        .catch(() => {});
    } else if (activeTab === 'slides') {
      listWorkspaceFiles(token, 'slides')
        .then((files) => setRecentSlides(files))
        .catch(() => {});
    } else if (activeTab === 'calendar') {
      listUpcomingCalendarEvents(token)
        .then((evts) => setUpcomingEvents(evts))
        .catch(() => {});
    } else if (activeTab === 'tasks') {
      listGoogleTasks(token)
        .then((tasks) => setTaskList(tasks))
        .catch(() => {});
    } else if (activeTab === 'contacts') {
      listGoogleContacts(token)
        .then((c) => setContacts(c))
        .catch(() => {});
    }
  }, [token, activeTab]);

  // Handle Google Workspace Sign-In
  const handleConnect = async () => {
    setIsConnecting(true);
    setAuthError(null);
    try {
      soundFx.play('click');
      const res = await signInWithWorkspace();
      if (res?.accessToken) {
        setToken(res.accessToken);
        setStatusMessage({
          type: 'success',
          text: `Connected to Google Workspace as ${res.user.email}! All APIs ready.`,
        });
      }
    } catch (err: any) {
      console.error('Google Workspace connect error:', err);
      setAuthError(err.message || 'Failed to authenticate with Google Workspace.');
    } finally {
      setIsConnecting(false);
    }
  };

  const handleDisconnect = async () => {
    await logoutWorkspace();
    setToken(null);
    setStatusMessage({ type: 'info', text: 'Disconnected from Google Workspace.' });
  };

  // Helper for triggering user confirmation modal
  const requestConfirmation = (
    title: string,
    description: string,
    confirmLabel: string,
    action: () => void
  ) => {
    setConfirmDialog({
      isOpen: true,
      title,
      description,
      confirmLabel,
      onConfirm: () => {
        setConfirmDialog(null);
        action();
      },
    });
  };

  // 1. Send Email Action
  const executeSendEmail = async () => {
    if (!token) return;
    if (!emailTo.trim()) {
      setStatusMessage({ type: 'error', text: 'Please specify a recipient email address.' });
      return;
    }

    requestConfirmation(
      'Send Email via Gmail?',
      `Are you sure you want to send this email to "${emailTo}" with subject "${emailSubject}"? This will send from your authorized Gmail account.`,
      'Confirm & Send Email',
      async () => {
        setIsActionLoading(true);
        setStatusMessage(null);
        try {
          soundFx.play('levelUp');
          await sendEmailViaGmail(token, {
            to: emailTo,
            subject: emailSubject,
            bodyText: emailBody,
          });
          setStatusMessage({
            type: 'success',
            text: `Email successfully sent to ${emailTo}! Check your Gmail sent folder.`,
          });
        } catch (err: any) {
          setStatusMessage({ type: 'error', text: err.message || 'Failed to send email.' });
        } finally {
          setIsActionLoading(false);
        }
      }
    );
  };

  // 2. Classroom Actions
  const executeCreateAssignment = async () => {
    if (!token || !selectedCourseId) {
      setStatusMessage({ type: 'error', text: 'Please select a Google Classroom course first.' });
      return;
    }

    const course = courses.find((c) => c.id === selectedCourseId);
    requestConfirmation(
      'Publish to Google Classroom?',
      `Create new assignment "${assignmentTitle}" (${assignmentPoints} pts) in course "${course?.name || selectedCourseId}"?`,
      'Publish Assignment',
      async () => {
        setIsActionLoading(true);
        setStatusMessage(null);
        try {
          soundFx.play('badge');
          const created = await createClassroomAssignment(token, selectedCourseId, {
            title: assignmentTitle,
            description: currentQuiz?.summary || 'Complete this interactive assessment in Quiz-Me!',
            maxPoints: assignmentPoints,
            quizUrl: window.location.href,
          });
          setStatusMessage({
            type: 'success',
            text: `Assignment published to "${course?.name}"!`,
            link: created.alternateLink
              ? { url: created.alternateLink, label: 'Open in Classroom' }
              : undefined,
          });
        } catch (err: any) {
          setStatusMessage({ type: 'error', text: err.message || 'Failed to create assignment.' });
        } finally {
          setIsActionLoading(false);
        }
      }
    );
  };

  const executePostAnnouncement = async () => {
    if (!token || !selectedCourseId || !announcementText.trim()) return;
    const course = courses.find((c) => c.id === selectedCourseId);

    requestConfirmation(
      'Post Classroom Announcement?',
      `Broadcast this announcement to all enrolled students in "${course?.name || 'Classroom'}"?`,
      'Post Announcement',
      async () => {
        setIsActionLoading(true);
        try {
          soundFx.play('click');
          await postClassroomAnnouncement(token, selectedCourseId, announcementText);
          setAnnouncementText('');
          setStatusMessage({
            type: 'success',
            text: `Announcement posted to ${course?.name || 'Google Classroom'}!`,
          });
        } catch (err: any) {
          setStatusMessage({ type: 'error', text: err.message || 'Failed to post announcement.' });
        } finally {
          setIsActionLoading(false);
        }
      }
    );
  };

  // 3. Docs Export
  const executeExportDoc = async () => {
    if (!token || !currentQuiz) return;
    setIsActionLoading(true);
    setStatusMessage(null);
    try {
      soundFx.play('fanfare');
      const res = await exportQuizToGoogleDoc(token, currentQuiz, userStats);
      setLastExportedDoc({ url: res.webViewLink, title: res.title });
      setStatusMessage({
        type: 'success',
        text: `Created Google Doc: "${res.title}"!`,
        link: { url: res.webViewLink, label: 'Open in Google Docs' },
      });
    } catch (err: any) {
      setStatusMessage({ type: 'error', text: err.message || 'Failed to export to Google Docs.' });
    } finally {
      setIsActionLoading(false);
    }
  };

  // 3b. Docs Import
  const executeImportDoc = async (docIdToImport?: string) => {
    const targetId = docIdToImport || docImportUrl;
    if (!token || !targetId.trim()) return;
    setIsActionLoading(true);
    setStatusMessage(null);
    try {
      soundFx.play('click');
      const text = await getGoogleDocContent(token, targetId);
      if (text.trim().length < 20) {
        throw new Error('Google Doc appears to be empty or inaccessible.');
      }
      if (onLaunchQuizFromText) {
        onLaunchQuizFromText(text, 'Imported from Google Doc');
      }
      setStatusMessage({
        type: 'success',
        text: `Successfully imported ${text.length} characters from Google Doc! Generating quiz...`,
      });
    } catch (err: any) {
      setStatusMessage({ type: 'error', text: err.message || 'Failed to import Google Doc.' });
    } finally {
      setIsActionLoading(false);
    }
  };

  // 4. Slides Export
  const executeExportSlides = async () => {
    if (!token || !currentQuiz) return;
    setIsActionLoading(true);
    setStatusMessage(null);
    try {
      soundFx.play('fanfare');
      const res = await exportQuizToGoogleSlides(token, currentQuiz);
      setLastExportedSlides({ url: res.webViewLink, title: res.title });
      setStatusMessage({
        type: 'success',
        text: `Created Google Slides Presentation: "${res.title}"!`,
        link: { url: res.webViewLink, label: 'Open in Google Slides' },
      });
    } catch (err: any) {
      setStatusMessage({ type: 'error', text: err.message || 'Failed to export to Google Slides.' });
    } finally {
      setIsActionLoading(false);
    }
  };

  // 5. Forms Export
  const executeExportForm = async () => {
    if (!token || !currentQuiz) return;
    setIsActionLoading(true);
    setStatusMessage(null);
    try {
      soundFx.play('fanfare');
      const res = await exportQuizToGoogleForm(token, currentQuiz);
      setLastExportedForm({
        responderUri: res.responderUri,
        editUri: res.editUri,
        title: res.title,
      });
      setStatusMessage({
        type: 'success',
        text: `Created Google Form: "${res.title}"!`,
        link: { url: res.editUri, label: 'Edit in Google Forms' },
      });
    } catch (err: any) {
      setStatusMessage({ type: 'error', text: err.message || 'Failed to export to Google Forms.' });
    } finally {
      setIsActionLoading(false);
    }
  };

  // 6. Calendar Event
  const executeAddCalendarEvent = async () => {
    if (!token || !calDate) return;
    setIsActionLoading(true);
    try {
      soundFx.play('click');
      const startDateTime = new Date(`${calDate}T${calTime || '16:00'}:00`).toISOString();
      const endDateTime = new Date(
        new Date(startDateTime).getTime() + 45 * 60 * 1000
      ).toISOString();

      await addStudySessionToCalendar(token, {
        summary: calSummary || 'Quiz-Me! Study Drill',
        description: `Targeting topic: ${currentQuiz?.quiz_title || 'General Syllabus Revision'}.\nGoal: 85%+ Mastery.`,
        startDateTime,
        endDateTime,
      });

      setStatusMessage({
        type: 'success',
        text: `Added study session to Google Calendar for ${calDate} at ${calTime}!`,
      });
      // Refresh list
      listUpcomingCalendarEvents(token).then((e) => setUpcomingEvents(e));
    } catch (err: any) {
      setStatusMessage({ type: 'error', text: err.message || 'Failed to schedule calendar event.' });
    } finally {
      setIsActionLoading(false);
    }
  };

  // 7. Tasks
  const executeAddTask = async () => {
    if (!token || !taskTitle.trim()) return;
    setIsActionLoading(true);
    try {
      soundFx.play('click');
      await addStudyTaskToGoogleTasks(token, {
        title: taskTitle,
        notes: taskNotes || `Spaced revision for ${currentQuiz?.quiz_title || 'Academics'}`,
        dueDaysFromNow: 2,
      });
      setTaskTitle('');
      setTaskNotes('');
      setStatusMessage({ type: 'success', text: 'Task added to your Google Tasks list!' });
      listGoogleTasks(token).then((t) => setTaskList(t));
    } catch (err: any) {
      setStatusMessage({ type: 'error', text: err.message || 'Failed to create Google Task.' });
    } finally {
      setIsActionLoading(false);
    }
  };

  return (
    <div className="w-full max-w-7xl mx-auto py-1 sm:py-2 space-y-6 pb-12">
      {/* Header Banner */}
      <div className="relative overflow-hidden rounded-3xl p-6 sm:p-8 bg-gradient-to-r from-blue-600 via-indigo-600 to-violet-700 text-white shadow-xl border-4 border-black">
        <div className="relative z-10 flex flex-col md:flex-row md:items-center md:justify-between gap-6">
          <div className="space-y-2">
            <div className="inline-flex items-center gap-2 px-3 py-1 bg-white/20 backdrop-blur-sm rounded-full text-xs font-black uppercase tracking-wider text-yellow-300 border border-white/30">
              <Sparkles className="w-4 h-4" /> Google Workspace Unified Hub
            </div>
            <h1 className="text-3xl sm:text-4xl font-black tracking-tight drop-shadow-md">
              Google Workspace Studio
            </h1>
            <p className="text-blue-100 text-sm sm:text-base max-w-2xl font-medium">
              Seamlessly connect Gmail, Google Classroom, Google Slides, Google Docs, Google Forms,
              Calendar, Tasks, and Contacts to power your learning adventure.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row items-center gap-3">
            {!token ? (
              <button
                onClick={handleConnect}
                disabled={isConnecting}
                className="w-full sm:w-auto px-6 py-3 bg-white text-gray-900 hover:bg-yellow-300 font-black rounded-2xl shadow-lg border-3 border-black transition-all flex items-center justify-center gap-3 active:scale-95 disabled:opacity-50 cursor-pointer"
              >
                <svg className="w-5 h-5" viewBox="0 0 48 48">
                  <path
                    fill="#EA4335"
                    d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
                  />
                  <path
                    fill="#4285F4"
                    d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
                  />
                  <path
                    fill="#34A853"
                    d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
                  />
                </svg>
                {isConnecting ? 'Connecting...' : 'Sign in with Google'}
              </button>
            ) : (
              <div className="flex items-center gap-2 bg-black/40 backdrop-blur-md p-2 rounded-2xl border border-white/20">
                <div className="flex items-center gap-2 px-3 py-1">
                  <div className="w-2.5 h-2.5 bg-emerald-400 rounded-full" />
                  <span className="text-xs font-bold text-emerald-300">Workspace Connected</span>
                </div>
                <button
                  onClick={handleDisconnect}
                  className="px-3 py-1.5 bg-red-500/80 hover:bg-red-600 text-white rounded-xl text-xs font-bold flex items-center gap-1 transition"
                  title="Disconnect Workspace"
                >
                  <LogOut className="w-3.5 h-3.5" /> Disconnect
                </button>
              </div>
            )}
          </div>
        </div>

        {authError && (
          <div className="mt-4 p-3 bg-red-600/90 text-white rounded-xl text-xs font-bold flex items-center gap-2 border border-red-300">
            <AlertCircle className="w-4 h-4 shrink-0" />
            {authError}
          </div>
        )}
      </div>

      {/* Status Notice */}
      {statusMessage && (
        <div
          className={`p-4 rounded-2xl border-3 border-black flex items-center justify-between gap-4 font-bold text-sm shadow-md transition-all ${
            statusMessage.type === 'success'
              ? 'bg-green-100 text-green-900 border-green-600'
              : statusMessage.type === 'error'
              ? 'bg-red-100 text-red-900 border-red-600'
              : 'bg-blue-100 text-blue-900 border-blue-600'
          }`}
        >
          <div className="flex items-center gap-2">
            {statusMessage.type === 'success' ? (
              <CheckCircle2 className="w-5 h-5 text-green-600 shrink-0" />
            ) : (
              <AlertCircle className="w-5 h-5 text-red-600 shrink-0" />
            )}
            <span>{statusMessage.text}</span>
          </div>
          {statusMessage.link && (
            <a
              href={statusMessage.link.url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-black text-white rounded-xl text-xs font-black hover:bg-gray-800 transition shrink-0"
            >
              {statusMessage.link.label} <ExternalLink className="w-3.5 h-3.5" />
            </a>
          )}
        </div>
      )}

      {/* Tab Navigation */}
      <div className="flex flex-wrap gap-2 p-1.5 bg-gray-100 dark:bg-gray-800/80 rounded-2xl border-2 border-black">
        {[
          { id: 'gmail' as WorkspaceTab, label: 'Gmail', icon: Mail, color: 'text-red-500' },
          { id: 'classroom' as WorkspaceTab, label: 'Google Classroom', icon: GraduationCap, color: 'text-emerald-500' },
          { id: 'docs' as WorkspaceTab, label: 'Google Docs', icon: FileText, color: 'text-blue-500' },
          { id: 'slides' as WorkspaceTab, label: 'Google Slides', icon: Layout, color: 'text-amber-500' },
          { id: 'forms' as WorkspaceTab, label: 'Google Forms', icon: FileCheck, color: 'text-purple-500' },
          { id: 'calendar' as WorkspaceTab, label: 'Calendar', icon: Calendar, color: 'text-blue-600' },
          { id: 'tasks' as WorkspaceTab, label: 'Google Tasks', icon: CheckSquare, color: 'text-sky-500' },
          { id: 'contacts' as WorkspaceTab, label: 'Contacts', icon: Users, color: 'text-indigo-500' },
        ].map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => {
                soundFx.play('click');
                setActiveTab(tab.id);
              }}
              className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-black transition-all cursor-pointer ${
                isActive
                  ? 'bg-black text-white shadow-md scale-102 border-2 border-black'
                  : 'text-gray-700 dark:text-gray-300 hover:bg-white/60 dark:hover:bg-gray-700'
              }`}
            >
              <Icon className={`w-4 h-4 ${tab.color}`} />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* Main Feature Panels */}
      {!token ? (
        <div className="bg-white dark:bg-gray-800 rounded-3xl p-8 border-3 border-black text-center space-y-4 shadow-lg">
          <div className="w-16 h-16 bg-blue-100 dark:bg-blue-900/40 rounded-2xl flex items-center justify-center mx-auto border-2 border-black text-blue-600">
            <Lock className="w-8 h-8" />
          </div>
          <h2 className="text-2xl font-black">Google Workspace Integration Required</h2>
          <p className="text-gray-600 dark:text-gray-300 text-sm max-w-md mx-auto">
            Connect your Google account above to unlock automated emailing of study certificates,
            1-click assignment creation in Google Classroom, and direct export to Google Docs, Slides, and Forms.
          </p>
          <button
            onClick={handleConnect}
            className="px-6 py-3 bg-blue-600 hover:bg-blue-700 text-white font-black rounded-2xl shadow-md border-2 border-black inline-flex items-center gap-2 transition"
          >
            <Sparkles className="w-4 h-4" /> Connect Workspace with Google
          </button>
        </div>
      ) : (
        <div className="space-y-6">
          {/* TAB 1: GMAIL */}
          {activeTab === 'gmail' && (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              <div className="lg:col-span-2 bg-white dark:bg-gray-800 rounded-3xl p-6 border-3 border-black shadow-md space-y-4">
                <div className="flex items-center justify-between pb-3 border-b-2 border-gray-100 dark:border-gray-700">
                  <div className="flex items-center gap-2">
                    <Mail className="w-6 h-6 text-red-500" />
                    <h3 className="text-lg font-black">Email Study Report & Certificate</h3>
                  </div>
                  <span className="text-xs bg-red-100 dark:bg-red-900/40 text-red-700 dark:text-red-300 font-bold px-2.5 py-1 rounded-full border border-red-300">
                    Gmail API
                  </span>
                </div>

                <div className="space-y-3">
                  <div>
                    <label className="block text-xs font-bold text-gray-500 uppercase tracking-wider mb-1">
                      Recipient Email (Student, Parent, or Teacher)
                    </label>
                    <input
                      type="email"
                      value={emailTo}
                      onChange={(e) => setEmailTo(e.target.value)}
                      placeholder="e.g. parent@example.com, teacher@school.edu"
                      className="w-full px-4 py-2.5 rounded-xl border-2 border-black dark:bg-gray-700 text-sm font-medium focus:ring-2 focus:ring-blue-500"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-gray-500 uppercase tracking-wider mb-1">
                      Email Subject
                    </label>
                    <input
                      type="text"
                      value={emailSubject}
                      onChange={(e) => setEmailSubject(e.target.value)}
                      className="w-full px-4 py-2.5 rounded-xl border-2 border-black dark:bg-gray-700 text-sm font-medium"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-gray-500 uppercase tracking-wider mb-1">
                      Message Body
                    </label>
                    <textarea
                      rows={7}
                      value={emailBody}
                      onChange={(e) => setEmailBody(e.target.value)}
                      className="w-full px-4 py-2.5 rounded-xl border-2 border-black dark:bg-gray-700 text-xs sm:text-sm font-mono leading-relaxed"
                    />
                  </div>

                  <button
                    onClick={executeSendEmail}
                    disabled={isActionLoading || !emailTo.trim()}
                    className="w-full py-3 bg-red-500 hover:bg-red-600 text-white font-black rounded-2xl border-2 border-black shadow-md flex items-center justify-center gap-2 transition cursor-pointer disabled:opacity-50"
                  >
                    <Send className="w-4 h-4" />
                    {isActionLoading ? 'Sending via Gmail...' : 'Send Email via Gmail'}
                  </button>
                </div>
              </div>

              {/* Recent Inbound Messages */}
              <div className="bg-white dark:bg-gray-800 rounded-3xl p-6 border-3 border-black shadow-md space-y-4">
                <div className="flex items-center justify-between">
                  <h4 className="text-sm font-black uppercase text-gray-500">Recent Messages</h4>
                  <button
                    onClick={() => {
                      if (token) {
                        setIsLoadingEmails(true);
                        listRecentGmailMessages(token).then(setRecentEmails).finally(() => setIsLoadingEmails(false));
                      }
                    }}
                    className="p-1.5 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-lg text-gray-500"
                    title="Refresh Gmail"
                  >
                    <RefreshCw className={`w-4 h-4 ${isLoadingEmails ? 'animate-spin' : ''}`} />
                  </button>
                </div>

                <div className="space-y-2.5">
                  {recentEmails.length === 0 ? (
                    <p className="text-xs text-gray-400 italic">No recent messages retrieved.</p>
                  ) : (
                    recentEmails.map((msg) => (
                      <div
                        key={msg.id}
                        className="p-3 bg-gray-50 dark:bg-gray-700/50 rounded-xl border border-gray-200 dark:border-gray-600 text-xs space-y-1"
                      >
                        <div className="font-bold truncate text-gray-900 dark:text-gray-100">
                          {msg.subject || 'No Subject'}
                        </div>
                        <div className="text-gray-500 dark:text-gray-400 truncate">
                          From: {msg.from}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: GOOGLE CLASSROOM */}
          {activeTab === 'classroom' && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {/* Assignment Publisher */}
              <div className="bg-white dark:bg-gray-800 rounded-3xl p-6 border-3 border-black shadow-md space-y-4">
                <div className="flex items-center justify-between pb-3 border-b-2 border-gray-100 dark:border-gray-700">
                  <div className="flex items-center gap-2">
                    <GraduationCap className="w-6 h-6 text-emerald-500" />
                    <h3 className="text-lg font-black">Publish to Google Classroom</h3>
                  </div>
                  <span className="text-xs bg-emerald-100 dark:bg-emerald-900/40 text-emerald-700 dark:text-emerald-300 font-bold px-2.5 py-1 rounded-full border border-emerald-300">
                    Classroom API
                  </span>
                </div>

                <div className="space-y-3">
                  <div>
                    <label className="block text-xs font-bold text-gray-500 uppercase tracking-wider mb-1">
                      Select Target Course
                    </label>
                    <select
                      value={selectedCourseId}
                      onChange={(e) => setSelectedCourseId(e.target.value)}
                      className="w-full px-4 py-2.5 rounded-xl border-2 border-black dark:bg-gray-700 text-sm font-bold"
                    >
                      {courses.length === 0 ? (
                        <option value="">No active Google Classroom courses found</option>
                      ) : (
                        courses.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.name} {c.section ? `(${c.section})` : ''}
                          </option>
                        ))
                      )}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-gray-500 uppercase tracking-wider mb-1">
                      Assignment Title
                    </label>
                    <input
                      type="text"
                      value={assignmentTitle}
                      onChange={(e) => setAssignmentTitle(e.target.value)}
                      className="w-full px-4 py-2.5 rounded-xl border-2 border-black dark:bg-gray-700 text-sm font-medium"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-gray-500 uppercase tracking-wider mb-1">
                      Max Points
                    </label>
                    <input
                      type="number"
                      value={assignmentPoints}
                      onChange={(e) => setAssignmentPoints(Number(e.target.value))}
                      className="w-full px-4 py-2.5 rounded-xl border-2 border-black dark:bg-gray-700 text-sm font-medium"
                    />
                  </div>

                  <button
                    onClick={executeCreateAssignment}
                    disabled={isActionLoading || courses.length === 0 || !selectedCourseId}
                    className="w-full py-3 bg-emerald-500 hover:bg-emerald-600 text-white font-black rounded-2xl border-2 border-black shadow-md flex items-center justify-center gap-2 transition cursor-pointer disabled:opacity-50"
                  >
                    <Plus className="w-4 h-4" />
                    {isActionLoading ? 'Creating Assignment...' : 'Create Google Classroom Assignment'}
                  </button>
                </div>
              </div>

              {/* Stream Announcements */}
              <div className="bg-white dark:bg-gray-800 rounded-3xl p-6 border-3 border-black shadow-md space-y-4">
                <div className="flex items-center justify-between pb-3 border-b-2 border-gray-100 dark:border-gray-700">
                  <div className="flex items-center gap-2">
                    <Share2 className="w-6 h-6 text-emerald-600" />
                    <h3 className="text-lg font-black">Post Stream Announcement</h3>
                  </div>
                </div>

                <p className="text-xs text-gray-500">
                  Share study reminders, flashcard links, or exam dates directly with your students on the Google Classroom stream.
                </p>

                <textarea
                  rows={4}
                  value={announcementText}
                  onChange={(e) => setAnnouncementText(e.target.value)}
                  placeholder="e.g. Hello class! Practice this week's biology quiz before Friday to prepare for the midterm exam."
                  className="w-full px-4 py-2.5 rounded-xl border-2 border-black dark:bg-gray-700 text-sm font-medium"
                />

                <button
                  onClick={executePostAnnouncement}
                  disabled={isActionLoading || !announcementText.trim() || !selectedCourseId}
                  className="w-full py-2.5 bg-black hover:bg-gray-800 text-white font-black rounded-xl border-2 border-black text-xs transition disabled:opacity-50"
                >
                  Post Announcement
                </button>
              </div>
            </div>
          )}

          {/* TAB 3: GOOGLE DOCS */}
          {activeTab === 'docs' && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {/* Export to Doc */}
              <div className="bg-white dark:bg-gray-800 rounded-3xl p-6 border-3 border-black shadow-md space-y-4">
                <div className="flex items-center justify-between pb-3 border-b-2 border-gray-100 dark:border-gray-700">
                  <div className="flex items-center gap-2">
                    <FileText className="w-6 h-6 text-blue-500" />
                    <h3 className="text-lg font-black">Export to Google Doc</h3>
                  </div>
                  <span className="text-xs bg-blue-100 dark:bg-blue-900/40 text-blue-700 dark:text-blue-300 font-bold px-2.5 py-1 rounded-full border border-blue-300">
                    Docs API
                  </span>
                </div>

                <p className="text-xs text-gray-600 dark:text-gray-300">
                  Generates an academic study guide document in Google Docs with executive summaries, core vocabulary definitions, exam questions, and tear-away teacher mark schemes.
                </p>

                <button
                  onClick={executeExportDoc}
                  disabled={isActionLoading || !currentQuiz}
                  className="w-full py-3 bg-blue-600 hover:bg-blue-700 text-white font-black rounded-2xl border-2 border-black shadow-md flex items-center justify-center gap-2 transition cursor-pointer disabled:opacity-50"
                >
                  <FileText className="w-4 h-4" />
                  {isActionLoading ? 'Generating Google Doc...' : 'Export Current Quiz to Google Doc'}
                </button>

                {lastExportedDoc && (
                  <div className="p-3 bg-blue-50 dark:bg-blue-950/40 rounded-xl border border-blue-200 flex items-center justify-between">
                    <span className="text-xs font-bold text-blue-900 dark:text-blue-200 truncate">
                      {lastExportedDoc.title}
                    </span>
                    <a
                      href={lastExportedDoc.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-3 py-1 bg-blue-600 text-white text-xs font-bold rounded-lg hover:bg-blue-700"
                    >
                      Open Doc
                    </a>
                  </div>
                )}
              </div>

              {/* Import from Doc */}
              <div className="bg-white dark:bg-gray-800 rounded-3xl p-6 border-3 border-black shadow-md space-y-4">
                <div className="flex items-center justify-between pb-3 border-b-2 border-gray-100 dark:border-gray-700">
                  <div className="flex items-center gap-2">
                    <FolderOpen className="w-6 h-6 text-indigo-500" />
                    <h3 className="text-lg font-black">Import from Google Doc</h3>
                  </div>
                </div>

                <div className="space-y-2">
                  <label className="block text-xs font-bold text-gray-500 uppercase tracking-wider">
                    Google Doc URL or Document ID
                  </label>
                  <input
                    type="text"
                    value={docImportUrl}
                    onChange={(e) => setDocImportUrl(e.target.value)}
                    placeholder="https://docs.google.com/document/d/... or ID"
                    className="w-full px-4 py-2.5 rounded-xl border-2 border-black dark:bg-gray-700 text-sm font-medium"
                  />
                  <button
                    onClick={() => executeImportDoc()}
                    disabled={isActionLoading || !docImportUrl.trim()}
                    className="w-full py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white font-bold rounded-xl border-2 border-black text-xs transition disabled:opacity-50"
                  >
                    Import & Generate Quiz
                  </button>
                </div>

                {recentDocs.length > 0 && (
                  <div className="pt-2 border-t border-gray-200 dark:border-gray-700 space-y-2">
                    <span className="text-xs font-bold text-gray-400 uppercase">Recent Google Docs:</span>
                    <div className="space-y-1 max-h-36 overflow-y-auto">
                      {recentDocs.slice(0, 4).map((d) => (
                        <div
                          key={d.id}
                          onClick={() => executeImportDoc(d.id)}
                          className="p-2 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-lg text-xs flex items-center justify-between cursor-pointer border border-transparent hover:border-black"
                        >
                          <span className="truncate font-medium">{d.name}</span>
                          <ArrowRight className="w-3.5 h-3.5 text-gray-400" />
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 4: GOOGLE SLIDES */}
          {activeTab === 'slides' && (
            <div className="bg-white dark:bg-gray-800 rounded-3xl p-6 border-3 border-black shadow-md space-y-4">
              <div className="flex items-center justify-between pb-3 border-b-2 border-gray-100 dark:border-gray-700">
                <div className="flex items-center gap-2">
                  <Layout className="w-6 h-6 text-amber-500" />
                  <h3 className="text-lg font-black">Export to Interactive Google Slides</h3>
                </div>
                <span className="text-xs bg-amber-100 dark:bg-amber-900/40 text-amber-700 dark:text-amber-300 font-bold px-2.5 py-1 rounded-full border border-amber-300">
                  Slides API
                </span>
              </div>

              <p className="text-sm text-gray-600 dark:text-gray-300">
                Automatically builds a classroom slide presentation in Google Slides with title slides, formatted question slides, and flip/reveal answer slides with explanations.
              </p>

              <button
                onClick={executeExportSlides}
                disabled={isActionLoading || !currentQuiz}
                className="w-full sm:w-auto px-8 py-3 bg-amber-500 hover:bg-amber-600 text-white font-black rounded-2xl border-2 border-black shadow-md inline-flex items-center gap-2 transition cursor-pointer disabled:opacity-50"
              >
                <Layout className="w-4 h-4" />
                {isActionLoading ? 'Creating Slide Deck...' : 'Export to Google Slides'}
              </button>

              {lastExportedSlides && (
                <div className="p-4 bg-amber-50 dark:bg-amber-950/40 rounded-2xl border-2 border-amber-300 flex items-center justify-between">
                  <div className="space-y-0.5">
                    <div className="text-sm font-bold text-amber-950 dark:text-amber-100">
                      {lastExportedSlides.title}
                    </div>
                    <div className="text-xs text-amber-700 dark:text-amber-300">
                      Slides created in your Google Drive
                    </div>
                  </div>
                  <a
                    href={lastExportedSlides.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-4 py-2 bg-black text-white text-xs font-black rounded-xl hover:bg-gray-800 flex items-center gap-1.5"
                  >
                    Open in Google Slides <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                </div>
              )}
            </div>
          )}

          {/* TAB 5: GOOGLE FORMS */}
          {activeTab === 'forms' && (
            <div className="bg-white dark:bg-gray-800 rounded-3xl p-6 border-3 border-black shadow-md space-y-4">
              <div className="flex items-center justify-between pb-3 border-b-2 border-gray-100 dark:border-gray-700">
                <div className="flex items-center gap-2">
                  <FileCheck className="w-6 h-6 text-purple-500" />
                  <h3 className="text-lg font-black">Export to Google Form</h3>
                </div>
                <span className="text-xs bg-purple-100 dark:bg-purple-900/40 text-purple-700 dark:text-purple-300 font-bold px-2.5 py-1 rounded-full border border-purple-300">
                  Forms API
                </span>
              </div>

              <p className="text-sm text-gray-600 dark:text-gray-300">
                Turns this quiz into a Google Form with multiple choice radio items, required answers, and hints.
              </p>

              <button
                onClick={executeExportForm}
                disabled={isActionLoading || !currentQuiz}
                className="w-full sm:w-auto px-8 py-3 bg-purple-600 hover:bg-purple-700 text-white font-black rounded-2xl border-2 border-black shadow-md inline-flex items-center gap-2 transition cursor-pointer disabled:opacity-50"
              >
                <FileCheck className="w-4 h-4" />
                {isActionLoading ? 'Building Google Form...' : 'Export to Google Forms'}
              </button>

              {lastExportedForm && (
                <div className="p-4 bg-purple-50 dark:bg-purple-950/40 rounded-2xl border-2 border-purple-300 space-y-2">
                  <div className="text-sm font-bold text-purple-950 dark:text-purple-100">
                    Form Generated: {lastExportedForm.title}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <a
                      href={lastExportedForm.responderUri}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-4 py-2 bg-purple-600 text-white text-xs font-black rounded-xl hover:bg-purple-700 flex items-center gap-1.5"
                    >
                      Student Form Link <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                    <a
                      href={lastExportedForm.editUri}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-4 py-2 bg-black text-white text-xs font-black rounded-xl hover:bg-gray-800 flex items-center gap-1.5"
                    >
                      Edit Form in Google <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* TAB 6: GOOGLE CALENDAR */}
          {activeTab === 'calendar' && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div className="bg-white dark:bg-gray-800 rounded-3xl p-6 border-3 border-black shadow-md space-y-4">
                <div className="flex items-center justify-between pb-3 border-b-2 border-gray-100 dark:border-gray-700">
                  <div className="flex items-center gap-2">
                    <Calendar className="w-6 h-6 text-blue-600" />
                    <h3 className="text-lg font-black">Schedule Study Event</h3>
                  </div>
                  <span className="text-xs bg-blue-100 text-blue-800 font-bold px-2.5 py-1 rounded-full border border-blue-300">
                    Calendar API
                  </span>
                </div>

                <div className="space-y-3">
                  <div>
                    <label className="block text-xs font-bold text-gray-500 uppercase tracking-wider mb-1">
                      Event Summary
                    </label>
                    <input
                      type="text"
                      value={calSummary}
                      onChange={(e) => setCalSummary(e.target.value)}
                      className="w-full px-4 py-2.5 rounded-xl border-2 border-black dark:bg-gray-700 text-sm font-medium"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-bold text-gray-500 uppercase tracking-wider mb-1">
                        Date
                      </label>
                      <input
                        type="date"
                        value={calDate}
                        onChange={(e) => setCalDate(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl border-2 border-black dark:bg-gray-700 text-sm font-medium"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-gray-500 uppercase tracking-wider mb-1">
                        Time
                      </label>
                      <input
                        type="time"
                        value={calTime}
                        onChange={(e) => setCalTime(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl border-2 border-black dark:bg-gray-700 text-sm font-medium"
                      />
                    </div>
                  </div>

                  <button
                    onClick={executeAddCalendarEvent}
                    disabled={isActionLoading || !calDate}
                    className="w-full py-3 bg-blue-600 hover:bg-blue-700 text-white font-black rounded-2xl border-2 border-black shadow-md flex items-center justify-center gap-2 transition cursor-pointer disabled:opacity-50"
                  >
                    <Calendar className="w-4 h-4" />
                    {isActionLoading ? 'Adding Event...' : 'Add to Google Calendar'}
                  </button>
                </div>
              </div>

              <div className="bg-white dark:bg-gray-800 rounded-3xl p-6 border-3 border-black shadow-md space-y-4">
                <h4 className="text-sm font-black uppercase text-gray-500">Upcoming Calendar Events</h4>
                <div className="space-y-2">
                  {upcomingEvents.length === 0 ? (
                    <p className="text-xs text-gray-400 italic">No upcoming events scheduled.</p>
                  ) : (
                    upcomingEvents.map((evt) => (
                      <div
                        key={evt.id}
                        className="p-3 bg-blue-50/50 dark:bg-gray-700/50 rounded-xl border border-blue-200 dark:border-gray-600 text-xs space-y-1"
                      >
                        <div className="font-bold text-gray-900 dark:text-gray-100">{evt.summary}</div>
                        <div className="text-gray-500 text-[11px]">
                          {evt.start?.dateTime ? new Date(evt.start.dateTime).toLocaleString() : 'All day'}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          )}

          {/* TAB 7: GOOGLE TASKS */}
          {activeTab === 'tasks' && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div className="bg-white dark:bg-gray-800 rounded-3xl p-6 border-3 border-black shadow-md space-y-4">
                <div className="flex items-center justify-between pb-3 border-b-2 border-gray-100 dark:border-gray-700">
                  <div className="flex items-center gap-2">
                    <CheckSquare className="w-6 h-6 text-sky-500" />
                    <h3 className="text-lg font-black">Add Study Checklist Task</h3>
                  </div>
                  <span className="text-xs bg-sky-100 text-sky-800 font-bold px-2.5 py-1 rounded-full border border-sky-300">
                    Tasks API
                  </span>
                </div>

                <div className="space-y-3">
                  <div>
                    <label className="block text-xs font-bold text-gray-500 uppercase tracking-wider mb-1">
                      Task Title
                    </label>
                    <input
                      type="text"
                      value={taskTitle}
                      onChange={(e) => setTaskTitle(e.target.value)}
                      placeholder="e.g. Master Photosynthesis Light Reactions"
                      className="w-full px-4 py-2.5 rounded-xl border-2 border-black dark:bg-gray-700 text-sm font-medium"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-gray-500 uppercase tracking-wider mb-1">
                      Notes (Optional)
                    </label>
                    <textarea
                      rows={3}
                      value={taskNotes}
                      onChange={(e) => setTaskNotes(e.target.value)}
                      placeholder="e.g. Review Flashcards, do 10 practice questions."
                      className="w-full px-4 py-2.5 rounded-xl border-2 border-black dark:bg-gray-700 text-sm font-medium"
                    />
                  </div>

                  <button
                    onClick={executeAddTask}
                    disabled={isActionLoading || !taskTitle.trim()}
                    className="w-full py-3 bg-sky-500 hover:bg-sky-600 text-white font-black rounded-2xl border-2 border-black shadow-md flex items-center justify-center gap-2 transition cursor-pointer disabled:opacity-50"
                  >
                    <Plus className="w-4 h-4" />
                    {isActionLoading ? 'Saving Task...' : 'Add to Google Tasks'}
                  </button>
                </div>
              </div>

              <div className="bg-white dark:bg-gray-800 rounded-3xl p-6 border-3 border-black shadow-md space-y-4">
                <h4 className="text-sm font-black uppercase text-gray-500">Active Google Tasks</h4>
                <div className="space-y-2">
                  {taskList.length === 0 ? (
                    <p className="text-xs text-gray-400 italic">No tasks currently pending.</p>
                  ) : (
                    taskList.map((t) => (
                      <div
                        key={t.id || t.title}
                        className="p-3 bg-gray-50 dark:bg-gray-700/50 rounded-xl border border-gray-200 dark:border-gray-600 text-xs flex items-center gap-3"
                      >
                        <div className="w-4 h-4 rounded-md border-2 border-gray-400 shrink-0" />
                        <div className="truncate font-bold text-gray-800 dark:text-gray-200">
                          {t.title}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          )}

          {/* TAB 8: CONTACTS */}
          {activeTab === 'contacts' && (
            <div className="bg-white dark:bg-gray-800 rounded-3xl p-6 border-3 border-black shadow-md space-y-4">
              <div className="flex items-center justify-between pb-3 border-b-2 border-gray-100 dark:border-gray-700">
                <div className="flex items-center gap-2">
                  <Users className="w-6 h-6 text-indigo-500" />
                  <h3 className="text-lg font-black">Google Contacts (Study Buddies & Teachers)</h3>
                </div>
                <span className="text-xs bg-indigo-100 text-indigo-800 font-bold px-2.5 py-1 rounded-full border border-indigo-300">
                  People API
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
                {contacts.length === 0 ? (
                  <p className="text-xs text-gray-400 italic col-span-3">No contacts loaded or found.</p>
                ) : (
                  contacts.map((c) => (
                    <div
                      key={c.resourceName}
                      onClick={() => {
                        setEmailTo(c.email);
                        setActiveTab('gmail');
                        setStatusMessage({
                          type: 'info',
                          text: `Selected ${c.name} (${c.email}) for Gmail delivery!`,
                        });
                      }}
                      className="p-3 bg-slate-50 dark:bg-slate-800/60 rounded-2xl border border-slate-200 dark:border-slate-700 hover:border-indigo-400 flex items-center gap-3 cursor-pointer transition-colors"
                    >
                      {c.photoUrl ? (
                        <img src={c.photoUrl} alt={c.name} className="w-10 h-10 rounded-full border border-slate-300 dark:border-slate-700" />
                      ) : (
                        <div className="w-10 h-10 rounded-full bg-indigo-100 dark:bg-indigo-900 text-indigo-600 font-black flex items-center justify-center text-sm border border-indigo-200 dark:border-indigo-800">
                          {c.name.charAt(0).toUpperCase()}
                        </div>
                      )}
                      <div className="truncate">
                        <div className="text-xs font-black truncate">{c.name}</div>
                        <div className="text-[11px] text-slate-500 truncate">{c.email}</div>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Confirmation Modal for Mutating/Sending Actions */}
      {confirmDialog && confirmDialog.isOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-150">
          <div className="bg-white dark:bg-slate-900 rounded-3xl p-6 sm:p-8 max-w-md w-full border border-slate-200 dark:border-slate-800 shadow-2xl space-y-4">
            <div className="w-12 h-12 bg-amber-100 text-amber-600 rounded-2xl flex items-center justify-center border border-amber-200">
              <AlertCircle className="w-6 h-6" />
            </div>
            <h3 className="text-xl font-black text-gray-900 dark:text-white">
              {confirmDialog.title}
            </h3>
            <p className="text-sm text-gray-600 dark:text-gray-300 font-medium">
              {confirmDialog.description}
            </p>
            <div className="flex gap-3 pt-2">
              <button
                onClick={() => setConfirmDialog(null)}
                className="flex-1 py-2.5 bg-gray-200 dark:bg-gray-700 hover:bg-gray-300 font-bold rounded-xl text-xs sm:text-sm text-gray-800 dark:text-gray-200 border-2 border-black transition cursor-pointer"
              >
                Cancel
              </button>
              <button
                onClick={confirmDialog.onConfirm}
                className="flex-1 py-2.5 bg-black hover:bg-gray-800 font-black rounded-xl text-xs sm:text-sm text-white border-2 border-black transition shadow-md cursor-pointer"
              >
                {confirmDialog.confirmLabel}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
