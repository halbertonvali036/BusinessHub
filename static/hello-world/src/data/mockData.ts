import type {
  Activity,
  BudgetRequest,
  Campaign,
  Candidate,
  Customer,
  Deal,
  Department,
  Employee,
  JobVacancy,
  Lead,
  LeaveRequest,
  Notification,
  Project,
  Settings,
  Task,
  TaskStatus,
  Transaction,
  VacancyStatus,
  Workflow,
  WorkspaceState,
} from '../types';
import { isoOffsetDays, isoOffsetHours } from '../utils/cn';

/**
 * Centralised fictional demo dataset — Inception Technologies.
 *
 * IMPORTANT: every person, company, amount and record below is fictional
 * demonstration data created for BusinessHub. Names are used only as sample
 * business records; they are never linked to Atlassian accounts, roles or
 * directory users. Emails use the reserved `.example` domain and phone numbers
 * use the reserved North American 555-01xx range, so no message can reach a
 * real person.
 *
 * The dataset is deliberately connected. A campaign, its Finance budget
 * request, its cross-department workflow, its Operations project and its tasks
 * all describe the same piece of work, and every reference points at a record
 * in this file. Dates are generated relative to "now" so the workspace always
 * shows a realistic mix of completed, active, pending, rejected, blocked and
 * at-risk work.
 *
 * The seed is only written to Forge SQL after an administrator explicitly
 * chooses it. `MERGE_DEMO` can add missing records to a populated development
 * workspace, but it never overwrites or deletes a user-owned record.
 */

const EMP = {
  // People & Culture (HR)
  aysel: 'EMP-001',
  elif: 'EMP-002',
  olivia: 'EMP-003',
  emma: 'EMP-004',
  noah: 'EMP-005',
  sophia: 'EMP-006',
  lucas: 'EMP-007',
  // Marketing
  nihad: 'EMP-008',
  ece: 'EMP-009',
  daniel: 'EMP-010',
  isabella: 'EMP-011',
  liam: 'EMP-012',
  amelia: 'EMP-013',
  ethan: 'EMP-014',
  // Sales & CRM
  tural: 'EMP-015',
  burak: 'EMP-016',
  james: 'EMP-017',
  charlotte: 'EMP-018',
  oliver: 'EMP-019',
  mia: 'EMP-020',
  alexander: 'EMP-021',
  // Finance
  murad: 'EMP-022',
  mert: 'EMP-023',
  william: 'EMP-024',
  ava: 'EMP-025',
  benjamin: 'EMP-026',
  grace: 'EMP-027',
  henry: 'EMP-028',
  // Operations
  leyla: 'EMP-029',
  deniz: 'EMP-030',
  michael: 'EMP-031',
  samuel: 'EMP-032',
  victoria: 'EMP-033',
  david: 'EMP-034',
  natalie: 'EMP-035',
} as const;

/** Annual department envelopes. Total = $500,000 (USD). */
export const departments: Department[] = [
  {
    id: 'hr',
    name: 'People & Culture',
    shortName: 'HR',
    headId: EMP.aysel,
    headcount: 7,
    budget: 80_000,
    spent: 55_200,
    color: '#0ea5e9',
    description: 'Hiring, onboarding, employee experience and workforce planning.',
  },
  {
    id: 'marketing',
    name: 'Marketing',
    shortName: 'MKT',
    headId: EMP.nihad,
    headcount: 7,
    budget: 120_000,
    spent: 40_300,
    color: '#6366f1',
    description: 'Demand generation, brand, content and campaign execution.',
  },
  {
    id: 'sales',
    name: 'Sales & CRM',
    shortName: 'SLS',
    headId: EMP.tural,
    headcount: 7,
    budget: 100_000,
    spent: 30_000,
    color: '#2563eb',
    description: 'New business, account management and revenue operations.',
  },
  {
    id: 'finance',
    name: 'Finance',
    shortName: 'FIN',
    headId: EMP.murad,
    headcount: 7,
    budget: 50_000,
    spent: 31_200,
    color: '#0d9488',
    description: 'Planning, approvals, reporting and financial controls.',
  },
  {
    id: 'operations',
    name: 'Operations',
    shortName: 'OPS',
    headId: EMP.leyla,
    headcount: 7,
    budget: 150_000,
    spent: 85_000,
    color: '#d97706',
    description: 'Programme delivery, cross-department workflows and tooling.',
  },
];

/**
 * 35 fictional people, exactly seven per department. The director of each
 * department is also the department head and the reporting manager for the six
 * specialists, which keeps the org chart deterministic and easy to audit.
 */
export const employees: Employee[] = [
  {
    id: EMP.aysel, name: 'Aysel Məmmədova', role: 'Director', departmentId: 'hr',
    email: 'aysel.mammadova1@inception.example', location: 'Baku, AZ', status: 'active',
    startDate: isoOffsetDays(-1460), skills: ['People strategy', 'Org design', 'Coaching'],
    utilization: 78, phone: '+1 202-555-0101',
  },
  {
    id: EMP.elif, name: 'Elif Yılmaz', role: 'Manager', departmentId: 'hr',
    email: 'elif.yilmaz2@inception.example', location: 'Istanbul, TR', status: 'active',
    startDate: isoOffsetDays(-1120), skills: ['HR operations', 'Employee relations'],
    utilization: 84, managerId: EMP.aysel, phone: '+1 202-555-0102',
  },
  {
    id: EMP.olivia, name: 'Olivia Bennett', role: 'Recruitment Specialist', departmentId: 'hr',
    email: 'olivia.bennett3@inception.example', location: 'London, UK', status: 'active',
    startDate: isoOffsetDays(-820), skills: ['Technical recruiting', 'Employer brand'],
    utilization: 81, managerId: EMP.aysel, phone: '+1 202-555-0103',
  },
  {
    id: EMP.emma, name: 'Emma Wilson', role: 'HR Specialist', departmentId: 'hr',
    email: 'emma.wilson4@inception.example', location: 'Toronto, CA', status: 'active',
    startDate: isoOffsetDays(-690), skills: ['Onboarding', 'HRIS', 'Policy'],
    utilization: 76, managerId: EMP.aysel, phone: '+1 202-555-0104',
  },
  {
    id: EMP.noah, name: 'Noah Anderson', role: 'Talent Acquisition Specialist', departmentId: 'hr',
    email: 'noah.anderson5@inception.example', location: 'Austin, US', status: 'active',
    startDate: isoOffsetDays(-540), skills: ['Sourcing', 'Interview design'],
    utilization: 88, managerId: EMP.aysel, phone: '+1 202-555-0105',
  },
  {
    id: EMP.sophia, name: 'Sophia Miller', role: 'Employee Relations Specialist', departmentId: 'hr',
    email: 'sophia.miller6@inception.example', location: 'Berlin, DE', status: 'on-leave',
    startDate: isoOffsetDays(-410), skills: ['Case management', 'Mediation'],
    utilization: 45, managerId: EMP.aysel, phone: '+1 202-555-0106',
  },
  {
    id: EMP.lucas, name: 'Lucas Martin', role: 'HR Coordinator', departmentId: 'hr',
    email: 'lucas.martin7@inception.example', location: 'Lisbon, PT', status: 'onboarding',
    startDate: isoOffsetDays(-12), skills: ['Coordination', 'Documentation'],
    utilization: 40, managerId: EMP.aysel, phone: '+1 202-555-0107',
  },
  {
    id: EMP.nihad, name: 'Nihad Həsənov', role: 'Director', departmentId: 'marketing',
    email: 'nihad.hasanov8@inception.example', location: 'Baku, AZ', status: 'active',
    startDate: isoOffsetDays(-1380), skills: ['GTM strategy', 'ABM', 'Brand'],
    utilization: 86, phone: '+1 202-555-0108',
  },
  {
    id: EMP.ece, name: 'Ece Demir', role: 'Manager', departmentId: 'marketing',
    email: 'ece.demir9@inception.example', location: 'Istanbul, TR', status: 'active',
    startDate: isoOffsetDays(-980), skills: ['Campaign planning', 'Team leadership'],
    utilization: 89, managerId: EMP.nihad, phone: '+1 202-555-0109',
  },
  {
    id: EMP.daniel, name: 'Daniel Morgan', role: 'Digital Marketing Specialist', departmentId: 'marketing',
    email: 'daniel.morgan10@inception.example', location: 'London, UK', status: 'active',
    startDate: isoOffsetDays(-760), skills: ['Paid media', 'Attribution'],
    utilization: 91, managerId: EMP.nihad, phone: '+1 202-555-0110',
  },
  {
    id: EMP.isabella, name: 'Isabella Brown', role: 'Content Strategist', departmentId: 'marketing',
    email: 'isabella.brown11@inception.example', location: 'Toronto, CA', status: 'active',
    startDate: isoOffsetDays(-640), skills: ['Editorial', 'Customer stories'],
    utilization: 74, managerId: EMP.nihad, phone: '+1 202-555-0111',
  },
  {
    id: EMP.liam, name: 'Liam Taylor', role: 'SEO Specialist', departmentId: 'marketing',
    email: 'liam.taylor12@inception.example', location: 'Austin, US', status: 'active',
    startDate: isoOffsetDays(-430), skills: ['Technical SEO', 'Content ops'],
    utilization: 82, managerId: EMP.nihad, phone: '+1 202-555-0112',
  },
  {
    id: EMP.amelia, name: 'Amelia Clark', role: 'Brand Designer', departmentId: 'marketing',
    email: 'amelia.clark13@inception.example', location: 'Berlin, DE', status: 'active',
    startDate: isoOffsetDays(-360), skills: ['Brand systems', 'Design ops'],
    utilization: 77, managerId: EMP.nihad, phone: '+1 202-555-0113',
  },
  {
    id: EMP.ethan, name: 'Ethan Walker', role: 'Campaign Analyst', departmentId: 'marketing',
    email: 'ethan.walker14@inception.example', location: 'Lisbon, PT', status: 'active',
    startDate: isoOffsetDays(-260), skills: ['Analytics', 'Dashboards', 'SQL'],
    utilization: 80, managerId: EMP.nihad, phone: '+1 202-555-0114',
  },
  {
    id: EMP.tural, name: 'Tural Quliyev', role: 'Director', departmentId: 'sales',
    email: 'tural.quliyev15@inception.example', location: 'Baku, AZ', status: 'active',
    startDate: isoOffsetDays(-1320), skills: ['Enterprise sales', 'Forecasting'],
    utilization: 85, phone: '+1 202-555-0115',
  },
  {
    id: EMP.burak, name: 'Burak Kaya', role: 'Manager', departmentId: 'sales',
    email: 'burak.kaya16@inception.example', location: 'Istanbul, TR', status: 'active',
    startDate: isoOffsetDays(-940), skills: ['Pipeline management', 'Coaching'],
    utilization: 87, managerId: EMP.tural, phone: '+1 202-555-0116',
  },
  {
    id: EMP.james, name: 'James Robinson', role: 'Account Executive', departmentId: 'sales',
    email: 'james.robinson17@inception.example', location: 'London, UK', status: 'active',
    startDate: isoOffsetDays(-700), skills: ['Negotiation', 'Strategic accounts'],
    utilization: 93, managerId: EMP.tural, phone: '+1 202-555-0117',
  },
  {
    id: EMP.charlotte, name: 'Charlotte Lewis', role: 'CRM Specialist', departmentId: 'sales',
    email: 'charlotte.lewis18@inception.example', location: 'Toronto, CA', status: 'active',
    startDate: isoOffsetDays(-560), skills: ['CRM hygiene', 'Reporting'],
    utilization: 72, managerId: EMP.tural, phone: '+1 202-555-0118',
  },
  {
    id: EMP.oliver, name: 'Oliver Hall', role: 'Business Development Specialist', departmentId: 'sales',
    email: 'oliver.hall19@inception.example', location: 'Austin, US', status: 'onboarding',
    startDate: isoOffsetDays(-18), skills: ['Outbound', 'Qualification'],
    utilization: 38, managerId: EMP.tural, phone: '+1 202-555-0119',
  },
  {
    id: EMP.mia, name: 'Mia Young', role: 'Customer Success Manager', departmentId: 'sales',
    email: 'mia.young20@inception.example', location: 'Berlin, DE', status: 'active',
    startDate: isoOffsetDays(-470), skills: ['Customer success', 'Renewals'],
    utilization: 83, managerId: EMP.tural, phone: '+1 202-555-0120',
  },
  {
    id: EMP.alexander, name: 'Alexander King', role: 'Sales Analyst', departmentId: 'sales',
    email: 'alexander.king21@inception.example', location: 'Lisbon, PT', status: 'active',
    startDate: isoOffsetDays(-300), skills: ['Forecasting', 'Data analysis'],
    utilization: 79, managerId: EMP.tural, phone: '+1 202-555-0121',
  },
  {
    id: EMP.murad, name: 'Murad Əliyev', role: 'Director', departmentId: 'finance',
    email: 'murad.aliyev26@inception.example', location: 'Baku, AZ', status: 'active',
    startDate: isoOffsetDays(-1500), skills: ['FP&A', 'Controls', 'Capital planning'],
    utilization: 82, phone: '+1 202-555-0126',
  },
  {
    id: EMP.mert, name: 'Mert Çelik', role: 'Manager', departmentId: 'finance',
    email: 'mert.celik27@inception.example', location: 'Istanbul, TR', status: 'active',
    startDate: isoOffsetDays(-900), skills: ['Budgeting', 'Modelling'],
    utilization: 84, managerId: EMP.murad, phone: '+1 202-555-0127',
  },
  {
    id: EMP.william, name: 'William Scott', role: 'Financial Analyst', departmentId: 'finance',
    email: 'william.scott28@inception.example', location: 'London, UK', status: 'active',
    startDate: isoOffsetDays(-720), skills: ['Forecasting', 'Variance analysis'],
    utilization: 78, managerId: EMP.murad, phone: '+1 202-555-0128',
  },
  {
    id: EMP.ava, name: 'Ava Green', role: 'Accountant', departmentId: 'finance',
    email: 'ava.green29@inception.example', location: 'Toronto, CA', status: 'on-leave',
    startDate: isoOffsetDays(-610), skills: ['Accounting', 'Reconciliation'],
    utilization: 42, managerId: EMP.murad, phone: '+1 202-555-0129',
  },
  {
    id: EMP.benjamin, name: 'Benjamin Adams', role: 'Budget Analyst', departmentId: 'finance',
    email: 'benjamin.adams30@inception.example', location: 'Austin, US', status: 'active',
    startDate: isoOffsetDays(-500), skills: ['Budget control', 'Scenario planning'],
    utilization: 81, managerId: EMP.murad, phone: '+1 202-555-0130',
  },
  {
    id: EMP.grace, name: 'Grace Baker', role: 'Financial Controller', departmentId: 'finance',
    email: 'grace.baker31@inception.example', location: 'Berlin, DE', status: 'active',
    startDate: isoOffsetDays(-880), skills: ['Compliance', 'Audit', 'Controls'],
    utilization: 75, managerId: EMP.murad, phone: '+1 202-555-0131',
  },
  {
    id: EMP.henry, name: 'Henry Nelson', role: 'Accounting Specialist', departmentId: 'finance',
    email: 'henry.nelson32@inception.example', location: 'Lisbon, PT', status: 'active',
    startDate: isoOffsetDays(-330), skills: ['Accounts payable', 'Reporting'],
    utilization: 73, managerId: EMP.murad, phone: '+1 202-555-0132',
  },
  {
    id: EMP.leyla, name: 'Leyla Rzayeva', role: 'Director', departmentId: 'operations',
    email: 'leyla.rzayeva33@inception.example', location: 'Baku, AZ', status: 'active',
    startDate: isoOffsetDays(-1420), skills: ['Programme delivery', 'Process design'],
    utilization: 86, phone: '+1 202-555-0133',
  },
  {
    id: EMP.deniz, name: 'Deniz Aydın', role: 'Manager', departmentId: 'operations',
    email: 'deniz.aydin34@inception.example', location: 'Istanbul, TR', status: 'active',
    startDate: isoOffsetDays(-860), skills: ['Delivery management', 'Stakeholders'],
    utilization: 88, managerId: EMP.leyla, phone: '+1 202-555-0134',
  },
  {
    id: EMP.michael, name: 'Michael Carter', role: 'Project Manager', departmentId: 'operations',
    email: 'michael.carter35@inception.example', location: 'London, UK', status: 'active',
    startDate: isoOffsetDays(-740), skills: ['Agile delivery', 'Planning'],
    utilization: 90, managerId: EMP.leyla, phone: '+1 202-555-0135',
  },
  {
    id: EMP.samuel, name: 'Samuel Mitchell', role: 'Software Engineer', departmentId: 'operations',
    email: 'samuel.mitchell36@inception.example', location: 'Toronto, CA', status: 'onboarding',
    startDate: isoOffsetDays(-15), skills: ['Automation', 'Integrations'],
    utilization: 35, managerId: EMP.leyla, phone: '+1 202-555-0136',
  },
  {
    id: EMP.victoria, name: 'Victoria Roberts', role: 'Business Analyst', departmentId: 'operations',
    email: 'victoria.roberts37@inception.example', location: 'Austin, US', status: 'active',
    startDate: isoOffsetDays(-620), skills: ['Process mapping', 'Data analysis'],
    utilization: 82, managerId: EMP.leyla, phone: '+1 202-555-0137',
  },
  {
    id: EMP.david, name: 'David Thompson', role: 'Operations Specialist', departmentId: 'operations',
    email: 'david.thompson38@inception.example', location: 'Berlin, DE', status: 'active',
    startDate: isoOffsetDays(-450), skills: ['Vendor operations', 'Quality'],
    utilization: 77, managerId: EMP.leyla, phone: '+1 202-555-0138',
  },
  {
    id: EMP.natalie, name: 'Natalie Evans', role: 'Quality Assurance Specialist', departmentId: 'operations',
    email: 'natalie.evans39@inception.example', location: 'Lisbon, PT', status: 'active',
    startDate: isoOffsetDays(-280), skills: ['QA', 'Release readiness'],
    utilization: 80, managerId: EMP.leyla, phone: '+1 202-555-0139',
  },
];

const nameOf = (id: string) => employees.find((employee) => employee.id === id)?.name ?? id;

/** Ten campaigns with valid active Marketing owners and mixed lifecycles. */
export const campaigns: Campaign[] = [
  {
    id: 'CMP-1041', code: 'ABM-Q4', name: 'Enterprise ABM — Q4', channel: 'ABM',
    status: 'active', budget: 18_000, spend: 6_000, startDate: isoOffsetDays(-40),
    endDate: isoOffsetDays(50), ownerId: EMP.nihad, teamIds: [EMP.ece, EMP.daniel, EMP.isabella],
    goal: 'Book 30 enterprise discovery meetings across 90 target accounts.',
    leads: 180, conversions: 22, revenue: 72_000, budgetRequestId: 'BR-301', workflowId: 'WF-501',
  },
  {
    id: 'CMP-1042', code: 'PTR-LAUNCH', name: 'Partner Ecosystem Launch', channel: 'Partner',
    status: 'pending-approval', budget: 12_000, spend: 0, startDate: isoOffsetDays(-10),
    endDate: isoOffsetDays(80), ownerId: EMP.ece, teamIds: [],
    goal: 'Launch the partner portal with 15 certified implementation partners.',
    leads: 0, conversions: 0, revenue: 0, budgetRequestId: 'BR-302', workflowId: 'WF-502',
  },
  {
    id: 'CMP-1043', code: 'PLG-NURTURE', name: 'Product-Led Growth Nurture', channel: 'Email',
    status: 'approved', budget: 10_000, spend: 0, startDate: isoOffsetDays(5),
    endDate: isoOffsetDays(65), ownerId: EMP.daniel, teamIds: [],
    goal: 'Increase trial-to-paid conversion by 15% with a six-touch nurture.',
    leads: 0, conversions: 0, revenue: 0, budgetRequestId: 'BR-303', workflowId: 'WF-504',
  },
  {
    id: 'CMP-1044', code: 'APAC-DG', name: 'APAC Demand Generation', channel: 'Paid Social',
    status: 'pending-approval', budget: 11_000, spend: 0, startDate: isoOffsetDays(21),
    endDate: isoOffsetDays(112), ownerId: EMP.nihad, teamIds: [],
    goal: 'Generate 220 qualified pipeline leads in Singapore and Japan.',
    leads: 0, conversions: 0, revenue: 0, budgetRequestId: 'BR-307', workflowId: 'WF-503',
  },
  {
    id: 'CMP-1045', code: 'CUST-STORIES', name: 'Customer Story Series', channel: 'Content',
    status: 'completed', budget: 6_000, spend: 5_800, startDate: isoOffsetDays(-120),
    endDate: isoOffsetDays(-12), ownerId: EMP.isabella, teamIds: [EMP.isabella, EMP.daniel],
    goal: 'Publish six customer stories with measurable pipeline influence.',
    leads: 96, conversions: 14, revenue: 28_000, budgetRequestId: 'BR-304', workflowId: 'WF-506',
  },
  {
    id: 'CMP-1046', code: 'FINTECH-PS', name: 'Fintech Vertical Push', channel: 'Paid Search',
    status: 'paused', budget: 8_000, spend: 3_200, startDate: isoOffsetDays(-60),
    endDate: isoOffsetDays(10), ownerId: EMP.liam, teamIds: [EMP.liam, EMP.ethan],
    goal: 'Test fintech intent keywords and validate cost per qualified lead.',
    leads: 74, conversions: 6, revenue: 19_000, budgetRequestId: 'BR-305',
  },
  {
    id: 'CMP-1047', code: 'HOLIDAY', name: 'Holiday Retention Play', channel: 'Email',
    status: 'draft', budget: 5_000, spend: 0, startDate: isoOffsetDays(7),
    endDate: isoOffsetDays(45), ownerId: EMP.amelia, teamIds: [],
    goal: 'Reduce Q4 churn risk for 120 mid-market accounts.',
    leads: 0, conversions: 0, revenue: 0,
  },
  {
    id: 'CMP-1048', code: 'ANALYST-Q4', name: 'Analyst Relations Q4', channel: 'PR',
    status: 'rejected', budget: 9_000, spend: 0, startDate: isoOffsetDays(-5),
    endDate: isoOffsetDays(60), ownerId: EMP.nihad, teamIds: [],
    goal: 'Secure two analyst placements in the enterprise planning wave.',
    leads: 0, conversions: 0, revenue: 0, budgetRequestId: 'BR-306', workflowId: 'WF-505',
  },
  {
    id: 'CMP-1049', code: 'WINBACK', name: 'Lifecycle Winback Program', channel: 'Email',
    status: 'active', budget: 7_000, spend: 2_400, startDate: isoOffsetDays(-25),
    endDate: isoOffsetDays(35), ownerId: EMP.ethan, teamIds: [EMP.ethan, EMP.liam],
    goal: 'Re-engage 1,800 dormant users with a three-stage winback journey.',
    leads: 140, conversions: 11, revenue: 31_000, budgetRequestId: 'BR-308', workflowId: 'WF-507',
  },
  {
    id: 'CMP-1050', code: 'DACH-EVENTS', name: 'Field Events — DACH', channel: 'Events',
    status: 'active', budget: 6_500, spend: 2_100, startDate: isoOffsetDays(-30),
    endDate: isoOffsetDays(20), ownerId: EMP.ece, teamIds: [EMP.ece, EMP.amelia, EMP.daniel],
    goal: 'Host three executive roundtables in Munich, Zurich and Vienna.',
    leads: 110, conversions: 9, revenue: 24_000, budgetRequestId: 'BR-309', workflowId: 'WF-508',
  },
];

const budgetRequest = (
  id: string,
  title: string,
  departmentId: BudgetRequest['departmentId'],
  amount: number,
  requestedById: string,
  status: BudgetRequest['status'],
  submittedDaysAgo: number,
  kind: BudgetRequest['kind'],
  extra: Partial<BudgetRequest> = {},
): BudgetRequest => ({
  id,
  title,
  departmentId,
  amount,
  requestedById,
  status,
  submittedAt: isoOffsetHours(-submittedDaysAgo * 24),
  kind,
  ...extra,
});

/**
 * Twelve Finance records: nine campaign requests and three operational expense
 * requests. Six approved campaign requests reserve Marketing budget; the two
 * pending requests are deliberately older than two days so the scheduled risk
 * monitor has a real approval backlog to detect.
 */
export const budgetRequests: BudgetRequest[] = [
  budgetRequest('BR-301', 'Enterprise ABM — Q4 budget', 'marketing', 18_000, EMP.nihad, 'approved', 66, 'campaign', {
    decidedAt: isoOffsetHours(-63 * 24), decidedById: EMP.mert,
    decisionNote: 'Approved within the Q4 demand generation envelope.', campaignId: 'CMP-1041',
  }),
  budgetRequest('BR-302', 'Partner Ecosystem Launch budget', 'marketing', 12_000, EMP.ece, 'pending', 4, 'campaign', {
    campaignId: 'CMP-1042',
  }),
  budgetRequest('BR-303', 'Product-Led Growth Nurture budget', 'marketing', 10_000, EMP.daniel, 'approved', 42, 'campaign', {
    decidedAt: isoOffsetHours(-40 * 24), decidedById: EMP.mert,
    decisionNote: 'Approved — aligns with the self-serve growth target.', campaignId: 'CMP-1043',
  }),
  budgetRequest('BR-304', 'Customer Story Series budget', 'marketing', 6_000, EMP.isabella, 'approved', 124, 'campaign', {
    decidedAt: isoOffsetHours(-122 * 24), decidedById: EMP.mert,
    decisionNote: 'Approved for the completed content programme.', campaignId: 'CMP-1045',
  }),
  budgetRequest('BR-305', 'Fintech Vertical Push budget', 'marketing', 8_000, EMP.liam, 'approved', 84, 'campaign', {
    decidedAt: isoOffsetHours(-82 * 24), decidedById: EMP.mert, campaignId: 'CMP-1046',
  }),
  budgetRequest('BR-306', 'Analyst Relations Q4 budget', 'marketing', 9_000, EMP.nihad, 'rejected', 9, 'campaign', {
    decidedAt: isoOffsetHours(-7 * 24), decidedById: EMP.mert,
    decisionNote: 'Reallocated to APAC demand generation. Please resubmit in Q1.', campaignId: 'CMP-1048',
  }),
  budgetRequest('BR-307', 'APAC Demand Generation budget', 'marketing', 11_000, EMP.nihad, 'pending', 2, 'campaign', {
    campaignId: 'CMP-1044',
  }),
  budgetRequest('BR-308', 'Lifecycle Winback Program budget', 'marketing', 7_000, EMP.ethan, 'approved', 28, 'campaign', {
    decidedAt: isoOffsetHours(-27 * 24), decidedById: EMP.mert, campaignId: 'CMP-1049',
  }),
  budgetRequest('BR-309', 'Field Events — DACH budget', 'marketing', 6_500, EMP.ece, 'approved', 40, 'campaign', {
    decidedAt: isoOffsetHours(-38 * 24), decidedById: EMP.mert, campaignId: 'CMP-1050',
  }),
  budgetRequest('BR-310', 'Onboarding experience vendor', 'hr', 6_000, EMP.elif, 'pending', 3, 'expense', {
    projectId: 'PRJ-123',
  }),
  budgetRequest('BR-311', 'Finance automation licence', 'finance', 5_000, EMP.mert, 'pending', 1, 'expense', {
    projectId: 'PRJ-122',
  }),
  budgetRequest('BR-312', 'Delivery vendor consolidation', 'operations', 10_000, EMP.deniz, 'approved', 16, 'expense', {
    decidedAt: isoOffsetHours(-14 * 24), decidedById: EMP.mert,
    decisionNote: 'Approved to consolidate two local delivery contracts.', projectId: 'PRJ-127',
  }),
];

/** Projects include completed, active, planning and blocked delivery states. */
export const projects: Project[] = [
  {
    id: 'PRJ-118', key: 'ABM', name: 'Enterprise ABM Program', departmentId: 'operations',
    status: 'active', progress: 62, budget: 18_000, spent: 6_000, startDate: isoOffsetDays(-39),
    dueDate: isoOffsetDays(50), ownerId: EMP.michael, campaignId: 'CMP-1041', workflowId: 'WF-501',
    description: 'Fictional demo: operational delivery of the Q4 enterprise account-based marketing programme.',
  },
  {
    id: 'PRJ-119', key: 'PTR', name: 'Partner Portal Readiness', departmentId: 'operations',
    status: 'planning', progress: 15, budget: 12_000, spent: 1_200, startDate: isoOffsetDays(-10),
    dueDate: isoOffsetDays(75), ownerId: EMP.deniz,
    description: 'Fictional demo: onboarding, certification and reporting for the partner launch.',
  },
  {
    id: 'PRJ-120', key: 'REV', name: 'Revenue Ops Data Cleanup', departmentId: 'operations',
    status: 'active', progress: 48, budget: 7_000, spent: 2_400, startDate: isoOffsetDays(-24),
    dueDate: isoOffsetDays(18), ownerId: EMP.victoria, campaignId: 'CMP-1049', workflowId: 'WF-507',
    description: 'Fictional demo: consolidate CRM account data and standardise revenue definitions.',
  },
  {
    id: 'PRJ-121', key: 'APAC', name: 'APAC Localization', departmentId: 'operations',
    status: 'blocked', progress: 35, budget: 6_500, spent: 2_100, startDate: isoOffsetDays(-29),
    dueDate: isoOffsetDays(5), ownerId: EMP.david, campaignId: 'CMP-1050', workflowId: 'WF-508',
    description: 'Fictional demo: localise pricing, legal and lifecycle messaging for DACH events.',
  },
  {
    id: 'PRJ-122', key: 'FIN', name: 'Finance Automation Rollout', departmentId: 'finance',
    status: 'active', progress: 27, budget: 9_000, spent: 3_000, startDate: isoOffsetDays(-30),
    dueDate: isoOffsetDays(90), ownerId: EMP.mert,
    description: 'Fictional demo: automate budget approval routing and vendor master data.',
  },
  {
    id: 'PRJ-123', key: 'ONB', name: 'Onboarding Experience Revamp', departmentId: 'hr',
    status: 'active', progress: 71, budget: 7_000, spent: 2_600, startDate: isoOffsetDays(-55),
    dueDate: isoOffsetDays(25), ownerId: EMP.elif,
    description: 'Fictional demo: redesign the first 30 days and automate manager check-ins.',
  },
  {
    id: 'PRJ-124', key: 'CHS', name: 'Customer Health Scoring', departmentId: 'sales',
    status: 'completed', progress: 100, budget: 8_000, spent: 7_900, startDate: isoOffsetDays(-90),
    dueDate: isoOffsetDays(-20), ownerId: EMP.burak,
    description: 'Fictional demo: introduce a health score and a renewal risk playbook.',
  },
  {
    id: 'PRJ-125', key: 'STY', name: 'Customer Story Production', departmentId: 'marketing',
    status: 'completed', progress: 100, budget: 6_000, spent: 5_800, startDate: isoOffsetDays(-120),
    dueDate: isoOffsetDays(-12), ownerId: EMP.isabella, campaignId: 'CMP-1045', workflowId: 'WF-506',
    description: 'Fictional demo: produce and publish six customer stories with attribution.',
  },
  {
    id: 'PRJ-126', key: 'BRD', name: 'Brand Refresh Toolkit', departmentId: 'marketing',
    status: 'active', progress: 44, budget: 5_000, spent: 1_400, startDate: isoOffsetDays(-35),
    dueDate: isoOffsetDays(40), ownerId: EMP.daniel,
    description: 'Fictional demo: refresh presentation and campaign templates for the brand system.',
  },
  {
    id: 'PRJ-127', key: 'VEN', name: 'Vendor Consolidation', departmentId: 'operations',
    status: 'active', progress: 38, budget: 8_000, spent: 2_900, startDate: isoOffsetDays(-20),
    dueDate: isoOffsetDays(55), ownerId: EMP.natalie,
    description: 'Fictional demo: consolidate duplicate delivery vendors and renegotiate terms.',
  },
];

const taskSeeds: Array<[projectId: string, title: string, labels: string[]]> = [
  ['PRJ-118', 'Build target account list for enterprise ABM', ['targeting', 'abm']],
  ['PRJ-118', 'Draft executive outreach sequence', ['content', 'outreach']],
  ['PRJ-118', 'Launch LinkedIn thought-leadership ads', ['paid-media', 'linkedin']],
  ['PRJ-118', 'Set up ABM attribution dashboard', ['analytics']],
  ['PRJ-118', 'Brief Sales on target account plays', ['enablement']],
  ['PRJ-119', 'Map partner onboarding journey', ['partners']],
  ['PRJ-119', 'Draft partner portal requirements', ['requirements']],
  ['PRJ-119', 'Prepare certification checklist', ['partners', 'quality']],
  ['PRJ-119', 'Define partner reporting pack', ['reporting']],
  ['PRJ-119', 'Book partner launch briefing', ['events']],
  ['PRJ-120', 'Deduplicate CRM account records', ['data-quality']],
  ['PRJ-120', 'Define revenue reporting schema', ['reporting']],
  ['PRJ-120', 'Backfill account ownership rules', ['crm']],
  ['PRJ-120', 'Validate winback audience segments', ['analytics']],
  ['PRJ-120', 'Publish CRM hygiene guide', ['enablement']],
  ['PRJ-121', 'Localise pricing pages for DACH', ['localisation']],
  ['PRJ-121', 'Translate roundtable invitations', ['content']],
  ['PRJ-121', 'Validate event tax requirements', ['compliance', 'blocked']],
  ['PRJ-121', 'Confirm venue accessibility', ['events']],
  ['PRJ-121', 'Review legal disclaimer copy', ['compliance']],
  ['PRJ-122', 'Configure approval routing rules', ['automation']],
  ['PRJ-122', 'Migrate vendor master data', ['data-migration']],
  ['PRJ-122', 'Document budget control matrix', ['controls']],
  ['PRJ-122', 'Test duplicate invoice detection', ['automation', 'quality']],
  ['PRJ-122', 'Train Finance approvers', ['enablement']],
  ['PRJ-123', 'Redesign week-one onboarding checklist', ['onboarding']],
  ['PRJ-123', 'Record tooling walkthrough videos', ['enablement']],
  ['PRJ-123', 'Publish manager check-in guide', ['onboarding']],
  ['PRJ-123', 'Review probation feedback form', ['employee-experience']],
  ['PRJ-123', 'Test onboarding reminder automation', ['automation']],
  ['PRJ-124', 'Backfill customer health signals', ['analytics']],
  ['PRJ-124', 'Publish health score playbook', ['enablement']],
  ['PRJ-124', 'Validate renewal risk thresholds', ['quality']],
  ['PRJ-124', 'Document churn review cadence', ['process']],
  ['PRJ-124', 'Brief Customer Success team', ['enablement']],
  ['PRJ-125', 'Publish Q4 customer story', ['content']],
  ['PRJ-125', 'Collect legal approval for quotes', ['compliance']],
  ['PRJ-125', 'Design story landing page', ['design']],
  ['PRJ-125', 'Add pipeline attribution tags', ['analytics']],
  ['PRJ-125', 'Schedule customer interviews', ['content']],
  ['PRJ-126', 'Audit current campaign templates', ['brand']],
  ['PRJ-126', 'Refresh pitch deck layout', ['design']],
  ['PRJ-126', 'Document brand token usage', ['brand', 'documentation']],
  ['PRJ-126', 'Publish template library', ['enablement']],
  ['PRJ-126', 'Collect stakeholder feedback', ['research']],
  ['PRJ-127', 'Inventory duplicate vendor contracts', ['vendors']],
  ['PRJ-127', 'Compare renewal pricing', ['finance']],
  ['PRJ-127', 'Draft consolidation recommendation', ['vendors']],
  ['PRJ-127', 'Update vendor risk register', ['risk']],
  ['PRJ-127', 'Schedule contract exit reviews', ['vendors']],
];

const taskAssignees: Record<string, string[]> = {
  'PRJ-118': [EMP.michael, EMP.deniz, EMP.victoria, EMP.david, EMP.natalie],
  'PRJ-119': [EMP.deniz, EMP.victoria, EMP.david, EMP.natalie, EMP.michael],
  'PRJ-120': [EMP.victoria, EMP.michael, EMP.deniz, EMP.david, EMP.natalie],
  'PRJ-121': [EMP.david, EMP.natalie, EMP.deniz, EMP.victoria, EMP.michael],
  'PRJ-122': [EMP.mert, EMP.william, EMP.benjamin, EMP.grace, EMP.henry],
  'PRJ-123': [EMP.aysel, EMP.elif, EMP.olivia, EMP.emma, EMP.noah],
  'PRJ-124': [EMP.tural, EMP.burak, EMP.james, EMP.charlotte, EMP.mia],
  'PRJ-125': [EMP.isabella, EMP.daniel, EMP.ece, EMP.liam, EMP.amelia],
  'PRJ-126': [EMP.nihad, EMP.amelia, EMP.ethan, EMP.daniel, EMP.liam],
  'PRJ-127': [EMP.natalie, EMP.david, EMP.michael, EMP.victoria, EMP.deniz],
};

const taskStatuses: TaskStatus[] = ['in-progress', 'review', 'todo', 'done', 'backlog'];
const taskDueOffsets = [5, 12, 3, -6, 20];
const taskPriorities: Task['priority'][] = ['high', 'medium', 'high', 'medium', 'low'];

/** 50 delivery tasks. Every demo task is deliberately unlinked from Jira. */
export const tasks: Task[] = taskSeeds.map(([projectId, title, labels], index) => {
  const project = projects.find((item) => item.id === projectId);
  const assignees = taskAssignees[projectId];
  const taskIndex = index % 5;
  const workflow = project?.workflowId;
  return {
    id: `TSK-${String(index + 1).padStart(4, '0')}`,
    key: `${project?.key ?? 'GEN'}-${String(taskIndex + 1).padStart(3, '0')}`,
    title,
    projectId,
    assigneeId: assignees[taskIndex],
    status: taskStatuses[taskIndex],
    priority: taskPriorities[taskIndex],
    // Shift some open tasks into the past so Operations has a realistic
    // overdue-work signal without marking finished work as late.
    dueDate: isoOffsetDays(
      taskDueOffsets[taskIndex] - Math.floor(index / 10) * 2 - (index % 2 === 0 ? 0 : 4),
    ),
    labels,
    // Fictional demo tasks never carry a Jira key. A real issue is created only
    // through the authorised Operations/AI workflow, which writes the link.
    jiraSynced: false,
    jiraState: 'unlinked',
    description: 'Fictional demo task. Create a real Jira issue from this task before relying on Jira status.',
    ...(workflow ? { workflowId: workflow } : {}),
  };
});

const taskIdsFor = (projectId: string) => tasks.filter((task) => task.projectId === projectId).map((task) => task.id);

const event = (
  id: string,
  stage: Workflow['currentStage'],
  hoursAgo: number,
  byId: string,
  note: string,
): Workflow['events'][number] => ({
  id,
  stage,
  at: isoOffsetHours(-hoursAgo),
  byId,
  byName: nameOf(byId),
  note,
});

/**
 * Eight cross-department workflows. In-flight workflows always have a delivery
 * project, completed workflows point at completed projects, and rejected work
 * stays visible as an audit record.
 */
export const workflows: Workflow[] = [
  {
    id: 'WF-501', code: 'WF-501', name: 'Enterprise ABM — Q4', campaignId: 'CMP-1041',
    budgetRequestId: 'BR-301', status: 'in-flight', currentStage: 'in-flight',
    createdAt: isoOffsetHours(-66 * 24), updatedAt: isoOffsetHours(-2 * 24),
    assigneeIds: [EMP.ece, EMP.daniel, EMP.isabella], projectId: 'PRJ-118',
    taskIds: taskIdsFor('PRJ-118'), riskLevel: 'medium',
    events: [
      event('EVT-501-1', 'campaign-created', 66 * 24, EMP.nihad, 'Campaign brief created and submitted for budget review.'),
      event('EVT-501-2', 'budget-review', 66 * 24 - 2, EMP.nihad, 'Budget request BR-301 submitted for $18,000.'),
      event('EVT-501-3', 'hr-assignment', 63 * 24, EMP.mert, 'Budget approved by Finance within the Q4 envelope.'),
      event('EVT-501-4', 'ops-planning', 61 * 24, EMP.aysel, 'Ece, Daniel and Isabella assigned at 70% allocation.'),
      event('EVT-501-5', 'in-flight', 59 * 24, EMP.leyla, 'Demo operational plan created with five tracked tasks.'),
    ],
  },
  {
    id: 'WF-502', code: 'WF-502', name: 'Partner Ecosystem Launch', campaignId: 'CMP-1042',
    budgetRequestId: 'BR-302', status: 'budget-review', currentStage: 'budget-review',
    createdAt: isoOffsetHours(-4 * 24), updatedAt: isoOffsetHours(-4 * 24),
    assigneeIds: [], taskIds: [], riskLevel: 'high',
    events: [
      event('EVT-502-1', 'campaign-created', 4 * 24, EMP.ece, 'Campaign created from the partner launch brief.'),
      event('EVT-502-2', 'budget-review', 4 * 24 - 1, EMP.ece, 'Budget request BR-302 submitted for $12,000.'),
    ],
  },
  {
    id: 'WF-503', code: 'WF-503', name: 'APAC Demand Generation', campaignId: 'CMP-1044',
    budgetRequestId: 'BR-307', status: 'budget-review', currentStage: 'budget-review',
    createdAt: isoOffsetHours(-2 * 24), updatedAt: isoOffsetHours(-2 * 24),
    assigneeIds: [], taskIds: [], riskLevel: 'high',
    events: [
      event('EVT-503-1', 'campaign-created', 2 * 24, EMP.nihad, 'Campaign created for the APAC regional plan.'),
      event('EVT-503-2', 'budget-review', 2 * 24 - 1, EMP.nihad, 'Budget request BR-307 submitted for $11,000.'),
    ],
  },
  {
    id: 'WF-504', code: 'WF-504', name: 'Product-Led Growth Nurture', campaignId: 'CMP-1043',
    budgetRequestId: 'BR-303', status: 'hr-assignment', currentStage: 'hr-assignment',
    createdAt: isoOffsetHours(-42 * 24), updatedAt: isoOffsetHours(-20 * 24),
    assigneeIds: [], taskIds: [], riskLevel: 'medium',
    events: [
      event('EVT-504-1', 'campaign-created', 42 * 24, EMP.daniel, 'Nurture campaign created with a six-touch sequence.'),
      event('EVT-504-2', 'budget-review', 42 * 24 - 2, EMP.daniel, 'Budget request BR-303 submitted for $10,000.'),
      event('EVT-504-3', 'hr-assignment', 40 * 24, EMP.mert, 'Budget approved. Awaiting HR team assignment.'),
    ],
  },
  {
    id: 'WF-505', code: 'WF-505', name: 'Analyst Relations Q4', campaignId: 'CMP-1048',
    budgetRequestId: 'BR-306', status: 'rejected', currentStage: 'rejected',
    createdAt: isoOffsetHours(-9 * 24), updatedAt: isoOffsetHours(-7 * 24),
    assigneeIds: [], taskIds: [], riskLevel: 'high',
    events: [
      event('EVT-505-1', 'campaign-created', 9 * 24, EMP.nihad, 'Analyst relations plan created for Q4.'),
      event('EVT-505-2', 'budget-review', 9 * 24 - 1, EMP.nihad, 'Budget request BR-306 submitted for $9,000.'),
      event('EVT-505-3', 'rejected', 7 * 24, EMP.mert, 'Rejected — budget reallocated to APAC demand generation.'),
    ],
  },
  {
    id: 'WF-506', code: 'WF-506', name: 'Customer Story Series', campaignId: 'CMP-1045',
    budgetRequestId: 'BR-304', status: 'completed', currentStage: 'completed',
    createdAt: isoOffsetHours(-124 * 24), updatedAt: isoOffsetHours(-10 * 24),
    assigneeIds: [EMP.isabella, EMP.daniel], projectId: 'PRJ-125',
    taskIds: taskIdsFor('PRJ-125'), riskLevel: 'low',
    events: [
      event('EVT-506-1', 'campaign-created', 124 * 24, EMP.isabella, 'Customer story programme created.'),
      event('EVT-506-2', 'budget-review', 124 * 24 - 2, EMP.isabella, 'Budget request BR-304 submitted for $6,000.'),
      event('EVT-506-3', 'hr-assignment', 122 * 24, EMP.mert, 'Budget approved by Finance.'),
      event('EVT-506-4', 'ops-planning', 121 * 24, EMP.aysel, 'Isabella and Daniel assigned to the programme.'),
      event('EVT-506-5', 'in-flight', 120 * 24, EMP.leyla, 'Demo production plan created.'),
      event('EVT-506-6', 'completed', 10 * 24, EMP.leyla, 'All tasks completed; six stories published.'),
    ],
  },
  {
    id: 'WF-507', code: 'WF-507', name: 'Lifecycle Winback Program', campaignId: 'CMP-1049',
    budgetRequestId: 'BR-308', status: 'in-flight', currentStage: 'in-flight',
    createdAt: isoOffsetHours(-28 * 24), updatedAt: isoOffsetHours(-5 * 24),
    assigneeIds: [EMP.ethan, EMP.liam], projectId: 'PRJ-120',
    taskIds: taskIdsFor('PRJ-120'), riskLevel: 'medium',
    events: [
      event('EVT-507-1', 'campaign-created', 28 * 24, EMP.ethan, 'Winback programme created for dormant accounts.'),
      event('EVT-507-2', 'budget-review', 28 * 24 - 1, EMP.ethan, 'Budget request BR-308 submitted for $7,000.'),
      event('EVT-507-3', 'hr-assignment', 27 * 24, EMP.mert, 'Budget approved by Finance.'),
      event('EVT-507-4', 'ops-planning', 26 * 24, EMP.aysel, 'Ethan and Liam assigned to the programme.'),
      event('EVT-507-5', 'in-flight', 24 * 24, EMP.leyla, 'Demo delivery plan created with five tracked tasks.'),
    ],
  },
  {
    id: 'WF-508', code: 'WF-508', name: 'Field Events — DACH', campaignId: 'CMP-1050',
    budgetRequestId: 'BR-309', status: 'in-flight', currentStage: 'in-flight',
    createdAt: isoOffsetHours(-40 * 24), updatedAt: isoOffsetHours(-16 * 24),
    assigneeIds: [EMP.ece, EMP.amelia, EMP.daniel], projectId: 'PRJ-121',
    taskIds: taskIdsFor('PRJ-121'), riskLevel: 'high',
    events: [
      event('EVT-508-1', 'campaign-created', 40 * 24, EMP.ece, 'Field event plan created for DACH.'),
      event('EVT-508-2', 'budget-review', 40 * 24 - 1, EMP.ece, 'Budget request BR-309 submitted for $6,500.'),
      event('EVT-508-3', 'hr-assignment', 38 * 24, EMP.mert, 'Budget approved by Finance.'),
      event('EVT-508-4', 'ops-planning', 37 * 24, EMP.aysel, 'Ece, Amelia and Daniel assigned to event delivery.'),
      event('EVT-508-5', 'in-flight', 35 * 24, EMP.leyla, 'Demo event plan created; venue compliance is blocked.'),
    ],
  },
];

const customer = (
  id: string,
  name: string,
  industry: string,
  contactName: string,
  email: string,
  health: Customer['health'],
  arr: number,
  sinceOffset: number,
  ownerId: string,
  location: string,
): Customer => ({
  id, name, industry, contactName, email, health, arr,
  since: isoOffsetDays(sinceOffset), ownerId, location,
});

/** 25 fictional customer accounts, all owned by Sales & CRM people. */
export const customers: Customer[] = [
  customer('CUS-201', 'Northwind Logistics', 'Logistics', 'Dana Whitfield', 'dana.whitfield@northwind.example', 'healthy', 184_000, -820, EMP.james, 'Chicago, US'),
  customer('CUS-202', 'Helios Energy', 'Energy', 'Robert Lang', 'robert.lang@helios.example', 'healthy', 246_000, -610, EMP.james, 'Houston, US'),
  customer('CUS-203', 'Kite Financial', 'Fintech', 'Amelia Hart', 'amelia.hart@kite.example', 'at-risk', 128_000, -420, EMP.tural, 'London, UK'),
  customer('CUS-204', 'Meridian Health', 'Healthcare', 'Dr. Samuel Reed', 'samuel.reed@meridian.example', 'healthy', 312_000, -980, EMP.james, 'Boston, US'),
  customer('CUS-205', 'Atlas Manufacturing', 'Manufacturing', 'Greta Fischer', 'greta.fischer@atlas.example', 'healthy', 96_000, -350, EMP.burak, 'Munich, DE'),
  customer('CUS-206', 'Lumen Retail', 'Retail', 'Owen Clarke', 'owen.clarke@lumen.example', 'at-risk', 74_000, -270, EMP.tural, 'Toronto, CA'),
  customer('CUS-207', 'Vertex Software', 'SaaS', 'Lena Brandt', 'lena.brandt@vertex.example', 'healthy', 205_000, -720, EMP.james, 'Berlin, DE'),
  customer('CUS-208', 'Blue Harbor Insurance', 'Insurance', 'Peter Ngo', 'peter.ngo@blueharbor.example', 'churned', 58_000, -1120, EMP.burak, 'Sydney, AU'),
  customer('CUS-209', 'Cedar & Co', 'Consumer', 'Maya Kapoor', 'maya.kapoor@cedar.example', 'healthy', 67_000, -190, EMP.mia, 'Austin, US'),
  customer('CUS-210', 'Orbit Media', 'Media', 'Felix Jansen', 'felix.jansen@orbit.example', 'healthy', 143_000, -540, EMP.tural, 'Amsterdam, NL'),
  customer('CUS-211', 'Granite Works', 'Construction', 'Helen Ward', 'helen.ward@granite.example', 'healthy', 88_000, -460, EMP.charlotte, 'Chicago, US'),
  customer('CUS-212', 'Solstice Travel', 'Travel', 'Marco Ruiz', 'marco.ruiz@solstice.example', 'at-risk', 52_000, -310, EMP.mia, 'Lisbon, PT'),
  customer('CUS-213', 'Redwood Legal', 'Legal', 'Nora Simmons', 'nora.simmons@redwood.example', 'healthy', 119_000, -680, EMP.james, 'London, UK'),
  customer('CUS-214', 'Pioneer Agriculture', 'Agriculture', 'Tobias Krause', 'tobias.krause@pioneer.example', 'healthy', 64_000, -240, EMP.burak, 'Berlin, DE'),
  customer('CUS-215', 'Silverline Telecom', 'Telecom', 'Priya Desai', 'priya.desai@silverline.example', 'healthy', 231_000, -890, EMP.alexander, 'Singapore, SG'),
  customer('CUS-216', 'Harbor Point Realty', 'Real estate', 'Ethan Cole', 'ethan.cole@harborpoint.example', 'at-risk', 97_000, -380, EMP.charlotte, 'Toronto, CA'),
  customer('CUS-217', 'Aster Biotech', 'Biotech', 'Dr. Lena Park', 'lena.park@aster.example', 'healthy', 278_000, -760, EMP.james, 'Boston, US'),
  customer('CUS-218', 'Cobalt Freight', 'Logistics', 'Marcus Webb', 'marcus.webb@cobalt.example', 'healthy', 156_000, -520, EMP.tural, 'Rotterdam, NL'),
  customer('CUS-219', 'Nimbus Travel', 'Travel', 'Evan Brooks', 'evan.brooks@nimbus.example', 'healthy', 82_000, -210, EMP.mia, 'Austin, US'),
  customer('CUS-220', 'Ironclad Security', 'Security', 'Sofia Grant', 'sofia.grant@ironclad.example', 'healthy', 134_000, -590, EMP.james, 'London, UK'),
  customer('CUS-221', 'Tessera Labs', 'Research', 'Ella Novak', 'ella.novak@tessera.example', 'at-risk', 59_000, -180, EMP.charlotte, 'Berlin, DE'),
  customer('CUS-222', 'Vantage Media', 'Media', 'George Patel', 'george.patel@vantage.example', 'churned', 47_000, -1010, EMP.burak, 'Toronto, CA'),
  customer('CUS-223', 'Summit Utilities', 'Utilities', 'Peter Owens', 'peter.owens@summit.example', 'healthy', 176_000, -640, EMP.james, 'Chicago, US'),
  customer('CUS-224', 'Lattice Cloud', 'SaaS', 'Hana Kim', 'hana.kim@lattice.example', 'healthy', 112_000, -330, EMP.alexander, 'Singapore, SG'),
  customer('CUS-225', 'Terra Foods', 'Food', 'Ada Nwosu', 'ada.nwosu@terra.example', 'healthy', 76_000, -260, EMP.mia, 'Istanbul, TR'),
];

const lead = (
  id: string,
  name: string,
  company: string,
  value: number,
  stage: Lead['stage'],
  source: string,
  ownerId: string,
  createdOffset: number,
  notes?: string,
): Lead => ({
  id, name, company, value, stage, source, ownerId,
  createdAt: isoOffsetDays(createdOffset), ...(notes ? { notes } : {}),
});

/** Twelve fictional leads spread across the sales pipeline. */
export const leads: Lead[] = [
  lead('LD-301', 'Sofia Grant', 'Pinnacle Systems', 145_000, 'qualified', 'Enterprise ABM', EMP.james, -3, 'Evaluating workflow automation for a 400-person operations team.'),
  lead('LD-302', 'Omar Haddad', 'Brightline Bank', 98_000, 'proposal', 'Partner referral', EMP.james, -6),
  lead('LD-303', 'Ella Novak', 'Tessera Labs', 62_000, 'new', 'Inbound demo', EMP.charlotte, -1),
  lead('LD-304', 'Marcus Webb', 'Cobalt Freight', 210_000, 'negotiation', 'ABM outbound', EMP.tural, -14),
  lead('LD-305', 'Nina Rossi', 'Aurora Health', 87_000, 'qualified', 'Webinar', EMP.burak, -5),
  lead('LD-306', 'Kenji Sato', 'Sakura Retail', 134_000, 'proposal', 'APAC campaign', EMP.tural, -9),
  lead('LD-307', 'Laura Mendes', 'Fjord Analytics', 54_000, 'new', 'Content download', EMP.charlotte, -2),
  lead('LD-308', 'Peter Owens', 'Summit Utilities', 176_000, 'negotiation', 'Executive event', EMP.james, -21),
  lead('LD-309', 'Hana Kim', 'Lattice Cloud', 112_000, 'won', 'Product-led trial', EMP.alexander, -32),
  lead('LD-310', 'George Patel', 'Vantage Media', 48_000, 'lost', 'Paid search', EMP.charlotte, -40),
  lead('LD-311', 'Ada Nwosu', 'Terra Foods', 76_000, 'qualified', 'Partner referral', EMP.mia, -4),
  lead('LD-312', 'Evan Brooks', 'Nimbus Travel', 92_000, 'proposal', 'ABM outbound', EMP.mia, -8),
];

const deal = (
  id: string,
  name: string,
  customerId: string,
  value: number,
  stage: Deal['stage'],
  probability: number,
  closeOffset: number,
  ownerId: string,
): Deal => ({
  id, name, customerId, value, stage, probability,
  closeDate: isoOffsetDays(closeOffset), ownerId,
});

/** 20 fictional opportunities across all customer accounts. */
export const deals: Deal[] = [
  deal('DL-401', 'Northwind — Fleet expansion', 'CUS-201', 120_000, 'negotiation', 65, 18, EMP.james),
  deal('DL-402', 'Meridian — Platform renewal', 'CUS-204', 210_000, 'proposal', 50, 30, EMP.james),
  deal('DL-403', 'Vertex — Add-on seats', 'CUS-207', 45_000, 'won', 100, -5, EMP.james),
  deal('DL-404', 'Kite — Risk module', 'CUS-203', 88_000, 'negotiation', 55, 12, EMP.tural),
  deal('DL-405', 'Orbit — Analytics suite', 'CUS-210', 64_000, 'proposal', 40, 45, EMP.tural),
  deal('DL-406', 'Helios — Field ops rollout', 'CUS-202', 156_000, 'qualified', 30, 60, EMP.james),
  deal('DL-407', 'Lumen — Retention plan', 'CUS-206', 52_000, 'proposal', 35, 25, EMP.burak),
  deal('DL-408', 'Granite — Site reporting', 'CUS-211', 78_000, 'qualified', 30, 40, EMP.charlotte),
  deal('DL-409', 'Solstice — Renewal uplift', 'CUS-212', 41_000, 'negotiation', 60, 9, EMP.mia),
  deal('DL-410', 'Redwood — Matter management', 'CUS-213', 132_000, 'proposal', 45, 55, EMP.james),
  deal('DL-411', 'Pioneer — Field tablets', 'CUS-214', 58_000, 'won', 100, -12, EMP.burak),
  deal('DL-412', 'Silverline — Regional rollout', 'CUS-215', 245_000, 'qualified', 25, 75, EMP.alexander),
  deal('DL-413', 'Harbor Point — Workflow suite', 'CUS-216', 101_000, 'proposal', 40, 38, EMP.charlotte),
  deal('DL-414', 'Aster — Research collaboration', 'CUS-217', 188_000, 'negotiation', 70, 15, EMP.james),
  deal('DL-415', 'Cobalt — Freight tracking', 'CUS-218', 143_000, 'lost', 0, -18, EMP.tural),
  deal('DL-416', 'Nimbus — Group booking', 'CUS-219', 69_000, 'proposal', 35, 28, EMP.mia),
  deal('DL-417', 'Ironclad — Audit workspace', 'CUS-220', 126_000, 'qualified', 30, 50, EMP.james),
  deal('DL-418', 'Tessera — Lab operations', 'CUS-221', 54_000, 'new', 15, 70, EMP.charlotte),
  deal('DL-419', 'Summit — Outage analytics', 'CUS-223', 167_000, 'proposal', 45, 33, EMP.james),
  deal('DL-320', 'Lattice — Expansion seats', 'CUS-224', 96_000, 'won', 100, -8, EMP.alexander),
];

/**
 * Hand-written recent ledger entries. `departments[].spent` equals the sum of
 * posted expenses in this list plus the generated twelve-month recurring ledger,
 * so the Finance page and the seed reconcile exactly.
 */
export const transactions: Transaction[] = [
  {
    id: 'TRX-501', date: isoOffsetDays(-1), description: 'Northwind — annual renewal',
    amount: 184_000, type: 'revenue', departmentId: 'sales', category: 'Enterprise licences',
    status: 'posted', reference: 'INV-2026-1841',
  },
  {
    id: 'TRX-502', date: isoOffsetDays(-2), description: 'Q4 ABM media spend',
    amount: 18_500, type: 'expense', departmentId: 'marketing', category: 'Paid media',
    status: 'posted', reference: 'PO-8841',
  },
  {
    id: 'TRX-503', date: isoOffsetDays(-3), description: 'Partner launch venue deposit',
    amount: 9_000, type: 'expense', departmentId: 'marketing', category: 'Events',
    status: 'pending', reference: 'PO-8852',
  },
  {
    id: 'TRX-504', date: isoOffsetDays(-4), description: 'Meridian — platform expansion',
    amount: 68_000, type: 'revenue', departmentId: 'sales', category: 'Expansion',
    status: 'posted', reference: 'INV-2026-1839',
  },
  {
    id: 'TRX-505', date: isoOffsetDays(-5), description: 'Cloud infrastructure',
    amount: 27_400, type: 'expense', departmentId: 'operations', category: 'Infrastructure',
    status: 'posted', reference: 'PO-8838',
  },
  {
    id: 'TRX-506', date: isoOffsetDays(-6), description: 'Vertex — add-on seats',
    amount: 45_000, type: 'revenue', departmentId: 'sales', category: 'Expansion',
    status: 'posted', reference: 'INV-2026-1834',
  },
  {
    id: 'TRX-507', date: isoOffsetDays(-7), description: 'Recruiting agency fee',
    amount: 12_500, type: 'expense', departmentId: 'hr', category: 'Recruiting',
    status: 'pending', reference: 'PO-8831',
  },
  {
    id: 'TRX-508', date: isoOffsetDays(-8), description: 'Customer story production',
    amount: 6_200, type: 'expense', departmentId: 'marketing', category: 'Content',
    status: 'posted', reference: 'PO-8827',
  },
  {
    id: 'TRX-509', date: isoOffsetDays(-9), description: 'Helios — professional services',
    amount: 32_000, type: 'revenue', departmentId: 'sales', category: 'Services',
    status: 'posted', reference: 'INV-2026-1829',
  },
  {
    id: 'TRX-510', date: isoOffsetDays(-10), description: 'Finance audit support',
    amount: 18_000, type: 'expense', departmentId: 'finance', category: 'Professional services',
    status: 'posted', reference: 'PO-8822',
  },
  {
    id: 'TRX-511', date: isoOffsetDays(-11), description: 'APAC localisation vendor',
    amount: 21_000, type: 'expense', departmentId: 'operations', category: 'Localisation',
    status: 'pending', reference: 'PO-8819',
  },
  {
    id: 'TRX-512', date: isoOffsetDays(-12), description: 'Orbit — analytics suite',
    amount: 64_000, type: 'revenue', departmentId: 'sales', category: 'New business',
    status: 'posted', reference: 'INV-2026-1824',
  },
  {
    id: 'TRX-513', date: isoOffsetDays(-13), description: 'Company offsite',
    amount: 8_400, type: 'expense', departmentId: 'hr', category: 'Employee experience',
    status: 'posted', reference: 'PO-8812',
  },
  {
    id: 'TRX-514', date: isoOffsetDays(-14), description: 'Lumen — retention plan',
    amount: 24_000, type: 'revenue', departmentId: 'sales', category: 'Renewal',
    status: 'posted', reference: 'INV-2026-1818',
  },
];

// Eleven recurring entries per month give Finance 132 posted records across the
// 12 complete prior months. Amounts are deliberately small enough that each
// department stays inside its annual envelope once campaigns reserve budget.
const recurringLedger: Array<Omit<Transaction, 'id' | 'date' | 'amount' | 'reference' | 'status'> & {
  code: string; amount: number;
}> = [
  { code: 'SUB', description: 'Recognized enterprise subscription revenue', category: 'Subscriptions', type: 'revenue', departmentId: 'sales', amount: 22_000 },
  { code: 'PAY', description: 'People payroll', category: 'Payroll', type: 'expense', departmentId: 'hr', amount: 3_200 },
  { code: 'BEN', description: 'Employee benefits', category: 'Benefits', type: 'expense', departmentId: 'hr', amount: 700 },
  { code: 'MKT', description: 'Demand generation media', category: 'Paid media', type: 'expense', departmentId: 'marketing', amount: 800 },
  { code: 'AGY', description: 'Marketing agency retainer', category: 'Agency', type: 'expense', departmentId: 'marketing', amount: 500 },
  { code: 'SLS', description: 'Sales tooling and data', category: 'Sales operations', type: 'expense', departmentId: 'sales', amount: 1_500 },
  { code: 'COM', description: 'Sales commissions accrual', category: 'Commissions', type: 'expense', departmentId: 'sales', amount: 1_000 },
  { code: 'FIN', description: 'Accounting services', category: 'Professional services', type: 'expense', departmentId: 'finance', amount: 700 },
  { code: 'PRC', description: 'Payment processing fees', category: 'Processing', type: 'expense', departmentId: 'finance', amount: 400 },
  { code: 'OPS', description: 'Cloud hosting', category: 'Infrastructure', type: 'expense', departmentId: 'operations', amount: 3_400 },
  { code: 'DEL', description: 'Delivery vendor contracts', category: 'Vendors', type: 'expense', departmentId: 'operations', amount: 1_400 },
];

function demoLedgerHistory(now = new Date()): Transaction[] {
  return Array.from({ length: 12 }, (_, index) => {
    const date = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 12 + index, 20)).toISOString().slice(0, 10);
    return recurringLedger.map(({ code, amount, ...record }): Transaction => ({
      ...record,
      id: `TRX-DEMO-${date.slice(0, 7)}-${code}`,
      reference: `DEMO-${date.slice(0, 7)}-${code}`,
      date,
      amount,
      status: 'posted',
    }));
  }).flat();
}

const leave = (
  id: string,
  employeeId: string,
  type: LeaveRequest['type'],
  startOffset: number,
  endOffset: number,
  status: LeaveRequest['status'],
  reason: string,
  decidedById?: string,
): LeaveRequest => ({
  id,
  employeeId,
  type,
  startDate: isoOffsetDays(startOffset),
  endDate: isoOffsetDays(endOffset),
  days: endOffset - startOffset + 1,
  status,
  reason,
  submittedAt: isoOffsetHours(-(Math.abs(startOffset) + 6) * 24),
  ...(decidedById ? { decidedById } : {}),
});

/** 15 leave requests with five approved, five pending and five rejected. */
export const leaveRequests: LeaveRequest[] = [
  leave('LR-601', EMP.sophia, 'sick', -2, 6, 'approved', 'Medical leave with certificate provided.', EMP.elif),
  leave('LR-602', EMP.ava, 'annual', -1, 9, 'approved', 'Scheduled personal time off.', EMP.mert),
  leave('LR-603', EMP.james, 'sick', -6, -4, 'approved', 'Short medical leave.', EMP.elif),
  leave('LR-604', EMP.grace, 'annual', -20, -14, 'approved', 'Annual leave.', EMP.murad),
  leave('LR-605', EMP.david, 'annual', -35, -28, 'approved', 'Annual leave carried over from last year.', EMP.leyla),
  leave('LR-606', EMP.ece, 'annual', 14, 18, 'pending', 'Scheduled personal time off.'),
  leave('LR-607', EMP.isabella, 'annual', 21, 25, 'pending', 'Family visit abroad.'),
  leave('LR-608', EMP.noah, 'parental', 30, 44, 'pending', 'Parental leave request.'),
  leave('LR-609', EMP.benjamin, 'annual', 12, 16, 'pending', 'Scheduled personal time off.'),
  leave('LR-610', EMP.victoria, 'unpaid', 40, 54, 'pending', 'Extended personal leave request.'),
  leave('LR-611', EMP.amelia, 'annual', 8, 12, 'rejected', 'Coverage was not available for the brand launch.', EMP.nihad),
  leave('LR-612', EMP.oliver, 'annual', 25, 32, 'rejected', 'Onboarding period requires full attendance.', EMP.elif),
  leave('LR-613', EMP.samuel, 'annual', 18, 22, 'rejected', 'Critical release window.', EMP.leyla),
  leave('LR-614', EMP.mia, 'sick', -3, -2, 'rejected', 'Request submitted after the absence period.', EMP.elif),
  leave('LR-615', EMP.charlotte, 'unpaid', 60, 74, 'rejected', 'Unpaid leave is not available in the current quarter.', EMP.tural),
];

/** Five open or paused roles for the People & Culture pipeline. */
export const vacancies: JobVacancy[] = [
  {
    id: 'JOB-701', title: 'Campaign Operations Manager', departmentId: 'marketing', location: 'London, UK',
    type: 'Full-time', applicants: 24, status: 'open', postedAt: isoOffsetDays(-18), hiringManagerId: EMP.nihad,
  },
  {
    id: 'JOB-702', title: 'Enterprise Account Executive', departmentId: 'sales', location: 'Berlin, DE',
    type: 'Full-time', applicants: 18, status: 'open', postedAt: isoOffsetDays(-12), hiringManagerId: EMP.tural,
  },
  {
    id: 'JOB-703', title: 'Financial Analyst', departmentId: 'finance', location: 'London, UK',
    type: 'Full-time', applicants: 31, status: 'open', postedAt: isoOffsetDays(-25), hiringManagerId: EMP.murad,
  },
  {
    id: 'JOB-704', title: 'HR Business Partner', departmentId: 'hr', location: 'Toronto, CA',
    type: 'Contract', applicants: 9, status: 'paused', postedAt: isoOffsetDays(-40), hiringManagerId: EMP.aysel,
  },
  {
    id: 'JOB-705', title: 'Operations Coordinator', departmentId: 'operations', location: 'Singapore, SG',
    type: 'Full-time', applicants: 14, status: 'open', postedAt: isoOffsetDays(-8), hiringManagerId: EMP.leyla,
  },
];

/** Eight fictional applicants. No invite, email or message is ever sent. */
export const candidates: Candidate[] = [
  { id: 'CND-801', name: 'Rachel Adams', role: 'Campaign Operations Manager', stage: 'screening', vacancyId: 'JOB-701', appliedAt: isoOffsetDays(-6), score: 82, email: 'rachel.adams@candidate.example' },
  { id: 'CND-802', name: 'Victor Osei', role: 'Campaign Operations Manager', stage: 'interview', vacancyId: 'JOB-701', appliedAt: isoOffsetDays(-11), score: 88, email: 'victor.osei@candidate.example' },
  { id: 'CND-803', name: 'Isabel Moreno', role: 'Campaign Operations Manager', stage: 'applied', vacancyId: 'JOB-701', appliedAt: isoOffsetDays(-2), score: 71, email: 'isabel.moreno@candidate.example' },
  { id: 'CND-804', name: 'Jack Turner', role: 'Enterprise Account Executive', stage: 'interview', vacancyId: 'JOB-702', appliedAt: isoOffsetDays(-9), score: 85, email: 'jack.turner@candidate.example' },
  { id: 'CND-805', name: 'Mei Lin', role: 'Enterprise Account Executive', stage: 'offer', vacancyId: 'JOB-702', appliedAt: isoOffsetDays(-15), score: 93, email: 'mei.lin@candidate.example' },
  { id: 'CND-806', name: 'Samir Khan', role: 'Financial Analyst', stage: 'screening', vacancyId: 'JOB-703', appliedAt: isoOffsetDays(-4), score: 79, email: 'samir.khan@candidate.example' },
  { id: 'CND-807', name: 'Chloe Dubois', role: 'Financial Analyst', stage: 'applied', vacancyId: 'JOB-703', appliedAt: isoOffsetDays(-1), score: 74, email: 'chloe.dubois@candidate.example' },
  { id: 'CND-808', name: 'Noah Fischer', role: 'Operations Coordinator', stage: 'hired', vacancyId: 'JOB-705', appliedAt: isoOffsetDays(-20), score: 90, email: 'noah.fischer@candidate.example' },
];

/** Ten recent activities that reference real demo records. */
export const activities: Activity[] = [
  { id: 'ACT-901', actorId: EMP.mert, actorName: nameOf(EMP.mert), action: 'approved budget request', target: 'Lifecycle Winback Program · $7,000', departmentId: 'finance', timestamp: isoOffsetHours(-3), type: 'budget', href: '#/finance' },
  { id: 'ACT-902', actorId: EMP.leyla, actorName: nameOf(EMP.leyla), action: 'flagged an overdue task', target: 'APAC-003 · Validate event tax requirements', departmentId: 'operations', timestamp: isoOffsetHours(-5), type: 'operations', href: '#/operations' },
  { id: 'ACT-903', actorId: EMP.tural, actorName: nameOf(EMP.tural), action: 'moved a lead to negotiation', target: 'Cobalt Freight · $210,000', departmentId: 'sales', timestamp: isoOffsetHours(-22), type: 'sales', href: '#/sales' },
  { id: 'ACT-904', actorId: EMP.ece, actorName: nameOf(EMP.ece), action: 'submitted a budget request', target: 'Partner Ecosystem Launch · $12,000', departmentId: 'marketing', timestamp: isoOffsetHours(-26), type: 'campaign', href: '#/workflows' },
  { id: 'ACT-905', actorId: EMP.elif, actorName: nameOf(EMP.elif), action: 'approved a leave request', target: 'Sophia Miller · 9 days sick leave', departmentId: 'hr', timestamp: isoOffsetHours(-40), type: 'hr', href: '#/hr' },
  { id: 'ACT-906', actorId: EMP.mert, actorName: nameOf(EMP.mert), action: 'requested an expense approval', target: 'Finance automation licence · $5,000', departmentId: 'finance', timestamp: isoOffsetHours(-48), type: 'finance', href: '#/finance' },
  { id: 'ACT-907', actorId: EMP.michael, actorName: nameOf(EMP.michael), action: 'completed a project milestone', target: 'Enterprise ABM Program · Attribution dashboard', departmentId: 'operations', timestamp: isoOffsetHours(-66), type: 'workflow', href: '#/workflows' },
  { id: 'ACT-908', actorId: EMP.isabella, actorName: nameOf(EMP.isabella), action: 'published a customer story', target: 'Meridian Health · Platform consolidation', departmentId: 'marketing', timestamp: isoOffsetHours(-90), type: 'campaign', href: '#/marketing' },
  { id: 'ACT-909', actorId: EMP.james, actorName: nameOf(EMP.james), action: 'closed a deal', target: 'Vertex Software · $45,000', departmentId: 'sales', timestamp: isoOffsetHours(-110), type: 'sales', href: '#/sales' },
  { id: 'ACT-910', actorId: 'USR-DEMO', actorName: 'Demo Administrator', action: 'reviewed a cross-department workflow', target: 'Product-Led Growth Nurture · awaiting HR assignment', departmentId: 'operations', timestamp: isoOffsetHours(-130), type: 'workflow', href: '#/workflows' },
];

export const notifications: Notification[] = [
  { id: 'NTF-1001', title: 'Budget request awaiting approval', message: 'Partner Ecosystem Launch · $12,000 is waiting for Finance review.', read: false, timestamp: isoOffsetHours(-4), type: 'warning', departmentId: 'finance', route: '#/finance' },
  { id: 'NTF-1002', title: 'Overdue operational task', message: 'APAC-003 · Validate event tax requirements is overdue.', read: false, timestamp: isoOffsetHours(-5), type: 'error', departmentId: 'operations', route: '#/operations' },
  { id: 'NTF-1003', title: 'APAC budget needs a decision', message: 'APAC Demand Generation · $11,000 has been pending for two days.', read: false, timestamp: isoOffsetHours(-26), type: 'warning', departmentId: 'finance', route: '#/finance' },
  { id: 'NTF-1004', title: 'Campaign completed', message: 'Customer Story Series finished under budget with $28,000 influenced revenue.', read: true, timestamp: isoOffsetHours(-60), type: 'success', departmentId: 'marketing', route: '#/marketing' },
  { id: 'NTF-1005', title: 'Five leave requests pending', message: 'People & Culture has five leave requests awaiting a decision.', read: true, timestamp: isoOffsetHours(-80), type: 'info', departmentId: 'hr', route: '#/hr' },
];

export const settings: Settings = {
  theme: 'light',
  orgName: 'Inception Technologies',
  currency: 'USD',
  timezone: 'Europe/London',
  profile: {
    name: 'Demo Administrator',
    email: 'admin@inception.example',
    role: 'BusinessHub Administrator',
    departmentId: 'operations',
  },
  notifications: {
    budgetApprovals: true,
    campaignUpdates: true,
    taskAssignments: true,
    weeklyDigest: false,
    mentions: true,
    riskAlerts: true,
  },
  integrations: [
    {
      id: 'jira',
      name: 'Jira Cloud',
      description: 'Connect an existing Jira project from Operations.',
      status: 'not-connected',
      category: 'Atlassian',
    },
    {
      id: 'rovo',
      name: 'Rovo AI',
      description: 'BusinessHub AI analyses the recorded workspace. Rovo chat requires activation on your site.',
      status: 'not-connected',
      category: 'AI',
    },
    {
      id: 'slack',
      name: 'Slack',
      description: 'Share approval notifications with department channels.',
      status: 'not-connected',
      category: 'Productivity',
    },
    {
      id: 'netsuite',
      name: 'NetSuite',
      description: 'Sync chart of accounts and posted transactions.',
      status: 'not-connected',
      category: 'Finance',
    },
  ],
};

/**
 * Financial trend data. This is display-only demo data (not persisted), used by
 * the Overview and Finance charts. Figures are in USD.
 */
export function buildFinancialSeries(): Array<{ month: string; revenue: number; expenses: number }> {
  const base = [
    { revenue: 48_000, expenses: 21_000 },
    { revenue: 51_000, expenses: 22_500 },
    { revenue: 53_000, expenses: 23_100 },
    { revenue: 55_000, expenses: 23_900 },
    { revenue: 58_000, expenses: 24_400 },
    { revenue: 60_000, expenses: 25_000 },
    { revenue: 63_000, expenses: 25_600 },
    { revenue: 62_000, expenses: 26_100 },
    { revenue: 67_000, expenses: 26_700 },
    { revenue: 71_000, expenses: 27_200 },
    { revenue: 74_000, expenses: 27_800 },
    { revenue: 77_000, expenses: 28_400 },
  ];

  const formatter = new Intl.DateTimeFormat('en-US', { month: 'short' });
  const now = new Date();
  return base.map((point, index) => {
    const date = new Date(now.getFullYear(), now.getMonth() - (base.length - 1 - index), 1);
    return { month: formatter.format(date), ...point };
  });
}

export function buildSalesTrend(): Array<{ week: string; pipeline: number; won: number }> {
  const points = [
    { pipeline: 412_000, won: 96_000 },
    { pipeline: 438_000, won: 112_000 },
    { pipeline: 401_000, won: 88_000 },
    { pipeline: 476_000, won: 134_000 },
    { pipeline: 512_000, won: 121_000 },
    { pipeline: 489_000, won: 148_000 },
    { pipeline: 538_000, won: 156_000 },
    { pipeline: 566_000, won: 164_000 },
  ];
  return points.map((point, index) => ({ week: `W${index + 1}`, ...point }));
}

/** Department performance scores used by the overview bar chart. */
export const departmentPerformance = [
  { department: 'Sales', score: 92, target: 88 },
  { department: 'Marketing', score: 84, target: 86 },
  { department: 'Operations', score: 79, target: 80 },
  { department: 'Finance', score: 88, target: 85 },
  { department: 'People', score: 76, target: 82 },
];

export const vacancyStatusLabels: Record<VacancyStatus, string> = {
  open: 'Open',
  paused: 'Paused',
  closed: 'Closed',
};

/**
 * Build a fresh fictional workspace. The server only persists this seed after
 * verifying that an administrator requested it on an empty installation.
 */
export function createSeedState(): WorkspaceState {
  // structuredClone prevents the module-level seed arrays from being shared
  // between resets. Without it, a reset would reuse records mutated in place.
  return structuredClone({
    meta: {
      version: 1,
      dataSource: 'demo',
      seededAt: new Date().toISOString(),
    },
    settings,
    departments,
    employees,
    campaigns,
    budgetRequests,
    workflows,
    customers,
    leads,
    deals,
    projects,
    tasks,
    transactions: [...transactions, ...demoLedgerHistory()],
    leaveRequests,
    vacancies,
    candidates,
    activities,
    notifications,
  } satisfies WorkspaceState);
}
