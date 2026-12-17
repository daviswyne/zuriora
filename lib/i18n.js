// Two languages for the main screens: English (default) and Kiswahili.
// Anything missing in Kiswahili falls back to English, so a gap never shows a blank.
// Swahili wording should be read by a fluent speaker or a teacher before real use.

export const LANGS = ['en', 'sw'];
export const LANG_COOKIE = 'zuriora_lang';

export function normaliseLang(value) {
  return LANGS.includes(value) ? value : 'en';
}

const en = {
  'nav.overview': 'Overview', 'nav.learn': 'Learn', 'nav.classes': 'Classes', 'nav.quizzes': 'Quizzes',
  'nav.reports': 'Reports', 'nav.rewards': 'Rewards', 'nav.ai': 'AI helper', 'nav.library': 'Library',
  'nav.messages': 'Messages', 'nav.mybooks': 'My books', 'nav.premium': 'Go Premium', 'nav.premiumOn': 'Premium ✓',
  'nav.admin': 'Admin', 'nav.profile': 'Profile', 'nav.signout': 'Sign out', 'nav.skip': 'Skip to main content',
  'shell.problem': 'Something wrong?', 'shell.report': 'Report a problem',
  'role.student': 'Student', 'role.teacher': 'Teacher', 'role.institution': 'Institution', 'role.publisher': 'Publisher',
  'roledesc.student': 'Learn with digital textbooks, quizzes, flashcards and AI help.',
  'roledesc.teacher': 'Run classes, set work and see where students need support.',
  'roledesc.institution': 'Manage your school, its teachers, students and reports.',
  'roledesc.publisher': 'Publish textbooks and reach schools and learners.',
  'home.signin': 'Sign in', 'home.create': 'Create account', 'home.dashboard': 'Go to dashboard',
  'home.title': 'One place where students, teachers, schools and publishers learn together',
  'home.sub': 'Zuriora is an education platform that is free for students and built to grow with the schools and publishers who serve them.',
  'home.cta': 'Create a free account', 'home.tour': 'Take the 1-minute tour', 'home.choose': 'Choose how you use Zuriora', 'home.join': 'Join as',
  'login.title': 'Welcome back', 'login.sub': 'Sign in to continue learning.', 'login.pending': 'Signing in…',
  'login.new': 'New to Zuriora?', 'login.create': 'Create an account', 'login.forgot': 'Forgot your password?',
  'f.email': 'Email', 'f.password': 'Password', 'f.fullname': 'Full name',
  'reg.title': 'Create your account', 'reg.sub': 'Free for students. It takes about a minute.',
  'reg.pending': 'Creating account…', 'reg.have': 'Already have an account?',
  'reg.pwhelp': 'At least 8 characters, with a letter and a number.', 'reg.iam': 'I am a',
  'reg.agree': 'I agree to the Terms of Use and the Privacy Policy.',
  'reg.guardian': 'I am 18 or older, or a parent or guardian knows I am using Zuriora.',
  'student.welcome': 'Welcome,',
  'footer.note': 'Zuriora is a study aid and an early version. AI answers can be wrong, so check important facts with your teacher.',
  'footer.read': 'Read the disclaimer',
  'lang.switch': 'Kiswahili',
};

const sw = {
  'nav.overview': 'Muhtasari', 'nav.learn': 'Jifunze', 'nav.classes': 'Madarasa', 'nav.quizzes': 'Majaribio',
  'nav.reports': 'Ripoti', 'nav.rewards': 'Zawadi', 'nav.ai': 'Msaidizi wa AI', 'nav.library': 'Maktaba',
  'nav.messages': 'Ujumbe', 'nav.mybooks': 'Vitabu vyangu', 'nav.premium': 'Pata Premium', 'nav.premiumOn': 'Premium ✓',
  'nav.admin': 'Msimamizi', 'nav.profile': 'Wasifu', 'nav.signout': 'Toka', 'nav.skip': 'Ruka hadi maudhui makuu',
  'shell.problem': 'Kuna tatizo?', 'shell.report': 'Ripoti tatizo',
  'role.student': 'Mwanafunzi', 'role.teacher': 'Mwalimu', 'role.institution': 'Taasisi', 'role.publisher': 'Mchapishaji',
  'roledesc.student': 'Jifunze kwa vitabu vya kidijitali, majaribio, kadi za kukariri na msaada wa AI.',
  'roledesc.teacher': 'Ongoza madarasa, toa kazi na uone wanafunzi wanaohitaji msaada.',
  'roledesc.institution': 'Simamia shule yako, walimu wake, wanafunzi na ripoti.',
  'roledesc.publisher': 'Chapisha vitabu vya kiada na uwafikie shule na wanafunzi.',
  'home.signin': 'Ingia', 'home.create': 'Fungua akaunti', 'home.dashboard': 'Nenda kwenye dashibodi',
  'home.title': 'Mahali pamoja ambapo wanafunzi, walimu, shule na wachapishaji hujifunza pamoja',
  'home.sub': 'Zuriora ni jukwaa la elimu ambalo ni bure kwa wanafunzi na limejengwa ili kukua pamoja na shule na wachapishaji wanaowahudumia.',
  'home.cta': 'Fungua akaunti ya bure', 'home.tour': 'Tazama ziara ya dakika 1', 'home.choose': 'Chagua jinsi unavyotumia Zuriora', 'home.join': 'Jiunge kama',
  'login.title': 'Karibu tena', 'login.sub': 'Ingia ili uendelee kujifunza.', 'login.pending': 'Inaingia…',
  'login.new': 'Mgeni kwenye Zuriora?', 'login.create': 'Fungua akaunti', 'login.forgot': 'Umesahau nenosiri?',
  'f.email': 'Barua pepe', 'f.password': 'Nenosiri', 'f.fullname': 'Jina kamili',
  'reg.title': 'Fungua akaunti yako', 'reg.sub': 'Ni bure kwa wanafunzi. Inachukua takriban dakika moja.',
  'reg.pending': 'Inafungua akaunti…', 'reg.have': 'Tayari una akaunti?',
  'reg.pwhelp': 'Angalau herufi 8, zikiwa na herufi na nambari.', 'reg.iam': 'Mimi ni',
  'reg.agree': 'Nakubali Masharti ya Matumizi na Sera ya Faragha.',
  'reg.guardian': 'Nina umri wa miaka 18 au zaidi, au mzazi au mlezi anajua ninatumia Zuriora.',
  'student.welcome': 'Karibu,',
  'footer.note': 'Zuriora ni msaada wa kujifunza na bado ni toleo la awali. Majibu ya AI yanaweza kuwa na makosa, kwa hiyo hakikisha mambo muhimu na mwalimu wako.',
  'footer.read': 'Soma tangazo la tahadhari',
  'lang.switch': 'English',
};

export const DICTIONARIES = { en, sw };

export function tr(lang, key) {
  const l = normaliseLang(lang);
  return DICTIONARIES[l][key] ?? DICTIONARIES.en[key] ?? key;
}
