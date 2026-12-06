// Delete-account helpers. The REAL rules live in the database (phase 8 migration).

export const DELETE_WORD = 'DELETE';

export function validateDeleteConfirm(value) {
  const typed = typeof value === 'string' ? value.trim() : '';
  if (typed !== DELETE_WORD) return { ok: false, error: `Type ${DELETE_WORD} in capital letters to confirm.` };
  return { ok: true };
}

export function accountErrorMessage(error) {
  const text = `${error?.code ?? ''} ${error?.message ?? ''}`;
  if (text.includes('ADMIN_ACCOUNT')) return 'Administrator accounts cannot be deleted here. Ask the site owner.';
  if (text.includes('CONTACT_SUPPORT')) return 'Publisher and institution accounts hold files and school records, so please contact support to delete them.';
  if (text.includes('HAS_CLASSES')) return 'You still have classes. Your students would lose them, so please contact support to remove them first.';
  if (text.includes('NOT_AUTHENTICATED')) return 'Please sign in again.';
  return 'We could not delete your account. Please try again or contact support.';
}
