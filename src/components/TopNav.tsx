'use client';

import React from 'react';
import {
  Activity,
  Calendar,
  FastForward,
  RotateCcw,
  ShieldCheck,
  Stethoscope,
  Thermometer,
} from 'lucide-react';
import { addDays, useFacility } from '@/context/FacilityContext';
import { useToast } from '@/context/ToastContext';

export type DashboardRole = 'nurse' | 'doctor' | 'admin';

interface TopNavProps {
  activeRole: DashboardRole;
  onRoleChange: (role: DashboardRole) => void;
}

export function TopNav({ activeRole, onRoleChange }: TopNavProps) {
  const {
    currentSimDate,
    metrics,
    advanceSimulationDay,
    resetDemoData,
  } = useFacility();
  const { showToast } = useToast();

  const handleAdvanceDay = () => {
    const nextDate = addDays(currentSimDate, 1);
    advanceSimulationDay();
    showToast(`Simulation advanced to ${nextDate}.`, 'info');
  };

  const handleResetDemo = () => {
    resetDemoData();
    showToast('Demo data restored to initial 70-patient baseline.', 'info');
  };

  const roles: {
    id: DashboardRole;
    label: string;
    icon: React.ReactNode;
    badge?: number;
  }[] = [
    {
      id: 'nurse',
      label: 'Nurse View',
      icon: <Thermometer className="h-4 w-4" />,
      badge: metrics.pendingTempLogsToday,
    },
    {
      id: 'doctor',
      label: 'Doctor View',
      icon: <Stethoscope className="h-4 w-4" />,
      badge: metrics.pendingDoctorVisitsToday,
    },
    {
      id: 'admin',
      label: 'Admin View',
      icon: <ShieldCheck className="h-4 w-4" />,
      badge: metrics.pendingAdminDischargeCount,
    },
  ];

  return (
    <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur">
      <div className="mx-auto flex max-w-7xl flex-col gap-3 px-4 py-3 sm:px-6 lg:flex-row lg:items-center lg:justify-between lg:px-8">
        {/* Brand Title */}
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-teal-600 text-white shadow-sm">
            <Activity className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-lg font-bold tracking-tight text-slate-900 leading-tight">
              QuarantineCare Ops
            </h1>
            <p className="text-xs font-medium text-slate-500">
              74-Bed Isolation &amp; Triage Tracker
            </p>
          </div>
        </div>

        {/* Role Switcher Segmented Control */}
        <nav
          aria-label="Clinical Role Views"
          className="inline-flex w-full items-center rounded-xl border border-slate-200 bg-slate-100 p-1 lg:w-auto"
        >
          {roles.map((role) => {
            const isActive = activeRole === role.id;
            return (
              <button
                key={role.id}
                type="button"
                onClick={() => onRoleChange(role.id)}
                className={`flex flex-1 items-center justify-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-semibold transition-all lg:flex-initial ${
                  isActive
                    ? 'bg-white text-teal-700 shadow-sm ring-1 ring-slate-200/80'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {role.icon}
                <span className="whitespace-nowrap">{role.label}</span>
                {typeof role.badge === 'number' && role.badge > 0 && (
                  <span
                    className={`ml-0.5 inline-flex min-w-5 items-center justify-center rounded-full px-1.5 py-0.5 text-[11px] font-bold leading-none ${
                      isActive
                        ? 'bg-teal-100 text-teal-800'
                        : 'bg-slate-200 text-slate-700'
                    }`}
                  >
                    {role.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Simulation Controls */}
        <div className="flex flex-wrap items-center gap-2">
          <div
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700"
            title="Current Simulated Facility Date"
          >
            <Calendar className="h-3.5 w-3.5 text-teal-600" />
            <span className="text-slate-500">Sim Date:</span>
            <span className="font-mono text-slate-900">{currentSimDate}</span>
          </div>

          <button
            type="button"
            onClick={handleAdvanceDay}
            className="inline-flex items-center gap-1.5 rounded-lg bg-teal-600 px-3 py-1.5 text-xs font-semibold text-white shadow-sm transition hover:bg-teal-700 active:scale-[0.99]"
          >
            <FastForward className="h-3.5 w-3.5" />
            <span>Advance +1 Day</span>
          </button>

          <button
            type="button"
            onClick={handleResetDemo}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 shadow-xs transition hover:bg-slate-50 hover:text-slate-900 active:scale-[0.99]"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>Reset Demo</span>
          </button>
        </div>
      </div>
    </header>
  );
}
