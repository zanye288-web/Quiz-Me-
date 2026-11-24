import {
  GoogleAuthProvider,
  signInWithPopup,
  onAuthStateChanged,
  User,
  signOut,
} from 'firebase/auth';
import { auth } from '../lib/firebase';
import { QuizResponse, UserStats } from '../types/quiz';

/**
 * SCOPES array containing Google Workspace scopes:
 * - Gmail
 * - Google Classroom
 * - Google Slides
 * - Google Docs
 * - Google Drive
 * - Google Forms
 * - Contacts / People
 * - Google Calendar
 * - Google Tasks
 */
export const WORKSPACE_SCOPES = [
  'https://mail.google.com/',
  'https://www.googleapis.com/auth/gmail.send',
  'https://www.googleapis.com/auth/gmail.readonly',
  'https://www.googleapis.com/auth/gmail.compose',
  'https://www.googleapis.com/auth/classroom.courses',
  'https://www.googleapis.com/auth/classroom.courses.readonly',
  'https://www.googleapis.com/auth/classroom.coursework.students',
  'https://www.googleapis.com/auth/classroom.coursework.me',
  'https://www.googleapis.com/auth/classroom.announcements',
  'https://www.googleapis.com/auth/classroom.rosters.readonly',
  'https://www.googleapis.com/auth/documents',
  'https://www.googleapis.com/auth/documents.readonly',
  'https://www.googleapis.com/auth/presentations',
  'https://www.googleapis.com/auth/presentations.readonly',
  'https://www.googleapis.com/auth/drive.file',
  'https://www.googleapis.com/auth/drive.readonly',
  'https://www.googleapis.com/auth/forms.body',
  'https://www.googleapis.com/auth/forms.body.readonly',
  'https://www.googleapis.com/auth/contacts',
  'https://www.googleapis.com/auth/contacts.readonly',
  'https://www.googleapis.com/auth/calendar',
  'https://www.googleapis.com/auth/calendar.events',
  'https://www.googleapis.com/auth/tasks',
  'https://www.googleapis.com/auth/tasks.readonly',
];

// In-memory token cache (NEVER stored in localStorage or sessionStorage)
let cachedAccessToken: string | null = null;
let isSigningIn = false;

// Google Auth Provider configured with Workspace scopes
const workspaceProvider = new GoogleAuthProvider();
WORKSPACE_SCOPES.forEach((scope) => workspaceProvider.addScope(scope));
workspaceProvider.setCustomParameters({ prompt: 'consent select_account' });

/**
 * Initialize Auth state listener to clear token when user signs out
 */
export const initWorkspaceAuth = (
  onAuthSuccess?: (user: User, token: string) => void,
  onAuthFailure?: () => void
) => {
  return onAuthStateChanged(auth, async (user: User | null) => {
    if (user) {
      if (cachedAccessToken) {
        if (onAuthSuccess) onAuthSuccess(user, cachedAccessToken);
      } else if (!isSigningIn) {
        cachedAccessToken = null;
        if (onAuthFailure) onAuthFailure();
      }
    } else {
      cachedAccessToken = null;
      if (onAuthFailure) onAuthFailure();
    }
  });
};

/**
 * Sign in with Google requesting Workspace permissions
 */
export const signInWithWorkspace = async (): Promise<{ user: User; accessToken: string } | null> => {
  try {
    isSigningIn = true;
    const result = await signInWithPopup(auth, workspaceProvider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (!credential?.accessToken) {
      throw new Error('Failed to retrieve access token from Google Workspace credentials.');
    }
    cachedAccessToken = credential.accessToken;
    return { user: result.user, accessToken: cachedAccessToken };
  } catch (error: any) {
    console.error('Workspace Google sign-in error:', error);
    throw error;
  } finally {
    isSigningIn = false;
  }
};

/**
 * Retrieve current in-memory cached access token
 */
export const getWorkspaceAccessToken = (): string | null => {
  return cachedAccessToken;
};

/**
 * Manually set or clear cached token in memory
 */
export const setWorkspaceAccessToken = (token: string | null) => {
  cachedAccessToken = token;
};

/**
 * Log out from Workspace
 */
export const logoutWorkspace = async () => {
  await signOut(auth);
  cachedAccessToken = null;
};

// ==========================================
// 1. GMAIL API INTEGRATION
// ==========================================

export interface GmailMessageSummary {
  id: string;
  threadId: string;
  snippet?: string;
  subject?: string;
  from?: string;
  date?: string;
}

export async function listRecentGmailMessages(
  token: string,
  maxResults = 8
): Promise<GmailMessageSummary[]> {
  const url = `https://gmail.googleapis.com/gmail/v1/users/me/messages?maxResults=${maxResults}`;
  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error?.message || `Gmail API error (${res.status})`);
  }
  const data = await res.json();
  const messages: GmailMessageSummary[] = [];

  if (Array.isArray(data.messages)) {
    for (const item of data.messages.slice(0, 5)) {
      try {
        const detailRes = await fetch(
          `https://gmail.googleapis.com/gmail/v1/users/me/messages/${item.id}?format=metadata&metadataHeaders=Subject&metadataHeaders=From&metadataHeaders=Date`,
          { headers: { Authorization: `Bearer ${token}` } }
        );
        if (detailRes.ok) {
          const detail = await detailRes.json();
          const headers = detail.payload?.headers || [];
          const subject = headers.find((h: any) => h.name === 'Subject')?.value || 'No Subject';
          const from = headers.find((h: any) => h.name === 'From')?.value || 'Unknown Sender';
          const date = headers.find((h: any) => h.name === 'Date')?.value || '';
          messages.push({
            id: item.id,
            threadId: item.threadId,
            snippet: detail.snippet,
            subject,
            from,
            date,
          });
        }
      } catch {
        messages.push({ id: item.id, threadId: item.threadId });
      }
    }
  }

  return messages;
}

export async function sendEmailViaGmail(
  token: string,
  params: {
    to: string;
    subject: string;
    bodyText: string;
    htmlBody?: string;
  }
): Promise<{ id: string; threadId: string }> {
  const boundary = '==_mimepart_' + Date.now().toString(36);
  const emailLines = [
    `To: ${params.to}`,
    `Subject: =?utf-8?B?${btoa(unescape(encodeURIComponent(params.subject)))}?=`,
    'MIME-Version: 1.0',
    `Content-Type: multipart/alternative; boundary="${boundary}"`,
    '',
    `--${boundary}`,
    'Content-Type: text/plain; charset="UTF-8"',
    'Content-Transfer-Encoding: 7bit',
    '',
    params.bodyText,
    '',
    `--${boundary}`,
    'Content-Type: text/html; charset="UTF-8"',
    'Content-Transfer-Encoding: 7bit',
    '',
    params.htmlBody || `<p>${params.bodyText.replace(/\n/g, '<br/>')}</p>`,
    '',
    `--${boundary}--`,
  ];

  const rawMessage = emailLines.join('\r\n');
  const encodedMessage = btoa(unescape(encodeURIComponent(rawMessage)))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');

  const res = await fetch('https://gmail.googleapis.com/gmail/v1/users/me/messages/send', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ raw: encodedMessage }),
  });

  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error?.message || `Failed to send email (${res.status})`);
  }

  return res.json();
}

// ==========================================
// 2. GOOGLE CLASSROOM API INTEGRATION
// ==========================================

export interface ClassroomCourse {
  id: string;
  name: string;
  section?: string;
  descriptionHeading?: string;
  room?: string;
  alternateLink?: string;
  courseState?: string;
  enrollmentCode?: string;
}

export interface ClassroomCourseWork {
  id: string;
  courseId: string;
  title: string;
  description?: string;
  state?: string;
  alternateLink?: string;
  maxPoints?: number;
  dueDate?: { year: number; month: number; day: number };
  dueTime?: { hours: number; minutes: number };
}

export async function listClassroomCourses(token: string): Promise<ClassroomCourse[]> {
  const res = await fetch('https://classroom.googleapis.com/v1/courses?courseStates=ACTIVE', {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error?.message || `Failed to load Classroom courses (${res.status})`);
  }
  const data = await res.json();
  return data.courses || [];
}

export async function listCourseWork(token: string, courseId: string): Promise<ClassroomCourseWork[]> {
  const res = await fetch(`https://classroom.googleapis.com/v1/courses/${courseId}/courseWork`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error?.message || `Failed to load coursework (${res.status})`);
  }
  const data = await res.json();
  return data.courseWork || [];
}

export async function createClassroomAssignment(
  token: string,
  courseId: string,
  params: {
    title: string;
    description: string;
    maxPoints?: number;
    quizUrl?: string;
  }
): Promise<ClassroomCourseWork> {
  const payload: Record<string, any> = {
    title: params.title,
    description: params.description,
    workType: 'ASSIGNMENT',
    state: 'PUBLISHED',
    maxPoints: params.maxPoints || 100,
  };

  if (params.quizUrl) {
    payload.materials = [
      {
        link: {
          url: params.quizUrl,
          title: 'Quiz-Me! Interactive Assessment',
        },
      },
    ];
  }

  const res = await fetch(`https://classroom.googleapis.com/v1/courses/${courseId}/courseWork`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
  });

  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error?.message || `Failed to create Classroom assignment (${res.status})`);
  }

  return res.json();
}

export async function postClassroomAnnouncement(
  token: string,
  courseId: string,
  text: string
): Promise<any> {
  const res = await fetch(`https://classroom.googleapis.com/v1/courses/${courseId}/announcements`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      text,
      state: 'PUBLISHED',
    }),
  });

  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error?.message || `Failed to post announcement (${res.status})`);
  }

  return res.json();
}

// ==========================================
// 3. GOOGLE DOCS API INTEGRATION
// ==========================================

export interface GoogleDocExportResult {
  documentId: string;
  title: string;
  webViewLink: string;
}

export async function exportQuizToGoogleDoc(
  token: string,
  quiz: QuizResponse,
  stats?: UserStats
): Promise<GoogleDocExportResult> {
  const createRes = await fetch('https://docs.googleapis.com/v1/documents', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      title: `Quiz-Me! Study Guide - ${quiz.quiz_title}`,
    }),
  });

  if (!createRes.ok) {
    const err = await createRes.json().catch(() => ({}));
    throw new Error(err.error?.message || `Docs creation error (${createRes.status})`);
  }

  const docData = await createRes.json();
  const documentId = docData.documentId;

  let text = `QUIZ-ME! ACADEMIC STUDY GUIDE & EXAM MASTER\n`;
  text += `Title: ${quiz.quiz_title}\n`;
  text += `Difficulty: ${quiz.difficulty} | Role: ${quiz.persona || 'Student'}\n`;
  text += `Generated: ${new Date().toLocaleDateString()} | Target Mastery: 85%+\n\n`;

  if (quiz.summary) {
    text += `EXECUTIVE SUMMARY\n${quiz.summary}\n\n`;
  }

  if (quiz.study_guide?.key_takeaways?.length) {
    text += `KEY LEARNING TAKEAWAYS\n`;
    quiz.study_guide.key_takeaways.forEach((k: string, i: number) => {
      text += `  • [${i + 1}] ${k}\n`;
    });
    text += `\n`;
  }

  if (quiz.study_guide?.core_vocabulary?.length) {
    text += `CORE VOCABULARY & DEFINITIONS\n`;
    quiz.study_guide.core_vocabulary.forEach((v: { term: string; definition: string }) => {
      text += `  • ${v.term}: ${v.definition}\n`;
    });
    text += `\n`;
  }

  text += `EXAMINATION QUESTIONS & ASSESSMENTS (${quiz.questions.length} Items)\n\n`;
  quiz.questions.forEach((q, idx) => {
    text += `Q${idx + 1}. [${q.points || 5} pts] ${q.question}\n`;
    if (q.options?.length) {
      const labels = ['A', 'B', 'C', 'D', 'E', 'F'];
      q.options.forEach((opt, oIdx) => {
        text += `    (${labels[oIdx] || oIdx + 1}) ${opt}\n`;
      });
    }
    text += `\n`;
  });

  text += `\n----------------- TEAR-AWAY TEACHER MARK SCHEME -----------------\n\n`;
  quiz.questions.forEach((q, idx) => {
    text += `Q${idx + 1} Answer: ${q.correct_answer}\n`;
    if (q.explanation) {
      text += `Rationale: ${q.explanation}\n`;
    }
    text += `\n`;
  });

  await fetch(`https://docs.googleapis.com/v1/documents/${documentId}:batchUpdate`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      requests: [
        {
          insertText: {
            location: { index: 1 },
            text: text,
          },
        },
      ],
    }),
  }).catch(() => {});

  const webViewLink = `https://docs.google.com/document/d/${documentId}/edit`;

  return {
    documentId,
    title: quiz.quiz_title,
    webViewLink,
  };
}

export async function getGoogleDocContent(token: string, documentId: string): Promise<string> {
  const cleanId = documentId.trim().replace(/^.*\/d\/([a-zA-Z0-9_-]+).*$/, '$1');
  const res = await fetch(`https://docs.googleapis.com/v1/documents/${cleanId}`, {
    headers: { Authorization: `Bearer ${token}` },
  });

  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error?.message || `Failed to fetch Google Doc (${res.status})`);
  }

  const doc = await res.json();
  let extractedText = '';

  if (Array.isArray(doc.body?.content)) {
    for (const elem of doc.body.content) {
      if (elem.paragraph?.elements) {
        for (const pe of elem.paragraph.elements) {
          if (pe.textRun?.content) {
            extractedText += pe.textRun.content;
          }
        }
      }
    }
  }

  return extractedText;
}

// ==========================================
// 4. GOOGLE SLIDES API INTEGRATION
// ==========================================

export interface GoogleSlidesExportResult {
  presentationId: string;
  title: string;
  webViewLink: string;
}

export async function exportQuizToGoogleSlides(
  token: string,
  quiz: QuizResponse
): Promise<GoogleSlidesExportResult> {
  const createRes = await fetch('https://slides.googleapis.com/v1/presentations', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      title: `Quiz-Me! Deck: ${quiz.quiz_title}`,
    }),
  });

  if (!createRes.ok) {
    const err = await createRes.json().catch(() => ({}));
    throw new Error(err.error?.message || `Failed to create Slides presentation (${createRes.status})`);
  }

  const pres = await createRes.json();
  const presentationId = pres.presentationId;
  const requests: any[] = [];

  if (pres.slides && pres.slides[0]?.pageElements) {
    const elements = pres.slides[0].pageElements;
    if (elements[0]?.objectId) {
      requests.push({
        insertText: {
          objectId: elements[0].objectId,
          text: `⚡ ${quiz.quiz_title}`,
        },
      });
    }
  }

  quiz.questions.slice(0, 15).forEach((q, idx) => {
    const slideId = `slide_q_${idx + 1}_${Date.now().toString(36)}`;
    const titleBoxId = `title_${slideId}`;
    const contentBoxId = `content_${slideId}`;

    requests.push({
      createSlide: {
        objectId: slideId,
        slideLayoutReference: { predefinedLayout: 'BLANK' },
      },
    });

    requests.push({
      createShape: {
        objectId: titleBoxId,
        shapeType: 'TEXT_BOX',
        elementProperties: {
          pageObjectId: slideId,
          size: { width: { magnitude: 600, unit: 'PT' }, height: { magnitude: 50, unit: 'PT' } },
          transform: { scaleX: 1, scaleY: 1, translateX: 50, translateY: 30, unit: 'PT' },
        },
      },
    });

    requests.push({
      insertText: {
        objectId: titleBoxId,
        text: `Question ${idx + 1} (${q.points || 5} Points) • ${quiz.difficulty}`,
      },
    });

    requests.push({
      createShape: {
        objectId: contentBoxId,
        shapeType: 'TEXT_BOX',
        elementProperties: {
          pageObjectId: slideId,
          size: { width: { magnitude: 620, unit: 'PT' }, height: { magnitude: 260, unit: 'PT' } },
          transform: { scaleX: 1, scaleY: 1, translateX: 50, translateY: 90, unit: 'PT' },
        },
      },
    });

    let qText = `${q.question}\n\n`;
    if (q.options?.length) {
      const labels = ['A', 'B', 'C', 'D', 'E'];
      q.options.forEach((opt, oIdx) => {
        qText += `[${labels[oIdx] || oIdx + 1}]  ${opt}\n`;
      });
    }

    requests.push({
      insertText: {
        objectId: contentBoxId,
        text: qText,
      },
    });

    const answerSlideId = `slide_ans_${idx + 1}_${Date.now().toString(36)}`;
    const ansBoxId = `ans_text_${answerSlideId}`;

    requests.push({
      createSlide: {
        objectId: answerSlideId,
        slideLayoutReference: { predefinedLayout: 'BLANK' },
      },
    });

    requests.push({
      createShape: {
        objectId: ansBoxId,
        shapeType: 'TEXT_BOX',
        elementProperties: {
          pageObjectId: answerSlideId,
          size: { width: { magnitude: 620, unit: 'PT' }, height: { magnitude: 280, unit: 'PT' } },
          transform: { scaleX: 1, scaleY: 1, translateX: 50, translateY: 60, unit: 'PT' },
        },
      },
    });

    const ansText = `🎯 ANSWER KEY & EXPLANATION — Q${idx + 1}\n\n` +
      `Correct Answer:\n${q.correct_answer}\n\n` +
      `Why it's correct:\n${q.explanation || 'Matches foundational syllabus concepts.'}\n\n` +
      `Pro Tip: ${q.gamified_feedback?.hint || 'Keep active recall sharp!'}`;

    requests.push({
      insertText: {
        objectId: ansBoxId,
        text: ansText,
      },
    });
  });

  if (requests.length > 0) {
    await fetch(`https://slides.googleapis.com/v1/presentations/${presentationId}:batchUpdate`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ requests }),
    }).catch(() => {});
  }

  const webViewLink = `https://docs.google.com/presentation/d/${presentationId}/edit`;

  return {
    presentationId,
    title: quiz.quiz_title,
    webViewLink,
  };
}

// ==========================================
// 5. GOOGLE FORMS API INTEGRATION
// ==========================================

export interface GoogleFormsExportResult {
  formId: string;
  title: string;
  responderUri: string;
  editUri: string;
}

/**
 * Export any Quiz-Me! quiz into a real Google Form with question items
 */
export async function exportQuizToGoogleForm(
  token: string,
  quiz: QuizResponse
): Promise<GoogleFormsExportResult> {
  // 1. Create Google Form
  const createRes = await fetch('https://forms.googleapis.com/v1/forms', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      info: {
        title: `Quiz-Me! Form: ${quiz.quiz_title}`,
        documentTitle: quiz.quiz_title,
      },
    }),
  });

  if (!createRes.ok) {
    const err = await createRes.json().catch(() => ({}));
    throw new Error(err.error?.message || `Failed to create Google Form (${createRes.status})`);
  }

  const form = await createRes.json();
  const formId = form.formId;

  // 2. Add question items via batchUpdate
  const requests: any[] = [];
  quiz.questions.slice(0, 20).forEach((q, index) => {
    if (q.options && q.options.length > 0) {
      requests.push({
        createItem: {
          item: {
            title: `Q${index + 1}. ${q.question}`,
            description: q.explanation ? `Hint: ${q.gamified_feedback?.hint || ''}` : undefined,
            questionItem: {
              question: {
                required: true,
                choiceQuestion: {
                  type: 'RADIO',
                  options: q.options.map((opt) => ({ value: opt })),
                  shuffle: false,
                },
              },
            },
          },
          location: { index },
        },
      });
    } else {
      requests.push({
        createItem: {
          item: {
            title: `Q${index + 1}. ${q.question}`,
            questionItem: {
              question: {
                required: true,
                textQuestion: {
                  paragraph: false,
                },
              },
            },
          },
          location: { index },
        },
      });
    }
  });

  if (requests.length > 0) {
    await fetch(`https://forms.googleapis.com/v1/forms/${formId}:batchUpdate`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ requests }),
    }).catch(() => {});
  }

  const responderUri = form.responderUri || `https://docs.google.com/forms/d/e/${formId}/viewform`;
  const editUri = `https://docs.google.com/forms/d/${formId}/edit`;

  return {
    formId,
    title: quiz.quiz_title,
    responderUri,
    editUri,
  };
}

// ==========================================
// 6. GOOGLE CALENDAR API INTEGRATION
// ==========================================

export interface CalendarEventParams {
  summary: string;
  description: string;
  startDateTime: string; // ISO 8601 string
  endDateTime: string; // ISO 8601 string
}

export async function addStudySessionToCalendar(
  token: string,
  params: CalendarEventParams
): Promise<any> {
  const res = await fetch('https://www.googleapis.com/calendar/v3/calendars/primary/events', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      summary: `📚 Quiz-Me! Study: ${params.summary}`,
      description: params.description,
      start: { dateTime: params.startDateTime },
      end: { dateTime: params.endDateTime },
      reminders: {
        useDefault: false,
        overrides: [
          { method: 'popup', minutes: 10 },
          { method: 'popup', minutes: 60 },
        ],
      },
    }),
  });

  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error?.message || `Failed to create calendar event (${res.status})`);
  }

  return res.json();
}

export async function listUpcomingCalendarEvents(token: string, maxResults = 5): Promise<any[]> {
  const now = new Date().toISOString();
  const url = `https://www.googleapis.com/calendar/v3/calendars/primary/events?timeMin=${encodeURIComponent(
    now
  )}&maxResults=${maxResults}&singleEvents=true&orderBy=startTime`;

  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${token}` },
  });

  if (!res.ok) {
    return [];
  }

  const data = await res.json();
  return data.items || [];
}

// ==========================================
// 7. GOOGLE TASKS API INTEGRATION
// ==========================================

export interface TaskItem {
  id?: string;
  title: string;
  notes?: string;
  due?: string; // RFC 3339 timestamp
  status?: 'needsAction' | 'completed';
}

export async function addStudyTaskToGoogleTasks(
  token: string,
  params: { title: string; notes?: string; dueDaysFromNow?: number }
): Promise<TaskItem> {
  let due: string | undefined;
  if (params.dueDaysFromNow) {
    const d = new Date();
    d.setDate(d.getDate() + params.dueDaysFromNow);
    due = d.toISOString();
  }

  const res = await fetch('https://tasks.googleapis.com/tasks/v1/lists/@default/tasks', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      title: `⚡ ${params.title}`,
      notes: params.notes || 'Created via Quiz-Me! Adaptive Progression System',
      due,
    }),
  });

  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error?.message || `Failed to create Google Task (${res.status})`);
  }

  return res.json();
}

export async function listGoogleTasks(token: string, maxResults = 8): Promise<TaskItem[]> {
  const res = await fetch(`https://tasks.googleapis.com/tasks/v1/lists/@default/tasks?maxResults=${maxResults}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) {
    return [];
  }
  const data = await res.json();
  return data.items || [];
}

// ==========================================
// 8. GOOGLE CONTACTS / PEOPLE API INTEGRATION
// ==========================================

export interface ContactPerson {
  resourceName: string;
  name: string;
  email: string;
  photoUrl?: string;
}

export async function listGoogleContacts(token: string, pageSize = 15): Promise<ContactPerson[]> {
  const url = `https://people.googleapis.com/v1/people/me/connections?personFields=names,emailAddresses,photos&pageSize=${pageSize}`;
  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${token}` },
  });

  if (!res.ok) {
    return [];
  }

  const data = await res.json();
  const contacts: ContactPerson[] = [];

  if (Array.isArray(data.connections)) {
    for (const c of data.connections) {
      const name = c.names?.[0]?.displayName;
      const email = c.emailAddresses?.[0]?.value;
      const photoUrl = c.photos?.[0]?.url;
      if (email) {
        contacts.push({
          resourceName: c.resourceName,
          name: name || email.split('@')[0],
          email,
          photoUrl,
        });
      }
    }
  }

  return contacts;
}

// ==========================================
// 9. GOOGLE DRIVE API INTEGRATION
// ==========================================

export interface DriveWorkspaceFile {
  id: string;
  name: string;
  mimeType: string;
  modifiedTime?: string;
  webViewLink?: string;
  iconLink?: string;
}

export async function listWorkspaceFiles(
  token: string,
  type: 'docs' | 'slides' | 'forms' | 'all' = 'all'
): Promise<DriveWorkspaceFile[]> {
  let q = "trashed = false";
  if (type === 'docs') {
    q += " and mimeType = 'application/vnd.google-apps.document'";
  } else if (type === 'slides') {
    q += " and mimeType = 'application/vnd.google-apps.presentation'";
  } else if (type === 'forms') {
    q += " and mimeType = 'application/vnd.google-apps.form'";
  }

  const url = `https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(
    q
  )}&fields=files(id,name,mimeType,modifiedTime,webViewLink,iconLink)&pageSize=15&orderBy=modifiedTime desc`;

  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${token}` },
  });

  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error?.message || `Failed to fetch Drive files (${res.status})`);
  }

  const data = await res.json();
  return data.files || [];
}
