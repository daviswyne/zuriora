import LegalPage from '@/components/LegalPage';

export const metadata = { title: 'Disclaimer' };

export default function DisclaimerPage() {
  return (
    <LegalPage
      title="Disclaimer"
      intro="Zuriora is a learning support tool. Please read this short disclaimer so you know what to expect."
      sections={[
        {
          h: 'A tool to help you study',
          p: [
            'Zuriora helps learners practise, plan and stay motivated. It does not replace your teacher, your school or your textbooks, and it cannot promise any exam result or grade.',
            'Quizzes, scores, points and recovery plans are study aids. Always follow your school\'s own marking and instructions.',
          ],
        },
        {
          h: 'AI answers can be wrong',
          p: [
            'The AI helper is a computer program, not a person. It can make mistakes or leave things out. Check important answers with your teacher or textbook before you rely on them, especially for homework you will hand in.',
            'Do not type personal details such as your full name, phone number, address or passwords into the AI helper.',
          ],
        },
        {
          h: 'Encouragement and Strict Class',
          p: [
            'Strict Class is firm but respectful. It is meant to help you recover and improve, never to shame you.',
            'Encouraging messages, including any Bible verses, are general encouragement. A low score is never a punishment from God or from anyone else.',
          ],
        },
        {
          h: 'Not professional advice',
          p: [
            'Nothing on Zuriora is medical, legal, financial or counselling advice. If you feel unsafe or very low, please talk to a trusted adult, a teacher or a local helpline.',
          ],
        },
        {
          h: 'Early version',
          p: [
            'Zuriora is an early version that is still being tested. Features can change or be unavailable, and online payment is not switched on. We do our best to keep your information safe, but we cannot promise the service will always be uninterrupted or free of errors.',
          ],
        },
      ]}
    />
  );
}
