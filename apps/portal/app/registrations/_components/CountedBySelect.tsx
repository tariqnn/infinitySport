import { Select } from '../../_components/ui';
import type { TrackingType } from '../../../lib/registrationPeriod';

export const COUNTED_BY: Record<TrackingType, string> = {
  DAYS: 'Monthly',
  SESSIONS: 'Sessions',
  BOTH: 'Month and sessions',
};

/** Empty means "same as the package". */
export function CountedBySelect({
  value,
  onChange,
  packageType,
}: {
  value: TrackingType | '';
  onChange: (value: TrackingType | '') => void;
  packageType?: TrackingType;
}) {
  return (
    <Select
      label="Counted by"
      value={value}
      onChange={(event) => onChange(event.target.value as TrackingType | '')}
      hint="Changes this player only."
    >
      <option value="">Same as the package{packageType ? ` (${COUNTED_BY[packageType]})` : ''}</option>
      {(Object.keys(COUNTED_BY) as TrackingType[]).map((type) => <option key={type} value={type}>{COUNTED_BY[type]}</option>)}
    </Select>
  );
}
