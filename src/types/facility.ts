export const TOTAL_BEDS = 74;
export const FEVER_THRESHOLD_C = 37.5;
export const CURE_CONSECUTIVE_DAYS = 3;
export const MORTALITY_ALERT_THRESHOLD_PCT = 15.0;
export const INITIAL_SIM_DATE = '2026-12-09';
export const FACILITY_STORAGE_KEY = 'factwise_quarantine_v1';

export type PatientStatus = 'active' | 'discharged' | 'deceased';

export type TempLogSource = 'nurse' | 'doctor_emergency_override';

export interface TemperatureLog {
  /** Simulated calendar date in YYYY-MM-DD format */
  date: string;
  /** Recorded body temperature in Celsius */
  tempCelsius: number;
  /** True when tempCelsius >= 37.5 */
  isFever: boolean;
  /** Who logged the reading */
  recordedBy: TempLogSource;
  /** ISO timestamp when logged */
  recordedAt: string;
}

export interface DoctorVisit {
  /** Simulated calendar date in YYYY-MM-DD format */
  date: string;
  /** Optional clinical notes from the visiting doctor */
  notes: string;
  /** Whether the doctor used an emergency temperature override during this visit */
  usedEmergencyTempOverride: boolean;
  /** ISO timestamp when completed */
  completedAt: string;
}

export interface Patient {
  id: string;
  name: string;
  age: number;
  /** Assigned room 1..74 while active, or last occupied room once discharged/deceased */
  roomNumber: number;
  status: PatientStatus;
  /** Simulated admission date in YYYY-MM-DD format */
  admittedDate: string;
  /** Simulated outcome date (discharged or deceased) in YYYY-MM-DD format */
  outcomeDate?: string;
  /** Chronological temperature logs (at most one per simulated calendar date) */
  temperatureLogs: TemperatureLog[];
  /** Chronological doctor visit logs (at most one per simulated calendar date) */
  doctorVisits: DoctorVisit[];
  /** Consecutive simulated calendar days with recorded temperature < 37.5°C */
  consecutiveFeverFreeDays: number;
  /** Automatically true ONLY when consecutiveFeverFreeDays >= 3 */
  eligibleForDischarge: boolean;
  /** Set to true by a Doctor once eligibleForDischarge is true */
  dischargeApprovedByDoctor: boolean;
  /** Simulated date when Doctor approved discharge */
  dischargeApprovedDate?: string;
}

export interface FacilityState {
  currentSimDate: string;
  patients: Patient[];
  dischargedCount: number;
  deceasedCount: number;
}

export interface FacilityMetrics {
  totalBeds: number;
  occupiedBeds: number;
  availableBeds: number;
  occupancyRate: number;
  dischargedCount: number;
  deceasedCount: number;
  totalOutcomes: number;
  mortalityRate: number;
  successRate: number;
  isMortalityAlert: boolean;
  pendingTempLogsToday: number;
  pendingDoctorVisitsToday: number;
  feverPatientsToday: number;
  eligibleForDischargeCount: number;
  pendingAdminDischargeCount: number;
}

export interface ActionResult<T = void> {
  ok: boolean;
  error?: string;
  data?: T;
}

export interface FacilityContextValue {
  currentSimDate: string;
  patients: Patient[];
  activePatients: Patient[];
  dischargedCount: number;
  deceasedCount: number;
  availableRooms: number[];
  metrics: FacilityMetrics;
  isHydrated: boolean;
  logTemperature: (
    patientId: string,
    tempCelsius: number,
    allowOverwrite?: boolean
  ) => ActionResult;
  completeDoctorVisit: (
    patientId: string,
    notes?: string,
    emergencyTempOverride?: number
  ) => ActionResult;
  approveDischarge: (patientId: string) => ActionResult;
  finalizeAdminDischarge: (patientId: string) => ActionResult;
  markDeceased: (patientId: string) => ActionResult;
  admitPatient: (
    name: string,
    age: number,
    assignedRoom?: number
  ) => ActionResult<Patient>;
  advanceSimulationDay: () => void;
  resetDemoData: () => void;
}
