import LegalPage from '@/components/LegalPage';

export const metadata = { title: 'Acceptable Use | Zuriora' };

export default function Page() {
  return (
    <LegalPage
      title="Acceptable Use"
      intro="Zuriora is a place for learning, used by many young people. These rules keep it safe and fair."
      sections={[
        { h: 'Do not', ul: [
          'Bully, threaten, insult, harass or shame anyone, including in messages.',
          'Share sexual, violent, hateful or otherwise harmful content.',
          'Ask a student for personal contact details, photos or a meeting outside Zuriora.',
          'Pretend to be someone else or use another person’s account.',
          'Claim to be a teacher, school or publisher when you are not, give a false school name or proof link, or confirm or vouch for people you do not know.',
          'Say you are over 18 when you are not, to avoid the checks on private messages.',
          'Cheat: share quiz answers, use a second account to earn points, or try to bypass limits.',
          'Upload viruses, try to break into the site, or look for data you are not allowed to see.',
          'Copy, scrape or share protected books and files.',
          'Use the AI helpers to produce harmful content or to do a graded exam for you.',
        ]},
        { h: 'Messaging, blocking and reports', p: [
          'Messaging is limited to teachers and their students, institutions and their members, and teachers within one institution. Anyone can block a person. Any message can be reported, and administrators review reports. Please report anything that makes you feel unsafe. If someone is in immediate danger, contact local emergency services or the police.',
        ]},
        { h: 'What may happen', p: [
          'We may remove content, remove points, limit features, suspend or close accounts, and where the law requires, report serious matters to the authorities. We try to be fair and may ask you to explain.',
        ]},
      ]}
    />
  );
}
