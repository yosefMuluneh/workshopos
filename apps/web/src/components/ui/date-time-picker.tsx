'use client';

import { useMemo, useState } from 'react';

const pad = (value: number) => String(value).padStart(2, '0');
const localValue = (date: Date) =>
  date.getFullYear() + '-' + pad(date.getMonth() + 1) + '-' + pad(date.getDate());

export function DateTimePicker({
  value,
  onChange,
  label,
  minDate,
}: {
  value: string;
  onChange: (value: string) => void;
  label: string;
  minDate?: string | undefined;
}) {
  const selectedDate = value ? new Date(value + ':00') : null;
  const [visibleMonth, setVisibleMonth] = useState(() =>
    selectedDate && Number.isFinite(selectedDate.getTime())
      ? new Date(selectedDate.getFullYear(), selectedDate.getMonth(), 1)
      : new Date(),
  );
  const [open, setOpen] = useState(false);
  const [timeOpen, setTimeOpen] = useState(false);
  const year = visibleMonth.getFullYear();
  const month = visibleMonth.getMonth();
  const days = useMemo(() => {
    const first = new Date(year, month, 1);
    const start = new Date(year, month, 1 - first.getDay());
    return Array.from(
      { length: 42 },
      (_, index) => new Date(start.getFullYear(), start.getMonth(), start.getDate() + index),
    );
  }, [year, month]);
  const datePart = value.split('T')[0] ?? '';
  const timePart = value.split('T')[1] ?? '09:00';
  const times = Array.from({ length: 48 }, (_, index) => {
    const hour = Math.floor(index / 2);
    const minute = index % 2 ? '30' : '00';
    return pad(hour) + ':' + minute;
  });

  function updateDate(date: Date) {
    onChange(localValue(date) + 'T' + timePart);
    setOpen(false);
  }

  function updateTime(time: string) {
    onChange((datePart || localValue(new Date())) + 'T' + time);
    setTimeOpen(false);
  }

  return (
    <div className="relative">
      <span className="block text-xs font-semibold text-[var(--ink)]">{label}</span>
      <div className="mt-2 grid grid-cols-[minmax(0,1fr)_116px] gap-2">
        <button
          type="button"
          aria-label={label + ' date'}
          aria-expanded={open}
          onClick={() => setOpen((current) => !current)}
          className="flex min-h-11 items-center justify-between rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-left text-sm text-[var(--ink)] outline-none transition hover:border-[var(--primary)] focus:ring-4 focus:ring-[var(--primary)]/10"
        >
          <span>
            {datePart
              ? new Intl.DateTimeFormat('en', { dateStyle: 'medium' }).format(
                  new Date(datePart + 'T12:00:00'),
                )
              : 'Choose date'}
          </span>
          <span aria-hidden="true">▦</span>
        </button>
        <button
          type="button"
          aria-label={label + ' time'}
          aria-expanded={timeOpen}
          onClick={() => setTimeOpen((current) => !current)}
          className="flex min-h-11 items-center justify-between rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-sm text-[var(--ink)] outline-none transition hover:border-[var(--primary)] focus:ring-4 focus:ring-[var(--primary)]/10"
        >
          <span>{timePart}</span>
          <span aria-hidden="true" className="text-[var(--muted)]">
            ⌄
          </span>
        </button>
      </div>
      {open ? (
        <div className="absolute left-0 top-full z-50 mt-2 w-[min(100%,330px)] rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 shadow-[var(--shadow-float)]">
          <div className="flex items-center justify-between">
            <button
              type="button"
              aria-label="Previous month"
              onClick={() => setVisibleMonth(new Date(year, month - 1, 1))}
              className="grid size-9 place-items-center rounded-lg hover:bg-[var(--surface-muted)]"
            >
              ←
            </button>
            <strong className="text-sm">
              {new Intl.DateTimeFormat('en', { month: 'long', year: 'numeric' }).format(
                visibleMonth,
              )}
            </strong>
            <button
              type="button"
              aria-label="Next month"
              onClick={() => setVisibleMonth(new Date(year, month + 1, 1))}
              className="grid size-9 place-items-center rounded-lg hover:bg-[var(--surface-muted)]"
            >
              →
            </button>
          </div>
          <div className="mt-3 grid grid-cols-7 gap-1 text-center text-[10px] font-semibold text-[var(--muted)]">
            {['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'].map((day) => (
              <span key={day} className="py-2">
                {day}
              </span>
            ))}
          </div>
          <div className="grid grid-cols-7 gap-1">
            {days.map((day) => {
              const key = localValue(day);
              const outside = day.getMonth() !== month;
              const selected = key === datePart;
              const disabled = Boolean(minDate && key < minDate);
              return (
                <button
                  key={key}
                  type="button"
                  disabled={disabled}
                  aria-pressed={selected}
                  onClick={() => updateDate(day)}
                  className={
                    'aspect-square rounded-lg text-xs transition hover:bg-[var(--primary-soft)] disabled:cursor-not-allowed disabled:opacity-25 ' +
                    (selected
                      ? 'bg-[var(--primary)] font-bold text-white hover:bg-[var(--primary-strong)]'
                      : outside
                        ? 'text-[var(--muted)]'
                        : 'text-[var(--ink)]')
                  }
                >
                  {day.getDate()}
                </button>
              );
            })}
          </div>
        </div>
      ) : null}
      {timeOpen ? (
        <div className="absolute right-0 top-full z-50 mt-2 max-h-64 w-32 overflow-y-auto rounded-xl border border-[var(--border)] bg-[var(--surface)] p-1.5 shadow-[var(--shadow-float)]">
          {times.map((time) => (
            <button
              key={time}
              type="button"
              aria-pressed={time === timePart}
              onClick={() => updateTime(time)}
              className={
                'block min-h-9 w-full rounded-lg px-3 text-left text-xs hover:bg-[var(--surface-muted)] ' +
                (time === timePart
                  ? 'bg-[var(--primary-soft)] font-bold text-[var(--primary)]'
                  : 'text-[var(--ink)]')
              }
            >
              {time}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}
