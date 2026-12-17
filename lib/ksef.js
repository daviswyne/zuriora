// KSEF project workspace: report sections, categories and the 80-mark score sheet.
// Source: public KSEF score sheet and 2026 category lists (see docs/KSEF.md). The marks are
// ALSO stored in the database (ksef_rubric) and checked there; tests keep the two in step.

export const KSEF_LEVELS = [
  { value: 'jss', label: 'Junior school (JSS)' },
  { value: 'senior', label: 'Senior school' },
];

export const JSS_CATEGORIES = [
  'Mathematical, Chemical and Physical Science', 'Biological and Environmental Science', 'Agriculture',
  'Technology and Engineering', 'Energy and Transportation', 'Social and Behavioural Science',
];

export const SENIOR_CATEGORIES = [
  'Mathematical Science', 'Physics', 'Computer Science', 'Chemistry', 'Biology', 'Energy and Transportation',
  'Environmental Science and Management', 'Agriculture', 'Food Technology / Home Economics', 'Engineering',
  'Technology and Applied Technology', 'Behavioural Science', 'Automation and Mission-Based Robotics',
  'Research-Based Robotics and Intelligent Machines', 'Clothing, Textiles and Decor',
  'Microbiology and Health Science', 'Space Science', 'Waste Management',
];

export function categoriesFor(level) {
  return level === 'jss' ? JSS_CATEGORIES : level === 'senior' ? SENIOR_CATEGORIES : [];
}

export const SECTION_MAX_LENGTH = 8000;

export const SECTIONS = [
  { key: 'cover', label: 'Cover page', hint: 'Project title, category, school, names of students and teacher.' },
  { key: 'declaration', label: 'Declaration', hint: 'A statement that the work is your own.' },
  { key: 'plagiarism', label: 'Plagiarism statement', hint: 'Say that you have not copied, and that sources are named.' },
  { key: 'abstract', label: 'Abstract', hint: 'A short summary: the problem, what you did, what you found.' },
  { key: 'acknowledgements', label: 'Acknowledgements', hint: 'Thank the people who helped you.' },
  { key: 'ch1', label: 'Chapter 1: Introduction', hint: 'Background, the problem, aim or hypothesis, objectives.' },
  { key: 'ch2', label: 'Chapter 2: Literature review', hint: 'What others have found. Name every source.' },
  { key: 'ch3', label: 'Chapter 3: Methodology', hint: 'Materials, variables, and the steps you followed.' },
  { key: 'ch4', label: 'Chapter 4: Data analysis and interpretation', hint: 'Your results and what they mean. Match them to your objectives.' },
  { key: 'ch5', label: 'Chapter 5: Conclusion and recommendations', hint: 'Answer each objective. Say what could be done next.' },
  { key: 'references', label: 'References (APA)', hint: 'Author, year, title, where it was published.' },
];
export const SECTION_KEYS = SECTIONS.map((s) => s.key);

// The score sheet: three parts, 80 marks.
export const RUBRIC = [
  { part: 'A', title: 'Written communication', items: [
    ['A1', 'Write-up neatly and logically organised', 2], ['A2', 'Background research and introduction', 2],
    ['A3', 'Written language (write-up and poster)', 2], ['A4', 'Aim, hypothesis or objectives', 2],
    ['A5', 'Methods and materials', 2], ['A6', 'Variables identified', 2], ['A7', 'Results', 2],
    ['A8', 'Analysis of results', 2], ['A9', 'Discussion of results', 2],
    ['A10', 'Future research possibilities and recommendations', 2], ['A11', 'Conclusions', 2],
    ['A12', 'References', 2], ['A13', 'Acknowledgements', 2], ['A14', 'Display board', 2], ['A15', 'Project data file', 2],
  ] },
  { part: 'B', title: 'Oral communication', items: [
    ['B1', 'Capture of interest', 1], ['B2', 'Enthusiasm and effort', 1], ['B3', 'Voice and tone', 1],
    ['B4', 'Self-confidence', 1], ['B5', 'Scientific language', 1], ['B6', 'Response to questions', 2],
    ['B7', 'Presentation of the project', 2], ['B8', 'Limitations, weaknesses and gaps', 2],
    ['B9', 'Suggestions for expansion', 2], ['B10', 'Authenticity', 2],
  ] },
  { part: 'C', title: 'Scientific thought, method and creativity', items: [
    ['C1', 'Statement of the problem', 2], ['C2', 'Introduction and background information', 2],
    ['C3', 'Application of scientific concepts to everyday life', 3], ['C4', 'Subject mastery', 3],
    ['C5', 'Literature review', 2], ['C6', 'Data', 3], ['C7', 'Variables', 2], ['C8', 'Statement of originality', 2],
    ['C9', 'Logical sequence and experimental design (apparatus 2, procedure 2, illustrations 3)', 7],
    ['C10', 'Linkage to emerging issues', 2], ['C11', 'Originality', 3], ['C12', 'Creativity', 2],
    ['C13', 'Skill (workmanship of the display)', 2],
  ] },
];

export const RUBRIC_MAX = Object.fromEntries(RUBRIC.flatMap((p) => p.items.map(([k, , m]) => [k, m])));
export const RUBRIC_TOTAL = Object.values(RUBRIC_MAX).reduce((a, b) => a + b, 0); // 80

export function scoreTotal(scores) {
  return Object.entries(scores || {}).reduce((sum, [k, v]) => sum + (RUBRIC_MAX[k] !== undefined ? Number(v) || 0 : 0), 0);
}

// Parse the score form: fields named s_A1 ... Returns { scores } or { error }.
export function parseScores(formData) {
  const scores = {};
  for (const key of Object.keys(RUBRIC_MAX)) {
    const raw = formData.get(`s_${key}`);
    if (raw === null || raw === '') continue;
    const n = Number(raw);
    if (!Number.isInteger(n) || n < 0 || n > RUBRIC_MAX[key]) return { error: `${key} must be a whole number from 0 to ${RUBRIC_MAX[key]}.` };
    scores[key] = n;
  }
  return { scores };
}

export function validateProject(input) {
  const errors = {};
  const data = { title: String(input.title ?? '').trim(), level: String(input.level ?? ''), category: String(input.category ?? '') };
  if (data.title.length < 3 || data.title.length > 150) errors.title = 'Give your project a title of 3 to 150 characters.';
  if (!KSEF_LEVELS.some((l) => l.value === data.level)) errors.level = 'Choose JSS or Senior school.';
  else if (!categoriesFor(data.level).includes(data.category)) errors.category = 'Choose a category from the list.';
  return { ok: Object.keys(errors).length === 0, errors, data };
}

export function ksefErrorMessage(error) {
  const m = String(error?.message ?? '');
  if (m.includes('LIMIT')) return 'You can have up to 5 projects. Delete one first.';
  if (m.includes('NOT_ALLOWED')) return 'You cannot do that for this project.';
  if (m.includes('NOT_FOUND')) return 'We could not find that project.';
  if (m.includes('INVALID_INPUT')) return 'Please check the numbers and try again.';
  return 'Something went wrong. Please try again.';
}
