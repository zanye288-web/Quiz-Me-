import type { DifficultyType, Question } from '../types/quiz';

export type ArcadeSubject = 'Science' | 'Mathematics' | 'Computing' | 'History' | 'Literature';
export type ArcadeDifficultyTier = Extract<
  DifficultyType,
  'Beginner' | 'Easy' | 'Intermediate' | 'Advanced' | 'Expert'
>;

export interface ArcadeQuestion extends Question {
  tier: ArcadeDifficultyTier;
  tierLevel: 1 | 2 | 3 | 4 | 5;
  arcadeSubject: ArcadeSubject;
}

const makeArcadeQuestion = (
  id: number,
  tierLevel: 1 | 2 | 3 | 4 | 5,
  tier: ArcadeDifficultyTier,
  arcadeSubject: ArcadeSubject,
  question: string,
  options: [string, string, string, string],
  correct_answer: string,
  explanation: string,
  hint: string,
  success_quote: string
): ArcadeQuestion => ({
  id,
  type: 'multiple_choice',
  difficulty: tier,
  tier,
  tierLevel,
  subject: arcadeSubject,
  arcadeSubject,
  topic: arcadeSubject,
  question,
  options,
  correct_answer,
  explanation,
  points: tierLevel * 10,
  gamified_feedback: {
    hint,
    success_quote,
  },
});

export const ARCADE_QUESTION_BANK: ArcadeQuestion[] = [
  // ============================================================================
  // TIER 1: BEGINNER
  // ============================================================================
  makeArcadeQuestion(
    1001, 1, 'Beginner', 'Science',
    'Which organelle is universally referred to as the powerhouse of eukaryotic cells?',
    ['Mitochondria', 'Endoplasmic Reticulum', 'Ribosome', 'Lysosome'],
    'Mitochondria',
    'Mitochondria produce the majority of cellular energy in the form of ATP.',
    'Think ATP energy synthesis.',
    'Powerhouse master!'
  ),
  makeArcadeQuestion(
    1002, 1, 'Beginner', 'Mathematics',
    'What is the value of 7 × 8 + 4?',
    ['60', '56', '62', '64'],
    '60',
    'Following order of operations: 7 × 8 = 56, then 56 + 4 = 60.',
    'Multiply first, then add 4.',
    'Mental math lightning!'
  ),
  makeArcadeQuestion(
    1003, 1, 'Beginner', 'Science',
    'Which gas makes up roughly 78% of Earth’s atmosphere?',
    ['Nitrogen', 'Oxygen', 'Carbon Dioxide', 'Argon'],
    'Nitrogen',
    'Earth’s atmosphere is composed of about 78% nitrogen and 21% oxygen.',
    'Not oxygen — the silent majority gas.',
    'Atmospheric ace!'
  ),
  makeArcadeQuestion(
    1004, 1, 'Beginner', 'Computing',
    'In computing, what does "CPU" stand for?',
    ['Central Processing Unit', 'Computer Power Utility', 'Central Programming User', 'Core Process Unifier'],
    'Central Processing Unit',
    'The CPU is the primary electronic circuitry that executes computer instructions.',
    'It is the "brain" that processes instructions.',
    'Hardware maestro!'
  ),
  makeArcadeQuestion(
    1005, 1, 'Beginner', 'Science',
    'What is the chemical symbol for Gold on the periodic table?',
    ['Au', 'Ag', 'Fe', 'Gd'],
    'Au',
    'Au comes from the Latin word "Aurum", meaning shining dawn or gold.',
    'Derived from the Latin "Aurum".',
    'Golden genius!'
  ),
  makeArcadeQuestion(
    1006, 1, 'Beginner', 'Mathematics',
    'If two angles in a triangle measure 45° and 75°, what is the third angle?',
    ['60°', '50°', '70°', '80°'],
    '60°',
    'Interior angles of a Euclidean triangle always sum to 180°: 180 - 120 = 60°.',
    'All three angles add up to 180°.',
    'Geometry sharp!'
  ),
  makeArcadeQuestion(
    1007, 1, 'Beginner', 'History',
    'In which country were the ancient Pyramids of Giza built?',
    ['Egypt', 'Mesopotamia', 'Greece', 'Peru'],
    'Egypt',
    'The Great Pyramids of Giza were built near Cairo during Egypt’s Old Kingdom.',
    'Located along the Nile River.',
    'Ancient explorer!'
  ),
  makeArcadeQuestion(
    1008, 1, 'Beginner', 'Literature',
    'Which literary device attributes human emotions or traits to non-human objects?',
    ['Personification', 'Alliteration', 'Oxymoron', 'Onomatopoeia'],
    'Personification',
    'Personification gives human qualities to inanimate objects, animals, or ideas.',
    'Look at the root word "person".',
    'Literary virtuoso!'
  ),
  makeArcadeQuestion(
    1009, 1, 'Beginner', 'Computing',
    'How many bits make up one byte?',
    ['8 bits', '4 bits', '16 bits', '32 bits'],
    '8 bits',
    'A standard byte consists of 8 binary digits (bits), representing 256 values.',
    'It is a power of 2 between 4 and 16.',
    'Binary sharp!'
  ),
  makeArcadeQuestion(
    1010, 1, 'Beginner', 'Science',
    'What is the pH of pure neutral water at 25 °C?',
    ['7.0', '1.0', '5.5', '14.0'],
    '7.0',
    'Neutral solutions sit right at the center of the 0–14 pH scale at 7.0.',
    'Dead center of the 0–14 scale.',
    'Acid-base pro!'
  ),

  // ============================================================================
  // TIER 2: EASY
  // ============================================================================
  makeArcadeQuestion(
    1011, 2, 'Easy', 'Science',
    'Which planet rotates on its side with an extreme axial tilt near 98°?',
    ['Uranus', 'Neptune', 'Saturn', 'Mars'],
    'Uranus',
    'Uranus spins almost horizontally relative to its orbital plane (~98° tilt).',
    'The pale cyan ice giant before Neptune.',
    'Orbit navigator!'
  ),
  makeArcadeQuestion(
    1012, 2, 'Easy', 'Mathematics',
    'What is the prime factorization of 36?',
    ['2² × 3²', '2³ × 3', '4 × 9', '2 × 3³'],
    '2² × 3²',
    '36 = 4 × 9 = 2² × 3², where both 2 and 3 are prime numbers.',
    'Both bases must be prime numbers.',
    'Factor champion!'
  ),
  makeArcadeQuestion(
    1013, 2, 'Easy', 'Computing',
    'Which HTTP status code indicates that a requested webpage was not found?',
    ['404', '200', '301', '500'],
    '404',
    'HTTP 404 Not Found means the server could not locate the requested resource.',
    'Famous three-digit web error.',
    'Web sleuth!'
  ),
  makeArcadeQuestion(
    1014, 2, 'Easy', 'History',
    'Which 1919 treaty formally ended World War I?',
    ['Treaty of Versailles', 'Peace of Westphalia', 'Treaty of Ghent', 'Magna Carta'],
    'Treaty of Versailles',
    'Signed at the Palace of Versailles in June 1919, it formally concluded WWI.',
    'Named after a famous French royal palace.',
    'History scholar!'
  ),
  makeArcadeQuestion(
    1015, 2, 'Easy', 'Science',
    'What is the SI unit of electrical resistance?',
    ['Ohm (Ω)', 'Volt (V)', 'Ampere (A)', 'Watt (W)'],
    'Ohm (Ω)',
    'Electrical resistance is measured in Ohms (Ω), named after Georg Simon Ohm.',
    'Think Ohm’s Law: V = I × R.',
    'Circuit commander!'
  ),
  makeArcadeQuestion(
    1016, 2, 'Easy', 'Literature',
    'Who wrote the tragic play "Romeo and Juliet"?',
    ['William Shakespeare', 'Christopher Marlowe', 'Charles Dickens', 'Jane Austen'],
    'William Shakespeare',
    'William Shakespeare wrote Romeo and Juliet around 1595 in London.',
    'The Bard of Avon.',
    'Classic reader!'
  ),
  makeArcadeQuestion(
    1017, 2, 'Easy', 'Mathematics',
    'What is 15% of 200?',
    ['30', '25', '35', '40'],
    '30',
    '10% of 200 is 20, and 5% is 10, so 15% equals 20 + 10 = 30.',
    '15 per 100, doubled for 200.',
    'Percent ace!'
  ),
  makeArcadeQuestion(
    1018, 2, 'Easy', 'Computing',
    'Which data structure follows the Last-In, First-Out (LIFO) principle?',
    ['Stack', 'Queue', 'Hash Table', 'Linked List'],
    'Stack',
    'A stack pushes and pops elements from the top, making the last item added the first removed.',
    'Like a pile of plates.',
    'Structure strategist!'
  ),
  makeArcadeQuestion(
    1019, 2, 'Easy', 'Science',
    'Which blood cells carry oxygen from the lungs using hemoglobin?',
    ['Erythrocytes (Red Blood Cells)', 'Leukocytes', 'Platelets', 'Astrocytes'],
    'Erythrocytes (Red Blood Cells)',
    'Red blood cells (erythrocytes) pack hemoglobin to transport O₂ throughout the body.',
    'Erythro- means red.',
    'Hematology hero!'
  ),
  makeArcadeQuestion(
    1020, 2, 'Easy', 'History',
    'Which invention by Johannes Gutenberg around 1440 transformed literacy across Europe?',
    ['Movable-type printing press', 'Steam locomotive', 'Magnetic compass', 'Mechanical telegraph'],
    'Movable-type printing press',
    'Gutenberg’s movable-type press made books vastly cheaper and accelerated the Renaissance.',
    'It revolutionized book production.',
    'Renaissance mind!'
  ),

  // ============================================================================
  // TIER 3: INTERMEDIATE
  // ============================================================================
  makeArcadeQuestion(
    1021, 3, 'Intermediate', 'Mathematics',
    'What is the derivative of f(x) = 3x² with respect to x?',
    ['6x', '3x', '6x²', 'x³'],
    '6x',
    'Using the power rule d/dx(axⁿ) = n·axⁿ⁻¹, d/dx(3x²) = 2 × 3x¹ = 6x.',
    'Multiply the coefficient by the exponent 2.',
    'Calculus sharp!'
  ),
  makeArcadeQuestion(
    1022, 3, 'Intermediate', 'Science',
    'Which process moves water across a semipermeable membrane toward higher solute concentration?',
    ['Osmosis', 'Endocytosis', 'Transpiration', 'Fermentation'],
    'Osmosis',
    'Osmosis is passive diffusion of solvent (water) across a selectively permeable membrane.',
    'Passive movement of water molecules.',
    'Membrane master!'
  ),
  makeArcadeQuestion(
    1023, 3, 'Intermediate', 'Computing',
    'What is the worst-case time complexity of binary search on a sorted array of N items?',
    ['O(log N)', 'O(N²)', 'O(N)', 'O(1)'],
    'O(log N)',
    'Binary search eliminates half the remaining search interval on every comparison.',
    'The array halves each step.',
    'Algorithm ace!'
  ),
  makeArcadeQuestion(
    1024, 3, 'Intermediate', 'History',
    'Which economic crisis began with the Wall Street stock crash of October 1929?',
    ['The Great Depression', 'The Panic of 1873', 'The Dot-Com Bubble', 'The Stagflation Crisis'],
    'The Great Depression',
    'Black Tuesday in October 1929 heralded the severe global Great Depression of the 1930s.',
    'Lasted through the 1930s.',
    'Modern historian!'
  ),
  makeArcadeQuestion(
    1025, 3, 'Intermediate', 'Literature',
    'In George Orwell’s "1984", what is the slogan "War is Peace" an example of?',
    ['Paradox', 'Simile', 'Allusion', 'Euphemism'],
    'Paradox',
    'A paradox pairs seemingly contradictory ideas that reveal an ideological or deeper tension.',
    'Self-contradictory statement.',
    'Rhetoric master!'
  ),
  makeArcadeQuestion(
    1026, 3, 'Intermediate', 'Mathematics',
    'If log₂(x) = 5, what is the value of x?',
    ['32', '10', '25', '64'],
    '32',
    'log₂(x) = 5 means 2⁵ = x, and 2⁵ = 32.',
    'Raise 2 to the 5th power.',
    'Logarithm legend!'
  ),
  makeArcadeQuestion(
    1027, 3, 'Intermediate', 'Science',
    'Which subatomic particle defines the atomic number and element identity of an atom?',
    ['Proton', 'Neutron', 'Valence Electron', 'Positron'],
    'Proton',
    'An element’s atomic number (Z) equals the number of protons in its nucleus.',
    'Positively charged nuclear particle.',
    'Atomic architect!'
  ),
  makeArcadeQuestion(
    1028, 3, 'Intermediate', 'Computing',
    'In relational databases, what does the "A" in ACID transactions stand for?',
    ['Atomicity', 'Availability', 'Authentication', 'Asynchronous'],
    'Atomicity',
    'Atomicity guarantees a transaction executes all-or-nothing — never partially committed.',
    'Indivisible all-or-nothing execution.',
    'Database guru!'
  ),
  makeArcadeQuestion(
    1029, 3, 'Intermediate', 'History',
    'Which ancient trade network connected China with the Mediterranean world?',
    ['The Silk Road', 'The Amber Trail', 'The Spice Strait', 'The Royal Canal'],
    'The Silk Road',
    'The Silk Road linked East Asia, Central Asia, Persia, and the Mediterranean.',
    'Named after a prized Chinese textile.',
    'Trade chronicler!'
  ),
  makeArcadeQuestion(
    1030, 3, 'Intermediate', 'Literature',
    'How many lines does a traditional Shakespearean sonnet contain?',
    ['14 lines', '10 lines', '12 lines', '16 lines'],
    '14 lines',
    'A Shakespearean sonnet has 14 lines in iambic pentameter (three quatrains and a couplet).',
    'Three groups of 4 plus a rhyming couplet.',
    'Verse virtuoso!'
  ),

  // ============================================================================
  // TIER 4: ADVANCED
  // ============================================================================
  makeArcadeQuestion(
    1031, 4, 'Advanced', 'Mathematics',
    'What is the determinant of the 2×2 matrix [[4, 3], [2, 5]]?',
    ['14', '26', '20', '7'],
    '14',
    'For [[a, b], [c, d]], det = ad − bc = (4 × 5) − (3 × 2) = 20 − 6 = 14.',
    'Compute ad minus bc.',
    'Linear algebra pro!'
  ),
  makeArcadeQuestion(
    1032, 4, 'Advanced', 'Computing',
    'Which graph traversal algorithm uses a Queue to guarantee shortest paths in unweighted graphs?',
    ['Breadth-First Search (BFS)', 'Depth-First Search (DFS)', 'Kruskal’s Algorithm', 'Topological Sort'],
    'Breadth-First Search (BFS)',
    'BFS explores vertices layer-by-layer using a FIFO queue, finding minimum-edge paths.',
    'Explores level by level.',
    'Graph tactician!'
  ),
  makeArcadeQuestion(
    1033, 4, 'Advanced', 'Science',
    'Which enzyme synthesizes a complementary RNA strand from a DNA template during transcription?',
    ['RNA Polymerase', 'DNA Helicase', 'DNA Ligase', 'Reverse Transcriptase'],
    'RNA Polymerase',
    'RNA polymerase binds promoter regions and elongates mRNA from DNA templates.',
    'Builds the RNA polymer.',
    'Molecular biologist!'
  ),
  makeArcadeQuestion(
    1034, 4, 'Advanced', 'History',
    'Which 1648 series of treaties ended the Thirty Years’ War and shaped modern state sovereignty?',
    ['Peace of Westphalia', 'Congress of Vienna', 'Treaty of Tordesillas', 'Edict of Nantes'],
    'Peace of Westphalia',
    'The Peace of Westphalia established territorial sovereignty norms in European diplomacy.',
    'Named after a region in northwestern Germany.',
    'Diplomacy expert!'
  ),
  makeArcadeQuestion(
    1035, 4, 'Advanced', 'Literature',
    'Which narrative technique presents an uninterrupted flow of a character’s inner thoughts?',
    ['Stream of consciousness', 'Epistolary framing', 'Dramatic monologue', 'Foreshadowing'],
    'Stream of consciousness',
    'Pioneered by Woolf and Joyce, stream of consciousness mimics continuous interior thought.',
    'Used famously in Virginia Woolf’s Mrs Dalloway.',
    'Modernist critic!'
  ),
  makeArcadeQuestion(
    1036, 4, 'Advanced', 'Mathematics',
    'What is the integral ∫ 6x² dx (omitting the constant C)?',
    ['2x³', '12x', '3x³', '6x³'],
    '2x³',
    'By the reverse power rule: ∫ 6x² dx = 6 · (x³ / 3) = 2x³.',
    'Check which option differentiates back to 6x².',
    'Integral master!'
  ),
  makeArcadeQuestion(
    1037, 4, 'Advanced', 'Science',
    'In thermodynamics, which law states that the entropy of an isolated system never decreases?',
    ['Second Law of Thermodynamics', 'First Law of Thermodynamics', 'Zeroth Law', 'Third Law'],
    'Second Law of Thermodynamics',
    'The Second Law governs irreversibility and states total entropy in isolated systems increases or stays constant.',
    'First is conservation of energy; this one governs disorder.',
    'Entropy scholar!'
  ),
  makeArcadeQuestion(
    1038, 4, 'Advanced', 'Computing',
    'Which public-key cryptosystem derives its security from the difficulty of factoring large semiprimes?',
    ['RSA', 'AES-256', 'SHA-256', 'ChaCha20'],
    'RSA',
    'RSA relies on the asymmetry between multiplying two large primes and factoring their product.',
    'Named after Rivest, Shamir, and Adleman.',
    'Cipher master!'
  ),
  makeArcadeQuestion(
    1039, 4, 'Advanced', 'History',
    'Which West African empire flourished in the 14th century under Mansa Musa and centered on Timbuktu?',
    ['Mali Empire', 'Kingdom of Kush', 'Carthaginian Empire', 'Songhai Caliphate'],
    'Mali Empire',
    'Mansa Musa’s Mali Empire became famed for Timbuktu’s scholarship and trans-Saharan gold trade.',
    'Preceded Songhai in West Africa.',
    'Global historian!'
  ),
  makeArcadeQuestion(
    1040, 4, 'Advanced', 'Literature',
    'In Aristotelian poetics, what term describes the tragic flaw or error in judgment leading to a hero’s downfall?',
    ['Hamartia', 'Catharsis', 'Anagnorisis', 'Hubris'],
    'Hamartia',
    'Hamartia is the fatal error or tragic flaw; catharsis is the audience’s emotional purging.',
    'Greek term literally meaning "missing the mark".',
    'Poetics scholar!'
  ),

  // ============================================================================
  // TIER 5: EXPERT
  // ============================================================================
  makeArcadeQuestion(
    1041, 5, 'Expert', 'Mathematics',
    'By Euler’s identity, what is the value of e^(iπ) + 1?',
    ['0', '1', '-1', 'i'],
    '0',
    'Euler’s formula e^(iπ) = cos(π) + i·sin(π) = −1, so e^(iπ) + 1 = 0.',
    'Connects e, i, π, 1, and 0.',
    'Euler master!'
  ),
  makeArcadeQuestion(
    1042, 5, 'Expert', 'Computing',
    'What is the amortized worst-case lookup complexity of a dynamic hash table, vs worst-case unrescaled collision?',
    ['O(1) average · O(N) worst-case', 'O(log N) average · O(N) worst-case', 'O(1) average · O(log N) worst-case', 'O(N) average · O(N²) worst-case'],
    'O(1) average · O(N) worst-case',
    'Good hash functions yield O(1) expected lookup, though adversarial collisions degrade chained buckets to O(N).',
    'Constant expected time; linear if all keys collide.',
    'Systems grandmaster!'
  ),
  makeArcadeQuestion(
    1043, 5, 'Expert', 'Science',
    'Which Heisenberg uncertainty inequality relates minimum simultaneous standard deviations of position (Δx) and momentum (Δp)?',
    ['Δx · Δp ≥ ħ / 2', 'Δx · Δp ≤ h', 'Δx / Δp = c', 'Δx + Δp ≥ ħ'],
    'Δx · Δp ≥ ħ / 2',
    'Quantum mechanics forbids preparing a state with Δx·Δp below half the reduced Planck constant ħ.',
    'Product of uncertainties has a lower bound of ħ/2.',
    'Quantum sage!'
  ),
  makeArcadeQuestion(
    1044, 5, 'Expert', 'Mathematics',
    'What is the eigenvalues sum (trace) of any 3×3 matrix with diagonal entries [5, −2, 4]?',
    ['7', '11', '-40', '3'],
    '7',
    'The trace of a square matrix equals both the sum of diagonal entries and the sum of its eigenvalues: 5 + (−2) + 4 = 7.',
    'Trace equals sum of the main diagonal.',
    'Spectral wizard!'
  ),
  makeArcadeQuestion(
    1045, 5, 'Expert', 'Computing',
    'In the CAP theorem for distributed data stores, what trade-off applies during a network Partition (P)?',
    ['Consistency (C) vs Availability (A)', 'Latency vs Throughput', 'Durability vs Atomicity', 'Encryption vs Replication'],
    'Consistency (C) vs Availability (A)',
    'When a network partition occurs, a distributed system must choose between returning consistent reads or remaining fully available.',
    'Pick between C and A when P happens.',
    'Distributed architect!'
  ),
  makeArcadeQuestion(
    1046, 5, 'Expert', 'Science',
    'In enzyme kinetics, at what substrate concentration [S] does reaction velocity equal ½ Vmax?',
    ['[S] = Km (Michaelis constant)', '[S] = 2 × Km', '[S] = Vmax / 2', '[S] = 1 / kcat'],
    '[S] = Km (Michaelis constant)',
    'From the Michaelis-Menten equation v = Vmax[S]/(Km + [S]), setting [S] = Km yields v = ½Vmax.',
    'Named after Leonor Michaelis.',
    'Biochem prodigy!'
  ),
  makeArcadeQuestion(
    1047, 5, 'Expert', 'History',
    'Which 1944 monetary conference established the IMF and the World Bank?',
    ['Bretton Woods Conference', 'Yalta Conference', 'Potsdam Conference', 'Dumbarton Oaks Conference'],
    'Bretton Woods Conference',
    'Delegates from 44 nations met in Bretton Woods, New Hampshire in 1944 to design the postwar monetary system.',
    'Named after a resort town in New Hampshire.',
    'Economic historian!'
  ),
  makeArcadeQuestion(
    1048, 5, 'Expert', 'Literature',
    'Which Russian novelist wrote "Crime and Punishment" and "The Brothers Karamazov"?',
    ['Fyodor Dostoevsky', 'Leo Tolstoy', 'Anton Chekhov', 'Ivan Turgenev'],
    'Fyodor Dostoevsky',
    'Dostoevsky explored moral psychology and existential guilt in Crime and Punishment (1866).',
    'Author of Raskolnikov’s story.',
    'World literature titan!'
  ),
  makeArcadeQuestion(
    1049, 5, 'Expert', 'Computing',
    'Which complexity class contains decision problems verifiable in polynomial time by a deterministic Turing machine?',
    ['NP', 'PSPACE', 'EXPTIME', 'NL'],
    'NP',
    'NP (Nondeterministic Polynomial time) equivalently captures problems with polynomial-time verifiers.',
    'Famous companion to P in P vs NP.',
    'Complexity theorist!'
  ),
  makeArcadeQuestion(
    1050, 5, 'Expert', 'Science',
    'Which particle mediates the strong nuclear force binding quarks inside protons and neutrons?',
    ['Gluon', 'Boson W⁻', 'Photon', 'Graviton'],
    'Gluon',
    'Gluons are massless gauge bosons of quantum chromodynamics that "glue" quarks together.',
    'Think of the word "glue".',
    'Particle physicist!'
  ),
];

export function getArcadeQuestionsByTier(tierLevel: 1 | 2 | 3 | 4 | 5): ArcadeQuestion[] {
  return ARCADE_QUESTION_BANK.filter((q) => q.tierLevel === tierLevel);
}

export function getArcadeQuestionsBySubject(subject: ArcadeSubject): ArcadeQuestion[] {
  return ARCADE_QUESTION_BANK.filter((q) => q.arcadeSubject === subject);
}
