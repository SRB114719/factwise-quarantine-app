'use client';

import React from 'react';
import {
  AlertTriangle,
  BedDouble,
  HeartPulse,
  Stethoscope,
  Thermometer,
} from 'lucide-react';
import { useFacility } from '@/context/FacilityContext';

export function KpiHeader() {
  const { metrics } = useFacility();

  const occupancyPct = Math.min(100, Math.round(metrics.occupancyRate));
  const mortalityPct = metrics.mortalityRate;
  const successPct = 100 - mortalityPct;

  const occupancyBarColor =
    occupancyPct >= 95
      ? 'bg-rose-500'
      : occupancyPct >= 85
      ? 'bg-amber-500'
      : 'bg-teal-600';

  return (
    <section aria-label="Facility Key Performance Indicators" className="space-y-4">
      {metrics.isMortalityAlert && (
        <div
          role="alert"
          className="flex flex-col gap-2 rounded-xl border border-rose-300 bg-rose-600 px-4 py-3 text-white shadow-sm sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-rose-700/80">
              <AlertTriangle className="h-5 w-5 text-white" />
            </div>
            <div>
              <p className="text-sm font-bold tracking-tight">
                CRITICAL QUALITY ALERT: Facility mortality exceeds the 15.0% benchmark.
              </p>
              <p className="text-xs text-rose-100">
                Current mortality rate is {mortalityPct.toFixed(1)}% ({metrics.deceasedCount}{' '}
                deceased / {metrics.totalOutcomes} closed outcomes). Immediate clinical review
                required.
              </p>
            </div>
          </div>
          <span className="inline-flex w-fit items-center rounded-full bg-white/15 px-3 py-1 text-xs font-bold uppercase tracking-wider">
            Success Rate: {successPct.toFixed(1)}%
          </span>
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {/* Card 1: Bed Occupancy */}
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Bed Occupancy
            </span>
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-teal-50 text-teal-600">
              <BedDouble className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-2 flex items-baseline justify-between">
            <p className="text-2xl font-bold text-slate-900">
              {metrics.occupiedBeds}{' '}
              <span className="text-base font-semibold text-slate-400">
                / {metrics.totalBeds} Occupied
              </span>
            </p>
          </div>
          <div className="mt-3">
            <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
              <div
                className={`h-full rounded-full transition-all duration-300 ${occupancyBarColor}`}
                style={{ width: `${occupancyPct}%` }}
              />
            </div>
            <div className="mt-1.5 flex items-center justify-between text-xs text-slate-500">
              <span>{occupancyPct}% utilization</span>
              <span className="font-semibold text-teal-700">
                {metrics.availableBeds} vacant {metrics.availableBeds === 1 ? 'bed' : 'beds'}
              </span>
            </div>
          </div>
        </div>

        {/* Card 2: Pending Nurse Vitals */}
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Pending Nurse Vitals
            </span>
            <div
              className={`flex h-8 w-8 items-center justify-center rounded-lg ${
                metrics.pendingTempLogsToday > 0
                  ? 'bg-amber-50 text-amber-600'
                  : 'bg-emerald-50 text-emerald-600'
              }`}
            >
              <Thermometer className="h-4 w-4" />
            </div>
          </div>
          <p className="mt-2 text-2xl font-bold text-slate-900">
            {metrics.pendingTempLogsToday}
            <span className="ml-1.5 text-sm font-medium text-slate-400">
              missing today
            </span>
          </p>
          <div className="mt-3 flex items-center justify-between text-xs text-slate-500">
            <span>Active fever today (&ge;37.5°C)</span>
            <span
              className={`rounded-full px-2 py-0.5 font-semibold ${
                metrics.feverPatientsToday > 0
                  ? 'bg-rose-50 text-rose-700'
                  : 'bg-emerald-50 text-emerald-700'
              }`}
            >
              {metrics.feverPatientsToday} patients
            </span>
          </div>
        </div>

        {/* Card 3: Pending Doctor Rounds */}
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Pending Doctor Rounds
            </span>
            <div
              className={`flex h-8 w-8 items-center justify-center rounded-lg ${
                metrics.pendingDoctorVisitsToday > 0
                  ? 'bg-indigo-50 text-indigo-600'
                  : 'bg-emerald-50 text-emerald-600'
              }`}
            >
              <Stethoscope className="h-4 w-4" />
            </div>
          </div>
          <p className="mt-2 text-2xl font-bold text-slate-900">
            {metrics.pendingDoctorVisitsToday}
            <span className="ml-1.5 text-sm font-medium text-slate-400">
              awaiting visit
            </span>
          </p>
          <div className="mt-3 flex items-center justify-between text-xs text-slate-500">
            <span>Discharge eligible (3/3)</span>
            <span className="rounded-full bg-emerald-50 px-2 py-0.5 font-semibold text-emerald-700">
              {metrics.eligibleForDischargeCount} ready
            </span>
          </div>
        </div>

        {/* Card 4: Mortality vs. 15% Benchmark */}
        <div
          className={`rounded-xl border p-4 shadow-xs ${
            metrics.isMortalityAlert
              ? 'border-rose-300 bg-rose-50/40'
              : 'border-slate-200 bg-white'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Mortality vs. 15% Benchmark
            </span>
            <div
              className={`flex h-8 w-8 items-center justify-center rounded-lg ${
                metrics.isMortalityAlert
                  ? 'bg-rose-100 text-rose-700'
                  : 'bg-emerald-50 text-emerald-600'
              }`}
            >
              <HeartPulse className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-2 flex items-baseline gap-3">
            <p
              className={`text-2xl font-bold ${
                metrics.isMortalityAlert ? 'text-rose-700' : 'text-slate-900'
              }`}
            >
              {mortalityPct.toFixed(1)}%
            </p>
            <span className="text-xs font-semibold text-emerald-700">
              Success: {successPct.toFixed(1)}%
            </span>
          </div>
          <div className="mt-3 flex items-center justify-between text-xs text-slate-500">
            <span>
              {metrics.dischargedCount} cured &middot; {metrics.deceasedCount} deceased
            </span>
            <span
              className={`rounded-full px-2 py-0.5 font-semibold ${
                metrics.isMortalityAlert
                  ? 'bg-rose-100 text-rose-700'
                  : 'bg-emerald-50 text-emerald-700'
              }`}
            >
              {metrics.isMortalityAlert ? 'Above 15.0%' : 'On Target'}
            </span>
          </div>
        </div>
      </div>
    </section>
  );
}
