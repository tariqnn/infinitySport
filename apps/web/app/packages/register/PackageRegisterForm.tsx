'use client';

import { useState, useMemo, useEffect } from 'react';
import { useSearchParams } from 'next/navigation';

const PHONE_COUNTRIES: Array<{ value: string; label: string }> = [
  { value: '+962', label: 'Jordan (+962)' },
  { value: '+966', label: 'Saudi Arabia (+966)' },
  { value: '+971', label: 'UAE (+971)' },
  { value: '+965', label: 'Kuwait (+965)' },
  { value: '+974', label: 'Qatar (+974)' },
  { value: '+973', label: 'Bahrain (+973)' },
  { value: '+20', label: 'Egypt (+20)' },
  { value: '+964', label: 'Iraq (+964)' },
  { value: '+961', label: 'Lebanon (+961)' },
  { value: '+963', label: 'Syria (+963)' },
  { value: '+970', label: 'Palestine (+970)' },
  { value: '+90', label: 'Turkey (+90)' },
  { value: '+44', label: 'UK (+44)' },
  { value: '+1', label: 'USA/Canada (+1)' },
];

function safeDecode(s: string | null): string {
  if (!s) return '';
  try {
    return decodeURIComponent(s);
  } catch {
    return s;
  }
}

export function PackageRegisterForm() {
  const searchParams = useSearchParams();
  const decodedPackage = safeDecode(searchParams.get('package'));

  const [packagesFromApi, setPackagesFromApi] = useState<Array<{ id: string; name: string }>>([]);
  const [packagesLoading, setPackagesLoading] = useState(true);
  const [name, setName] = useState('');
  const [phoneCountry, setPhoneCountry] = useState('+962');
  const [phoneLocal, setPhoneLocal] = useState('');
  const [email, setEmail] = useState('');
  const [age, setAge] = useState('');
  const [packageName, setPackageName] = useState('');
  const [status, setStatus] = useState<'idle' | 'submitting' | 'success' | 'error'>('idle');
  const [error, setError] = useState('');

  const phoneDigits = phoneLocal.replace(/[^\d]/g, '');
  const phone = `${phoneCountry}${phoneDigits}`;

  useEffect(() => {
    let active = true;
    fetch('/api/packages', { cache: 'no-store' })
      .then(async (response) => {
        if (!response.ok) throw new Error('Unable to load packages.');
        return response.json() as Promise<{ packages?: Array<{ id: string; name: string }> }>;
      })
      .then((data) => {
        if (active) setPackagesFromApi(Array.isArray(data.packages) ? data.packages : []);
      })
      .catch(() => {
        if (active) setPackagesFromApi([]);
      })
      .finally(() => {
        if (active) setPackagesLoading(false);
      });
    return () => { active = false; };
  }, []);

  const options = useMemo(() => {
    return packagesFromApi.map((p) => p.name);
  }, [packagesFromApi, decodedPackage]);

  const defaultPackage = options.includes(decodedPackage) ? decodedPackage : (options[0] || '');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setStatus('submitting');
    const normalizedEmail = email.trim();
    if (!normalizedEmail) {
      setError('Email is required.');
      setStatus('error');
      return;
    }
    const payload = {
      packageName: packageName || defaultPackage,
      customerName: name.trim(),
      customerPhone: phone.trim(),
      customerEmail: normalizedEmail,
      customerAge: age.trim() ? parseInt(age.trim(), 10) : undefined,
    };
    if (!payload.packageName || !options.includes(payload.packageName)) {
      setError('Please select an available package.');
      setStatus('error');
      return;
    }

    // Always use the Next.js API route so the same origin is used (works on Hostinger and locally).
    let res: Response | null = null;
    try {
      res = await fetch('/api/package-registrations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
    } catch {
      res = null;
    }

    try {
      if (!res) {
        setError('Unable to submit right now. Please try again later or contact us.');
        setStatus('error');
        return;
      }
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError((data as { error?: string }).error || 'Submission failed. Please try again.');
        setStatus('error');
        return;
      }
      setStatus('success');
      setName('');
      setPhoneLocal('');
      setEmail('');
      setAge('');
    } catch {
      setError('Unable to submit. Please try again.');
      setStatus('error');
    }
  };

  if (status === 'success') {
    return (
      <div className="rounded-card border border-brand-lightBlue/20 bg-white p-8 shadow-card max-w-md mx-auto text-center">
        <h2 className="text-xl font-bold text-brand-black mb-2">Registration submitted</h2>
        <p className="text-gray-600 mb-6">
          Thank you. We will contact you shortly to confirm your registration.
        </p>
        <button
          type="button"
          onClick={() => { setStatus('idle'); setError(''); }}
          className="rounded-lg bg-[#003DA5] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#003DA5]/90"
        >
          Register another
        </button>
      </div>
    );
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="rounded-card border border-brand-lightBlue/20 bg-white p-8 shadow-card max-w-md mx-auto space-y-5"
    >
      <h2 className="text-xl font-bold text-brand-black">Register for a package</h2>
      <p className="text-sm text-gray-600">Fill in your details. We will contact you to confirm.</p>

      <div>
        <label className="block text-sm font-semibold text-gray-700 mb-1">Package *</label>
        <select
          value={packageName || defaultPackage}
          onChange={(e) => setPackageName(e.target.value)}
          className="w-full rounded-lg border border-gray-300 px-3 py-2.5 text-gray-900 focus:border-brand-green-primary focus:outline-none focus:ring-1 focus:ring-brand-green-primary"
          required
        >
          <option value="" disabled>
            {packagesLoading ? 'Loading packages…' : options.length === 0 ? 'No packages available' : 'Select a package'}
          </option>
          {options.map((o) => (
            <option key={o} value={o}>{o}</option>
          ))}
        </select>
        {!packagesLoading && options.length === 0 ? (
          <p className="mt-1 text-sm text-red-600">Packages are temporarily unavailable. Please try again shortly.</p>
        ) : null}
      </div>

      <div>
        <label className="block text-sm font-semibold text-gray-700 mb-1">Name *</label>
        <input
          type="text"
          value={name}
          onChange={(e) => setName(e.target.value)}
          className="w-full rounded-lg border border-gray-300 px-3 py-2.5 text-gray-900 focus:border-brand-green-primary focus:outline-none focus:ring-1 focus:ring-brand-green-primary"
          placeholder="Your full name"
          required
        />
      </div>

      <div>
        <label className="block text-sm font-semibold text-gray-700 mb-1">Phone *</label>
        <div className="flex gap-2">
          <select
            aria-label="Country code"
            value={phoneCountry}
            onChange={(e) => setPhoneCountry(e.target.value)}
            className="h-[42px] w-[170px] rounded-lg border border-gray-300 bg-white px-3 text-sm text-gray-900 focus:border-brand-green-primary focus:outline-none focus:ring-1 focus:ring-brand-green-primary"
          >
            {PHONE_COUNTRIES.map((c) => (
              <option key={c.value} value={c.value}>
                {c.label}
              </option>
            ))}
          </select>
          <input
            type="tel"
            inputMode="numeric"
            value={phoneLocal}
            onChange={(e) => setPhoneLocal(e.target.value)}
            className="min-w-0 flex-1 rounded-lg border border-gray-300 px-3 py-2.5 text-gray-900 focus:border-brand-green-primary focus:outline-none focus:ring-1 focus:ring-brand-green-primary"
            placeholder="7 9000 2200"
            required
          />
        </div>
      </div>

      <div>
        <label className="block text-sm font-semibold text-gray-700 mb-1">Email *</label>
        <input
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          className="w-full rounded-lg border border-gray-300 px-3 py-2.5 text-gray-900 focus:border-brand-green-primary focus:outline-none focus:ring-1 focus:ring-brand-green-primary"
          placeholder="your@email.com"
          autoComplete="email"
          required
        />
      </div>

      <div>
        <label className="block text-sm font-semibold text-gray-700 mb-1">Age (optional)</label>
        <input
          type="number"
          value={age}
          onChange={(e) => setAge(e.target.value)}
          className="w-full rounded-lg border border-gray-300 px-3 py-2.5 text-gray-900 focus:border-brand-green-primary focus:outline-none focus:ring-1 focus:ring-brand-green-primary"
          placeholder="e.g. 10"
          min="1"
          max="100"
        />
      </div>

      {error && <p className="text-sm text-red-600">{error}</p>}

      <button
        type="submit"
        disabled={status === 'submitting' || packagesLoading || options.length === 0}
        className="w-full rounded-lg bg-[#003DA5] px-4 py-3 text-sm font-semibold text-white transition hover:bg-[#003DA5]/90 disabled:opacity-70"
      >
        {status === 'submitting' ? 'Submitting...' : 'Submit'}
      </button>
    </form>
  );
}

