/**
 * Advanced Educational Image Intelligence & Verification Engine
 *
 * Replaces blind stock fallbacks with:
 * 1. Visual Intent Planning (AI / semantic concept -> 1 of 12 educational categories + labels + observation guide)
 * 2. Authoritative multi-engine search (Wikimedia Commons, Wikipedia, verified clean web educational sources)
 * 3. Strict quality, resolution, watermark/stock rejection & academic suitability validation
 * 4. Honest Null Policy: returns null cleanly when no genuinely relevant, verified visual exists
 */

import { Type } from '@google/genai';
import type {
  AcademicProfile,
  EducationalImageCategory,
  StructuredImageMetadata,
} from '../src/types/academicProfile';
import { getSubLevelMeta } from '../src/data/academicCatalog';
import {
  executeCentralGeminiCall,
  getCachedAIResponse,
  safeParseJsonResponse,
  setCachedAIResponse,
} from './services/AIService';

export interface EducationalImageResult {
  url: string;
  thumbnail?: string;
  caption: string;
  layout: 'top' | 'left' | 'split';
  source: 'Google & Web Images' | 'Wikipedia' | 'Wikimedia Commons' | string;
  sourceUrl?: string;
  attribution?: string;
  metadata?: StructuredImageMetadata;
}

export interface SearchImageResult {
  url: string;
  thumbnail?: string;
  caption: string;
  source: string;
  sourceUrl?: string;
  attribution?: string;
  license?: string;
  score?: number;
  width?: number;
  height?: number;
}

export interface PlannedVisualSpec {
  shouldFetch: boolean;
  concept: string;
  searchQuery: string;
  imageType: EducationalImageCategory;
  labels: string[];
  whatToObserve: string;
  academicSuitability: string;
}

const imageCache = new Map<string, EducationalImageResult | null>();

export function sanitizeQuery(query: string): string {
  return (query || '')
    .replace(/[^\w\s-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function normalizeWikimediaUrl(url: string): string {
  if (!url) return url;
  return url.replace(/\/(\d{3,4})px-/g, (match, sizeStr) => {
    const size = parseInt(sizeStr, 10);
    if (size === 960 || size === 1280 || size === 500 || size === 250) {
      return match;
    }
    return '/960px-';
  });
}

/**
 * Rejects placeholders, watermarks, paid stock preview sites, icons, flags, and tiny tracking pixels.
 */
export function isUnacceptableOrWatermarkedImage(url: string, title: string): boolean {
  const lowerUrl = (url || '').toLowerCase();
  const lowerTitle = (title || '').toLowerCase();

  const badPatterns = [
    'disambig',
    'ambox',
    'question_book',
    'wiki_letter',
    'padlock',
    'portal-puzzle',
    'commons-logo',
    'edit-clear',
    'crystal_clear',
    'red_pencil',
    'stub',
    'placeholder',
    'symbol_',
    'icon_',
    'flag_of_',
    'coat_of_arms',
    'seal_of_',
    'gnome-',
    'pixel.gif',
    'spacer.gif',
    'beacon',
    'watermark',
    'shutterstock',
    'gettyimages',
    'istockphoto',
    '123rf',
    'dreamstime',
    'alamy',
    'depositphotos',
    'vecteezy',
    'stock.adobe',
    'unsplash.com',
    'pexels.com',
    'Portrait_Placeholder',
    'No_image',
    'favicon',
    'avatar',
    'banner_ad',
  ];

  return badPatterns.some(
    (pat) => lowerUrl.includes(pat.toLowerCase()) || lowerTitle.includes(pat.toLowerCase())
  );
}

export function classifyEducationalImageCategory(
  text: string,
  subject?: string
): EducationalImageCategory {
  const combined = `${text} ${subject || ''}`.toLowerCase();

  if (/\b(anatom|heart|brain|skeleton|organ|lung|kidney|neuron|muscle|artery|eye)\b/.test(combined)) {
    return 'anatomical_diagram';
  }
  if (/\b(cell|mitochond|chloroplast|photosynthesis|dna|enzyme|mitosis|plant|leaf|flower|fungi|bacteria)\b/.test(combined)) {
    return 'biological_illustration';
  }
  if (/\b(molecule|atom|orbital|covalent|ionic|benzene|alkane|titration|periodic|crystal|chemistry|polymer)\b/.test(combined)) {
    return 'chemistry_structure';
  }
  if (/\b(circuit|pendulum|wave|optic|lens|magnet|force|vector|newton|gravity|spectrum|thermodynamic|physics)\b/.test(combined)) {
    return 'physics_diagram';
  }
  if (/\b(graph|parabola|trigonometr|triangle|circle|coordinate|histogram|function|curve|geometry|axis)\b/.test(combined)) {
    return 'mathematical_graph';
  }
  if (/\b(bridge|turbine|gear|truss|beam|motor|cad|microchip|logic gate|architecture|engineering)\b/.test(combined)) {
    return 'engineering_diagram';
  }
  if (/\b(map|continent|tectonic|volcano|river|delta|glacier|climate|latitude|atlas|ocean|basin)\b/.test(combined)) {
    return 'geographical_map';
  }
  if (/\b(war|treaty|ancient|empire|revolution|dynasty|century|historic|monument|artifact|medieval|pharaoh)\b/.test(combined)) {
    return 'historical_photograph';
  }
  if (/\b(label|labeled|labelled|model|cross-section|parts of)\b/.test(combined)) {
    return 'labelled_model';
  }
  if (/\b(diagram|scheme|cycle|pathway|system|process)\b/.test(combined)) {
    return 'scientific_diagram';
  }
  if (/\b(illustration|infographic|cartoon|visual guide)\b/.test(combined)) {
    return 'educational_illustration';
  }
  return 'real_world_photograph';
}

function scoreImageRelevance(
  title: string,
  caption: string,
  index: number,
  queryWords: string[],
  category: EducationalImageCategory
): number {
  let score = Math.max(0, 75 - index * 6);
  const text = `${title} ${caption}`.toLowerCase();
  const fullQuery = queryWords.join(' ').toLowerCase();

  if (fullQuery && text.includes(fullQuery)) {
    score += 45;
  }

  let matched = 0;
  for (const word of queryWords) {
    if (word.length >= 3 && text.includes(word.toLowerCase())) {
      matched++;
      score += 18;
    }
  }

  if (queryWords.length > 0 && matched === 0) {
    // Severe penalty if zero query words match title/caption! Prevents irrelevant matches.
    score -= 45;
  } else if (queryWords.length > 0 && matched === queryWords.length) {
    score += 30;
  }

  // Diagram / map / educational keywords boost
  if (
    /\b(diagram|structure|illustration|scheme|anatomy|formula|map|chart|cycle|labeled|labelled|cross section|micrograph)\b/.test(
      text
    )
  ) {
    score += 20;
  }

  // Category alignment bonus
  if (category.includes('diagram') && text.includes('diagram')) score += 12;
  if (category === 'geographical_map' && text.includes('map')) score += 15;
  if (category === 'chemistry_structure' && /(molecule|structure|bond|chemical)/.test(text)) score += 15;

  // Reject entertainment/stock noise
  if (/(celebrity|album|wallpaper|meme|stock photo|screenshot|trailer)/.test(text)) {
    score -= 50;
  }

  return score;
}

/**
 * AI + Deterministic Visual Intent Planner:
 * Decides whether a question genuinely benefits from an educational visual, plans the exact concept,
 * chooses 1 of 12 categories, suggests diagram labels, and gives "What to Observe" guidance.
 */
export async function planEducationalVisual(params: {
  concept?: string;
  question?: string;
  subject?: string;
  academicProfile?: Partial<AcademicProfile> | null;
  questionStyle?: string;
}): Promise<PlannedVisualSpec> {
  const rawConcept = sanitizeQuery(
    params.concept || extractCoreSubject(params.question || '') || 'Scientific Concept'
  );
  const subMeta = getSubLevelMeta(params.academicProfile?.subLevel);
  const defaultCategory = classifyEducationalImageCategory(
    `${rawConcept} ${params.question || ''}`,
    params.subject
  );

  const alwaysVisual =
    params.questionStyle === 'diagram_interpretation' ||
    /\b(diagram|structure|map|anatomy|graph|cell|organ|molecule|circuit|volcano|planet|heart|skeleton|flower|microscope)\b/i.test(
      `${rawConcept} ${params.question || ''}`
    );

  // Skip image bloat for pure grammar/abstract logic drills unless explicitly visual
  const abstractPureText =
    !alwaysVisual &&
    /\b(synonym|antonym|grammar|verb tense|spell|solve for x|evaluate|true or false|moral philosophy)\b/i.test(
      params.question || ''
    );

  if (abstractPureText) {
    return {
      shouldFetch: false,
      concept: rawConcept,
      searchQuery: rawConcept,
      imageType: defaultCategory,
      labels: [],
      whatToObserve: '',
      academicSuitability: subMeta.shortLabel,
    };
  }

  const cacheKey = { c: rawConcept.toLowerCase(), s: params.subject, lvl: subMeta.id };
  const cached = getCachedAIResponse<PlannedVisualSpec>('visualPlan', cacheKey);
  if (cached) return cached;

  if (process.env.GEMINI_API_KEY && rawConcept.length >= 3) {
    try {
      const prompt = `Plan an accurate educational visual search for a ${subMeta.label} (${params.subject || 'General'}) student.
Concept: "${rawConcept}"
${params.question ? `Question context: "${params.question.slice(0, 220)}"` : ''}

Rules:
- Decide if a genuine educational diagram, map, historical photograph, or illustration clarifies this concept (shouldFetch=true/false).
- Craft a clean 2-5 word Wikimedia/academic searchQuery targeting labeled diagrams or factual visuals.
- Choose 1 exact imageType from: scientific_diagram, biological_illustration, anatomical_diagram, historical_photograph, geographical_map, mathematical_graph, physics_diagram, chemistry_structure, engineering_diagram, real_world_photograph, educational_illustration, labelled_model.
- List 2-4 key visual labels to inspect and 1 concise "whatToObserve" sentence calibrated to ${subMeta.label}.`;

      const res = await executeCentralGeminiCall({
        profile: 'instant',
        contents: [{ role: 'user', parts: [{ text: prompt }] }],
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              shouldFetch: { type: Type.BOOLEAN },
              searchQuery: { type: Type.STRING },
              imageType: { type: Type.STRING },
              labels: { type: Type.ARRAY, items: { type: Type.STRING } },
              whatToObserve: { type: Type.STRING },
            },
            required: ['shouldFetch', 'searchQuery', 'imageType', 'labels', 'whatToObserve'],
          },
        },
      });

      const parsed = safeParseJsonResponse<any>(res.text, {});
      if (parsed.searchQuery) {
        const plan: PlannedVisualSpec = {
          shouldFetch: params.questionStyle === 'diagram_interpretation' ? true : Boolean(parsed.shouldFetch),
          concept: rawConcept,
          searchQuery: sanitizeQuery(parsed.searchQuery).slice(0, 60) || rawConcept,
          imageType: parsed.imageType || defaultCategory,
          labels: Array.isArray(parsed.labels) ? parsed.labels.slice(0, 5) : [],
          whatToObserve: parsed.whatToObserve || `Inspect key structural features of ${rawConcept}.`,
          academicSuitability: subMeta.label,
        };
        setCachedAIResponse('visualPlan', cacheKey, plan, 20 * 60 * 1000);
        return plan;
      }
    } catch {
      // Fall through cleanly to deterministic planner
    }
  }

  const deterministicPlan: PlannedVisualSpec = {
    shouldFetch: true,
    concept: rawConcept,
    searchQuery: defaultCategory.includes('diagram') ? `${rawConcept} diagram` : rawConcept,
    imageType: defaultCategory,
    labels: [rawConcept],
    whatToObserve: `Examine the structural relationships and labeled parts of ${rawConcept} at ${subMeta.shortLabel} depth.`,
    academicSuitability: subMeta.label,
  };
  return deterministicPlan;
}

/**
 * Web image search excluding watermarked/stock clutter.
 */
export async function searchWebImages(
  rawQuery: string,
  limit: number = 10
): Promise<SearchImageResult[]> {
  const query = sanitizeQuery(rawQuery);
  if (!query || query.length < 2) return [];

  const queryTokens = query.split(/\s+/).filter((w) => w.length > 2);
  const category = classifyEducationalImageCategory(query);
  const candidates: SearchImageResult[] = [];
  const seenUrls = new Set<string>();

  try {
    const userAgent =
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/123.0.0.0 Safari/537.36';

    const tokenRes = await fetch(
      `https://duckduckgo.com/?q=${encodeURIComponent(query)}&iar=images&iax=images&ia=images`,
      {
        headers: {
          'User-Agent': userAgent,
          Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
          'Accept-Language': 'en-US,en;q=0.9',
        },
        signal: AbortSignal.timeout(4000),
      }
    );

    if (!tokenRes.ok) return [];
    const html = await tokenRes.text();
    const vqdMatch = html.match(/vqd=['"]?([0-9-]+)['"]?/) || html.match(/vqd=([0-9-]+)&/);
    if (!vqdMatch?.[1]) return [];

    const apiRes = await fetch(
      `https://duckduckgo.com/i.js?l=us-en&o=json&q=${encodeURIComponent(query)}&vqd=${vqdMatch[1]}&f=,,,`,
      {
        headers: {
          'User-Agent': userAgent,
          Referer: 'https://duckduckgo.com/',
          Accept: 'application/json, text/javascript, */*; q=0.01',
        },
        signal: AbortSignal.timeout(4500),
      }
    );

    if (!apiRes.ok) return [];
    const data = await apiRes.json();
    const items = data.results || [];

    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      const imgUrl = item.image;
      if (!imgUrl || seenUrls.has(imgUrl)) continue;

      const lower = imgUrl.toLowerCase();
      if (!lower.startsWith('http://') && !lower.startsWith('https://')) continue;
      if (item.width && item.height && (item.width < 220 || item.height < 160)) continue;

      let hostname = 'Web Source';
      try {
        hostname = new URL(item.url || imgUrl).hostname.replace(/^www\./, '');
      } catch {
        // ignore
      }

      const cleanTitle = String(item.title || '')
        .replace(/&amp;/g, '&')
        .replace(/&quot;/g, '"')
        .replace(/&#39;/g, "'")
        .trim();

      if (isUnacceptableOrWatermarkedImage(imgUrl, cleanTitle)) continue;

      const score = scoreImageRelevance(cleanTitle, '', i, queryTokens, category);
      if (score < 60) continue; // Strict relevance gate

      seenUrls.add(imgUrl);
      candidates.push({
        url: imgUrl,
        thumbnail: item.thumbnail,
        caption: cleanTitle,
        source: hostname,
        sourceUrl: item.url,
        attribution: `Source: ${hostname}`,
        license: 'Educational Fair Reference — Check source URL for reuse rights',
        score,
        width: item.width,
        height: item.height,
      });

      if (candidates.length >= limit) break;
    }
  } catch (err: unknown) {
    console.warn(`[ImageService] Web image search warning for "${query}":`, (err as Error).message);
  }

  return candidates;
}

/**
 * Searches Wikimedia Commons & Wikipedia with extmetadata license attribution.
 */
export async function searchWikimediaImages(
  rawQuery: string,
  limit: number = 8
): Promise<SearchImageResult[]> {
  const query = sanitizeQuery(rawQuery);
  if (!query || query.length < 2) return [];

  const queryTokens = query.split(/\s+/).filter((w) => w.length > 2);
  const category = classifyEducationalImageCategory(query);
  const candidates: SearchImageResult[] = [];
  const seenUrls = new Set<string>();

  const wikiHeaders = {
    'User-Agent': 'QuizMeEducationalPlatform/3.0 (Educational Verification Engine) NodeFetch/1.0',
  };

  const [wikiResult, commonsResult] = await Promise.allSettled([
    (async () => {
      const wikiUrl = `https://en.wikipedia.org/w/api.php?action=query&format=json&prop=pageimages|extracts&exintro=true&explaintext=true&exsentences=1&pithumbsize=960&generator=search&gsrsearch=${encodeURIComponent(query)}&gsrlimit=${Math.max(8, limit)}&origin=*`;
      const res = await fetch(wikiUrl, {
        headers: wikiHeaders,
        signal: AbortSignal.timeout(4500),
      });
      if (!res.ok) return [];
      const data = await res.json();
      const pages = Object.values(data?.query?.pages || {}) as any[];
      pages.sort((a, b) => (a.index || 999) - (b.index || 999));

      const pageItems: SearchImageResult[] = [];
      for (const page of pages) {
        const rawThumb = page.thumbnail?.source;
        if (!rawThumb) continue;
        const normalized = normalizeWikimediaUrl(rawThumb);
        if (isUnacceptableOrWatermarkedImage(normalized, page.title || '')) continue;

        const score = scoreImageRelevance(
          page.title || '',
          page.extract || '',
          page.index || 999,
          queryTokens,
          category
        );
        if (score < 58) continue;

        pageItems.push({
          url: normalized,
          thumbnail: normalized,
          caption: page.extract ? `${page.title} — ${page.extract.slice(0, 120)}` : page.title,
          source: 'Wikipedia',
          sourceUrl: `https://en.wikipedia.org/wiki/${encodeURIComponent(String(page.title || '').replace(/ /g, '_'))}`,
          attribution: 'Wikipedia / Wikimedia Commons',
          license: 'CC BY-SA / Public Domain (Wikimedia)',
          score: score + 10,
        });
      }
      return pageItems;
    })(),

    (async () => {
      const commonsUrl = `https://commons.wikimedia.org/w/api.php?action=query&generator=search&gsrnamespace=6&gsrsearch=${encodeURIComponent(query)}&gsrlimit=${Math.max(8, limit * 2)}&prop=imageinfo&iiprop=url|size|extmetadata&iiurlwidth=960&format=json&origin=*`;
      const res = await fetch(commonsUrl, {
        headers: wikiHeaders,
        signal: AbortSignal.timeout(4500),
      });
      if (!res.ok) return [];
      const data = await res.json();
      const pages = Object.values(data?.query?.pages || {}) as any[];
      pages.sort((a, b) => (a.index || 999) - (b.index || 999));

      const commonsItems: SearchImageResult[] = [];
      for (const page of pages) {
        const info = page.imageinfo?.[0];
        const rawThumb = info?.thumburl || info?.url;
        if (!rawThumb) continue;

        const normalized = normalizeWikimediaUrl(rawThumb);
        const lower = normalized.toLowerCase();
        if (!/\.(jpg|jpeg|png|svg|webp)(\?|$)/.test(lower)) continue;
        if (info?.width && info?.height && (info.width < 220 || info.height < 160)) continue;

        const cleanTitle = (page.title || '')
          .replace(/^File:/i, '')
          .replace(/\.[^/.]+$/, '')
          .replace(/_/g, ' ');

        if (isUnacceptableOrWatermarkedImage(normalized, cleanTitle)) continue;

        const extMeta = info?.extmetadata || {};
        const licenseName = extMeta.LicenseShortName?.value || 'CC BY-SA / Public Domain';
        const descText = String(extMeta.ImageDescription?.value || '').replace(/<[^>]*>/g, '').slice(0, 140);

        const score = scoreImageRelevance(cleanTitle, descText, page.index || 999, queryTokens, category);
        if (score < 58) continue;

        const descUrl =
          info.descriptionurl ||
          `https://commons.wikimedia.org/wiki/${encodeURIComponent(String(page.title || '').replace(/ /g, '_'))}`;

        commonsItems.push({
          url: normalized,
          thumbnail: normalized,
          caption: cleanTitle,
          source: 'Wikimedia Commons',
          sourceUrl: descUrl,
          attribution: extMeta.Artist?.value
            ? `${String(extMeta.Artist.value).replace(/<[^>]*>/g, '').slice(0, 60)} (${licenseName})`
            : `Wikimedia Commons (${licenseName})`,
          license: licenseName,
          score: score + 14, // Prefer clean licensed educational Wikimedia diagrams
          width: info?.width,
          height: info?.height,
        });
      }
      return commonsItems;
    })(),
  ]);

  const combined = [
    ...(commonsResult.status === 'fulfilled' ? commonsResult.value : []),
    ...(wikiResult.status === 'fulfilled' ? wikiResult.value : []),
  ].sort((a, b) => (b.score || 0) - (a.score || 0));

  for (const item of combined) {
    if (!seenUrls.has(item.url)) {
      seenUrls.add(item.url);
      candidates.push(item);
      if (candidates.length >= limit) break;
    }
  }

  return candidates;
}

/**
 * Unified multi-engine search returning ONLY relevance-checked candidates (empty array if none qualify).
 */
export async function searchAllImages(
  rawQuery: string,
  limit: number = 10,
  engine: 'all' | 'web' | 'wikimedia' = 'all'
): Promise<SearchImageResult[]> {
  const query = sanitizeQuery(rawQuery);
  if (!query) return [];

  if (engine === 'web') return searchWebImages(query, limit);
  if (engine === 'wikimedia') return searchWikimediaImages(query, limit);

  const [wikiRes, webRes] = await Promise.allSettled([
    searchWikimediaImages(query, limit),
    searchWebImages(query, limit),
  ]);

  const wikiImages = wikiRes.status === 'fulfilled' ? wikiRes.value : [];
  const webImages = webRes.status === 'fulfilled' ? webRes.value : [];

  const combined = [...wikiImages, ...webImages].sort((a, b) => (b.score || 0) - (a.score || 0));
  const seen = new Set<string>();
  const results: SearchImageResult[] = [];
  for (const item of combined) {
    if (!seen.has(item.url)) {
      seen.add(item.url);
      results.push(item);
      if (results.length >= limit) break;
    }
  }
  return results;
}

export function extractCoreSubject(question: string, correctAnswer?: string): string {
  if (!question) return sanitizeQuery(correctAnswer || '');

  const quoteMatch = question.match(/["']([^"']{3,40})["']/);
  if (quoteMatch?.[1]) {
    const candidate = sanitizeQuery(quoteMatch[1]);
    if (candidate.length > 2) return candidate;
  }

  const clean = question
    .replace(
      /^(which of the following|what is the primary|what is|what are|explain how|describe the|who was|who discovered|where is|in what year did|why do|how does|what role does|which event|which organelle|which law|which principle|what term describes)\s+/i,
      ''
    )
    .replace(
      /\b(statement|correct|incorrect|following|best describes|primarily|regarding|between|concept|underlying|mechanism|phenomenon|aspect)\b/gi,
      ' '
    )
    .replace(/[?!.,;:()]/g, ' ')
    .trim();

  const words = clean
    .split(/\s+/)
    .filter(
      (w) =>
        w.length > 2 &&
        !['about', 'their', 'which', 'these', 'those', 'when', 'where', 'whose', 'would', 'could', 'should'].includes(
          w.toLowerCase()
        )
    );

  if (words.length > 0) return words.slice(0, 4).join(' ');
  if (correctAnswer && correctAnswer.length < 50) return sanitizeQuery(correctAnswer);
  return '';
}

/**
 * Resolves a verified educational image for a quiz question.
 * Returns null cleanly if no relevant educational visual exists (zero blind Unsplash fallback).
 */
export async function resolveDirectQuestionImage(
  searchQuery: string,
  questionText: string,
  quizTitle: string,
  index: number = 0,
  usedUrls?: Set<string>,
  correctAnswer?: string,
  options?: {
    subject?: string;
    academicProfile?: Partial<AcademicProfile> | null;
    questionStyle?: string;
  }
): Promise<EducationalImageResult | null> {
  const plan = await planEducationalVisual({
    concept: searchQuery || extractCoreSubject(questionText, correctAnswer),
    question: questionText,
    subject: options?.subject,
    academicProfile: options?.academicProfile,
    questionStyle: options?.questionStyle,
  });

  if (!plan.shouldFetch) {
    return null;
  }

  const cacheKey = `${plan.searchQuery.toLowerCase()}_${(correctAnswer || '').slice(0, 20).toLowerCase()}_${options?.academicProfile?.subLevel || 'general'}`;
  if (!usedUrls && imageCache.has(cacheKey)) {
    return imageCache.get(cacheKey) ?? null;
  }

  const queriesToTry: string[] = [];
  const pushUnique = (q: string) => {
    const clean = sanitizeQuery(q);
    if (clean.length >= 3 && !queriesToTry.includes(clean)) {
      queriesToTry.push(clean);
    }
  };

  pushUnique(plan.searchQuery);
  pushUnique(searchQuery);
  const extracted = extractCoreSubject(questionText, correctAnswer);
  pushUnique(extracted);

  for (const q of queriesToTry.slice(0, 3)) {
    try {
      // Wikimedia prioritized first for clean CC-licensed diagrams & micrographs, then general educational web search
      const candidates = await searchAllImages(q, 8, 'all');
      const best = candidates.find((c) => !usedUrls || !usedUrls.has(c.url));
      if (best && (best.score || 0) >= 62) {
        if (usedUrls) usedUrls.add(best.url);
        const metadata: StructuredImageMetadata = {
          url: best.url,
          thumbnail: best.thumbnail || best.url,
          title: best.caption || plan.concept,
          description: `Verified ${plan.imageType.replace(/_/g, ' ')} illustrating ${plan.concept}.`,
          source: best.source,
          sourceUrl: best.sourceUrl,
          attribution: best.attribution || best.source,
          license: best.license || 'Verified Open Educational Reference',
          imageType: plan.imageType,
          labels: plan.labels,
          whatToObserve: plan.whatToObserve,
          academicSuitability: plan.academicSuitability,
          relevanceScore: Math.min(99, Math.round(best.score || 75)),
          verified: true,
        };
        const result: EducationalImageResult = {
          url: best.url,
          thumbnail: best.thumbnail,
          caption: best.caption || plan.concept,
          layout: index % 2 === 0 ? 'top' : 'split',
          source: best.source,
          sourceUrl: best.sourceUrl,
          attribution: best.attribution,
          metadata,
        };
        imageCache.set(cacheKey, result);
        return result;
      }
    } catch (err: unknown) {
      console.warn(`[ImageService] Query "${q}" warning:`, (err as Error).message);
    }
  }

  // Honest null policy: never inject unrelated Unsplash stock clutter
  imageCache.set(cacheKey, null);
  return null;
}

/**
 * Planned & Verified Educational Image Collation Endpoint Handler.
 * Returns { success: true, bestMatch: null, candidates: [] } transparently if no relevant visual qualifies.
 */
export async function collateEducationalImage(params: {
  subject?: string;
  topic: string;
  question?: string;
  educationalPurpose?: string;
  learnerLevel?: string;
  requestedType?: string;
  academicProfile?: Partial<AcademicProfile> | null;
}) {
  const cleanTopic = sanitizeQuery(params.topic || 'Science Concept');
  const plan = await planEducationalVisual({
    concept: cleanTopic,
    question: params.question,
    subject: params.subject,
    academicProfile: params.academicProfile,
  });

  const queryVariations: string[] = [];
  if (params.requestedType && params.requestedType !== 'any') {
    queryVariations.push(`${cleanTopic} ${params.requestedType}`);
  }
  queryVariations.push(plan.searchQuery);
  queryVariations.push(`${cleanTopic} labeled diagram`);
  queryVariations.push(cleanTopic);

  const candidatePool: SearchImageResult[] = [];
  const seenUrls = new Set<string>();

  for (const q of Array.from(new Set(queryVariations)).slice(0, 3)) {
    try {
      const results = await searchAllImages(q, 8, 'all');
      for (const img of results) {
        if (!seenUrls.has(img.url) && !isUnacceptableOrWatermarkedImage(img.url, img.caption)) {
          seenUrls.add(img.url);
          candidatePool.push(img);
        }
      }
      if (candidatePool.length >= 10) break;
    } catch {
      // continue
    }
  }

  const scoredCandidates = candidatePool
    .map((candidate) => {
      const imgCategory = classifyEducationalImageCategory(
        `${candidate.caption} ${cleanTopic}`,
        params.subject
      );
      const boundedScore = Math.min(99, Math.max(50, Math.round(candidate.score || 70)));
      const meta: StructuredImageMetadata & { qualityVerified: boolean; educationalPurpose: string } = {
        url: candidate.url,
        thumbnail: candidate.thumbnail || candidate.url,
        title: candidate.caption || `${cleanTopic} Visual`,
        description: `Verified ${imgCategory.replace(/_/g, ' ')} depicting ${cleanTopic}.`,
        source: candidate.source || 'Wikimedia Commons',
        sourceUrl: candidate.sourceUrl,
        attribution: candidate.attribution || 'Wikimedia Commons / Educational Archive',
        license: candidate.license || 'CC BY-SA / Public Domain',
        imageType: imgCategory,
        labels: plan.labels.length > 0 ? plan.labels : [cleanTopic],
        whatToObserve: plan.whatToObserve,
        academicSuitability: plan.academicSuitability || params.learnerLevel || 'Standard Academic',
        relevanceScore: boundedScore,
        educationalPurpose:
          params.educationalPurpose ||
          `Supports conceptual clarity on ${cleanTopic} (${plan.academicSuitability}).`,
        verified: boundedScore >= 65,
        qualityVerified: boundedScore >= 65,
      };
      return meta;
    })
    .filter((c) => c.relevanceScore >= 60)
    .sort((a, b) => b.relevanceScore - a.relevanceScore);

  if (scoredCandidates.length > 0) {
    return {
      success: true,
      bestMatch: scoredCandidates[0],
      candidates: scoredCandidates.slice(0, 6),
      queryUsed: queryVariations[0],
      noSuitableImageReason: null,
    };
  }

  return {
    success: true,
    bestMatch: null,
    candidates: [],
    queryUsed: cleanTopic,
    noSuitableImageReason:
      'No verified, non-watermarked educational visual met relevance and quality thresholds for this concept.',
  };
}
