'use client';

import { CustomSelect } from '@/components/ui/select';

const timezones = [
  'Africa/Addis_Ababa',
  'Africa/Cairo',
  'Africa/Casablanca',
  'Africa/Johannesburg',
  'Africa/Lagos',
  'Africa/Nairobi',
  'Africa/Accra',
  'Africa/Algiers',
  'Africa/Khartoum',
  'Africa/Tripoli',
  'Europe/London',
  'Europe/Paris',
  'Europe/Berlin',
  'Europe/Rome',
  'Europe/Madrid',
  'Europe/Amsterdam',
  'Europe/Zurich',
  'Europe/Istanbul',
  'Europe/Moscow',
  'Europe/Athens',
  'Asia/Dubai',
  'Asia/Riyadh',
  'Asia/Jerusalem',
  'Asia/Kolkata',
  'Asia/Dhaka',
  'Asia/Bangkok',
  'Asia/Singapore',
  'Asia/Hong_Kong',
  'Asia/Shanghai',
  'Asia/Tokyo',
  'Asia/Seoul',
  'Asia/Jakarta',
  'Asia/Manila',
  'Asia/Karachi',
  'Asia/Kathmandu',
  'Australia/Sydney',
  'Australia/Melbourne',
  'Australia/Perth',
  'Pacific/Auckland',
  'Pacific/Honolulu',
  'America/New_York',
  'America/Chicago',
  'America/Denver',
  'America/Los_Angeles',
  'America/Toronto',
  'America/Vancouver',
  'America/Mexico_City',
  'America/Sao_Paulo',
  'America/Buenos_Aires',
  'America/Bogota',
  'America/Lima',
  'UTC',
];

export function TimezoneSelect({
  value,
  onChange,
  ariaLabel = 'Timezone',
}: {
  value: string;
  onChange: (value: string) => void;
  ariaLabel?: string;
}) {
  const values = timezones.includes(value) ? timezones : [value, ...timezones];
  return (
    <CustomSelect
      ariaLabel={ariaLabel}
      value={value}
      onChange={onChange}
      options={values.map((zone) => ({
        value: zone,
        label: zone === 'UTC' ? 'UTC' : zone.replaceAll('_', ' '),
        description: zone.replaceAll('_', ' '),
      }))}
      placeholder="Choose timezone"
    />
  );
}
