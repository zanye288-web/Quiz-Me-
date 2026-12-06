import type { SupportedLocaleCode } from '../types/accessibility';

export interface LocaleMetadata {
  code: SupportedLocaleCode;
  bcp47: string;
  englishName: string;
  nativeName: string;
  dir: 'ltr' | 'rtl';
  sampleGreeting: string;
}

export const SUPPORTED_LOCALES: LocaleMetadata[] = [
  {
    code: 'en',
    bcp47: 'en-US',
    englishName: 'English',
    nativeName: 'English',
    dir: 'ltr',
    sampleGreeting: 'Ready for clear, focused study.',
  },
  {
    code: 'es',
    bcp47: 'es-ES',
    englishName: 'Spanish',
    nativeName: 'Español',
    dir: 'ltr',
    sampleGreeting: 'Listo para una sesión de estudio clara y enfocada.',
  },
  {
    code: 'fr',
    bcp47: 'fr-FR',
    englishName: 'French',
    nativeName: 'Français',
    dir: 'ltr',
    sampleGreeting: 'Prêt pour une session d’étude claire et concentrée.',
  },
  {
    code: 'de',
    bcp47: 'de-DE',
    englishName: 'German',
    nativeName: 'Deutsch',
    dir: 'ltr',
    sampleGreeting: 'Bereit für eine klare, konzentrierte Lerneinheit.',
  },
  {
    code: 'hi',
    bcp47: 'hi-IN',
    englishName: 'Hindi',
    nativeName: 'हिन्दी',
    dir: 'ltr',
    sampleGreeting: 'स्पष्ट और केंद्रित अध्ययन के लिए तैयार।',
  },
  {
    code: 'ar',
    bcp47: 'ar-SA',
    englishName: 'Arabic',
    nativeName: 'العربية',
    dir: 'rtl',
    sampleGreeting: 'مستعد لجلسة دراسة واضحة ومركّزة.',
  },
];

export function getLocaleMeta(code?: string | null): LocaleMetadata {
  if (!code) return SUPPORTED_LOCALES[0];
  const normalized = code.trim().toLowerCase().split('-')[0];
  return (
    SUPPORTED_LOCALES.find((l) => l.code === normalized) || SUPPORTED_LOCALES[0]
  );
}

const EN_STRINGS = {
  'app.name': 'QuizMe!',
  'app.skipToMain': 'Skip to main workspace',
  'nav.section.learn': 'Learn',
  'nav.section.practice': 'Practice & Revise',
  'nav.section.compete': 'Compete & Play',
  'nav.section.create': 'Create & Teach',
  'nav.section.insights': 'Insights & Personal',
  'nav.home': 'Learning Hub',
  'nav.home.short': 'Hub',
  'nav.studio': 'Quiz Studio',
  'nav.studio.short': 'Studio',
  'nav.notes': 'Study Workspace',
  'nav.notes.short': 'Workspace',
  'nav.assistant': 'AI Learning Assistant',
  'nav.assistant.short': 'AI Tutor',
  'nav.flashcards': 'Flashcard Drill',
  'nav.flashcards.short': 'Cards',
  'nav.curricula': 'Quiz Decks',
  'nav.curricula.short': 'Decks',
  'nav.syllabus': 'Syllabus Tracker',
  'nav.syllabus.short': 'Syllabus',
  'nav.lab': 'Deep Learning Lab',
  'nav.lab.short': 'Lab & 3D',
  'nav.past_papers': 'Past Papers',
  'nav.past_papers.short': 'Papers',
  'nav.exam': 'Exam Simulator',
  'nav.exam.short': 'Exam',
  'nav.mistakes': 'Mistakes & Revision',
  'nav.planner': 'Adaptive Planner',
  'nav.live': 'Live Quiz Room',
  'nav.collab': 'Study Groups & Collab',
  'nav.analytics': 'Personal Statistics',
  'nav.history': 'Quiz History',
  'nav.operations': 'System Operations',
  'nav.settings': 'Settings',
  'nav.settings.short': 'Settings',
  'nav.modes': 'Modes',
  'topbar.search': 'Search & Command Palette',
  'topbar.accessibility': 'Accessibility & Language',
  'topbar.themeLight': 'Switch to Light Mode',
  'topbar.themeDark': 'Switch to Dark Mode',
  'topbar.offline': 'Offline',
  'topbar.syncing': 'Syncing',
  'topbar.synced': 'Synced',
  'settings.title': 'Settings & Studio',
  'settings.saveChanges': 'Save Changes',
  'settings.saved': 'Saved',
  'settings.restore': 'Restore',
  'settings.defaults': 'Defaults',
  'settings.tab.appearance': 'Appearance & Mascots',
  'settings.tab.accessibility': 'Accessibility & Language',
  'settings.tab.fx': 'RTX, Glow & FX',
  'settings.tab.profile': 'Scholar Profile',
  'settings.tab.security': 'Account & Security',
  'settings.tab.audio': 'Audio & Voice Synth',
  'settings.tab.assessment': 'Quiz & AI Engine',
  'settings.tab.data': 'Data & Level Reset',
  'a11y.title': 'Personalization, Accessibility & Localization',
  'a11y.subtitle':
    'Tune reading comfort, WCAG contrast, focus ruler, screen reader, speech tools, workspace layout, and language.',
  'a11y.profiles': 'Custom Accessibility Profiles',
  'a11y.reading': 'Dyslexia, Density & Scaling',
  'a11y.contrast': 'WCAG Contrast & Color Safety',
  'a11y.speech': 'TTS Reader & STT Notes',
  'a11y.layout': 'Navigation & Workspace Layout',
  'a11y.localization': 'Language & Localization Manager',
  'a11y.focusRuler': 'Reading Focus Ruler',
  'a11y.reducedMotion': 'Reduced Motion Mode',
  'a11y.interfaceScale': 'Interface Scale',
  'a11y.applyProfile': 'Apply Profile',
  'a11y.saveProfile': 'Save Current as Profile',
  'a11y.resetDefaults': 'Reset Accessibility Defaults',
  'a11y.readAloudSummary': 'Read Accessibility Summary Aloud',
  'a11y.contrastRatioLabel': 'Measured Contrast Ratio',
  'a11y.wcagPassAAA': 'Passes WCAG AAA (7.0:1+)',
  'a11y.wcagPassAA': 'Passes WCAG AA (4.5:1+)',
  'a11y.wcagWarn': 'Below AA normal text target',
  'a11y.density.compact': 'Compact',
  'a11y.density.comfortable': 'Comfortable',
  'a11y.density.spacious': 'Spacious',
  'common.active': 'Active',
  'common.off': 'Off',
  'common.on': 'On',
  'common.export': 'Export JSON',
  'common.import': 'Import JSON',
  'common.close': 'Close',
  'common.dismiss': 'Dismiss',
} as const;

export type TranslationKey = keyof typeof EN_STRINGS;

export const BASE_TRANSLATION_DICTIONARY: Record<
  SupportedLocaleCode,
  Partial<Record<TranslationKey, string>>
> = {
  en: EN_STRINGS,
  es: {
    'app.name': 'QuizMe!',
    'app.skipToMain': 'Ir al espacio de estudio principal',
    'nav.section.learn': 'Aprender',
    'nav.section.practice': 'Practicar y Repasar',
    'nav.section.compete': 'Competir y Jugar',
    'nav.section.create': 'Crear y Enseñar',
    'nav.section.insights': 'Progreso y Ajustes',
    'nav.home': 'Centro de Aprendizaje',
    'nav.home.short': 'Inicio',
    'nav.studio': 'Estudio de Cuestionarios',
    'nav.studio.short': 'Estudio',
    'nav.notes': 'Espacio de Notas',
    'nav.notes.short': 'Notas',
    'nav.assistant': 'Asistente de Estudio IA',
    'nav.assistant.short': 'Tutor IA',
    'nav.flashcards': 'Tarjetas de Memoria',
    'nav.flashcards.short': 'Tarjetas',
    'nav.curricula': 'Mazos de Estudio',
    'nav.curricula.short': 'Mazos',
    'nav.syllabus': 'Plan de Estudios',
    'nav.syllabus.short': 'Temario',
    'nav.lab': 'Laboratorio 3D y Simulación',
    'nav.lab.short': 'Lab 3D',
    'nav.past_papers': 'Exámenes Anteriores',
    'nav.past_papers.short': 'Exámenes',
    'nav.exam': 'Simulador de Examen',
    'nav.exam.short': 'Simulador',
    'nav.mistakes': 'Errores y Repaso',
    'nav.planner': 'Planificador Adaptativo',
    'nav.live': 'Sala en Vivo',
    'nav.collab': 'Grupos y Colaboración',
    'nav.analytics': 'Estadísticas Personales',
    'nav.history': 'Historial',
    'nav.operations': 'Operaciones del Sistema',
    'nav.settings': 'Configuración',
    'nav.settings.short': 'Ajustes',
    'nav.modes': 'Modos',
    'topbar.search': 'Buscar y Comandos',
    'topbar.accessibility': 'Accesibilidad e Idioma',
    'topbar.themeLight': 'Cambiar a modo claro',
    'topbar.themeDark': 'Cambiar a modo oscuro',
    'topbar.offline': 'Sin conexión',
    'topbar.syncing': 'Sincronizando',
    'topbar.synced': 'Sincronizado',
    'settings.title': 'Configuración y Estudio',
    'settings.saveChanges': 'Guardar Cambios',
    'settings.saved': 'Guardado',
    'settings.restore': 'Restaurar',
    'settings.defaults': 'Predeterminados',
    'settings.tab.appearance': 'Apariencia y Mascotas',
    'settings.tab.accessibility': 'Accesibilidad e Idioma',
    'settings.tab.fx': 'RTX, Brillo y Efectos',
    'settings.tab.profile': 'Perfil Académico',
    'settings.tab.security': 'Cuenta y Seguridad',
    'settings.tab.audio': 'Audio y Voz',
    'settings.tab.assessment': 'Motor de Exámenes e IA',
    'settings.tab.data': 'Datos y Respaldo',
    'a11y.title': 'Personalización, Accesibilidad e Idioma',
    'a11y.subtitle':
      'Ajusta lectura, contraste WCAG, regla de enfoque, lector de pantalla, voz, diseño e idioma.',
    'a11y.profiles': 'Perfiles de Accesibilidad',
    'a11y.reading': 'Dislexia, Densidad y Escala',
    'a11y.contrast': 'Contraste WCAG y Daltonismo',
    'a11y.speech': 'Lectura TTS y Dictado STT',
    'a11y.layout': 'Navegación y Espacio de Trabajo',
    'a11y.localization': 'Gestión de Idiomas y Traducción',
    'a11y.focusRuler': 'Regla de Enfoque de Lectura',
    'a11y.reducedMotion': 'Modo de Movimiento Reducido',
    'a11y.interfaceScale': 'Escala de Interfaz',
    'a11y.applyProfile': 'Aplicar Perfil',
    'a11y.saveProfile': 'Guardar Perfil Actual',
    'a11y.resetDefaults': 'Restablecer Accesibilidad',
    'a11y.readAloudSummary': 'Leer Resumen en Voz Alta',
    'a11y.contrastRatioLabel': 'Relación de Contraste Medida',
    'a11y.wcagPassAAA': 'Cumple WCAG AAA (7.0:1+)',
    'a11y.wcagPassAA': 'Cumple WCAG AA (4.5:1+)',
    'a11y.wcagWarn': 'Por debajo del objetivo AA',
    'a11y.density.compact': 'Compacta',
    'a11y.density.comfortable': 'Cómoda',
    'a11y.density.spacious': 'Amplia',
    'common.active': 'Activo',
    'common.off': 'Desactivado',
    'common.on': 'Activado',
    'common.export': 'Exportar JSON',
    'common.import': 'Importar JSON',
    'common.close': 'Cerrar',
    'common.dismiss': 'Descartar',
  },
  fr: {
    'app.name': 'QuizMe!',
    'app.skipToMain': 'Aller à l’espace principal',
    'nav.section.learn': 'Apprendre',
    'nav.section.practice': 'Pratiquer et Réviser',
    'nav.section.compete': 'Jouer et Concourir',
    'nav.section.create': 'Créer et Enseigner',
    'nav.section.insights': 'Statistiques et Profil',
    'nav.home': 'Centre d’Apprentissage',
    'nav.home.short': 'Accueil',
    'nav.studio': 'Studio de Quiz',
    'nav.studio.short': 'Studio',
    'nav.notes': 'Espace d’Étude',
    'nav.notes.short': 'Notes',
    'nav.assistant': 'Assistant d’Étude IA',
    'nav.assistant.short': 'Tuteur IA',
    'nav.flashcards': 'Fiches Mémoire',
    'nav.flashcards.short': 'Fiches',
    'nav.curricula': 'Paquets de Quiz',
    'nav.curricula.short': 'Cours',
    'nav.syllabus': 'Suivi du Programme',
    'nav.syllabus.short': 'Programme',
    'nav.lab': 'Laboratoire 3D',
    'nav.lab.short': 'Labo 3D',
    'nav.past_papers': 'Annales d’Examens',
    'nav.past_papers.short': 'Annales',
    'nav.exam': 'Simulateur d’Examen',
    'nav.exam.short': 'Examen',
    'nav.mistakes': 'Erreurs et Révisions',
    'nav.planner': 'Planificateur Adaptatif',
    'nav.live': 'Quiz en Direct',
    'nav.collab': 'Groupes et Collaboration',
    'nav.analytics': 'Statistiques Personnelles',
    'nav.history': 'Historique',
    'nav.operations': 'Opérations Système',
    'nav.settings': 'Paramètres',
    'nav.settings.short': 'Réglages',
    'nav.modes': 'Modes',
    'topbar.search': 'Recherche et Commandes',
    'topbar.accessibility': 'Accessibilité et Langue',
    'topbar.themeLight': 'Passer en mode clair',
    'topbar.themeDark': 'Passer en mode sombre',
    'topbar.offline': 'Hors ligne',
    'topbar.syncing': 'Synchronisation',
    'topbar.synced': 'Synchronisé',
    'settings.title': 'Paramètres et Studio',
    'settings.saveChanges': 'Enregistrer',
    'settings.saved': 'Enregistré',
    'settings.restore': 'Restaurer',
    'settings.defaults': 'Par défaut',
    'settings.tab.appearance': 'Apparence et Mascottes',
    'settings.tab.accessibility': 'Accessibilité et Langue',
    'settings.tab.fx': 'RTX, Lueur et Effets',
    'settings.tab.profile': 'Profil Étudiant',
    'settings.tab.security': 'Compte et Sécurité',
    'settings.tab.audio': 'Audio et Voix',
    'settings.tab.assessment': 'Moteur Quiz et IA',
    'settings.tab.data': 'Données et Sauvegarde',
    'a11y.title': 'Personnalisation, Accessibilité et Langues',
    'a11y.subtitle':
      'Réglez la lecture, le contraste WCAG, la règle de lecture, le lecteur d’écran, la voix et la langue.',
    'a11y.profiles': 'Profils d’Accessibilité',
    'a11y.reading': 'Dyslexie, Densité et Échelle',
    'a11y.contrast': 'Contraste WCAG et Daltonisme',
    'a11y.speech': 'Synthèse TTS et Dictée STT',
    'a11y.layout': 'Navigation et Espace de Travail',
    'a11y.localization': 'Gestion des Langues et Traductions',
    'a11y.focusRuler': 'Règle de Lecture Guidée',
    'a11y.reducedMotion': 'Mode Mouvement Réduit',
    'a11y.interfaceScale': 'Échelle d’Interface',
    'a11y.applyProfile': 'Appliquer le Profil',
    'a11y.saveProfile': 'Sauvegarder comme Profil',
    'a11y.resetDefaults': 'Réinitialiser l’Accessibilité',
    'a11y.readAloudSummary': 'Lire le Résumé à Voix Haute',
    'a11y.contrastRatioLabel': 'Ratio de Contraste Mesuré',
    'a11y.wcagPassAAA': 'Conforme WCAG AAA (7.0:1+)',
    'a11y.wcagPassAA': 'Conforme WCAG AA (4.5:1+)',
    'a11y.wcagWarn': 'Sous le seuil AA normal',
    'a11y.density.compact': 'Compact',
    'a11y.density.comfortable': 'Confortable',
    'a11y.density.spacious': 'Spacieux',
    'common.active': 'Actif',
    'common.off': 'Désactivé',
    'common.on': 'Activé',
    'common.export': 'Exporter JSON',
    'common.import': 'Importer JSON',
    'common.close': 'Fermer',
    'common.dismiss': 'Ignorer',
  },
  de: {
    'app.name': 'QuizMe!',
    'app.skipToMain': 'Zum Hauptarbeitsbereich springen',
    'nav.section.learn': 'Lernen',
    'nav.section.practice': 'Üben & Wiederholen',
    'nav.section.compete': 'Wettbewerb & Spiele',
    'nav.section.create': 'Erstellen & Lehren',
    'nav.section.insights': 'Statistik & Profil',
    'nav.home': 'Lernzentrale',
    'nav.home.short': 'Start',
    'nav.studio': 'Quiz-Studio',
    'nav.studio.short': 'Studio',
    'nav.notes': 'Lernbereich & Notizen',
    'nav.notes.short': 'Notizen',
    'nav.assistant': 'KI-Lernassistent',
    'nav.assistant.short': 'KI-Tutor',
    'nav.flashcards': 'Lernkarten',
    'nav.flashcards.short': 'Karten',
    'nav.curricula': 'Quiz-Decks',
    'nav.curricula.short': 'Decks',
    'nav.syllabus': 'Lehrplan-Tracker',
    'nav.syllabus.short': 'Lehrplan',
    'nav.lab': '3D-Lernlabor',
    'nav.lab.short': '3D-Labor',
    'nav.past_papers': 'Altklausuren',
    'nav.past_papers.short': 'Klausuren',
    'nav.exam': 'Prüfungssimulator',
    'nav.exam.short': 'Prüfung',
    'nav.mistakes': 'Fehler & Wiederholung',
    'nav.planner': 'Adaptiver Lernplaner',
    'nav.live': 'Live-Quizraum',
    'nav.collab': 'Lerngruppen & Teamarbeit',
    'nav.analytics': 'Persönliche Statistik',
    'nav.history': 'Verlauf',
    'nav.operations': 'Systembetrieb',
    'nav.settings': 'Einstellungen',
    'nav.settings.short': 'Optionen',
    'nav.modes': 'Modi',
    'topbar.search': 'Suche & Befehle',
    'topbar.accessibility': 'Barrierefreiheit & Sprache',
    'topbar.themeLight': 'Zum hellen Modus wechseln',
    'topbar.themeDark': 'Zum dunklen Modus wechseln',
    'topbar.offline': 'Offline',
    'topbar.syncing': 'Synchronisiert...',
    'topbar.synced': 'Synchronisiert',
    'settings.title': 'Einstellungen & Studio',
    'settings.saveChanges': 'Änderungen speichern',
    'settings.saved': 'Gespeichert',
    'settings.restore': 'Wiederherstellen',
    'settings.defaults': 'Standard',
    'settings.tab.appearance': 'Design & Maskottchen',
    'settings.tab.accessibility': 'Barrierefreiheit & Sprache',
    'settings.tab.fx': 'RTX, Licht & Effekte',
    'settings.tab.profile': 'Lernprofil',
    'settings.tab.security': 'Konto & Sicherheit',
    'settings.tab.audio': 'Audio & Sprache',
    'settings.tab.assessment': 'Quiz- & KI-Engine',
    'settings.tab.data': 'Daten & Reset',
    'a11y.title': 'Personalisierung, Barrierefreiheit & Sprache',
    'a11y.subtitle':
      'Lesehilfen, WCAG-Kontrast, Leselineal, Screenreader, Sprachsteuerung, Layout und Sprache anpassen.',
    'a11y.profiles': 'Barrierefreiheits-Profile',
    'a11y.reading': 'Legasthenie, Dichte & Skalierung',
    'a11y.contrast': 'WCAG-Kontrast & Farbsicherheit',
    'a11y.speech': 'Vorlesefunktion (TTS) & Diktat (STT)',
    'a11y.layout': 'Navigation & Arbeitsbereich',
    'a11y.localization': 'Sprach- & Lokalisierungsverwaltung',
    'a11y.focusRuler': 'Leselineal',
    'a11y.reducedMotion': 'Reduzierte Bewegung',
    'a11y.interfaceScale': 'Oberflächen-Skalierung',
    'a11y.applyProfile': 'Profil anwenden',
    'a11y.saveProfile': 'Als Profil speichern',
    'a11y.resetDefaults': 'Standard wiederherstellen',
    'a11y.readAloudSummary': 'Zusammenfassung vorlesen',
    'a11y.contrastRatioLabel': 'Gemessener Kontrastwert',
    'a11y.wcagPassAAA': 'Erfüllt WCAG AAA (7.0:1+)',
    'a11y.wcagPassAA': 'Erfüllt WCAG AA (4.5:1+)',
    'a11y.wcagWarn': 'Unter AA-Zielwert',
    'a11y.density.compact': 'Kompakt',
    'a11y.density.comfortable': 'Komfortabel',
    'a11y.density.spacious': 'Großzügig',
    'common.active': 'Aktiv',
    'common.off': 'Aus',
    'common.on': 'Ein',
    'common.export': 'JSON exportieren',
    'common.import': 'JSON importieren',
    'common.close': 'Schließen',
    'common.dismiss': 'Schließen',
  },
  hi: {
    'app.name': 'QuizMe!',
    'app.skipToMain': 'मुख्य कार्यक्षेत्र पर जाएं',
    'nav.section.learn': 'सीखें',
    'nav.section.practice': 'अभ्यास और पुनरावृत्ति',
    'nav.section.compete': 'प्रतियोगिता और खेल',
    'nav.section.create': 'बनाएं और सिखाएं',
    'nav.section.insights': 'प्रगति और सेटिंग्स',
    'nav.home': 'लर्निंग हब',
    'nav.home.short': 'हब',
    'nav.studio': 'क्विज़ स्टूडियो',
    'nav.studio.short': 'स्टूडियो',
    'nav.notes': 'अध्ययन कार्यक्षेत्र',
    'nav.notes.short': 'नोट्स',
    'nav.assistant': 'AI अध्ययन सहायक',
    'nav.assistant.short': 'AI शिक्षक',
    'nav.flashcards': 'फ़्लैशकार्ड अभ्यास',
    'nav.flashcards.short': 'कार्ड्स',
    'nav.curricula': 'क्विज़ डेक',
    'nav.curricula.short': 'डेक',
    'nav.syllabus': 'पाठ्यक्रम ट्रैकर',
    'nav.syllabus.short': 'पाठ्यक्रम',
    'nav.lab': 'डीप लर्निंग लैब',
    'nav.lab.short': 'लैब 3D',
    'nav.past_papers': 'पिछले प्रश्नपत्र',
    'nav.past_papers.short': 'प्रश्नपत्र',
    'nav.exam': 'परीक्षा सिम्युलेटर',
    'nav.exam.short': 'परीक्षा',
    'nav.mistakes': 'गलतियाँ और सुधार',
    'nav.planner': 'अनुकूली योजनाकार',
    'nav.live': 'लाइव क्विज़ कक्ष',
    'nav.collab': 'अध्ययन समूह और सहयोग',
    'nav.analytics': 'व्यक्तिगत सांख्यिकी',
    'nav.history': 'इतिहास',
    'nav.operations': 'सिस्टम संचालन',
    'nav.settings': 'सेटिंग्स',
    'nav.settings.short': 'सेटिंग्स',
    'nav.modes': 'मोड',
    'topbar.search': 'खोज और कमांड',
    'topbar.accessibility': 'सुलभता और भाषा',
    'topbar.themeLight': 'लाइट मोड चुनें',
    'topbar.themeDark': 'डार्क मोड चुनें',
    'topbar.offline': 'ऑफ़लाइन',
    'topbar.syncing': 'सिंक हो रहा है',
    'topbar.synced': 'सिंक पूर्ण',
    'settings.title': 'सेटिंग्स और स्टूडियो',
    'settings.saveChanges': 'बदलाव सहेजें',
    'settings.saved': 'सहेजा गया',
    'settings.restore': 'पुनर्स्थापित करें',
    'settings.defaults': 'डिफ़ॉल्ट',
    'settings.tab.appearance': 'रंग-रूप और शुभंकर',
    'settings.tab.accessibility': 'सुलभता और भाषा',
    'settings.tab.fx': 'RTX, चमक और प्रभाव',
    'settings.tab.profile': 'छात्र प्रोफ़ाइल',
    'settings.tab.security': 'खाता और सुरक्षा',
    'settings.tab.audio': 'ऑडियो और आवाज़',
    'settings.tab.assessment': 'क्विज़ और AI इंजन',
    'settings.tab.data': 'डेटा और रीसेट',
    'a11y.title': 'वैयक्तिकरण, सुलभता और भाषा प्रबंधन',
    'a11y.subtitle':
      'पठन आराम, WCAG कॉन्ट्रास्ट, फोकस रूलर, स्क्रीन रीडर, वाणी और भाषा सेटिंग्स अनुकूलित करें।',
    'a11y.profiles': 'सुलभता प्रोफ़ाइल',
    'a11y.reading': 'डिस्लेक्सिया, घनत्व और स्केल',
    'a11y.contrast': 'WCAG कॉन्ट्रास्ट और रंग सुरक्षा',
    'a11y.speech': 'TTS रीडर और STT नोट्स',
    'a11y.layout': 'नेविगेशन और कार्यक्षेत्र लेआउट',
    'a11y.localization': 'भाषा और अनुवाद प्रबंधक',
    'a11y.focusRuler': 'रीडिंग फ़ोकस रूलर',
    'a11y.reducedMotion': 'कम गति मोड',
    'a11y.interfaceScale': 'इंटरफ़ेस स्केल',
    'a11y.applyProfile': 'प्रोफ़ाइल लागू करें',
    'a11y.saveProfile': 'वर्तमान प्रोफ़ाइल सहेजें',
    'a11y.resetDefaults': 'डिफ़ॉल्ट पुनर्स्थापित करें',
    'a11y.readAloudSummary': 'सारांश ज़ोर से पढ़ें',
    'a11y.contrastRatioLabel': 'मापा गया कॉन्ट्रास्ट अनुपात',
    'a11y.wcagPassAAA': 'WCAG AAA उत्तीर्ण (7.0:1+)',
    'a11y.wcagPassAA': 'WCAG AA उत्तीर्ण (4.5:1+)',
    'a11y.wcagWarn': 'सामान्य AA लक्ष्य से कम',
    'a11y.density.compact': 'सघन',
    'a11y.density.comfortable': 'आरामदायक',
    'a11y.density.spacious': 'विस्तृत',
    'common.active': 'सक्रिय',
    'common.off': 'बंद',
    'common.on': 'चालू',
    'common.export': 'JSON निर्यात',
    'common.import': 'JSON आयात',
    'common.close': 'बंद करें',
    'common.dismiss': 'हटाएं',
  },
  ar: {
    'app.name': 'QuizMe!',
    'app.skipToMain': 'انتقل إلى مساحة الدراسة الرئيسية',
    'nav.section.learn': 'التعلّم',
    'nav.section.practice': 'التدرّب والمراجعة',
    'nav.section.compete': 'المنافسة والألعاب',
    'nav.section.create': 'الإنشاء والتعليم',
    'nav.section.insights': 'الإحصاءات والإعدادات',
    'nav.home': 'مركز التعلّم',
    'nav.home.short': 'الرئيسية',
    'nav.studio': 'استوديو الاختبارات',
    'nav.studio.short': 'الاستوديو',
    'nav.notes': 'مساحة الدراسة والملاحظات',
    'nav.notes.short': 'الملاحظات',
    'nav.assistant': 'مساعد التعلّم الذكي',
    'nav.assistant.short': 'المعلّم الذكي',
    'nav.flashcards': 'بطاقات الاستذكار',
    'nav.flashcards.short': 'البطاقات',
    'nav.curricula': 'مجموعات الاختبارات',
    'nav.curricula.short': 'المجموعات',
    'nav.syllabus': 'متابع المنهج',
    'nav.syllabus.short': 'المنهج',
    'nav.lab': 'مختبر التعلّم العميق',
    'nav.lab.short': 'المختبر',
    'nav.past_papers': 'الامتحانات السابقة',
    'nav.past_papers.short': 'النماذج',
    'nav.exam': 'محاكي الامتحانات',
    'nav.exam.short': 'الامتحان',
    'nav.mistakes': 'الأخطاء والمراجعة',
    'nav.planner': 'المخطط التكيّفي',
    'nav.live': 'غرفة الاختبار المباشر',
    'nav.collab': 'مجموعات الدراسة والتعاون',
    'nav.analytics': 'الإحصاءات الشخصية',
    'nav.history': 'السجل',
    'nav.operations': 'عمليات النظام',
    'nav.settings': 'الإعدادات',
    'nav.settings.short': 'الإعدادات',
    'nav.modes': 'الأوضاع',
    'topbar.search': 'البحث ولوحة الأوامر',
    'topbar.accessibility': 'إمكانية الوصول واللغة',
    'topbar.themeLight': 'التبديل للوضع الفاتح',
    'topbar.themeDark': 'التبديل للوضع الداكن',
    'topbar.offline': 'غير متصل',
    'topbar.syncing': 'جارٍ المزامنة',
    'topbar.synced': 'تمت المزامنة',
    'settings.title': 'الإعدادات والاستوديو',
    'settings.saveChanges': 'حفظ التغييرات',
    'settings.saved': 'محفوظ',
    'settings.restore': 'استعادة',
    'settings.defaults': 'الافتراضي',
    'settings.tab.appearance': 'المظهر والتميمة',
    'settings.tab.accessibility': 'إمكانية الوصول واللغة',
    'settings.tab.fx': 'الإضاءة والمؤثرات',
    'settings.tab.profile': 'الملف الشخصي',
    'settings.tab.security': 'الحساب والأمان',
    'settings.tab.audio': 'الصوت والنطق',
    'settings.tab.assessment': 'محرك الاختبارات والذكاء',
    'settings.tab.data': 'البيانات والنسخ',
    'a11y.title': 'التخصيص وإمكانية الوصول واللغة',
    'a11y.subtitle':
      'تخصيص راحة القراءة، التباين WCAG، مسطرة التركيز، قارئ الشاشة، الصوت، التخطيط واللغة.',
    'a11y.profiles': 'ملفات إمكانية الوصول',
    'a11y.reading': 'دعم عسر القراءة والكثافة والحجم',
    'a11y.contrast': 'تباين WCAG وسلامة الألوان',
    'a11y.speech': 'قارئ النصوص والإملاء الصوتي',
    'a11y.layout': 'تخطيط التنقّل ومساحة العمل',
    'a11y.localization': 'إدارة اللغات والترجمة',
    'a11y.focusRuler': 'مسطرة تركيز القراءة',
    'a11y.reducedMotion': 'وضع تقليل الحركة',
    'a11y.interfaceScale': 'مقياس الواجهة',
    'a11y.applyProfile': 'تطبيق الملف',
    'a11y.saveProfile': 'حفظ كملف جديد',
    'a11y.resetDefaults': 'استعادة الإعدادات الافتراضية',
    'a11y.readAloudSummary': 'قراءة الملخص بصوت عالٍ',
    'a11y.contrastRatioLabel': 'نسبة التباين المقاسة',
    'a11y.wcagPassAAA': 'يتوافق مع WCAG AAA (7.0:1+)',
    'a11y.wcagPassAA': 'يتوافق مع WCAG AA (4.5:1+)',
    'a11y.wcagWarn': 'أقل من هدف AA القياسي',
    'a11y.density.compact': 'مضغوط',
    'a11y.density.comfortable': 'مريح',
    'a11y.density.spacious': 'واسع',
    'common.active': 'نشط',
    'common.off': 'متوقف',
    'common.on': 'مفعّل',
    'common.export': 'تصدير JSON',
    'common.import': 'استيراد JSON',
    'common.close': 'إغلاق',
    'common.dismiss': 'تجاهل',
  },
};

const ALL_CANONICAL_KEYS = Object.keys(EN_STRINGS) as TranslationKey[];
const recordedFallbackWarnings = new Set<string>();

export interface TranslationResolutionResult {
  text: string;
  usedFallback: boolean;
  sourceLocale: SupportedLocaleCode | 'custom' | 'fallback';
}

export function translateWithMeta(
  locale: SupportedLocaleCode,
  key: TranslationKey | string,
  params?: Record<string, string | number>,
  customOverrides?: Partial<Record<SupportedLocaleCode, Record<string, string>>>
): TranslationResolutionResult {
  const safeLocale = getLocaleMeta(locale).code;
  const customVal = customOverrides?.[safeLocale]?.[key];
  let template: string | undefined;
  let sourceLocale: TranslationResolutionResult['sourceLocale'] = safeLocale;
  let usedFallback = false;

  if (typeof customVal === 'string' && customVal.trim().length > 0) {
    template = customVal;
    sourceLocale = 'custom';
  } else {
    const dict = BASE_TRANSLATION_DICTIONARY[safeLocale] || {};
    const localizedVal = (dict as Record<string, string | undefined>)[key];
    if (typeof localizedVal === 'string' && localizedVal.length > 0) {
      template = localizedVal;
      sourceLocale = safeLocale;
    } else {
      const enVal = (EN_STRINGS as Record<string, string | undefined>)[key];
      if (typeof enVal === 'string') {
        template = enVal;
        sourceLocale = 'en';
        usedFallback = safeLocale !== 'en';
        if (usedFallback) {
          recordedFallbackWarnings.add(`${safeLocale}:${key}`);
        }
      } else {
        // Humanize clean fallback rather than leaking raw key syntax
        const tail = key.split('.').pop() || key;
        template = tail.replace(/[_-]+/g, ' ').replace(/\b\w/g, (m) => m.toUpperCase());
        sourceLocale = 'fallback';
        usedFallback = true;
        recordedFallbackWarnings.add(`${safeLocale}:${key}`);
      }
    }
  }

  const formatted = params
    ? template.replace(/\{([a-zA-Z0-9_]+)\}/g, (_m, k) =>
        params[k] !== undefined ? String(params[k]) : `{${k}}`
      )
    : template;

  return { text: formatted, usedFallback, sourceLocale };
}

export function translate(
  locale: SupportedLocaleCode,
  key: TranslationKey | string,
  params?: Record<string, string | number>,
  customOverrides?: Partial<Record<SupportedLocaleCode, Record<string, string>>>
): string {
  return translateWithMeta(locale, key, params, customOverrides).text;
}

export interface LocaleCoverageReport {
  locale: SupportedLocaleCode;
  totalKeys: number;
  translatedKeys: number;
  customOverriddenKeys: number;
  missingKeys: TranslationKey[];
  coveragePct: number;
}

export function computeLocaleCoverage(
  locale: SupportedLocaleCode,
  customOverrides?: Partial<Record<SupportedLocaleCode, Record<string, string>>>
): LocaleCoverageReport {
  const safeLocale = getLocaleMeta(locale).code;
  const dict = BASE_TRANSLATION_DICTIONARY[safeLocale] || {};
  const overrides = customOverrides?.[safeLocale] || {};
  const missingKeys: TranslationKey[] = [];
  let translatedKeys = 0;
  let customOverriddenKeys = 0;

  for (const key of ALL_CANONICAL_KEYS) {
    const hasCustom = typeof overrides[key] === 'string' && overrides[key].trim().length > 0;
    const hasBase = typeof dict[key] === 'string' && (dict[key] as string).trim().length > 0;
    if (hasCustom) customOverriddenKeys += 1;
    if (hasCustom || hasBase) {
      translatedKeys += 1;
    } else {
      missingKeys.push(key);
    }
  }

  return {
    locale: safeLocale,
    totalKeys: ALL_CANONICAL_KEYS.length,
    translatedKeys,
    customOverriddenKeys,
    missingKeys,
    coveragePct: Math.round((translatedKeys / Math.max(1, ALL_CANONICAL_KEYS.length)) * 100),
  };
}

export function getCanonicalTranslationKeys(): TranslationKey[] {
  return [...ALL_CANONICAL_KEYS];
}

export function getRecordedFallbackKeys(): string[] {
  return Array.from(recordedFallbackWarnings);
}

export function clearRecordedFallbackKeys(): void {
  recordedFallbackWarnings.clear();
}

export function sanitizeTranslationOverrides(
  raw: unknown
): Partial<Record<SupportedLocaleCode, Record<string, string>>> {
  if (!raw || typeof raw !== 'object') return {};
  const cleaned: Partial<Record<SupportedLocaleCode, Record<string, string>>> = {};
  for (const loc of SUPPORTED_LOCALES) {
    const section = (raw as Record<string, unknown>)[loc.code];
    if (!section || typeof section !== 'object') continue;
    const map: Record<string, string> = {};
    let count = 0;
    for (const [k, v] of Object.entries(section as Record<string, unknown>)) {
      if (count >= 120) break;
      if (typeof v === 'string' && v.trim() && /^[a-zA-Z0-9_.-]{1,80}$/.test(k)) {
        map[k] = v.trim().slice(0, 240);
        count += 1;
      }
    }
    if (Object.keys(map).length > 0) {
      cleaned[loc.code] = map;
    }
  }
  return cleaned;
}

export function formatLocaleNumber(value: number, locale: SupportedLocaleCode): string {
  const meta = getLocaleMeta(locale);
  try {
    return new Intl.NumberFormat(meta.bcp47).format(value);
  } catch {
    return String(value);
  }
}

export function formatLocaleDate(
  input: Date | string | number,
  locale: SupportedLocaleCode,
  options: Intl.DateTimeFormatOptions = { year: 'numeric', month: 'short', day: 'numeric' }
): string {
  const meta = getLocaleMeta(locale);
  try {
    const date = input instanceof Date ? input : new Date(input);
    if (Number.isNaN(date.getTime())) return String(input);
    return new Intl.DateTimeFormat(meta.bcp47, options).format(date);
  } catch {
    return String(input);
  }
}
