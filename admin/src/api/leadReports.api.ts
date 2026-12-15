import { downloadFile } from './download'
import { clean, deleteData, getData, sendData } from './http'
import type { LeadSource, LeadStage } from './leads.api'

/**
 * Qabul hisoboti (L5): /lead-reports/*, /admission-targets, /lead-source-costs. Javob shakllari
 * backend `modules/leads/leads.reports.*.ts` dan olingan. Foizlar 0..100 (bir kasr), bo'luvchi 0 bo'lsa null.
 * Summalar butun so'm.
 */
export interface ReportParams {
  from?: string
  to?: string
  academicYearId?: string
  ownerId?: string
  source?: LeadSource
}

export interface FunnelStageRow {
  stage: Exclude<LeadStage, 'lost'>
  reached: number
  fromPrevPercent: number | null
  ofTotalPercent: number | null
}
export interface ReportFunnel {
  total: number
  won: number
  lost: number
  open: number
  conversionPercent: number | null
  stages: FunnelStageRow[]
}
export interface LostReasonRow {
  reason: string | null
  count: number
  sharePercent: number | null
}
export interface SourceReportRow {
  source: string
  leads: number
  won: number
  conversionPercent: number | null
  avgAdmissionDays: number | null
  cost: number | null
  costPerLead: number | null
  costPerStudent: number | null
}
export interface StaffReportRow {
  ownerId: string | null
  fullName: string | null
  assigned: number
  avgFirstContactHours: number | null
  overdueTasks: number
  won: number
  conversionPercent: number | null
}
export interface PlanSeats {
  classes: number
  capacity: number
  students: number
  free: number
  unlimited: boolean
}
export interface PlanRow {
  grade: number
  target: number
  admitted: number
  contract: number
  open: number
  waitlist: number
  fulfilmentPercent: number | null
  seats: PlanSeats | null
}
export interface PlanTotal {
  target: number
  admitted: number
  contract: number
  open: number
  waitlist: number
  fulfilmentPercent: number | null
}
export interface ReportPlan {
  academicYear: { id: string; name: string } | null
  rows: PlanRow[]
  total: PlanTotal
}
export interface DemandRow {
  grade: number | null
  direction: string | null
  count: number
}
export interface LeadReport {
  period: { from: string; to: string }
  filters: { academicYearId: string | null; ownerId: string | null; source: string | null }
  funnel: ReportFunnel
  lostReasons: LostReasonRow[]
  sources: {
    rows: SourceReportRow[]
    total: Omit<SourceReportRow, 'source'>
  }
  staff: StaffReportRow[]
  plan: ReportPlan
  demand: DemandRow[]
}

export interface LeadKpi {
  days: number
  leads: number
  won: number
  conversionPercent: number | null
  avgFirstContactHours: number | null
  contactedCount: number
}

export interface NetworkSchoolRow {
  schoolId: string
  name: string
  leadsEnabled: boolean
  academicYear: string | null
  leads: number | null
  won: number | null
  conversionPercent: number | null
  targetTotal: number | null
  admittedTotal: number | null
  fulfilmentPercent: number | null
  cost: number | null
  costPerStudent: number | null
}
export interface LeadNetworkReport {
  period: { from: string; to: string }
  schools: NetworkSchoolRow[]
  total: Omit<NetworkSchoolRow, 'schoolId' | 'name' | 'leadsEnabled' | 'academicYear'>
}

export interface AdmissionTargets {
  academicYear: { id: string; name: string } | null
  items: { grade: number; targetCount: number }[]
}
export interface SourceCost {
  id: string
  source: LeadSource
  /** YYYY-MM */
  period: string
  amount: number
  note: string
}
export interface SourceCostPayload {
  source: LeadSource
  period: string
  amount: number
  note: string
}

export const leadReportsApi = {
  summary: (params: ReportParams = {}) => getData<LeadReport>('/lead-reports/summary', params),
  kpi: () => getData<LeadKpi>('/lead-reports/kpi'),
  network: (params: { from?: string; to?: string } = {}) =>
    getData<LeadNetworkReport>('/lead-reports/network', params),
  /** Excel (blob): faylni brauzerga saqlaydi, nomini qaytaradi */
  exportXlsx: (params: ReportParams = {}) =>
    downloadFile('/lead-reports/export.xlsx', {
      params: clean(params),
      fallbackName: 'qabul-hisoboti.xlsx',
    }),

  targets: (academicYearId?: string) =>
    getData<AdmissionTargets>('/admission-targets', { academicYearId }),
  saveTargets: (payload: {
    academicYearId: string
    items: { grade: number; targetCount: number }[]
  }) => sendData<AdmissionTargets>('put', '/admission-targets', payload),

  costs: (params: { from?: string; to?: string } = {}) =>
    getData<SourceCost[]>('/lead-source-costs', params),
  saveCost: (payload: SourceCostPayload) =>
    sendData<SourceCost>('put', '/lead-source-costs', payload),
  removeCost: (id: string) => deleteData<{ deleted: boolean }>(`/lead-source-costs/${id}`),
}
