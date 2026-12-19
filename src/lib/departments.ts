// The main BYU–Hawaii departments, and which scraped sites belong to each.
//
// The scraper crawls 60+ subdomains (src/lib/scraper.ts, SITE_CONFIGS). Many
// are small offices or sub-sites of one bigger area — Student Housing and
// Housing Operations, the seven faculties, the health and counseling sites —
// so every page is also filed under one main department. The scraper tags each
// page it reads with it, the chat route shows it to the model next to each
// source, and the admin Scraping page groups by it. It is worked out from the
// lists below rather than stored, so moving a site to another department takes
// effect at once, with no re-scrape.
//
// Most sites belong to one department as a whole. The main site
// (www.byuh.edu) covers several, so its pages are sorted by path.
//
// When you add a site to SITE_CONFIGS, add its `source` to one department
// below; tests/admin/departments.test.ts fails until you do. Browser-safe: no
// database or Node imports.

export interface Department {
  id: string;
  label: string;
  /** One line on what the department covers, for admins and the model. */
  covers: string;
  /** `source` values (SITE_CONFIGS, plus imported sources) filed here. */
  sources: readonly string[];
}

export const DEPARTMENTS: readonly Department[] = [
  {
    id: 'admissions',
    label: 'Admissions',
    covers: 'Applying to BYU–Hawaii: requirements, deadlines, documents',
    sources: ['admissions'],
  },
  {
    id: 'financial_aid',
    label: 'Financial Aid & Student Finances',
    covers: 'Scholarships, grants, IWORK, loans, payment plans, refunds, tuition payments',
    sources: ['financial_aid', 'financial_services'],
  },
  {
    id: 'international',
    label: 'International Student Services',
    covers: 'Visas, I-20, SEVIS and immigration for international students',
    sources: ['international'],
  },
  {
    id: 'housing',
    label: 'Student Housing',
    covers: 'On-campus housing, hales, TVA, roommates, housing operations',
    sources: ['housing', 'housing_operations'],
  },
  {
    id: 'registrar',
    label: 'Registrar',
    covers: 'Registration, transcripts, grades, graduation, academic calendar',
    sources: ['registrar'],
  },
  {
    id: 'advising',
    label: 'Academic Advising',
    covers: 'Advisors, majors, degree planning, Holokai advising, academic standing',
    sources: ['advising', 'advising_faq'],
  },
  {
    id: 'academics',
    label: 'Academics & Programs',
    covers: 'Catalog, majors and minors, Holokai curriculum, accreditation, student research',
    sources: ['catalog', 'holokai_curriculum', 'academic_administration', 'urc', 'center_for_learning_and_teaching'],
  },
  {
    id: 'faculties',
    label: 'Academic Faculties & Centers',
    covers: 'The seven faculties and the academic centers: programs, classes, faculty members',
    sources: [
      'faculty_of_arts_and_letters',
      'faculty_of_business_and_government',
      'faculty_of_culture_language_performing_arts',
      'faculty_of_education_and_social_work',
      'faculty_of_math_and_computing',
      'faculty_of_religious_education',
      'faculty_of_sciences',
      'center_for_hospitality_and_tourism',
      'willes_center',
      'jonathan_napela_center',
      'mckay_center',
    ],
  },
  {
    id: 'academic_support',
    label: 'Library & Academic Support',
    covers: 'Tutoring, writing help, Academic Commons, the library',
    sources: ['academic_commons', 'library'],
  },
  {
    id: 'careers_employment',
    label: 'Careers & Student Employment',
    covers: 'Career services, internships, student jobs, human resources',
    sources: ['career_services', 'human_resources'],
  },
  {
    id: 'health_support',
    label: 'Health, Counseling & Student Support',
    covers: 'Health Center, immunizations, counseling, disability services, Dean of Students, CARE Team',
    sources: ['health', 'counseling_services', 'disability_services', 'relationships_and_family_development', 'dean_of_students'],
  },
  {
    id: 'student_life',
    label: 'Student Life',
    covers: 'New student onboarding, clubs, activities, events, dining, store, mail, wards',
    sources: [
      'orientation',
      'student_leadership',
      'seasider_sports',
      'university_events',
      'food_services',
      'store',
      'mail_center',
      'wards_and_stakes',
    ],
  },
  {
    id: 'conduct_safety',
    label: 'Honor Code, Safety & Policies',
    covers: 'Honor Code, Title IX, reporting concerns, campus security, university policies',
    sources: [
      'honor_code',
      'title_ix',
      'report_a_concern',
      'campus_security',
      'safety_and_risk_management',
      'policies',
      'legal_notices',
      'compliance',
    ],
  },
  {
    id: 'university',
    label: 'About BYU–Hawaii & News',
    covers: 'General information, history, news, speeches, alumni, leadership, campus initiatives',
    sources: [
      'homepage',
      'news',
      'kealakai',
      'speeches',
      'alumni_relations',
      'office_of_the_president',
      'church_history',
      'religious_freedom',
      'sustainability',
      'marketing_and_communications',
    ],
  },
  {
    id: 'oit',
    label: 'OIT (Office of Information Technology)',
    covers: 'Wi-Fi and housing internet, Okta and passwords, email and Office 365, computer labs and printing, IT help tickets, phishing and security',
    sources: ['office_of_information_technology'],
  },
  {
    id: 'operations',
    label: 'Campus Operations (employees)',
    covers: 'Facilities, construction, printing, purchasing, travel, room scheduling',
    sources: [
      'facilities_management',
      'construction',
      'print_services',
      'purchasing',
      'travel',
      'university_scheduling',
    ],
  },
];

/** Where pages that match nothing go. */
export const FALLBACK_DEPARTMENT = 'university';

/**
 * Pages on the main site (source `homepage`, www.byuh.edu) sorted by path. The
 * first matching prefix wins; anything else stays with FALLBACK_DEPARTMENT.
 */
const HOMEPAGE_PATHS: ReadonlyArray<[prefix: string, department: string]> = [
  ['/admissions-aid', 'admissions'],
  ['/academic-programs', 'academics'],
  ['/academics', 'academics'],
  ['/faculty-units', 'faculties'],
  ['/student-life', 'student_life'],
];

const BY_SOURCE = new Map<string, string>(
  DEPARTMENTS.flatMap((d) => d.sources.map((s) => [s, d.id] as const))
);

/** The main department for a page, from the site it came from and its URL. */
export function departmentForPage(source: string, url: string): string {
  if (source === 'homepage') {
    let path = '/';
    try {
      path = new URL(url).pathname.toLowerCase();
    } catch {
      // keep '/'
    }
    for (const [prefix, department] of HOMEPAGE_PATHS) {
      if (path === prefix || path.startsWith(`${prefix}/`)) return department;
    }
  }
  return BY_SOURCE.get(source) ?? FALLBACK_DEPARTMENT;
}

/** True if `source` is filed under a department (not just the fallback). */
export function hasDepartment(source: string): boolean {
  return BY_SOURCE.has(source);
}

/** Display name for a department id. */
export function departmentLabel(id: string | null | undefined): string {
  return DEPARTMENTS.find((d) => d.id === id)?.label ?? 'Other';
}

