// Shown instead of the app when the site owner has not connected the database yet.
// Visitors never see sample data.
export default function SetupNeeded() {
  return (
    <main className="mx-auto max-w-xl px-4 py-20 text-center text-slate-800">
      <h1 className="text-2xl font-bold text-brand-900">Zuriora is not ready yet</h1>
      <p className="mt-3 leading-7">
        The site is being set up. Please check back soon.
      </p>
      <p className="mt-6 text-xs text-slate-500">
        Site owner: add NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY (see .env.example), then restart.
      </p>
    </main>
  );
}
