// Sample data used only in demo mode (when Supabase is not configured).
// The shapes match what lib/data.js returns from the real database.

const institution = {
  id: 'demo-institution',
  name: 'Demo Hills Academy',
  type: 'school',
  country: 'Kenya',
  description: 'A sample secondary school used to explore Zuriora.',
  join_code: 'DEMO2026',
  created_at: '2026-01-15T08:00:00Z',
};

const students = [
  { id: 'm1', role: 'student', status: 'active', created_at: '2026-02-02T08:00:00Z', profiles: { full_name: 'Amina Wanjiru', grade_level: 'Grade 9' } },
  { id: 'm2', role: 'student', status: 'active', created_at: '2026-02-03T08:00:00Z', profiles: { full_name: 'Brian Otieno', grade_level: 'Grade 9' } },
  { id: 'm3', role: 'student', status: 'active', created_at: '2026-02-05T08:00:00Z', profiles: { full_name: 'Cynthia Mutua', grade_level: 'Grade 10' } },
  { id: 'm4', role: 'student', status: 'pending', created_at: '2026-10-20T08:00:00Z', profiles: { full_name: 'Daniel Kiptoo', grade_level: 'Grade 8' } },
];

const teachers = [
  { id: 'm5', role: 'teacher', status: 'active', created_at: '2026-01-20T08:00:00Z', profiles: { full_name: 'Grace Njeri', grade_level: null } },
  { id: 'm6', role: 'teacher', status: 'pending', created_at: '2026-10-19T08:00:00Z', profiles: { full_name: 'Peter Maina', grade_level: null } },
];

export const DEMO_USERS = {
  student: {
    id: 'demo-student',
    email: 'amina@demo.zuriora.test',
    profile: {
      id: 'demo-student',
      role: 'student',
      full_name: 'Amina Wanjiru',
      grade_level: 'Grade 9',
      bio: 'I enjoy maths and want to get better at chemistry.',
      country: 'Kenya',
      created_at: '2026-02-02T08:00:00Z',
    },
  },
  teacher: {
    id: 'demo-teacher',
    email: 'grace@demo.zuriora.test',
    profile: {
      id: 'demo-teacher',
      role: 'teacher',
      full_name: 'Grace Njeri',
      grade_level: null,
      bio: 'Mathematics teacher, Grades 8 to 10.',
      country: 'Kenya',
      created_at: '2026-01-20T08:00:00Z',
    },
  },
  institution: {
    id: 'demo-institution-owner',
    email: 'admin@demo.zuriora.test',
    profile: {
      id: 'demo-institution-owner',
      role: 'institution',
      full_name: 'Samuel Karanja',
      grade_level: null,
      bio: 'Deputy principal at Demo Hills Academy.',
      country: 'Kenya',
      created_at: '2026-01-15T08:00:00Z',
    },
  },
  publisher: {
    id: 'demo-publisher',
    email: 'editor@demo.zuriora.test',
    profile: {
      id: 'demo-publisher',
      role: 'publisher',
      full_name: 'Lucy Achieng',
      grade_level: null,
      bio: 'Commissioning editor at Savanna Press.',
      country: 'Kenya',
      created_at: '2026-03-01T08:00:00Z',
    },
  },
};

export const DEMO_DATA = {
  institution,
  members: [...teachers, ...students],
  memberships: {
    student: [
      {
        id: 'demo-membership-student',
        role: 'student',
        status: 'active',
        created_at: '2026-02-02T08:00:00Z',
        institutions: { id: institution.id, name: institution.name, type: institution.type, country: institution.country },
      },
    ],
    teacher: [
      {
        id: 'demo-membership-teacher',
        role: 'teacher',
        status: 'active',
        created_at: '2026-01-20T08:00:00Z',
        institutions: { id: institution.id, name: institution.name, type: institution.type, country: institution.country },
      },
    ],
  },
  roster: students
    .filter((s) => s.status === 'active')
    .map((s) => ({ ...s, institution_id: institution.id, institutions: { name: institution.name } })),
  publisher: {
    id: 'demo-publisher-profile',
    name: 'Savanna Press',
    description: 'Independent publisher of secondary school science and mathematics textbooks.',
    website: 'https://example.com',
    contact_email: 'editor@example.com',
    verified: false,
    created_at: '2026-03-01T08:00:00Z',
  },
};

// ---------------------------------------------------------------- Phase 2: library samples
const demoPublisher = { id: 'demo-publisher-profile', name: 'Savanna Press', verified: true };

function demoBook(id, title, author, grade, subject, topic, access, extra = {}) {
  return {
    id: `00000000-0000-4000-8000-0000000000${id}`,
    publisher_id: demoPublisher.id,
    owner_id: 'demo-publisher',
    title,
    author,
    description: `${title} explains the key ideas step by step, with worked examples and practice questions. (Sample book for the demo.)`,
    grade_level: grade,
    subject,
    topic,
    language: 'English',
    isbn: null,
    access_type: access,
    price_cents: access === 'paid' ? 150000 : null,
    currency: 'KES',
    copyright_holder: 'Savanna Press',
    rights_confirmed: true,
    cover_path: null,
    preview_path: null,
    file_path: null,
    file_size: null,
    status: 'approved',
    review_note: null,
    published_at: '2026-09-01T08:00:00Z',
    created_at: '2026-08-20T08:00:00Z',
    updated_at: '2026-09-01T08:00:00Z',
    publishers: demoPublisher,
    ...extra,
  };
}

export const DEMO_BOOKS = [
  demoBook('01', 'Mathematics Made Clear, Grade 9', 'J. Otieno', 'Grade 9', 'Mathematics', 'Algebra', 'free'),
  demoBook('02', 'Understanding Chemistry', 'M. Kamau', 'Grade 10', 'Chemistry', 'Atoms and bonding', 'restricted'),
  demoBook('03', 'Physics in Everyday Life', 'A. Mwangi', 'Grade 11', 'Physics', 'Motion and forces', 'free'),
  demoBook('04', 'Kiswahili Fasaha', 'R. Wekesa', 'Grade 8', 'Kiswahili', 'Sarufi', 'free'),
  demoBook('05', 'Biology Revision Guide', 'L. Achieng', 'Grade 10', 'Biology', 'Cells', 'paid'),
  demoBook('06', 'Geography of East Africa', 'P. Mutua', 'Grade 7', 'Geography', 'Rivers and lakes', 'restricted'),
  demoBook('07', 'Creative Writing Workshop', 'S. Njoroge', 'Grade 9', 'English', 'Essays', 'free'),
  demoBook('08', 'Computer Studies Basics', 'D. Kiprop', 'Grade 8', 'Computer Studies', 'Spreadsheets', 'free'),
];

// Books shown on the demo publisher's "My books" page.
export const DEMO_MY_BOOKS = [
  { ...DEMO_BOOKS[0] },
  demoBook('09', 'Chemistry Practicals Handbook', 'M. Kamau', 'Grade 11', 'Chemistry', 'Lab safety', 'free', {
    status: 'submitted',
    published_at: null,
    submitted_at: '2026-10-20T08:00:00Z',
    file_path: 'demo/file.pdf',
  }),
  demoBook('10', 'Draft: Entrepreneurship Notes', 'Lucy Achieng', 'Grade 12', 'Business Studies', 'Start-ups', 'free', {
    status: 'rejected',
    published_at: null,
    review_note: 'Please upload a clearer scan of chapters 3 and 4.',
    file_path: 'demo/file.pdf',
  }),
];
