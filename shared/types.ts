export const STATUSES = ['saved', 'applied', 'interview', 'offer', 'rejected', 'withdrawn'] as const;
export type Status = (typeof STATUSES)[number];

export const STATUS_LABEL: Record<Status, string> = {
  saved: 'Saved',
  applied: 'Applied',
  interview: 'Interviewing',
  offer: 'Offer',
  rejected: 'Rejected',
  withdrawn: 'Withdrawn',
};

export const isClosed = (status: Status) => status === 'rejected' || status === 'withdrawn';

export interface StatusEvent {
  id: number;
  status: Status;
  date: string;
}

export interface Reminder {
  id: number;
  due_on: string;
  note: string;
  done: boolean;
}

export interface SkillResult {
  name: string;
  required: boolean;
  /** The line of the job description that asks for it. */
  context: string;
  /** Skills offered as a substitute, as in "Power BI or Tableau". */
  alternatives?: string[];
}

export interface Match {
  matched: SkillResult[];
  missing: SkillResult[];
  /** 0 to 100. Required skills count double. */
  score: number;
}

export interface ApplicationFields {
  company: string;
  role: string;
  url: string;
  location: string;
  salary: string;
  contact: string;
  notes: string;
  job_description: string;
  applied_on: string | null;
}

export interface Application extends ApplicationFields {
  id: number;
  status: Status;
  events: StatusEvent[];
  reminders: Reminder[];
  /** Null until there is both a CV and a job description. */
  match: Match | null;
}

export interface Cv {
  name: string;
  text: string;
  updated_on: string;
  skills: string[];
}

export interface AppState {
  applications: Application[];
  cv: Cv | null;
  settings: { email: string; email_reminders: boolean };
}
