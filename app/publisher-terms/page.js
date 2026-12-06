import LegalPage from '@/components/LegalPage';
import { LEGAL } from '@/lib/legal';

export const metadata = { title: 'Publisher Terms | Zuriora' };

export default function Page() {
  return (
    <LegalPage
      title="Publisher Terms"
      intro="These terms apply to anyone who uploads books or other material to the Zuriora library, in addition to the Terms of Use."
      sections={[
        { h: 'Your rights and promises', ul: [
          'You own the content or have the written right to distribute it digitally through Zuriora.',
          'It does not infringe anyone’s copyright, trademark or privacy, and it is not unlawful or harmful.',
          'The details you enter (title, author, grade, subject, access type) are accurate.',
        ]},
        { h: 'Review and approval', p: [
          'Every book is reviewed by an administrator before it appears. We may refuse, send back or remove any book. Approved books are locked; to change one you must withdraw it and it will be reviewed again.',
        ]},
        { h: 'Permission to host', p: [
          `You allow ${LEGAL.product} to store your files and show them to the readers allowed by the access type you chose (free, institution members only, or paid/Premium), and to show your cover and free preview in the library. You keep ownership.`,
        ]},
        { h: 'Money', p: [
          'Online payments are not switched on. Any revenue share or fees will be agreed in writing before any money is paid either way.',
        ]},
        { h: 'Reporting infringement', p: [
          `If you believe material on ${LEGAL.product} infringes your rights, write to ${LEGAL.email} with: what the work is, where it appears, your contact details, and a statement that you are the owner or authorised to act. We will review it promptly and may remove the material while we do.`,
        ]},
        { h: 'Ending', p: [
          'You may withdraw a book at any time. We may remove books or close a publisher account for breaking these terms. If you receive repeated valid infringement complaints we may close the account.',
        ]},
      ]}
    />
  );
}
