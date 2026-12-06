export function formatDate(value) {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
}

export function institutionTypeLabel(type) {
  const labels = {
    school: 'School',
    college: 'College',
    university: 'University',
    training_center: 'Training centre',
    other: 'Institution',
  };
  return labels[type] ?? 'Institution';
}
