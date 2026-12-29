'use client';

export default function Error({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div className="flex min-h-[60vh] items-center justify-center px-6">
      <div className="text-center">
        <h1 className="text-4xl font-black text-brand-black">Something went wrong / صار في مشكلة</h1>
        <p className="mt-4 text-lg text-gray-600">Please try again in a moment. / جرّب كمان شوي.</p>
        <button onClick={reset} className="mt-8 min-h-11 rounded-xl bg-[#003DA5] px-6 text-sm font-bold text-white">Try again / جرّب مرة ثانية</button>
      </div>
    </div>
  );
}
