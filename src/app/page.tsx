'use client';

import React, { useState } from 'react';
import { TopNav, DashboardRole } from '@/components/TopNav';
import { KpiHeader } from '@/components/KpiHeader';
import { NurseView } from '@/components/NurseView';
import { DoctorView } from '@/components/DoctorView';
import { AdminView } from '@/components/AdminView';

export default function HomePage() {
  const [activeRole, setActiveRole] = useState<DashboardRole>('nurse');

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <TopNav activeRole={activeRole} onRoleChange={setActiveRole} />

      <main className="mx-auto max-w-7xl space-y-6 px-4 py-6 sm:px-6 lg:px-8">
        <KpiHeader />

        {activeRole === 'nurse' && <NurseView />}
        {activeRole === 'doctor' && <DoctorView />}
        {activeRole === 'admin' && <AdminView />}
      </main>
    </div>
  );
}
