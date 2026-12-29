import Link from 'next/link';

export default function NotFound() {
  return (
    <div className="flex min-h-[60vh] items-center justify-center px-6">
      <div className="text-center">
        <h1 className="text-4xl font-black text-brand-black">Page not found / الصفحة مش موجودة</h1>
        <p className="mt-4 text-lg text-gray-600">This page may have moved. / ممكن تكون الصفحة انتقلت.</p>
        <Link href="/" className="mt-8 inline-flex min-h-11 items-center rounded-xl bg-[#003DA5] px-6 text-sm font-bold text-white">Home / الرئيسية</Link>
      </div>
    </div>
  );
}
