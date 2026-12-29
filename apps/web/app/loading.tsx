/** Shown at once after a click when the next page is still on its way. */
export default function Loading() {
  return (
    <div className="min-h-[85vh] bg-white" role="status" aria-label="Loading / جاري التحميل">
      <div className="mx-auto max-w-5xl space-y-6 px-6 py-16 motion-safe:animate-pulse">
        <div className="mx-auto h-10 w-2/3 rounded-xl bg-slate-100" />
        <div className="mx-auto h-5 w-1/2 rounded-lg bg-slate-100" />
        <div className="h-40 rounded-2xl bg-slate-100" />
        <div className="h-40 rounded-2xl bg-slate-100" />
      </div>
    </div>
  );
}
