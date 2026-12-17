import { Alert } from '@/components/ui';

// Shows a fixed message when a row action redirected back with ?error=...
// The code itself is never displayed, so nothing from the URL is reflected.
export default function QueryError({ code }) {
  if (!code) return null;
  return (
    <div className="mb-6">
      <Alert tone="error">That action could not be completed. Please try again.</Alert>
    </div>
  );
}
