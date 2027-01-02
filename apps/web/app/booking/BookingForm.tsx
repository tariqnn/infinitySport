'use client';

import { useState, useEffect } from 'react';
import { isValidPhoneNumber } from '../../lib/phoneValidation';
import { useLanguage } from '../_components/LanguageProvider';
import { tr } from '../../lib/translations';
import { CourtArt } from '../_components/site/CourtArt';
import { addDaysToDateKey, ammanWeekdayKey, formatAmmanDateKey, formatAmmanTimeKey } from '../../../../lib/ammanTime';

type CourtType = 'Basketball AC' | 'Basketball 3x3' | 'Padel' | 'Volleyball';

// Basketball AC and volleyball use the same physical court. Keep both legacy
// storage names in availability checks while presenting one booking option.
const SHARED_COURT_GROUPS: CourtType[][] = [
  ['Basketball AC', 'Volleyball'],
];

const getSharedCourtTypes = (type: CourtType): CourtType[] => {
  return SHARED_COURT_GROUPS.find((group) => group.includes(type)) ?? [type];
};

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

// Generate time slots from 7:00 AM to 11:00 PM, every hour (+ 12:00 AM shown at the end)
const generateTimeSlots = () => {
  const slots: string[] = [];
  for (let hour = 7; hour <= 23; hour++) {
    slots.push(`${hour.toString().padStart(2, '0')}:00`);
  }
  // Put 12:00 AM at the end (shown as evening continuation in the UI)
  slots.push('00:00');
  return slots;
};

const TIME_SLOTS = generateTimeSlots();

const dayKey = (dateStr: string) => ammanWeekdayKey(dateStr);

const toMinutes = (hhmm: string) => {
  const [h, m] = hhmm.split(':').map((n) => Number(n));
  return (h || 0) * 60 + (m || 0);
};

/** Duration in hours (1, 1.5, 2). Returns array of slot strings covered by startTime + duration. */
const getSlotsInRange = (startHhmm: string, durationHours: number): string[] => {
  const slots: string[] = [];
  const startMins = toMinutes(startHhmm);
  const slotCount = Math.ceil(durationHours);
  for (let i = 0; i < slotCount; i++) {
    let mins = startMins + i * 60;
    if (mins >= 24 * 60) mins -= 24 * 60;
    const h = Math.floor(mins / 60);
    const m = mins % 60;
    slots.push(`${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`);
  }
  return slots;
};

const DURATION_OPTIONS = [
  { value: 1, labelKey: 'booking_duration_1h' as const, fallback: '1 hour' },
  { value: 1.5, labelKey: 'booking_duration_1_5h' as const, fallback: '1.5 hours' },
  { value: 2, labelKey: 'booking_duration_2h' as const, fallback: '2 hours' },
];

const formatSlotLabel = (hhmm: string, lang: 'en' | 'ar') => {
  const [h] = hhmm.split(':').map((n) => Number(n));
  const hour = h ?? 0;
  const isPm = hour >= 12;
  const hour12 = hour % 12 === 0 ? 12 : hour % 12;
  return `${hour12}:00 ${isPm ? tr(lang, 'booking_pm') : tr(lang, 'booking_am')}`;
};

const isBlockedSlot = (
  opts: { date: string; time: string; courtId: string; courts: Array<{ id: string; type: CourtType }> },
  blocked: Record<string, Partial<Record<CourtType, string[]>>>
) => {
  const court = opts.courts.find((c) => c.id === opts.courtId);
  if (!court) return false;
  const day = dayKey(opts.date);
  return getSharedCourtTypes(court.type).some((type) =>
    (blocked[day]?.[type] ?? []).includes(opts.time)
  );
};

// Booked slots: existing (non‑cancelled) bookings; keyed by YYYY‑MM‑DD
const isBookedSlot = (
  opts: { date: string; time: string; courtId: string; courts: Array<{ id: string; type: CourtType }> },
  booked: Record<string, Partial<Record<CourtType, string[]>>>
) => {
  const court = opts.courts.find((c) => c.id === opts.courtId);
  if (!court) return false;
  return getSharedCourtTypes(court.type).some((type) =>
    (booked[opts.date]?.[type] ?? []).includes(opts.time)
  );
};

/** True if any slot in [startTime, startTime + duration] is blocked or booked. */
const isRangeBlockedOrBooked = (
  opts: { date: string; startTime: string; durationHours: number; courtId: string; courts: Array<{ id: string; type: CourtType }> },
  blocked: Record<string, Partial<Record<CourtType, string[]>>>,
  booked: Record<string, Partial<Record<CourtType, string[]>>>
) => {
  const range = getSlotsInRange(opts.startTime, opts.durationHours);
  return range.some(
    (time) =>
      isBlockedSlot({ date: opts.date, time, courtId: opts.courtId, courts: opts.courts }, blocked) ||
      isBookedSlot({ date: opts.date, time, courtId: opts.courtId, courts: opts.courts }, booked)
  );
};

export function BookingForm() {
  const { language } = useLanguage();
  const [blocked, setBlocked] = useState<Record<string, Partial<Record<CourtType, string[]>>>>({});
  const [booked, setBooked] = useState<Record<string, Partial<Record<CourtType, string[]>>>>({});
  const [availabilityStatus, setAvailabilityStatus] = useState<'idle' | 'loading' | 'ready' | 'error'>('idle');
  const [availabilityMessage, setAvailabilityMessage] = useState('');
  const [selectedCourt, setSelectedCourt] = useState<string>('');
  const [selectedDate, setSelectedDate] = useState<string>('');
  const [selectedTime, setSelectedTime] = useState<string>('');
  const [selectedDuration, setSelectedDuration] = useState<number>(1);
  const [name, setName] = useState<string>('');
  const [email, setEmail] = useState<string>('');
  const [phoneCountry, setPhoneCountry] = useState<string>('+962');
  const [phoneLocal, setPhoneLocal] = useState<string>('');
  const [phoneError, setPhoneError] = useState<string>('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitStatus, setSubmitStatus] = useState<'idle' | 'success' | 'error'>('idle');
  const [submitMessage, setSubmitMessage] = useState('');

  const phoneDigits = phoneLocal.replace(/^[^1-9]+|\D/g, '');
  const phone = `${phoneCountry}${phoneDigits}`;

  useEffect(() => {
    if (!selectedDate || !selectedCourt) {
      setAvailabilityStatus('idle');
      setBlocked({});
      setBooked({});
      return;
    }

    const controller = new AbortController();
    setAvailabilityStatus('loading');
    setAvailabilityMessage('');
    setBlocked({});
    setBooked({});

    Promise.all([
      fetch(`/api/booking/blocked-slots?date=${encodeURIComponent(selectedDate)}`, { signal: controller.signal, cache: 'no-store' }),
      fetch(`/api/booking/booked-slots?startDate=${encodeURIComponent(selectedDate)}&endDate=${encodeURIComponent(selectedDate)}`, { signal: controller.signal, cache: 'no-store' }),
    ])
      .then(async ([blockedResponse, bookedResponse]) => {
        if (!blockedResponse.ok || !bookedResponse.ok) {
          throw new Error('Booking availability is temporarily unavailable. Please try again shortly.');
        }
        const [blockedData, bookedData] = await Promise.all([blockedResponse.json(), bookedResponse.json()]);
        setBlocked(blockedData?.blocked && typeof blockedData.blocked === 'object' ? blockedData.blocked : {});
        setBooked(bookedData?.booked && typeof bookedData.booked === 'object' ? bookedData.booked : {});
        setAvailabilityStatus('ready');
      })
      .catch((error) => {
        if (controller.signal.aborted) return;
        setAvailabilityStatus('error');
        setAvailabilityMessage(error instanceof Error ? error.message : 'Could not check booking availability.');
      });

    return () => controller.abort();
  }, [selectedDate, selectedCourt]);

  const COURTS: Array<{ id: string; name: string; type: CourtType }> = [
    { id: 'basketball-volleyball', name: tr(language, 'booking_court_basketball_volleyball'), type: 'Basketball AC' },
    { id: 'basketball-3x3', name: tr(language, 'booking_court_basketball_3x3'), type: 'Basketball 3x3' },
    { id: 'padel', name: tr(language, 'booking_court_padel'), type: 'Padel' },
  ];

  // Get today's date in YYYY-MM-DD format
  const today = formatAmmanDateKey(new Date());
  const maxDateStr = addDaysToDateKey(today, 30);

  // Filter out past time slots for today and apply day-specific restrictions
  const getAvailableTimeSlots = () => {
    if (!selectedDate) {
      return [];
    }
    
    const day = dayKey(selectedDate);
    const isWeekday = day === 'SUNDAY' || day === 'MONDAY' || day === 'TUESDAY' || day === 'WEDNESDAY' || day === 'THURSDAY';
    
    // For Sunday-Thursday, only show slots from 3pm (15:00) onwards
    // For Friday-Saturday, show all slots (7:00-23:00 + 00:00)
    let availableSlots = TIME_SLOTS;
    if (isWeekday) {
      // Filter to only show slots from 15:00 (3pm) onwards
      availableSlots = TIME_SLOTS.filter(slot => {
        const slotMinutes = toMinutes(slot);
        // 15:00 = 15 * 60 = 900 minutes
        // Also include 00:00 (midnight) as it's shown at the end
        return slotMinutes >= 900 || slot === '00:00';
      });
    }
    
    // If it's today, also filter out past time slots
    if (selectedDate === today) {
      const currentMinutes = toMinutes(formatAmmanTimeKey(new Date()));
      availableSlots = availableSlots.filter(slot => {
        // Allow selecting the next slot if we're already past it
        return toMinutes(slot) > currentMinutes;
      });
    }
    
    return availableSlots;
  };

  /** Time slots that are valid for the selected duration (full range must be in available list). */
  const getTimeSlotsForDuration = () => {
    const available = getAvailableTimeSlots();
    return available.filter((slot) => {
      const range = getSlotsInRange(slot, selectedDuration);
      return range.every((s) => available.includes(s));
    });
  };

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setIsSubmitting(true);
    setSubmitStatus('idle');
    setSubmitMessage('');

    if (!selectedCourt || !selectedDate || !selectedTime || !name || !email || !phoneDigits || !selectedDuration) {
      setSubmitStatus('error');
      setSubmitMessage('Please fill in all required fields.');
      setIsSubmitting(false);
      return;
    }
    if (availabilityStatus !== 'ready') {
      setSubmitStatus('error');
      setSubmitMessage(availabilityMessage || 'Wait for availability to finish loading before booking.');
      setIsSubmitting(false);
      return;
    }

    // Validate phone number
    const phoneValidation = isValidPhoneNumber(phone);
    if (!phoneValidation.valid) {
      setPhoneError(phoneValidation.error || 'Invalid phone number');
      setSubmitStatus('error');
      setSubmitMessage(phoneValidation.error || 'Please enter a valid phone number.');
      setIsSubmitting(false);
      return;
    }
    setPhoneError('');

    if (
      isRangeBlockedOrBooked(
        { date: selectedDate, startTime: selectedTime, durationHours: selectedDuration, courtId: selectedCourt, courts: COURTS },
        blocked,
        booked
      )
    ) {
      setSubmitStatus('error');
      setSubmitMessage(tr(language, 'booking_slot_full'));
      setIsSubmitting(false);
      return;
    }

    try {
      const response = await fetch('/api/booking', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          courtId: selectedCourt,
          courtName: COURTS.find(c => c.id === selectedCourt)?.name || selectedCourt,
          date: selectedDate,
          time: selectedTime,
          duration: selectedDuration,
          name,
          email,
          phone,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || 'Failed to submit booking');
      }

      setSubmitStatus('success');
      setSubmitMessage(tr(language, 'booking_success_email'));
      // Reset form
      setSelectedCourt('');
      setSelectedDate('');
      setSelectedTime('');
      setSelectedDuration(1);
      setName('');
      setEmail('');
      setPhoneLocal('');
    } catch (error) {
      console.error('Booking submission error', error);
      setSubmitStatus('error');
      setSubmitMessage(error instanceof Error ? error.message : tr(language, 'booking_error_generic'));
    } finally {
      setIsSubmitting(false);
    }
  };

  const court = COURTS.find((one) => one.id === selectedCourt);
  const slots = getTimeSlotsForDuration();
  const t = (en: string, ar: string) => (language === 'ar' ? ar : en);
  const length = DURATION_OPTIONS.find((one) => one.value === selectedDuration);

  return (
    <div className="ip-form ip-form-wide" style={{ maxWidth: 'none' }}>
      <div className="ip-book">
        <form onSubmit={handleSubmit}>
          <div role="group" aria-labelledby="booking-court-label">
            <label id="booking-court-label">{tr(language, 'booking_select_court')}</label>
            <div className="ip-pick">
              {COURTS.map((one) => (
                <button key={one.id} type="button" aria-pressed={selectedCourt === one.id} onClick={() => setSelectedCourt(one.id)}>
                  <CourtArt court={{ id: one.id, name: one.type }} />
                  {one.name}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label htmlFor="date">{tr(language, 'booking_select_date')}</label>
            <input
              id="date"
              type="date"
              min={today}
              max={maxDateStr}
              value={selectedDate}
              onChange={(e) => {
                setSelectedDate(e.target.value);
                setSelectedTime('');
              }}
              required
              className="w-full"
            />
          </div>

          <div id="booking-duration" role="group" aria-labelledby="booking-duration-label">
            <label id="booking-duration-label">{tr(language, 'booking_duration')}</label>
            <div className="ip-slots">
              {DURATION_OPTIONS.map((opt) => (
                <button
                  key={`duration-${String(opt.value)}`}
                  type="button"
                  aria-pressed={selectedDuration === opt.value}
                  onClick={() => {
                    setSelectedDuration(opt.value);
                    setSelectedTime('');
                  }}
                >
                  {tr(language, opt.labelKey) || opt.fallback}
                </button>
              ))}
            </div>
          </div>

          {selectedDate && (
            <div role="group" aria-labelledby="booking-time-label">
              <label id="booking-time-label">{tr(language, 'booking_select_time')}</label>
              <div className="ip-slots">
                {slots.map((time) => {
                  const full = selectedCourt
                    ? isRangeBlockedOrBooked(
                        { date: selectedDate, startTime: time, durationHours: selectedDuration, courtId: selectedCourt, courts: COURTS },
                        blocked,
                        booked
                      )
                    : false;
                  return (
                    <button
                      key={time}
                      type="button"
                      data-full={full}
                      aria-pressed={selectedTime === time}
                      onClick={() => {
                        if (full) return;
                        setSelectedTime(time);
                      }}
                      disabled={full || !selectedCourt || availabilityStatus !== 'ready'}
                      title={!selectedCourt ? tr(language, 'booking_select_court_first') : availabilityStatus !== 'ready' ? availabilityMessage || t('Checking availability…', 'جارٍ التحقق من الأوقات…') : full ? tr(language, 'booking_always_full_tooltip') : ''}
                    >
                      {formatSlotLabel(time, language)}
                    </button>
                  );
                })}
              </div>
              {!selectedCourt ? <p className="ip-hint">{tr(language, 'booking_select_court_first')}</p> : null}
              {selectedCourt && availabilityStatus === 'loading' ? <p role="status" className="ip-hint">{t('Checking live availability…', 'جارٍ التحقق من الأوقات المتاحة…')}</p> : null}
              {selectedCourt && availabilityStatus === 'error' ? <p role="alert" className="ip-say" style={{ marginTop: '1rem' }}>{availabilityMessage}</p> : null}
              {slots.length === 0 && availabilityStatus === 'ready' ? <p className="ip-hint">{tr(language, 'booking_no_slots_today')}</p> : null}
            </div>
          )}

          <div>
            <label htmlFor="name">{tr(language, 'booking_full_name')}</label>
            <input id="name" type="text" autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} placeholder={tr(language, 'booking_placeholder_name')} required className="w-full" />
          </div>

          <div>
            <label htmlFor="email">{tr(language, 'booking_email')}</label>
            <input id="email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder={tr(language, 'booking_placeholder_email')} required className="w-full" />
          </div>

          <div>
            <label htmlFor="phoneLocal">{tr(language, 'booking_phone')}</label>
          <div className="flex gap-2">
            <select
              aria-label="Country code"
              value={phoneCountry}
              onChange={(e) => {
                setPhoneCountry(e.target.value);
                if (phoneError) setPhoneError('');
              }}
              className={`h-[46px] w-[170px] rounded-xl border bg-white px-3 text-sm text-brand-black focus:outline-none focus:ring-2 transition ${
                phoneError
                  ? 'border-red-500 focus:border-red-500 focus:ring-red-500/20'
                  : 'border-gray-300 focus:border-brand-blue-primary focus:ring-brand-blue-primary/20'
              }`}
            >
              {PHONE_COUNTRIES.map((c) => (
                <option key={c.value} value={c.value}>
                  {c.label}
                </option>
              ))}
            </select>
            <input
              id="phoneLocal"
              type="tel"
              inputMode="numeric"
              value={phoneLocal}
              onChange={(e) => {
                const value = e.target.value;
                setPhoneLocal(value);
                if (phoneError) setPhoneError('');
                const digits = value.replace(/^[^1-9]+|\D/g, '');
                if (digits) {
                  const validation = isValidPhoneNumber(`${phoneCountry}${digits}`);
                  setPhoneError(validation.valid ? '' : (validation.error || tr(language, 'booking_invalid_phone')));
                }
              }}
              onBlur={(e) => {
                const digits = e.target.value.replace(/^[^1-9]+|\D/g, '');
                if (digits) {
                  const validation = isValidPhoneNumber(`${phoneCountry}${digits}`);
                  setPhoneError(validation.valid ? '' : (validation.error || tr(language, 'booking_invalid_phone')));
                }
              }}
              placeholder={tr(language, 'booking_placeholder_phone')}
              required
              className={`min-w-0 flex-1 rounded-xl border bg-white px-4 py-3 text-sm text-brand-black placeholder:text-gray-400 focus:outline-none focus:ring-2 transition ${
                phoneError
                  ? 'border-red-500 focus:border-red-500 focus:ring-red-500/20'
                  : 'border-gray-300 focus:border-brand-blue-primary focus:ring-brand-blue-primary/20'
              }`}
            />
          </div>
            {phoneError ? <p role="alert" className="ip-hint" style={{ color: '#9a1024' }}>{phoneError}</p> : null}
          </div>

          {submitStatus !== 'idle' ? <p role="status" className="ip-say" data-good={submitStatus === 'success'}>{submitMessage}</p> : null}

          <button
            type="submit"
            disabled={
              isSubmitting ||
              availabilityStatus !== 'ready' ||
              !selectedCourt ||
              !selectedDate ||
              !selectedTime ||
              !name ||
              !email ||
              !phone ||
              !!phoneError ||
              isRangeBlockedOrBooked(
                { date: selectedDate, startTime: selectedTime, durationHours: selectedDuration, courtId: selectedCourt, courts: COURTS },
                blocked,
                booked
              )
            }
          >
            {isSubmitting ? tr(language, 'booking_submitting') : tr(language, 'booking_submit')}
          </button>
        </form>

        <aside className="ip-ticket" aria-live="polite">
          <CourtArt key={selectedCourt} court={court ? { id: court.id, name: court.type } : { id: 'basketball', name: 'Basketball AC' }} />
          <dl>
            <div><dt>{t('Court', 'الملعب')}</dt><dd>{court?.name ?? '–'}</dd></div>
            <div><dt>{t('Date', 'التاريخ')}</dt><dd>{selectedDate ? new Date(`${selectedDate}T12:00:00Z`).toLocaleDateString(language === 'ar' ? 'ar-JO' : 'en-GB', { timeZone: 'UTC', weekday: 'short', day: 'numeric', month: 'long' }) : '–'}</dd></div>
            <div><dt>{t('Time', 'الوقت')}</dt><dd>{selectedTime ? formatSlotLabel(selectedTime, language) : '–'}</dd></div>
            <div><dt>{t('Length', 'المدة')}</dt><dd>{length ? tr(language, length.labelKey) || length.fallback : '–'}</dd></div>
          </dl>
        </aside>
      </div>
    </div>
  );
}
