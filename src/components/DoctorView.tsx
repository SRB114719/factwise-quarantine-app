'use client';

import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardCheck,
  FileCheck2,
  Flame,
  Lock,
  Search,
  ShieldAlert,
  Skull,
  Stethoscope,
  Thermometer,
} from 'lucide-react';
import { useFacility } from '@/context/FacilityContext';
import { useToast } from '@/context/ToastContext';
import { Patient } from '@/types/facility';

type DoctorFilter = 'all' | 'high_fever' | 'eligible' | 'pending_visit';

const HIGH_FEVER_THRESHOLD_C = 38.0;

function getPriorityRank(patient: Patient, currentSimDate: string): number {
  const todayLog = patient.temperatureLogs.find((l) => l.date === currentSimDate);
  // Tier 0: High Fever (>= 38.0°C)
  if (todayLog && todayLog.tempCelsius >= HIGH_FEVER_THRESHOLD_C) {
    return 0;
  }
  // Tier 1: Discharge Eligible (3/3 Fever-Free Days) awaiting doctor approval
  if (patient.eligibleForDischarge && !patient.dischargeApprovedByDoctor) {
    return 1;
  }
  // Tier 2: Discharge Eligible already approved by doctor (waiting in admin queue)
  if (patient.eligibleForDischarge && patient.dischargeApprovedByDoctor) {
    return 2;
  }
  // Tier 3: Remaining active patients awaiting today's doctor visit
  const hasTodayVisit = patient.doctorVisits.some((v) => v.date === currentSimDate);
  if (!hasTodayVisit) {
    return 3;
  }
  // Tier 4: Remaining active patients with today's visit completed
  return 4;
}

export function DoctorView() {
  const {
    activePatients,
    currentSimDate,
    completeDoctorVisit,
    approveDischarge,
    markDeceased,
  } = useFacility();
  const { showToast } = useToast();

  const [filter, setFilter] = useState<DoctorFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [notesMap, setNotesMap] = useState<Record<string, string>>({});
  const [overrideOpenId, setOverrideOpenId] = useState<string | null>(null);
  const [overrideTempMap, setOverrideTempMap] = useState<Record<string, string>>(
    {}
  );
  const [confirmDeceasedId, setConfirmDeceasedId] = useState<string | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});

  const counts = useMemo(() => {
    let highFever = 0;
    let eligible = 0;
    let pendingVisit = 0;

    for (const p of activePatients) {
      const todayLog = p.temperatureLogs.find((l) => l.date === currentSimDate);
      const todayVisit = p.doctorVisits.find((v) => v.date === currentSimDate);
      if (todayLog && todayLog.tempCelsius >= HIGH_FEVER_THRESHOLD_C) {
        highFever += 1;
      }
      if (p.eligibleForDischarge) {
        eligible += 1;
      }
      if (!todayVisit) {
        pendingVisit += 1;
      }
    }

    return {
      all: activePatients.length,
      highFever,
      eligible,
      pendingVisit,
    };
  }, [activePatients, currentSimDate]);

  const sortedPatients = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();

    return activePatients
      .filter((p) => {
        const todayLog = p.temperatureLogs.find((l) => l.date === currentSimDate);
        const todayVisit = p.doctorVisits.find((v) => v.date === currentSimDate);

        if (
          filter === 'high_fever' &&
          (!todayLog || todayLog.tempCelsius < HIGH_FEVER_THRESHOLD_C)
        ) {
          return false;
        }
        if (filter === 'eligible' && !p.eligibleForDischarge) {
          return false;
        }
        if (filter === 'pending_visit' && todayVisit) {
          return false;
        }

        if (!q) return true;
        return (
          p.name.toLowerCase().includes(q) ||
          String(p.roomNumber).includes(q) ||
          `room ${p.roomNumber}`.includes(q) ||
          p.id.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        const rankA = getPriorityRank(a, currentSimDate);
        const rankB = getPriorityRank(b, currentSimDate);
        if (rankA !== rankB) return rankA - rankB;

        if (rankA === 0) {
          const tempA =
            a.temperatureLogs.find((l) => l.date === currentSimDate)?.tempCelsius ??
            0;
          const tempB =
            b.temperatureLogs.find((l) => l.date === currentSimDate)?.tempCelsius ??
            0;
          if (tempA !== tempB) return tempB - tempA;
        }

        return a.roomNumber - b.roomNumber;
      });
  }, [activePatients, currentSimDate, filter, searchQuery]);

  const clearError = (patientId: string) => {
    setErrors((prev) => {
      if (!prev[patientId]) return prev;
      const next = { ...prev };
      delete next[patientId];
      return next;
    });
  };

  const handleCompleteVisit = (patient: Patient) => {
    const notes = notesMap[patient.id] ?? '';
    const res = completeDoctorVisit(patient.id, notes);
    if (!res.ok) {
      setErrors((prev) => ({
        ...prev,
        [patient.id]: res.error ?? 'Could not complete daily visit.',
      }));
      return;
    }

    clearError(patient.id);
    setNotesMap((prev) => ({ ...prev, [patient.id]: '' }));
    showToast(
      `Daily visit completed for Room ${String(patient.roomNumber).padStart(
        2,
        '0'
      )} — ${patient.name}.`,
      'success'
    );
  };

  const handleEmergencyOverrideSubmit = (patient: Patient) => {
    const raw = overrideTempMap[patient.id]?.trim() ?? '';
    const parsed = Number(raw);

    if (
      raw === '' ||
      !Number.isFinite(parsed) ||
      parsed < 34.0 ||
      parsed > 43.0
    ) {
      setErrors((prev) => ({
        ...prev,
        [patient.id]:
          'Enter a valid clinical temperature between 34.0°C and 43.0°C.',
      }));
      return;
    }

    const notes = notesMap[patient.id] ?? '';
    const res = completeDoctorVisit(patient.id, notes, parsed);
    if (!res.ok) {
      setErrors((prev) => ({
        ...prev,
        [patient.id]: res.error ?? 'Emergency override failed.',
      }));
      return;
    }

    clearError(patient.id);
    setOverrideOpenId(null);
    setOverrideTempMap((prev) => ({ ...prev, [patient.id]: '' }));
    setNotesMap((prev) => ({ ...prev, [patient.id]: '' }));
    showToast(
      `Emergency override recorded (${parsed.toFixed(1)}°C + visit) for Room ${String(
        patient.roomNumber
      ).padStart(2, '0')} — ${patient.name}.`,
      'warning'
    );
  };

  const handleApproveDischarge = (patient: Patient) => {
    const res = approveDischarge(patient.id);
    if (!res.ok) {
      setErrors((prev) => ({
        ...prev,
        [patient.id]: res.error ?? 'Could not approve discharge.',
      }));
      return;
    }

    clearError(patient.id);
    showToast(
      `Discharge approved for Room ${String(patient.roomNumber).padStart(
        2,
        '0'
      )} — ${patient.name}. Sent to Admin queue.`,
      'success'
    );
  };

  const handleConfirmDeceased = (patient: Patient) => {
    const res = markDeceased(patient.id);
    setConfirmDeceasedId(null);
    if (res.ok) {
      showToast(
        `Recorded deceased outcome for Room ${String(patient.roomNumber).padStart(
          2,
          '0'
        )} — ${patient.name}. Bed freed.`,
        'error'
      );
    }
  };

  const filterPills: { id: DoctorFilter; label: string; count: number }[] = [
    { id: 'all', label: 'Priority Queue (All)', count: counts.all },
    { id: 'high_fever', label: 'High Fever >= 38.0°C', count: counts.highFever },
    { id: 'eligible', label: 'Discharge Eligible (3/3)', count: counts.eligible },
    { id: 'pending_visit', label: 'Awaiting Round', count: counts.pendingVisit },
  ];

  return (
    <section aria-label="Doctor Clinical Rounds Queue" className="space-y-4">
      {/* Toolbar */}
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
                    ? 'bg-indigo-600 text-white shadow-xs'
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
            className="w-full rounded-lg border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
          />
        </div>
      </div>

      {/* Priority Queue Cards */}
      {sortedPatients.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white p-10 text-center">
          <Stethoscope className="mx-auto h-8 w-8 text-slate-300" />
          <p className="mt-2 text-sm font-semibold text-slate-700">
            No patients in this queue
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Adjust your filter or search criteria to view other active patients.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {sortedPatients.map((patient) => {
            const todayLog = patient.temperatureLogs.find(
              (l) => l.date === currentSimDate
            );
            const todayVisit = patient.doctorVisits.find(
              (v) => v.date === currentSimDate
            );
            const isHighFever =
              todayLog !== undefined &&
              todayLog.tempCelsius >= HIGH_FEVER_THRESHOLD_C;
            const recentHistory = patient.temperatureLogs.slice(-4);
            const rowError = errors[patient.id];
            const isConfirmingDeceased = confirmDeceasedId === patient.id;
            const isOverrideOpen = overrideOpenId === patient.id;
            const streakDisplay = Math.min(patient.consecutiveFeverFreeDays, 3);
            const isDischargeLocked =
              !patient.eligibleForDischarge && !patient.dischargeApprovedByDoctor;

            return (
              <div
                key={patient.id}
                className={`rounded-xl border bg-white p-4 shadow-xs transition ${
                  isHighFever
                    ? 'border-rose-300 ring-1 ring-rose-100'
                    : patient.eligibleForDischarge &&
                      !patient.dischargeApprovedByDoctor
                    ? 'border-emerald-300 ring-1 ring-emerald-100'
                    : 'border-slate-200'
                }`}
              >
                <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                  {/* Left: Patient Summary + Vitals Badge + Temperature History */}
                  <div className="flex-1 space-y-3">
                    <div className="flex flex-wrap items-center gap-2.5">
                      <span
                        className={`inline-flex items-center rounded-lg px-2.5 py-1 text-xs font-bold ${
                          isHighFever
                            ? 'bg-rose-600 text-white'
                            : patient.eligibleForDischarge
                            ? 'bg-emerald-600 text-white'
                            : 'bg-slate-800 text-white'
                        }`}
                      >
                        Room {String(patient.roomNumber).padStart(2, '0')}
                      </span>

                      <h3 className="text-sm font-bold text-slate-900">
                        {patient.name}
                      </h3>
                      <span className="text-xs text-slate-500">
                        Age {patient.age} &middot;{' '}
                        <span className="font-mono">{patient.id}</span>
                      </span>

                      {/* Priority / Status Badges */}
                      {isHighFever && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-rose-100 px-2.5 py-0.5 text-xs font-bold text-rose-800">
                          <Flame className="h-3.5 w-3.5" />
                          HIGH FEVER PRIORITY
                        </span>
                      )}

                      {patient.eligibleForDischarge &&
                        !patient.dischargeApprovedByDoctor && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-bold text-emerald-800">
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            Discharge Eligible (3/3 Fever-Free)
                          </span>
                        )}

                      {patient.dischargeApprovedByDoctor && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-teal-100 px-2.5 py-0.5 text-xs font-bold text-teal-800">
                          <FileCheck2 className="h-3.5 w-3.5" />
                          Approved — In Admin Queue
                        </span>
                      )}

                      {todayVisit && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-indigo-50 px-2.5 py-0.5 text-xs font-semibold text-indigo-700">
                          <ClipboardCheck className="h-3.5 w-3.5" />
                          Visited Today
                        </span>
                      )}
                    </div>

                    {/* Today's Nurse Vitals Status + History */}
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="font-semibold text-slate-500">
                        Today&apos;s Nurse Vitals:
                      </span>
                      {todayLog ? (
                        <span
                          className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 font-semibold ${
                            todayLog.isFever
                              ? 'bg-rose-50 text-rose-700 ring-1 ring-rose-200'
                              : 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200'
                          }`}
                        >
                          <Thermometer className="h-3.5 w-3.5" />
                          {todayLog.tempCelsius.toFixed(1)}°C (
                          {todayLog.isFever ? 'Fever' : 'Fever-Free'})
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded-md border border-amber-300 bg-amber-50 px-2 py-0.5 font-bold text-amber-900">
                          <Lock className="h-3 w-3 text-amber-700" />
                          Blocked: Awaiting Nurse Temperature
                        </span>
                      )}

                      <span className="text-slate-300">|</span>

                      <span className="font-semibold text-slate-500">
                        History:
                      </span>
                      {recentHistory.length === 0 ? (
                        <span className="text-slate-400">No readings yet</span>
                      ) : (
                        <div className="flex flex-wrap items-center gap-1.5">
                          {recentHistory.map((log) => (
                            <span
                              key={log.date}
                              className={`rounded border px-1.5 py-0.5 font-mono text-[11px] font-semibold ${
                                log.isFever
                                  ? 'border-rose-200 bg-rose-50 text-rose-700'
                                  : 'border-emerald-200 bg-emerald-50 text-emerald-700'
                              }`}
                            >
                              {log.date.slice(5)}: {log.tempCelsius.toFixed(1)}°C
                            </span>
                          ))}
                        </div>
                      )}
                    </div>

                    {todayVisit?.notes && (
                      <p className="rounded-lg bg-slate-50 px-3 py-1.5 text-xs text-slate-600">
                        <span className="font-semibold text-slate-700">
                          Today&apos;s Note:
                        </span>{' '}
                        {todayVisit.notes}
                      </p>
                    )}
                  </div>

                  {/* Right: Clinical Notes + Guardrailed Actions */}
                  <div className="flex w-full flex-col gap-2.5 lg:w-[440px] lg:shrink-0">
                    <input
                      type="text"
                      value={notesMap[patient.id] ?? ''}
                      onChange={(e) =>
                        setNotesMap((prev) => ({
                          ...prev,
                          [patient.id]: e.target.value,
                        }))
                      }
                      placeholder="Optional clinical notes..."
                      aria-label={`Clinical notes for ${patient.name}`}
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                    />

                    {/* Primary Action Row */}
                    <div className="flex flex-wrap items-center gap-2">
                      {/* Action 1: Complete Daily Visit (locked if no nurse temp today) */}
                      <button
                        type="button"
                        disabled={!todayLog}
                        onClick={() => handleCompleteVisit(patient)}
                        title={
                          !todayLog
                            ? 'Blocked: Awaiting Nurse Temperature'
                            : 'Record daily doctor clinical round'
                        }
                        className={`inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold shadow-xs transition ${
                          todayLog
                            ? 'bg-indigo-600 text-white hover:bg-indigo-700 active:scale-[0.99]'
                            : 'cursor-not-allowed border border-amber-200 bg-amber-50/70 text-amber-800/70'
                        }`}
                      >
                        {todayLog ? (
                          <Stethoscope className="h-3.5 w-3.5" />
                        ) : (
                          <Lock className="h-3.5 w-3.5" />
                        )}
                        <span>Complete Daily Visit</span>
                      </button>

                      {/* Action 2: Approve Discharge (locked unless 3/3 fever-free) */}
                      <button
                        type="button"
                        disabled={
                          !patient.eligibleForDischarge ||
                          patient.dischargeApprovedByDoctor
                        }
                        onClick={() => handleApproveDischarge(patient)}
                        title={
                          patient.dischargeApprovedByDoctor
                            ? 'Already approved for Admin discharge'
                            : !patient.eligibleForDischarge
                            ? `Requires 3 consecutive fever-free days (Current: ${streakDisplay}/3)`
                            : 'Approve patient for Admin discharge'
                        }
                        className={`inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold shadow-xs transition ${
                          patient.eligibleForDischarge &&
                          !patient.dischargeApprovedByDoctor
                            ? 'bg-emerald-600 text-white hover:bg-emerald-700 active:scale-[0.99]'
                            : 'cursor-not-allowed border border-slate-200 bg-slate-100 text-slate-400'
                        }`}
                      >
                        {isDischargeLocked ? (
                          <Lock className="h-3.5 w-3.5" />
                        ) : (
                          <CheckCircle2 className="h-3.5 w-3.5" />
                        )}
                        <span>
                          {patient.dischargeApprovedByDoctor
                            ? 'Approved'
                            : 'Approve Discharge'}
                        </span>
                      </button>

                      {/* Action 3: Record Deceased */}
                      {isConfirmingDeceased ? (
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => handleConfirmDeceased(patient)}
                            className="rounded-lg bg-rose-600 px-2.5 py-1.5 text-xs font-bold text-white shadow-xs hover:bg-rose-700"
                          >
                            Confirm
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeceasedId(null)}
                            className="rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-50"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeceasedId(patient.id)}
                          className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-700 transition hover:bg-rose-100 active:scale-[0.99]"
                        >
                          <Skull className="h-3.5 w-3.5" />
                          <span>Record Deceased</span>
                        </button>
                      )}
                    </div>

                    {/* 3-Day Discharge Enforcement Helper Text */}
                    {isDischargeLocked && (
                      <p className="flex items-center gap-1.5 text-[11px] font-medium text-slate-500">
                        <Lock className="h-3 w-3 shrink-0 text-slate-400" />
                        <span>
                          Requires 3 consecutive fever-free days (Current:{' '}
                          <strong className="text-slate-700">
                            {streakDisplay}/3
                          </strong>
                          )
                        </span>
                      </p>
                    )}

                    {/* Secondary Emergency Override (Log Temp & Visit) when Nurse Temp is missing */}
                    {!todayLog && (
                      <div className="rounded-lg border border-amber-200 bg-amber-50/60 p-2.5">
                        {!isOverrideOpen ? (
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-900">
                              <AlertTriangle className="h-3.5 w-3.5 text-amber-600" />
                              Nurse vitals required before standard round
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                setOverrideOpenId(patient.id);
                                clearError(patient.id);
                              }}
                              className="inline-flex items-center gap-1 rounded-md border border-amber-300 bg-white px-2.5 py-1 text-[11px] font-bold text-amber-900 shadow-2xs transition hover:bg-amber-100"
                            >
                              <ShieldAlert className="h-3.5 w-3.5 text-amber-600" />
                              <span>Emergency Override (Log Temp &amp; Visit)</span>
                            </button>
                          </div>
                        ) : (
                          <form
                            noValidate
                            onSubmit={(e) => {
                              e.preventDefault();
                              handleEmergencyOverrideSubmit(patient);
                            }}
                            className="space-y-2"
                          >
                            <p className="text-[11px] font-bold text-amber-900">
                              Emergency Override: Enter temperature (34.0–43.0°C) to
                              log vitals &amp; complete visit together
                            </p>
                            <div className="flex flex-wrap items-center gap-2">
                              <div className="relative w-28">
                                <input
                                  type="number"
                                  step="0.1"
                                  min="34.0"
                                  max="43.0"
                                  value={overrideTempMap[patient.id] ?? ''}
                                  onChange={(e) => {
                                    setOverrideTempMap((prev) => ({
                                      ...prev,
                                      [patient.id]: e.target.value,
                                    }));
                                    clearError(patient.id);
                                  }}
                                  placeholder="37.2"
                                  aria-label={`Emergency temperature for ${patient.name}`}
                                  className="w-full rounded-md border border-amber-300 bg-white px-2.5 py-1 pr-6 text-xs font-semibold text-slate-900 focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-amber-500/20"
                                />
                                <span className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-[11px] font-semibold text-slate-400">
                                  °C
                                </span>
                              </div>
                              <button
                                type="submit"
                                className="rounded-md bg-amber-600 px-2.5 py-1 text-xs font-semibold text-white shadow-2xs transition hover:bg-amber-700"
                              >
                                Log Temp &amp; Visit
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setOverrideOpenId(null);
                                  clearError(patient.id);
                                }}
                                className="rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-600 hover:bg-slate-50"
                              >
                                Cancel
                              </button>
                            </div>
                          </form>
                        )}
                      </div>
                    )}

                    {rowError && (
                      <p role="alert" className="text-xs font-semibold text-rose-600">
                        {rowError}
                      </p>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
