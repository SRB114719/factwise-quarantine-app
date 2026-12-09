'use client';

import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Flame,
  Search,
  Thermometer,
  X,
} from 'lucide-react';
import { addDays, useFacility } from '@/context/FacilityContext';
import { useToast } from '@/context/ToastContext';
import { FEVER_THRESHOLD_C, Patient } from '@/types/facility';

type NurseFilter = 'all' | 'missing' | 'fever' | 'done';

interface PendingOverwrite {
  patient: Patient;
  existingTemp: number;
  newTemp: number;
}

const PLAUSIBLE_TEMP_ERROR =
  'Enter a valid clinical temperature between 34.0°C and 43.0°C.';

export function NurseView() {
  const { activePatients, currentSimDate, logTemperature } = useFacility();
  const { showToast } = useToast();

  const [filter, setFilter] = useState<NurseFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [tempInputs, setTempInputs] = useState<Record<string, string>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [pendingOverwrite, setPendingOverwrite] =
    useState<PendingOverwrite | null>(null);

  const last3Days = useMemo(
    () => [
      addDays(currentSimDate, -2),
      addDays(currentSimDate, -1),
      currentSimDate,
    ],
    [currentSimDate]
  );

  const counts = useMemo(() => {
    let missing = 0;
    let fever = 0;
    let done = 0;
    for (const p of activePatients) {
      const todayLog = p.temperatureLogs.find((l) => l.date === currentSimDate);
      if (!todayLog) {
        missing += 1;
      } else {
        done += 1;
        if (todayLog.tempCelsius >= FEVER_THRESHOLD_C) {
          fever += 1;
        }
      }
    }
    return {
      all: activePatients.length,
      missing,
      fever,
      done,
    };
  }, [activePatients, currentSimDate]);

  const filteredPatients = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();

    return activePatients
      .filter((p) => {
        const todayLog = p.temperatureLogs.find(
          (l) => l.date === currentSimDate
        );

        if (filter === 'missing' && todayLog) return false;
        if (
          filter === 'fever' &&
          (!todayLog || todayLog.tempCelsius < FEVER_THRESHOLD_C)
        ) {
          return false;
        }
        if (filter === 'done' && !todayLog) return false;

        if (!q) return true;
        const roomStr = String(p.roomNumber);
        const paddedRoom = `room ${roomStr}`;
        return (
          p.name.toLowerCase().includes(q) ||
          roomStr.includes(q) ||
          paddedRoom.includes(q) ||
          p.id.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => a.roomNumber - b.roomNumber);
  }, [activePatients, currentSimDate, filter, searchQuery]);

  const commitTemperature = (
    patient: Patient,
    tempCelsius: number,
    allowOverwrite: boolean
  ) => {
    const result = logTemperature(patient.id, tempCelsius, allowOverwrite);
    if (!result.ok) {
      setErrors((prev) => ({
        ...prev,
        [patient.id]: result.error ?? 'Failed to log temperature.',
      }));
      return;
    }

    setErrors((prev) => {
      const next = { ...prev };
      delete next[patient.id];
      return next;
    });
    setTempInputs((prev) => ({ ...prev, [patient.id]: '' }));

    const isFever = tempCelsius >= FEVER_THRESHOLD_C;
    showToast(
      `${allowOverwrite ? 'Overwrote' : 'Logged'} ${tempCelsius.toFixed(1)}°C (${
        isFever ? 'Fever' : 'Fever-Free'
      }) for Room ${String(patient.roomNumber).padStart(2, '0')} — ${patient.name}.`,
      isFever ? 'warning' : 'success'
    );
  };

  const handleLogTemp = (patient: Patient) => {
    const raw = tempInputs[patient.id]?.trim() ?? '';
    const parsed = Number(raw);

    if (
      raw === '' ||
      !Number.isFinite(parsed) ||
      parsed < 34.0 ||
      parsed > 43.0
    ) {
      setErrors((prev) => ({
        ...prev,
        [patient.id]: PLAUSIBLE_TEMP_ERROR,
      }));
      return;
    }

    // Clear any prior validation error
    setErrors((prev) => {
      const next = { ...prev };
      delete next[patient.id];
      return next;
    });

    const todayLog = patient.temperatureLogs.find(
      (l) => l.date === currentSimDate
    );

    if (todayLog) {
      // Trigger Duplicate Temperature Warning modal before allowing overwrite
      setPendingOverwrite({
        patient,
        existingTemp: todayLog.tempCelsius,
        newTemp: parsed,
      });
      return;
    }

    commitTemperature(patient, parsed, false);
  };

  const handleConfirmOverwrite = () => {
    if (!pendingOverwrite) return;
    commitTemperature(
      pendingOverwrite.patient,
      pendingOverwrite.newTemp,
      true
    );
    setPendingOverwrite(null);
  };

  const filterPills: { id: NurseFilter; label: string; count: number }[] = [
    { id: 'all', label: 'All Active', count: counts.all },
    { id: 'missing', label: "Missing Today's Temp", count: counts.missing },
    { id: 'fever', label: 'Active Fever >= 37.5°C', count: counts.fever },
    { id: 'done', label: 'Vitals Done', count: counts.done },
  ];

  return (
    <section aria-label="Nurse Vitals Dashboard" className="space-y-4">
      {/* Toolbar: Filter Pills + Search */}
      <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-xs lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          {filterPills.map((pill) => {
            const isSelected = filter === pill.id;
            return (
              <button
                key={pill.id}
                type="button"
                onClick={() => setFilter(pill.id)}
                className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold transition ${
                  isSelected
                    ? 'bg-teal-600 text-white shadow-xs'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                <span>{pill.label}</span>
                <span
                  className={`rounded-full px-1.5 py-0.5 text-[11px] font-bold leading-none ${
                    isSelected
                      ? 'bg-white/20 text-white'
                      : 'bg-white text-slate-700'
                  }`}
                >
                  {pill.count}
                </span>
              </button>
            );
          })}
        </div>

        <div className="relative w-full lg:w-72">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search room # or patient name..."
            className="w-full rounded-lg border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-teal-500/20"
          />
        </div>
      </div>

      {/* Patient Cards List */}
      {filteredPatients.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white p-10 text-center">
          <Thermometer className="mx-auto h-8 w-8 text-slate-300" />
          <p className="mt-2 text-sm font-semibold text-slate-700">
            No patients match the selected filter
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Try switching filters or clearing your search query.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3">
          {filteredPatients.map((patient) => {
            const todayLog = patient.temperatureLogs.find(
              (l) => l.date === currentSimDate
            );
            const streakDisplay = Math.min(patient.consecutiveFeverFreeDays, 3);
            const rowError = errors[patient.id];

            return (
              <div
                key={patient.id}
                className="flex flex-col gap-4 rounded-xl border border-slate-200 bg-white p-4 shadow-xs transition hover:border-slate-300 lg:flex-row lg:items-center lg:justify-between"
              >
                {/* Left: Room + Patient Identity */}
                <div className="flex items-start gap-3.5 sm:items-center">
                  <div
                    className={`flex h-12 w-14 shrink-0 flex-col items-center justify-center rounded-xl border text-center ${
                      !todayLog
                        ? 'border-amber-200 bg-amber-50 text-amber-800'
                        : todayLog.isFever
                        ? 'border-rose-200 bg-rose-50 text-rose-800'
                        : 'border-emerald-200 bg-emerald-50 text-emerald-800'
                    }`}
                  >
                    <span className="text-[10px] font-semibold uppercase leading-none opacity-75">
                      Room
                    </span>
                    <span className="text-base font-bold leading-tight">
                      {String(patient.roomNumber).padStart(2, '0')}
                    </span>
                  </div>

                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-sm font-bold text-slate-900">
                        {patient.name}
                      </h3>
                      <span className="text-xs font-medium text-slate-500">
                        Age {patient.age}
                      </span>
                      <span className="font-mono text-[11px] text-slate-400">
                        {patient.id}
                      </span>
                    </div>

                    <div className="mt-1.5 flex flex-wrap items-center gap-2">
                      {/* Consecutive Fever-Free Streak Pill */}
                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                          patient.eligibleForDischarge
                            ? 'bg-emerald-100 text-emerald-800'
                            : streakDisplay > 0
                            ? 'bg-teal-50 text-teal-700'
                            : 'bg-slate-100 text-slate-600'
                        }`}
                      >
                        {patient.eligibleForDischarge && (
                          <CheckCircle2 className="h-3.5 w-3.5" />
                        )}
                        Day {streakDisplay}/3 Fever-Free
                      </span>

                      {todayLog ? (
                        todayLog.isFever ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-rose-100 px-2.5 py-0.5 text-xs font-semibold text-rose-800">
                            <Flame className="h-3.5 w-3.5" />
                            Fever Today ({todayLog.tempCelsius.toFixed(1)}°C)
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700">
                            Afebrile Today ({todayLog.tempCelsius.toFixed(1)}°C)
                          </span>
                        )
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-semibold text-amber-800">
                          <AlertCircle className="h-3.5 w-3.5" />
                          Missing Today&apos;s Temp
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                {/* Middle: Last 3 Days Temperature Badges */}
                <div className="flex flex-wrap items-center gap-2">
                  {last3Days.map((dateStr) => {
                    const log = patient.temperatureLogs.find(
                      (l) => l.date === dateStr
                    );
                    const shortDate = dateStr.slice(5); // MM-DD
                    return (
                      <div
                        key={dateStr}
                        className={`flex flex-col items-center rounded-lg border px-2.5 py-1 text-center ${
                          !log
                            ? 'border-slate-200 bg-slate-50 text-slate-400'
                            : log.isFever
                            ? 'border-rose-200 bg-rose-50 text-rose-800'
                            : 'border-emerald-200 bg-emerald-50 text-emerald-800'
                        }`}
                      >
                        <span className="font-mono text-[10px] font-medium opacity-75">
                          {shortDate}
                        </span>
                        <span className="text-xs font-bold">
                          {log ? `${log.tempCelsius.toFixed(1)}°C` : '—'}
                        </span>
                      </div>
                    );
                  })}
                </div>

                {/* Right: Inline Numeric Temperature Input + Log Temp Button */}
                <div className="flex flex-col items-start gap-1.5 lg:items-end">
                  <form
                    noValidate
                    onSubmit={(e) => {
                      e.preventDefault();
                      handleLogTemp(patient);
                    }}
                    className="flex w-full items-center gap-2 sm:w-auto"
                  >
                    <div className="relative flex-1 sm:w-28 sm:flex-initial">
                      <input
                        type="number"
                        step="0.1"
                        min="34.0"
                        max="43.0"
                        value={tempInputs[patient.id] ?? ''}
                        onChange={(e) => {
                          setTempInputs((prev) => ({
                            ...prev,
                            [patient.id]: e.target.value,
                          }));
                          if (errors[patient.id]) {
                            setErrors((prev) => {
                              const next = { ...prev };
                              delete next[patient.id];
                              return next;
                            });
                          }
                        }}
                        placeholder={
                          todayLog ? todayLog.tempCelsius.toFixed(1) : '36.8'
                        }
                        aria-label={`Temperature in Celsius for ${patient.name}`}
                        aria-invalid={Boolean(rowError)}
                        className={`w-full rounded-lg border px-2.5 py-1.5 pr-7 text-sm font-semibold text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 ${
                          rowError
                            ? 'border-rose-400 bg-rose-50/40 focus:border-rose-500 focus:ring-rose-500/20'
                            : 'border-slate-300 bg-white focus:border-teal-500 focus:ring-teal-500/20'
                        }`}
                      />
                      <span className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-xs font-semibold text-slate-400">
                        °C
                      </span>
                    </div>

                    <button
                      type="submit"
                      className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold shadow-xs transition active:scale-[0.99] ${
                        todayLog
                          ? 'border border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                          : 'bg-teal-600 text-white hover:bg-teal-700'
                      }`}
                    >
                      <Thermometer className="h-3.5 w-3.5" />
                      <span>Log Temp</span>
                    </button>
                  </form>

                  {rowError && (
                    <p
                      role="alert"
                      className="text-xs font-semibold text-rose-600 lg:text-right"
                    >
                      {rowError}
                    </p>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Duplicate Temperature Warning Confirmation Modal */}
      {pendingOverwrite && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="overwrite-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs"
        >
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-5 shadow-xl">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-700">
                  <AlertTriangle className="h-5 w-5" />
                </div>
                <div>
                  <h3
                    id="overwrite-modal-title"
                    className="text-base font-bold text-slate-900"
                  >
                    Duplicate Temperature Warning
                  </h3>
                  <p className="text-xs text-slate-500">
                    Room {String(pendingOverwrite.patient.roomNumber).padStart(2, '0')} &middot;{' '}
                    {pendingOverwrite.patient.name} ({currentSimDate})
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setPendingOverwrite(null)}
                aria-label="Close modal"
                className="rounded-lg p-1 text-slate-400 transition hover:bg-slate-100 hover:text-slate-600"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-sm font-medium text-amber-950">
              Vitals already logged today ({pendingOverwrite.existingTemp.toFixed(1)}°C).
              Overwrite today&apos;s reading?
            </div>

            <div className="mt-3 flex items-center justify-between rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-600">
              <span>
                Existing:{' '}
                <strong className="font-mono text-slate-900">
                  {pendingOverwrite.existingTemp.toFixed(1)}°C
                </strong>
              </span>
              <span>&rarr;</span>
              <span>
                New Reading:{' '}
                <strong
                  className={`font-mono ${
                    pendingOverwrite.newTemp >= FEVER_THRESHOLD_C
                      ? 'text-rose-700'
                      : 'text-emerald-700'
                  }`}
                >
                  {pendingOverwrite.newTemp.toFixed(1)}°C
                </strong>
              </span>
            </div>

            <div className="mt-5 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setPendingOverwrite(null)}
                className="rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmOverwrite}
                className="rounded-lg bg-amber-600 px-3.5 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-amber-700"
              >
                Overwrite Reading
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
