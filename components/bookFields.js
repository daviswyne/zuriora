import { ACCESS_TYPES, CURRENCIES, GRADES, LANGUAGES, SUBJECTS } from '@/lib/library';

const options = (list) => list.map((value) => ({ value, label: value }));

// Field list for the book form (new and edit), in the shape ActionForm expects.
export function bookFields(book = {}) {
  const price = book.price_cents ? String(book.price_cents / 100) : '';
  return [
    { name: 'title', label: 'Title', type: 'text', required: true, maxLength: 200, defaultValue: book.title ?? '' },
    { name: 'author', label: 'Author', type: 'text', required: true, maxLength: 150, defaultValue: book.author ?? '' },
    {
      name: 'gradeLevel',
      label: 'Grade level',
      type: 'select',
      required: true,
      placeholder: 'Choose a grade',
      options: options(GRADES),
      defaultValue: book.grade_level ?? '',
    },
    {
      name: 'subject',
      label: 'Subject',
      type: 'select',
      required: true,
      placeholder: 'Choose a subject',
      options: options(SUBJECTS),
      defaultValue: book.subject ?? '',
    },
    {
      name: 'topic',
      label: 'Topic',
      type: 'text',
      maxLength: 100,
      help: 'For example "Algebra" or "Cells". Learners can search by topic.',
      defaultValue: book.topic ?? '',
    },
    {
      name: 'description',
      label: 'Description',
      type: 'textarea',
      maxLength: 2000,
      rows: 5,
      help: 'What the book covers and who it is for.',
      defaultValue: book.description ?? '',
    },
    { name: 'language', label: 'Language', type: 'select', options: options(LANGUAGES), defaultValue: book.language ?? 'English' },
    { name: 'isbn', label: 'ISBN (optional)', type: 'text', maxLength: 20, defaultValue: book.isbn ?? '' },
    {
      name: 'accessType',
      label: 'Who can read the full book?',
      type: 'select',
      options: ACCESS_TYPES.map((a) => ({ value: a.value, label: a.label })),
      help: ACCESS_TYPES.map((a) => `${a.label}: ${a.help}`).join(' '),
      defaultValue: book.access_type ?? 'free',
    },
    {
      name: 'price',
      label: 'Price (only for paid books)',
      type: 'text',
      maxLength: 12,
      placeholder: 'e.g. 1500',
      help: 'Prices are stored now, but real payments stay switched off until they are set up and authorised.',
      defaultValue: price,
    },
    { name: 'currency', label: 'Currency', type: 'select', options: options(CURRENCIES), defaultValue: book.currency ?? 'KES' },
    {
      name: 'copyrightHolder',
      label: 'Copyright holder',
      type: 'text',
      maxLength: 150,
      help: 'The person or company that owns the rights to this book.',
      defaultValue: book.copyright_holder ?? '',
    },
    {
      name: 'rightsConfirmed',
      label: 'I confirm that I own the rights to this book, or have permission from the copyright holder to publish it on Zuriora.',
      type: 'checkbox',
      defaultValue: Boolean(book.rights_confirmed),
    },
  ];
}
