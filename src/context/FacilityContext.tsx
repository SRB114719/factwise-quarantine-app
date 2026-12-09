'use client';

import React, {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useSyncExternalStore,
} from 'react';
import {
  ActionResult,
  CURE_CONSECUTIVE_DAYS,
  DoctorVisit,
  FACILITY_STORAGE_KEY,
  FEVER_THRESHOLD_C,
  FacilityContextValue,
  FacilityMetrics,
  FacilityState,
  INITIAL_SIM_DATE,
  MORTALITY_ALERT_THRESHOLD_PCT,
  Patient,
  TOTAL_BEDS,
  TemperatureLog,
} from '@/types/facility';

// ---------------------------------------------------------------------------
// Pure date helpers (UTC-only to avoid local timezone drift)
// ---------------------------------------------------------------------------

function parseIsoDate(dateStr: string): Date {
  const [year, month, day] = dateStr.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1, day));
}

function formatIsoDate(date: Date): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const d = String(date.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function addDays(dateStr: string, deltaDays: number): string {
  const dt = parseIsoDate(dateStr);
  dt.setUTCDate(dt.getUTCDate() + deltaDays);
  return formatIsoDate(dt);
}

// ---------------------------------------------------------------------------
// Core domain rules: 3-Day Cure Rule & Fever Classification
// ---------------------------------------------------------------------------

export function isFeverTemperature(tempCelsius: number): boolean {
  return tempCelsius >= FEVER_THRESHOLD_C;
}

/**
 * Computes consecutive simulated calendar days of recorded temperatures < 37.5°C.
 *
 * Rules:
 * - If today (`referenceDate`) has a recorded temperature, count backwards from `referenceDate`.
 * - If today (`referenceDate`) has NOT yet been logged, count backwards from yesterday (`referenceDate - 1`)
 *   so an active streak is preserved until the day is actually skipped.
 * - Any single fever (>= 37.5°C) or skipped calendar day immediately breaks the streak (resets to 0).
 */
export function computeConsecutiveFeverFreeDays(
  logs: TemperatureLog[],
  referenceDate: string
): number {
  if (logs.length === 0) return 0;

  const byDate = new Map<string, TemperatureLog>();
  for (const log of logs) {
    byDate.set(log.date, log);
  }

  let cursor: string;
  if (byDate.has(referenceDate)) {
    cursor = referenceDate;
  } else {
    const yesterday = addDays(referenceDate, -1);
    if (!byDate.has(yesterday)) {
      // Yesterday was skipped (and today has no log) -> streak reset to 0
      return 0;
    }
    cursor = yesterday;
  }

  let streak = 0;
  while (true) {
    const entry = byDate.get(cursor);
    if (!entry || entry.tempCelsius >= FEVER_THRESHOLD_C) {
      break;
    }
    streak += 1;
    cursor = addDays(cursor, -1);
  }

  return streak;
}

function evaluatePatientCureStatus(
  patient: Patient,
  referenceDate: string
): Patient {
  if (patient.status !== 'active') {
    return patient;
  }

  const streak = computeConsecutiveFeverFreeDays(
    patient.temperatureLogs,
    referenceDate
  );
  const eligible = streak >= CURE_CONSECUTIVE_DAYS;

  return {
    ...patient,
    consecutiveFeverFreeDays: streak,
    eligibleForDischarge: eligible,
    // If eligibility was revoked (e.g. fever spike or skipped day), revoke doctor discharge approval too
    dischargeApprovedByDoctor: eligible
      ? patient.dischargeApprovedByDoctor
      : false,
    dischargeApprovedDate: eligible ? patient.dischargeApprovedDate : undefined,
  };
}

// ---------------------------------------------------------------------------
// Deterministic 70-Patient Seed Data Generator
// ---------------------------------------------------------------------------

const SEED_FIRST_NAMES = [
  'Aarav', 'Meera', 'Liam', 'Sophia', 'Noah', 'Priya', 'Ethan', 'Ananya',
  'Lucas', 'Zara', 'Mateo', 'Hannah', 'Rohan', 'Chloe', 'Daniel', 'Kavya',
  'Oliver', 'Maya', 'Elijah', 'Nisha', 'James', 'Aisha', 'Henry', 'Diya',
  'Samuel', 'Elena', 'Vikram', 'Grace', 'Owen', 'Tara', 'Caleb', 'Sana',
  'Leo', 'Nora', 'Arjun', 'Layla', 'Nathan', 'Riya', 'Isaac', 'Clara',
  'Dev', 'Amara', 'Julian', 'Simran', 'Sebastian', 'Iris', 'Kabir', 'Naomi',
  'Wyatt', 'Lila', 'Aditi', 'Jack', 'Eva', 'Nikhil', 'Ruby', 'Gabriel',
  'Freya', 'Siddharth', 'Hazel', 'Carter', 'Anya', 'Dylan', 'Pooja', 'Miles',
  'Tessa', 'Karan', 'Stella', 'Ezra', 'Mira', 'Asher',
];

const SEED_LAST_NAMES = [
  'Sharma', 'Patel', 'Chen', 'Kim', 'Garcia', 'Miller', 'Nair', 'Singh',
  'Brooks', 'Rivera', 'Rao', 'Bennett', 'Das', 'Cooper', 'Iyer', 'Morgan',
  'Mehta', 'Reed', 'Verma', 'Bailey', 'Joshi', 'Howard', 'Gupta', 'Ward',
  'Kulkarni', 'Torres', 'Malhotra', 'Foster', 'Bhat', 'Gray', 'Reddy', 'Price',
  'Kapoor', 'Watson', 'Desai', 'Sanders', 'Bose', 'Kelly', 'Menon', 'Ross',
  'Chauhan', 'Myers', 'Ghosh', 'Long', 'Pillai', 'Hughes', 'Sinha', 'Flores',
  'Shetty', 'Washington', 'Banerjee', 'Butler', 'Kaur', 'Simmons', 'Saxena', 'Perry',
  'Dutta', 'Powell', 'Agarwal', 'Jenkins', 'Jain', 'Russell', 'Mittal', 'Griffin',
  'Chatterjee', 'Diaz', 'Tiwari', 'Hayes', 'Varma', 'Coleman',
];

function roundTemp(value: number): number {
  return Math.round(value * 10) / 10;
}

function makeTempLog(
  date: string,
  tempCelsius: number,
  hourUtc = 8
): TemperatureLog {
  const rounded = roundTemp(tempCelsius);
  return {
    date,
    tempCelsius: rounded,
    isFever: isFeverTemperature(rounded),
    recordedBy: 'nurse',
    recordedAt: `${date}T${String(hourUtc).padStart(2, '0')}:15:00.000Z`,
  };
}

function makeDoctorVisit(date: string, notes: string, hourUtc = 11): DoctorVisit {
  return {
    date,
    notes,
    usedEmergencyTempOverride: false,
    completedAt: `${date}T${String(hourUtc).padStart(2, '0')}:30:00.000Z`,
  };
}

export function createSeedFacilityState(): FacilityState {
  const simDate = INITIAL_SIM_DATE; // '2026-12-09'
  const dayMinus1 = addDays(simDate, -1); // '2026-12-08'
  const dayMinus2 = addDays(simDate, -2); // '2026-12-07'
  const dayMinus3 = addDays(simDate, -3); // '2026-12-06'
  const dayMinus4 = addDays(simDate, -4); // '2026-12-05'

  const patients: Patient[] = [];

  for (let room = 1; room <= 70; room++) {
    const idx = room - 1;
    const id = `PAT-${String(room).padStart(3, '0')}`;
    const name = `${SEED_FIRST_NAMES[idx]} ${SEED_LAST_NAMES[idx]}`;
    const age = 22 + ((room * 7) % 56); // Deterministic ages between 22 and 77

    let admittedDate = dayMinus3;
    let temperatureLogs: TemperatureLog[] = [];
    let doctorVisits: DoctorVisit[] = [];
    let dischargeApprovedByDoctor = false;
    let dischargeApprovedDate: string | undefined;

    if (room <= 15) {
      // Group 1 (15 patients, Rooms 1-15):
      // Missing today's (2026-12-09) nurse temperature log.
      // Prior logs ensure streak is 0, 1, or 2 (not yet eligible for discharge).
      admittedDate = room % 2 === 0 ? dayMinus3 : dayMinus2;
      if (room % 3 === 0) {
        // Had fever yesterday -> streak 0
        temperatureLogs = [
          makeTempLog(dayMinus2, 38.4),
          makeTempLog(dayMinus1, 38.0),
        ];
      } else if (room % 3 === 1) {
        // Fever-free yesterday only -> streak 1
        temperatureLogs = [
          makeTempLog(dayMinus2, 38.2),
          makeTempLog(dayMinus1, 36.9),
        ];
      } else {
        // Fever-free 2 days -> streak 2 (needs today's log to reach 3)
        temperatureLogs = [
          makeTempLog(dayMinus3, 38.1),
          makeTempLog(dayMinus2, 37.0),
          makeTempLog(dayMinus1, 36.8),
        ];
      }
      doctorVisits = [
        makeDoctorVisit(dayMinus1, 'Stable overnight; awaiting morning vitals.'),
      ];
    } else if (room <= 35) {
      // Group 2a (20 patients, Rooms 16-35):
      // Today's temperature logged WITH FEVER (37.8°C - 39.4°C), awaiting today's doctor visit.
      const offset = room - 16; // 0..19
      const todayFeverTemp = roundTemp(37.8 + ((offset * 17) % 17) * 0.1); // 37.8..39.4
      admittedDate = dayMinus2;
      temperatureLogs = [
        makeTempLog(dayMinus2, roundTemp(38.0 + (offset % 10) * 0.1)),
        makeTempLog(dayMinus1, roundTemp(37.9 + (offset % 9) * 0.1)),
        makeTempLog(simDate, todayFeverTemp),
      ];
      doctorVisits = [
        makeDoctorVisit(dayMinus1, 'Persistent fever; continue antipyretics and hydration.'),
      ];
    } else if (room <= 50) {
      // Group 2b (15 patients, Rooms 36-50):
      // Today's temperature logged FEVER-FREE (36.4°C - 37.1°C), awaiting today's doctor visit.
      const offset = room - 36; // 0..14
      const todayNormalTemp = roundTemp(36.4 + (offset % 8) * 0.1); // 36.4..37.1
      admittedDate = dayMinus3;
      if (offset % 2 === 0) {
        // Day 1 fever-free
        temperatureLogs = [
          makeTempLog(dayMinus2, 38.3),
          makeTempLog(dayMinus1, 37.8),
          makeTempLog(simDate, todayNormalTemp),
        ];
      } else {
        // Day 2 fever-free
        temperatureLogs = [
          makeTempLog(dayMinus2, 38.1),
          makeTempLog(dayMinus1, roundTemp(36.6 + (offset % 5) * 0.1)),
          makeTempLog(simDate, todayNormalTemp),
        ];
      }
      doctorVisits = [
        makeDoctorVisit(dayMinus1, 'Responding well to supportive therapy.'),
      ];
    } else if (room <= 62) {
      // Group 3 (12 patients, Rooms 51-62):
      // Completed BOTH today's temperature log and today's doctor visit (Day 1 or Day 2 fever-free).
      const offset = room - 51; // 0..11
      const todayNormalTemp = roundTemp(36.5 + (offset % 7) * 0.1); // 36.5..37.1
      admittedDate = dayMinus3;
      if (offset % 2 === 0) {
        // Day 1 fever-free
        temperatureLogs = [
          makeTempLog(dayMinus2, 38.2),
          makeTempLog(dayMinus1, 37.7),
          makeTempLog(simDate, todayNormalTemp),
        ];
        doctorVisits = [
          makeDoctorVisit(dayMinus1, 'Mild fever; monitoring closely.'),
          makeDoctorVisit(simDate, 'Afebrile today (Day 1). Continue isolation monitoring.'),
        ];
      } else {
        // Day 2 fever-free
        temperatureLogs = [
          makeTempLog(dayMinus2, 37.9),
          makeTempLog(dayMinus1, roundTemp(36.6 + (offset % 5) * 0.1)),
          makeTempLog(simDate, todayNormalTemp),
        ];
        doctorVisits = [
          makeDoctorVisit(dayMinus1, 'Afebrile Day 1; good respiratory status.'),
          makeDoctorVisit(simDate, 'Afebrile Day 2; eligible tomorrow if vitals remain normal.'),
        ];
      }
    } else if (room <= 67) {
      // Group 4 (5 patients, Rooms 63-67):
      // Recorded 3rd consecutive fever-free day (2026-12-07, 2026-12-08, 2026-12-09 all < 37.5°C).
      // Flagged eligibleForDischarge = true, awaiting Doctor discharge approval.
      const offset = room - 63; // 0..4
      admittedDate = dayMinus4;
      temperatureLogs = [
        makeTempLog(dayMinus4, 38.4),
        makeTempLog(dayMinus2, roundTemp(36.7 + (offset % 4) * 0.1)),
        makeTempLog(dayMinus1, roundTemp(36.6 + (offset % 4) * 0.1)),
        makeTempLog(simDate, roundTemp(36.5 + (offset % 5) * 0.1)),
      ];
      doctorVisits = [
        makeDoctorVisit(dayMinus2, 'Fever resolved; Day 1 afebrile.'),
        makeDoctorVisit(dayMinus1, 'Day 2 afebrile; preparing for discharge review tomorrow.'),
      ];
    } else {
      // Group 5 (3 patients, Rooms 68-70):
      // Already marked dischargeApprovedByDoctor = true, waiting in Admin discharge queue.
      const offset = room - 68; // 0..2
      admittedDate = dayMinus4;
      temperatureLogs = [
        makeTempLog(dayMinus4, 38.6),
        makeTempLog(dayMinus2, roundTemp(36.6 + offset * 0.1)),
        makeTempLog(dayMinus1, roundTemp(36.5 + offset * 0.1)),
        makeTempLog(simDate, roundTemp(36.4 + offset * 0.1)),
      ];
      doctorVisits = [
        makeDoctorVisit(dayMinus1, 'Day 2 afebrile; clinically clear.'),
        makeDoctorVisit(
          simDate,
          'Completed 3 consecutive afebrile days. Cleared and approved for discharge.'
        ),
      ];
      dischargeApprovedByDoctor = true;
      dischargeApprovedDate = simDate;
    }

    const basePatient: Patient = {
      id,
      name,
      age,
      roomNumber: room,
      status: 'active',
      admittedDate,
      temperatureLogs,
      doctorVisits,
      consecutiveFeverFreeDays: 0,
      eligibleForDischarge: false,
      dischargeApprovedByDoctor,
      dischargeApprovedDate,
    };

    patients.push(evaluatePatientCureStatus(basePatient, simDate));
  }

  return {
    currentSimDate: simDate,
    patients,
    dischargedCount: 17,
    deceasedCount: 3,
  };
}

// ---------------------------------------------------------------------------
// Storage Validation Helper
// ---------------------------------------------------------------------------

function isValidFacilityState(value: unknown): value is FacilityState {
  if (!value || typeof value !== 'object') return false;
  const candidate = value as Record<string, unknown>;
  return (
    typeof candidate.currentSimDate === 'string' &&
    /^\d{4}-\d{2}-\d{2}$/.test(candidate.currentSimDate) &&
    Array.isArray(candidate.patients) &&
    typeof candidate.dischargedCount === 'number' &&
    typeof candidate.deceasedCount === 'number'
  );
}

// ---------------------------------------------------------------------------
// External Store backed by localStorage (SSR/Hydration safe)
// ---------------------------------------------------------------------------

const SERVER_SEED_STATE: FacilityState = createSeedFacilityState();
let clientSnapshot: FacilityState | null = null;
const storeListeners = new Set<() => void>();

function notifyStoreListeners() {
  storeListeners.forEach((listener) => listener());
}

function getServerSnapshot(): FacilityState {
  return SERVER_SEED_STATE;
}

function getClientSnapshot(): FacilityState {
  if (clientSnapshot !== null) {
    return clientSnapshot;
  }

  try {
    const raw = window.localStorage.getItem(FACILITY_STORAGE_KEY);
    if (raw) {
      const parsed: unknown = JSON.parse(raw);
      if (isValidFacilityState(parsed)) {
        clientSnapshot = parsed;
        return clientSnapshot;
      }
    }
    const seed = createSeedFacilityState();
    window.localStorage.setItem(FACILITY_STORAGE_KEY, JSON.stringify(seed));
    clientSnapshot = seed;
    return clientSnapshot;
  } catch {
    clientSnapshot = createSeedFacilityState();
    return clientSnapshot;
  }
}

function subscribeFacilityStore(listener: () => void): () => void {
  storeListeners.add(listener);

  const handleStorage = (event: StorageEvent) => {
    if (event.key !== FACILITY_STORAGE_KEY) return;
    if (event.newValue) {
      try {
        const parsed: unknown = JSON.parse(event.newValue);
        if (isValidFacilityState(parsed)) {
          clientSnapshot = parsed;
          notifyStoreListeners();
        }
      } catch {
        // Ignore malformed external updates
      }
    }
  };

  window.addEventListener('storage', handleStorage);
  return () => {
    storeListeners.delete(listener);
    window.removeEventListener('storage', handleStorage);
  };
}

function setFacilityStoreState(
  updater: FacilityState | ((prev: FacilityState) => FacilityState)
) {
  const prev = getClientSnapshot();
  const next = typeof updater === 'function' ? updater(prev) : updater;
  clientSnapshot = next;
  try {
    window.localStorage.setItem(FACILITY_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore quota / private browsing storage errors
  }
  notifyStoreListeners();
}

const emptySubscribe = () => () => {};

// ---------------------------------------------------------------------------
// React Context & Provider
// ---------------------------------------------------------------------------

const FacilityContext = createContext<FacilityContextValue | null>(null);

export function FacilityProvider({ children }: { children: React.ReactNode }) {
  const state = useSyncExternalStore(
    subscribeFacilityStore,
    getClientSnapshot,
    getServerSnapshot
  );
  const isHydrated = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );

  const activePatients = useMemo(
    () => state.patients.filter((p) => p.status === 'active'),
    [state.patients]
  );

  const availableRooms = useMemo(() => {
    const occupied = new Set(activePatients.map((p) => p.roomNumber));
    const open: number[] = [];
    for (let room = 1; room <= TOTAL_BEDS; room++) {
      if (!occupied.has(room)) {
        open.push(room);
      }
    }
    return open;
  }, [activePatients]);

  const metrics = useMemo<FacilityMetrics>(() => {
    const occupiedBeds = activePatients.length;
    const availableBeds = TOTAL_BEDS - occupiedBeds;
    const occupancyRate = (occupiedBeds / TOTAL_BEDS) * 100;

    const totalOutcomes = state.dischargedCount + state.deceasedCount;
    const mortalityRate =
      totalOutcomes > 0 ? (state.deceasedCount / totalOutcomes) * 100 : 0;
    const successRate =
      totalOutcomes > 0 ? (state.dischargedCount / totalOutcomes) * 100 : 100;
    const isMortalityAlert = mortalityRate > MORTALITY_ALERT_THRESHOLD_PCT;

    let pendingTempLogsToday = 0;
    let pendingDoctorVisitsToday = 0;
    let feverPatientsToday = 0;
    let eligibleForDischargeCount = 0;
    let pendingAdminDischargeCount = 0;

    for (const patient of activePatients) {
      const todayLog = patient.temperatureLogs.find(
        (l) => l.date === state.currentSimDate
      );
      const todayVisit = patient.doctorVisits.find(
        (v) => v.date === state.currentSimDate
      );

      if (!todayLog) {
        pendingTempLogsToday += 1;
      } else if (todayLog.isFever) {
        feverPatientsToday += 1;
      }

      if (!todayVisit) {
        pendingDoctorVisitsToday += 1;
      }

      if (patient.eligibleForDischarge && !patient.dischargeApprovedByDoctor) {
        eligibleForDischargeCount += 1;
      }

      if (patient.dischargeApprovedByDoctor) {
        pendingAdminDischargeCount += 1;
      }
    }

    return {
      totalBeds: TOTAL_BEDS,
      occupiedBeds,
      availableBeds,
      occupancyRate,
      dischargedCount: state.dischargedCount,
      deceasedCount: state.deceasedCount,
      totalOutcomes,
      mortalityRate,
      successRate,
      isMortalityAlert,
      pendingTempLogsToday,
      pendingDoctorVisitsToday,
      feverPatientsToday,
      eligibleForDischargeCount,
      pendingAdminDischargeCount,
    };
  }, [activePatients, state.currentSimDate, state.deceasedCount, state.dischargedCount]);

  // -------------------------------------------------------------------------
  // Context Actions
  // -------------------------------------------------------------------------

  const logTemperature = useCallback(
    (
      patientId: string,
      tempCelsius: number,
      allowOverwrite = false
    ): ActionResult => {
      if (Number.isNaN(tempCelsius) || tempCelsius < 30 || tempCelsius > 45) {
        return {
          ok: false,
          error: 'Temperature must be a valid reading between 30.0°C and 45.0°C.',
        };
      }

      const target = state.patients.find((p) => p.id === patientId);
      if (!target || target.status !== 'active') {
        return { ok: false, error: 'Active patient not found.' };
      }

      const existingIdx = target.temperatureLogs.findIndex(
        (l) => l.date === state.currentSimDate
      );
      if (existingIdx !== -1 && !allowOverwrite) {
        return {
          ok: false,
          error: `Temperature already logged for ${state.currentSimDate}. Enable overwrite to update.`,
        };
      }

      const rounded = roundTemp(tempCelsius);
      const newEntry: TemperatureLog = {
        date: state.currentSimDate,
        tempCelsius: rounded,
        isFever: isFeverTemperature(rounded),
        recordedBy: 'nurse',
        recordedAt: new Date().toISOString(),
      };

      setFacilityStoreState((prev) => ({
        ...prev,
        patients: prev.patients.map((p) => {
          if (p.id !== patientId) return p;
          const filtered = p.temperatureLogs.filter(
            (l) => l.date !== prev.currentSimDate
          );
          const updatedLogs = [...filtered, newEntry].sort((a, b) =>
            a.date.localeCompare(b.date)
          );
          return evaluatePatientCureStatus(
            { ...p, temperatureLogs: updatedLogs },
            prev.currentSimDate
          );
        }),
      }));

      return { ok: true };
    },
    [state.currentSimDate, state.patients]
  );

  const completeDoctorVisit = useCallback(
    (
      patientId: string,
      notes = '',
      emergencyTempOverride?: number
    ): ActionResult => {
      const target = state.patients.find((p) => p.id === patientId);
      if (!target || target.status !== 'active') {
        return { ok: false, error: 'Active patient not found.' };
      }

      const hasTodayTemp = target.temperatureLogs.some(
        (l) => l.date === state.currentSimDate
      );

      if (emergencyTempOverride !== undefined) {
        if (
          Number.isNaN(emergencyTempOverride) ||
          emergencyTempOverride < 30 ||
          emergencyTempOverride > 45
        ) {
          return {
            ok: false,
            error:
              'Emergency temperature override must be between 30.0°C and 45.0°C.',
          };
        }
      } else if (!hasTodayTemp) {
        return {
          ok: false,
          error:
            "Today's nurse temperature log is missing. Log temperature first or provide an emergency temperature override.",
        };
      }

      const nowIso = new Date().toISOString();

      setFacilityStoreState((prev) => ({
        ...prev,
        patients: prev.patients.map((p) => {
          if (p.id !== patientId) return p;

          let nextLogs = p.temperatureLogs;
          if (emergencyTempOverride !== undefined) {
            const rounded = roundTemp(emergencyTempOverride);
            const overrideEntry: TemperatureLog = {
              date: prev.currentSimDate,
              tempCelsius: rounded,
              isFever: isFeverTemperature(rounded),
              recordedBy: 'doctor_emergency_override',
              recordedAt: nowIso,
            };
            nextLogs = [
              ...p.temperatureLogs.filter((l) => l.date !== prev.currentSimDate),
              overrideEntry,
            ].sort((a, b) => a.date.localeCompare(b.date));
          }

          const visitEntry: DoctorVisit = {
            date: prev.currentSimDate,
            notes: notes.trim(),
            usedEmergencyTempOverride: emergencyTempOverride !== undefined,
            completedAt: nowIso,
          };

          const nextVisits = [
            ...p.doctorVisits.filter((v) => v.date !== prev.currentSimDate),
            visitEntry,
          ].sort((a, b) => a.date.localeCompare(b.date));

          return evaluatePatientCureStatus(
            {
              ...p,
              temperatureLogs: nextLogs,
              doctorVisits: nextVisits,
            },
            prev.currentSimDate
          );
        }),
      }));

      return { ok: true };
    },
    [state.currentSimDate, state.patients]
  );

  const approveDischarge = useCallback(
    (patientId: string): ActionResult => {
      const target = state.patients.find((p) => p.id === patientId);
      if (!target || target.status !== 'active') {
        return { ok: false, error: 'Active patient not found.' };
      }

      if (!target.eligibleForDischarge) {
        return {
          ok: false,
          error:
            'Patient is not eligible for discharge (requires 3 consecutive fever-free days < 37.5°C).',
        };
      }

      if (target.dischargeApprovedByDoctor) {
        return {
          ok: false,
          error: 'Discharge has already been approved by a doctor.',
        };
      }

      const nowIso = new Date().toISOString();

      setFacilityStoreState((prev) => ({
        ...prev,
        patients: prev.patients.map((p) => {
          if (p.id !== patientId) return p;
          const hasTodayVisit = p.doctorVisits.some(
            (v) => v.date === prev.currentSimDate
          );
          const nextVisits = hasTodayVisit
            ? p.doctorVisits
            : [
                ...p.doctorVisits,
                {
                  date: prev.currentSimDate,
                  notes: 'Discharge approved after 3 consecutive afebrile days.',
                  usedEmergencyTempOverride: false,
                  completedAt: nowIso,
                },
              ].sort((a, b) => a.date.localeCompare(b.date));

          return {
            ...p,
            doctorVisits: nextVisits,
            dischargeApprovedByDoctor: true,
            dischargeApprovedDate: prev.currentSimDate,
          };
        }),
      }));

      return { ok: true };
    },
    [state.patients]
  );

  const finalizeAdminDischarge = useCallback(
    (patientId: string): ActionResult => {
      const target = state.patients.find((p) => p.id === patientId);
      if (!target || target.status !== 'active') {
        return { ok: false, error: 'Active patient not found.' };
      }

      if (!target.dischargeApprovedByDoctor) {
        return {
          ok: false,
          error: 'Patient must be approved for discharge by a doctor first.',
        };
      }

      setFacilityStoreState((prev) => ({
        ...prev,
        dischargedCount: prev.dischargedCount + 1,
        patients: prev.patients.map((p) =>
          p.id === patientId
            ? {
                ...p,
                status: 'discharged',
                outcomeDate: prev.currentSimDate,
              }
            : p
        ),
      }));

      return { ok: true };
    },
    [state.patients]
  );

  const markDeceased = useCallback(
    (patientId: string): ActionResult => {
      const target = state.patients.find((p) => p.id === patientId);
      if (!target || target.status !== 'active') {
        return { ok: false, error: 'Active patient not found.' };
      }

      setFacilityStoreState((prev) => ({
        ...prev,
        deceasedCount: prev.deceasedCount + 1,
        patients: prev.patients.map((p) =>
          p.id === patientId
            ? {
                ...p,
                status: 'deceased',
                outcomeDate: prev.currentSimDate,
                eligibleForDischarge: false,
                dischargeApprovedByDoctor: false,
                dischargeApprovedDate: undefined,
              }
            : p
        ),
      }));

      return { ok: true };
    },
    [state.patients]
  );

  const admitPatient = useCallback(
    (name: string, age: number, assignedRoom?: number): ActionResult<Patient> => {
      const trimmedName = name.trim();
      if (!trimmedName) {
        return { ok: false, error: 'Patient name is required.' };
      }
      if (!Number.isFinite(age) || age < 0 || age > 130) {
        return { ok: false, error: 'Please enter a valid patient age.' };
      }

      if (availableRooms.length === 0) {
        return {
          ok: false,
          error: `Facility is at full capacity (${TOTAL_BEDS}/${TOTAL_BEDS} beds occupied).`,
        };
      }

      let roomNumber: number;
      if (assignedRoom !== undefined) {
        if (
          !Number.isInteger(assignedRoom) ||
          assignedRoom < 1 ||
          assignedRoom > TOTAL_BEDS
        ) {
          return {
            ok: false,
            error: `Room number must be between 1 and ${TOTAL_BEDS}.`,
          };
        }
        if (!availableRooms.includes(assignedRoom)) {
          return {
            ok: false,
            error: `Room ${assignedRoom} is currently occupied.`,
          };
        }
        roomNumber = assignedRoom;
      } else {
        roomNumber = availableRooms[0];
      }

      const nextSequence = state.patients.length + 1;
      const newPatient: Patient = {
        id: `PAT-${String(nextSequence).padStart(3, '0')}`,
        name: trimmedName,
        age: Math.round(age),
        roomNumber,
        status: 'active',
        admittedDate: state.currentSimDate,
        temperatureLogs: [],
        doctorVisits: [],
        consecutiveFeverFreeDays: 0,
        eligibleForDischarge: false,
        dischargeApprovedByDoctor: false,
      };

      setFacilityStoreState((prev) => ({
        ...prev,
        patients: [...prev.patients, newPatient],
      }));

      return { ok: true, data: newPatient };
    },
    [availableRooms, state.currentSimDate, state.patients.length]
  );

  const advanceSimulationDay = useCallback(() => {
    setFacilityStoreState((prev) => {
      const nextDate = addDays(prev.currentSimDate, 1);
      return {
        ...prev,
        currentSimDate: nextDate,
        patients: prev.patients.map((p) =>
          evaluatePatientCureStatus(p, nextDate)
        ),
      };
    });
  }, []);

  const resetDemoData = useCallback(() => {
    const seed = createSeedFacilityState();
    setFacilityStoreState(seed);
    try {
      window.localStorage.setItem(FACILITY_STORAGE_KEY, JSON.stringify(seed));
    } catch {
      // Ignore storage errors
    }
  }, []);

  const value = useMemo<FacilityContextValue>(
    () => ({
      currentSimDate: state.currentSimDate,
      patients: state.patients,
      activePatients,
      dischargedCount: state.dischargedCount,
      deceasedCount: state.deceasedCount,
      availableRooms,
      metrics,
      isHydrated,
      logTemperature,
      completeDoctorVisit,
      approveDischarge,
      finalizeAdminDischarge,
      markDeceased,
      admitPatient,
      advanceSimulationDay,
      resetDemoData,
    }),
    [
      state.currentSimDate,
      state.patients,
      activePatients,
      state.dischargedCount,
      state.deceasedCount,
      availableRooms,
      metrics,
      isHydrated,
      logTemperature,
      completeDoctorVisit,
      approveDischarge,
      finalizeAdminDischarge,
      markDeceased,
      admitPatient,
      advanceSimulationDay,
      resetDemoData,
    ]
  );

  return (
    <FacilityContext.Provider value={value}>
      {children}
    </FacilityContext.Provider>
  );
}

export function useFacility(): FacilityContextValue {
  const ctx = useContext(FacilityContext);
  if (!ctx) {
    throw new Error('useFacility must be used within a FacilityProvider.');
  }
  return ctx;
}
