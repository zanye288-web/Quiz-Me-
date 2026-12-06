import { Type } from '@google/genai';
import {
  AI_MODELS,
  executeCentralGeminiCall,
  getCachedAIResponse,
  safeParseJsonResponse,
  setCachedAIResponse,
} from './AIService';

export interface DictionarySense {
  senseNumber: number;
  partOfSpeech: string;
  register?: string;
  definition: string;
  simpleExplanation?: string;
  example?: string;
}

export interface DictionaryLookupResult {
  word: string;
  phonetic?: string;
  syllables?: string;
  partOfSpeech: string;
  domainTags: string[];
  senses: DictionarySense[];
  synonyms: string[];
  antonyms: string[];
  collocations: string[];
  wordForms: string[];
  etymology?: string;
  examTip?: string;
  relatedConcepts: string[];
  source: 'academic_ai' | 'dictionary_api';
}

const DICTIONARY_RESPONSE_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    word: { type: Type.STRING },
    phonetic: { type: Type.STRING },
    syllables: { type: Type.STRING },
    partOfSpeech: { type: Type.STRING },
    domainTags: { type: Type.ARRAY, items: { type: Type.STRING } },
    senses: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          senseNumber: { type: Type.INTEGER },
          partOfSpeech: { type: Type.STRING },
          register: { type: Type.STRING },
          definition: { type: Type.STRING },
          simpleExplanation: { type: Type.STRING },
          example: { type: Type.STRING },
        },
        required: ['senseNumber', 'partOfSpeech', 'definition'],
      },
    },
    synonyms: { type: Type.ARRAY, items: { type: Type.STRING } },
    antonyms: { type: Type.ARRAY, items: { type: Type.STRING } },
    collocations: { type: Type.ARRAY, items: { type: Type.STRING } },
    wordForms: { type: Type.ARRAY, items: { type: Type.STRING } },
    etymology: { type: Type.STRING },
    examTip: { type: Type.STRING },
    relatedConcepts: { type: Type.ARRAY, items: { type: Type.STRING } },
  },
  required: ['word', 'partOfSpeech', 'senses'],
};

async function fetchFreeDictionaryFallback(term: string): Promise<DictionaryLookupResult | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 3500);
  try {
    const res = await fetch(
      `https://api.dictionaryapi.dev/api/v2/entries/en/${encodeURIComponent(term.toLowerCase())}`,
      { signal: controller.signal }
    );
    if (!res.ok) return null;
    const data = (await res.json()) as any[];
    if (!Array.isArray(data) || data.length === 0) return null;

    const primary = data[0];
    const phonetic =
      primary.phonetic ||
      primary.phonetics?.find((p: any) => typeof p?.text === 'string' && p.text.trim())?.text;

    const senses: DictionarySense[] = [];
    const synonyms = new Set<string>();
    const antonyms = new Set<string>();

    let senseCounter = 1;
    for (const entry of data.slice(0, 2)) {
      for (const meaning of entry.meanings || []) {
        (meaning.synonyms || []).forEach((s: string) => synonyms.add(s));
        (meaning.antonyms || []).forEach((a: string) => antonyms.add(a));
        for (const def of (meaning.definitions || []).slice(0, 2)) {
          if (def?.definition) {
            senses.push({
              senseNumber: senseCounter++,
              partOfSpeech: meaning.partOfSpeech || 'term',
              register: 'Standard',
              definition: def.definition,
              example: def.example,
            });
            (def.synonyms || []).forEach((s: string) => synonyms.add(s));
            (def.antonyms || []).forEach((a: string) => antonyms.add(a));
          }
        }
      }
    }

    if (senses.length === 0) return null;

    return {
      word: primary.word || term,
      phonetic,
      partOfSpeech: senses[0].partOfSpeech,
      domainTags: ['General English'],
      senses: senses.slice(0, 6),
      synonyms: Array.from(synonyms).slice(0, 8),
      antonyms: Array.from(antonyms).slice(0, 6),
      collocations: [],
      wordForms: [],
      etymology: typeof primary.origin === 'string' ? primary.origin : undefined,
      relatedConcepts: [],
      source: 'dictionary_api',
    };
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export async function lookupAcademicDictionaryTerm(params: {
  term: string;
  subject?: string;
  language?: string;
}): Promise<DictionaryLookupResult> {
  const term = params.term.trim();
  const subject = params.subject?.trim() || 'General Academic';
  const language = params.language?.trim() || 'English';

  const cacheKey = { term: term.toLowerCase(), subject: subject.toLowerCase(), language };
  const cached = getCachedAIResponse<DictionaryLookupResult>('academicDictionary', cacheKey);
  if (cached) {
    return cached;
  }

  // Prefer AI academic dictionary when GEMINI_API_KEY is available for rich domain-aware senses,
  // etymology, collocations, word forms, and exam tips.
  if (process.env.GEMINI_API_KEY) {
    try {
      const prompt = [
        `You are an authoritative scholarly dictionary and academic lexicographer.`,
        `Define and analyze the term or concept: "${term}"`,
        `Academic context / subject focus: "${subject}".`,
        `Output language for explanations: ${language}.`,
        `Return accurate IPA pronunciation, syllable breakdown, up to 4 numbered senses (prioritizing "${subject}" meaning first if applicable, alongside standard usage), clear plain-English explanation per sense, authentic example sentences, synonyms, antonyms, academic collocations (2-4 phrases), derived word forms/inflections, concise etymology/roots, a high-yield exam distinction tip (if relevant to avoid common confusion), and 3-5 related concepts.`,
      ].join('\n');

      const aiRes = await executeCentralGeminiCall({
        contents: prompt,
        preferredModels: [AI_MODELS.ULTRA_LITE, AI_MODELS.PRIMARY_FAST],
        profile: 'fast',
        config: {
          responseMimeType: 'application/json',
          responseSchema: DICTIONARY_RESPONSE_SCHEMA,
          temperature: 0.2,
          maxOutputTokens: 1200,
        },
        operationName: 'dictionary_lookup',
      });

      const parsed = safeParseJsonResponse<Partial<DictionaryLookupResult>>(aiRes.text || '');
      if (parsed && Array.isArray(parsed.senses) && parsed.senses.length > 0) {
        const normalized: DictionaryLookupResult = {
          word: parsed.word || term,
          phonetic: parsed.phonetic || undefined,
          syllables: parsed.syllables || undefined,
          partOfSpeech: parsed.partOfSpeech || parsed.senses[0].partOfSpeech || 'term',
          domainTags: Array.isArray(parsed.domainTags) ? parsed.domainTags.slice(0, 5) : [subject],
          senses: parsed.senses.slice(0, 5).map((s, idx) => ({
            senseNumber: s.senseNumber || idx + 1,
            partOfSpeech: s.partOfSpeech || parsed.partOfSpeech || 'term',
            register: s.register || 'Academic',
            definition: s.definition,
            simpleExplanation: s.simpleExplanation,
            example: s.example,
          })),
          synonyms: Array.isArray(parsed.synonyms) ? parsed.synonyms.slice(0, 8) : [],
          antonyms: Array.isArray(parsed.antonyms) ? parsed.antonyms.slice(0, 6) : [],
          collocations: Array.isArray(parsed.collocations) ? parsed.collocations.slice(0, 6) : [],
          wordForms: Array.isArray(parsed.wordForms) ? parsed.wordForms.slice(0, 6) : [],
          etymology: parsed.etymology || undefined,
          examTip: parsed.examTip || undefined,
          relatedConcepts: Array.isArray(parsed.relatedConcepts) ? parsed.relatedConcepts.slice(0, 6) : [],
          source: 'academic_ai',
        };

        setCachedAIResponse('academicDictionary', cacheKey, normalized, 60 * 60 * 1000);
        return normalized;
      }
    } catch (err) {
      console.info('Academic AI dictionary fallback note:', err instanceof Error ? err.message : err);
    }
  }

  // Secondary fallback: public English dictionary API
  const dictApiResult = await fetchFreeDictionaryFallback(term);
  if (dictApiResult) {
    setCachedAIResponse('academicDictionary', cacheKey, dictApiResult, 30 * 60 * 1000);
    return dictApiResult;
  }

  throw new Error(
    `No dictionary entry found for "${term}". Check spelling or ensure GEMINI_API_KEY is configured for multi-word academic concepts.`
  );
}
