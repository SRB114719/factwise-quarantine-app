'use client';

import React, { useMemo, useState } from 'react';
import {
  AlertOctagon,
  BedDouble,
  CheckCircle2,
  ClipboardList,
  LogOut,
  TrendingUp,
  UserPlus,
} from 'lucide-react';
import { useFacility } from '@/context/FacilityContext';
import { useToast } from '@/context/ToastContext';
import { TOTAL_BEDS } from '@/types/facility';

export function AdminView() {
  const {
    activePatients,
    availableRooms,
    metrics,
    admitPatient,
    finalizeAdminDischarge,
  } = useFacility();
  const { showToast } = useToast();

  const [name, setName] = useState('');
  const [age, setAge] = useState('');
  const [selectedRoom, setSelectedRoom] = useState<string>('');
  const [admitError, setAdmitError] = useState<string | null>(null);

  const isAtFullCapacity = availableRooms.length === 0;

  const dischargeQueue = useMemo(
    () =>
      activePatients
        .filter((p) => p.dischargeApprovedByDoctor)
        .sort((a, b) => a.roomNumber - b.roomNumber),
    [activePatients]
  );

  const handleAdmitSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setAdmitError(null);

    if (isAtFullCapacity) {
      setAdmitError(
        'Facility at Maximum Capacity (74/74 Beds). Finalize a pending discharge before admitting new patients.'
      );
      return;
    }

    const parsedAge = Number.parseInt(age, 10);
    const roomNum =
      selectedRoom !== '' ? Number.parseInt(selectedRoom, 10) : undefined;

    const result = admitPatient(name, parsedAge, roomNum);
    if (!result.ok) {
      setAdmitError(result.error ?? 'Failed to admit patient.');
      return;
    }

    const roomLabel = String(result.data?.roomNumber ?? '').padStart(2, '0');
    showToast(
      `Admitted ${result.data?.name} to Room ${roomLabel} (${result.data?.id}).`,
      'success'
    );
    setName('');
    setAge('');
    setSelectedRoom('');
  };

  const handleFinalizeDischarge = (
    patientId: string,
    patientName: string,
    room: number
  ) => {
    const res = finalizeAdminDischarge(patientId);
    if (res.ok) {
      showToast(
        `Discharged ${patientName} — Room ${String(room).padStart(
          2,
          '0'
        )} is now vacant and available.`,
        'success'
      );
    }
  };

  const totalClosed = metrics.totalOutcomes;
  const dischargedShare =
    totalClosed > 0 ? (metrics.dischargedCount / totalClosed) * 100 : 100;
  const deceasedShare =
    totalClosed > 0 ? (metrics.deceasedCount / totalClosed) * 100 : 0;

  return (
    <section
      aria-label="Admin Admissions and Discharge Management"
      className="grid grid-cols-1 gap-6 lg:grid-cols-12"
    >
      {/* Left Column: Admit Patient Form */}
      <div className="lg:col-span-5">
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between border-b border-slate-100 pb-4">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-teal-50 text-teal-600">
                <UserPlus className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  Admit New Patient
                </h2>
                <p className="text-xs text-slate-500">
                  Assign to an available isolation room
                </p>
              </div>
            </div>
            <span
              className={`rounded-full px-2.5 py-1 text-xs font-bold ${
                !isAtFullCapacity
                  ? 'bg-emerald-50 text-emerald-700'
                  : 'bg-rose-100 text-rose-700'
              }`}
            >
              {availableRooms.length} / {TOTAL_BEDS} Open
            </span>
          </div>

          {/* Full Capacity Lock Banner */}
          {isAtFullCapacity && (
            <div
              role="alert"
              className="mt-4 flex items-start gap-2.5 rounded-xl border border-rose-300 bg-rose-50 p-3.5 text-xs font-semibold text-rose-900"
            >
              <AlertOctagon className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
              <span>
                Facility at Maximum Capacity (74/74 Beds). Finalize a pending
                discharge before admitting new patients.
              </span>
            </div>
          )}

          <form onSubmit={handleAdmitSubmit} className="mt-4 space-y-4">
            <fieldset disabled={isAtFullCapacity} className="space-y-4">
              <div>
                <label
                  htmlFor="admit-name"
                  className="block text-xs font-semibold uppercase tracking-wider text-slate-600"
                >
                  Patient Full Name
                </label>
                <input
                  id="admit-name"
                  type="text"
                  required
                  value={name}
                  onChange={(e) => {
                    setName(e.target.value);
                    if (admitError) setAdmitError(null);
                  }}
                  placeholder="e.g., Jordan Vance"
                  className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-500 focus:outline-none focus:ring-2 focus:ring-teal-500/20 disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-400"
                />
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="admit-age"
                    className="block text-xs font-semibold uppercase tracking-wider text-slate-600"
                  >
                    Age
                  </label>
                  <input
                    id="admit-age"
                    type="number"
                    required
                    min={0}
                    max={130}
                    value={age}
                    onChange={(e) => {
                      setAge(e.target.value);
                      if (admitError) setAdmitError(null);
                    }}
                    placeholder="e.g., 42"
                    className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-500 focus:outline-none focus:ring-2 focus:ring-teal-500/20 disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-400"
                  />
                </div>

                <div>
                  <label
                    htmlFor="admit-room"
                    className="block text-xs font-semibold uppercase tracking-wider text-slate-600"
                  >
                    Vacant Room
                  </label>
                  <select
                    id="admit-room"
                    value={selectedRoom}
                    onChange={(e) => setSelectedRoom(e.target.value)}
                    className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-teal-500 focus:outline-none focus:ring-2 focus:ring-teal-500/20 disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-400"
                  >
                    <option value="">
                      {!isAtFullCapacity
                        ? `Auto-assign (Room ${String(availableRooms[0]).padStart(2, '0')})`
                        : 'No vacant rooms (74/74)'}
                    </option>
                    {availableRooms.map((room) => (
                      <option key={room} value={String(room)}>
                        Room {String(room).padStart(2, '0')} (Vacant)
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {admitError && (
                <p
                  role="alert"
                  className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700"
                >
                  {admitError}
                </p>
              )}

              <button
                type="submit"
                disabled={isAtFullCapacity}
                className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-teal-600 px-4 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-teal-700 active:scale-[0.99] disabled:cursor-not-allowed disabled:bg-slate-300"
              >
                <UserPlus className="h-4 w-4" />
                <span>Admit Patient</span>
              </button>
            </fieldset>
          </form>

          {/* Vacant Rooms Quick Pill Strip */}
          <div className="mt-5 border-t border-slate-100 pt-4">
            <p className="text-xs font-semibold text-slate-500">
              Currently Vacant Rooms ({availableRooms.length}):
            </p>
            {isAtFullCapacity ? (
              <p className="mt-1.5 text-xs font-medium text-rose-600">
                0 vacant beds available.
              </p>
            ) : (
              <div className="mt-2 flex flex-wrap gap-1.5">
                {availableRooms.map((room) => (
                  <span
                    key={room}
                    className="inline-flex items-center gap-1 rounded-md border border-teal-200 bg-teal-50 px-2 py-0.5 font-mono text-xs font-semibold text-teal-800"
                  >
                    <BedDouble className="h-3 w-3" />
                    {String(room).padStart(2, '0')}
                  </span>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Right Column: Doctor-Approved Discharge Queue + Historical Outcomes */}
      <div className="space-y-6 lg:col-span-7">
        {/* Doctor-Approved Discharge Queue */}
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between border-b border-slate-100 pb-4">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600">
                <ClipboardList className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  Doctor-Approved Discharge Queue
                </h2>
                <p className="text-xs text-slate-500">
                  Cleared patients ready for administrative release &amp; bed turnover
                </p>
              </div>
            </div>
            <span className="rounded-full bg-emerald-100 px-2.5 py-1 text-xs font-bold text-emerald-800">
              {dischargeQueue.length} Ready
            </span>
          </div>

          {dischargeQueue.length === 0 ? (
            <div className="mt-4 rounded-xl border border-dashed border-slate-200 bg-slate-50/70 p-8 text-center">
              <CheckCircle2 className="mx-auto h-7 w-7 text-slate-300" />
              <p className="mt-2 text-sm font-semibold text-slate-600">
                Discharge queue is empty
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Patients approved by doctors after 3 consecutive fever-free days will
                appear here.
              </p>
            </div>
          ) : (
            <div className="mt-4 divide-y divide-slate-100">
              {dischargeQueue.map((patient) => (
                <div
                  key={patient.id}
                  className="flex flex-col gap-3 py-3.5 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="flex items-center gap-3">
                    <div className="flex h-11 w-12 shrink-0 flex-col items-center justify-center rounded-lg border border-emerald-200 bg-emerald-50 text-emerald-800">
                      <span className="text-[9px] font-semibold uppercase leading-none">
                        Room
                      </span>
                      <span className="text-sm font-bold">
                        {String(patient.roomNumber).padStart(2, '0')}
                      </span>
                    </div>
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-sm font-bold text-slate-900">
                          {patient.name}
                        </p>
                        <span className="text-xs text-slate-500">
                          Age {patient.age}
                        </span>
                        <span className="font-mono text-[11px] text-slate-400">
                          {patient.id}
                        </span>
                      </div>
                      <p className="mt-0.5 text-xs font-medium text-emerald-700">
                        {patient.consecutiveFeverFreeDays} consecutive fever-free days
                        {patient.dischargeApprovedDate
                          ? ` · Approved ${patient.dischargeApprovedDate}`
                          : ''}
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() =>
                      handleFinalizeDischarge(
                        patient.id,
                        patient.name,
                        patient.roomNumber
                      )
                    }
                    className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-emerald-700 active:scale-[0.99]"
                  >
                    <LogOut className="h-3.5 w-3.5" />
                    <span>Finalize Discharge &amp; Free Bed</span>
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Historical Outcomes Summary */}
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between border-b border-slate-100 pb-4">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-slate-100 text-slate-700">
                <TrendingUp className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  Historical Outcomes Summary
                </h2>
                <p className="text-xs text-slate-500">
                  Cumulative closed cases across facility operations
                </p>
              </div>
            </div>
            <span className="text-xs font-semibold text-slate-500">
              {totalClosed} Total Closed
            </span>
          </div>

          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-4">
              <p className="text-xs font-semibold uppercase tracking-wider text-emerald-800">
                Discharged (Cured)
              </p>
              <div className="mt-1.5 flex items-baseline justify-between">
                <span className="text-3xl font-bold text-emerald-900">
                  {metrics.dischargedCount}
                </span>
                <span className="text-sm font-bold text-emerald-700">
                  {dischargedShare.toFixed(1)}%
                </span>
              </div>
            </div>

            <div
              className={`rounded-xl border p-4 ${
                metrics.isMortalityAlert
                  ? 'border-rose-300 bg-rose-50'
                  : 'border-slate-200 bg-slate-50'
              }`}
            >
              <p
                className={`text-xs font-semibold uppercase tracking-wider ${
                  metrics.isMortalityAlert ? 'text-rose-800' : 'text-slate-600'
                }`}
              >
                Deceased
              </p>
              <div className="mt-1.5 flex items-baseline justify-between">
                <span
                  className={`text-3xl font-bold ${
                    metrics.isMortalityAlert ? 'text-rose-900' : 'text-slate-900'
                  }`}
                >
                  {metrics.deceasedCount}
                </span>
                <span
                  className={`text-sm font-bold ${
                    metrics.isMortalityAlert ? 'text-rose-700' : 'text-slate-600'
                  }`}
                >
                  {deceasedShare.toFixed(1)}%
                </span>
              </div>
            </div>
          </div>

          {/* Outcome Split Progress Bar */}
          <div className="mt-4">
            <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
              <div
                className="bg-emerald-500 transition-all duration-300"
                style={{ width: `${dischargedShare}%` }}
                title={`Discharged: ${dischargedShare.toFixed(1)}%`}
              />
              <div
                className="bg-rose-500 transition-all duration-300"
                style={{ width: `${deceasedShare}%` }}
                title={`Deceased: ${deceasedShare.toFixed(1)}%`}
              />
            </div>
            <div className="mt-1.5 flex items-center justify-between text-[11px] text-slate-500">
              <span>Success Benchmark: &ge; 85.0%</span>
              <span>Mortality Ceiling: &le; 15.0%</span>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
