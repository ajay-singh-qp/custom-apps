'use client';
export const CLIENT_STATUS_OPTIONS = [
  'Active', 'Inactive', 'Churned'
];

export const RENEWAL_STATUS_OPTIONS = [
  'Active', 'Pending', 'Upcoming', 'In Process', 'Renewed', 'Cancelled'
];

export const INDUSTRY_OPTIONS = [
  'SaaS', 'Healthcare', 'Financial Services', 'Retail', 'Technology', 'Manufacturing', 'Education', 'Other'
];

export const PROJECT_STATUS_OPTIONS = [
  'Active(Published)', 'Inactive(Closed)'
];

export const COMMUNICATION_TYPES = [
  'Email', 'Chat', 'Ticket', 'Meeting', 'Phone Call', 'Internal Note'
];

export const RISK_LEVELS = ['Low', 'Medium', 'High', 'Critical'];

export const STATUS_COLORS = {
  Active: 'bg-primary-500/20 text-primary-400 border-primary-500/30',
  Onboarding: 'bg-violet-500/20 text-violet-400 border-violet-500/30',
  Expansion: 'bg-healthy/20 text-healthy border-healthy/30',
  Renewal: 'bg-warning/20 text-warning border-warning/30',
  'In Process': 'bg-warning/20 text-warning border-warning/30',
  Renewed: 'bg-healthy/20 text-healthy border-healthy/30',
  Pending: 'bg-surface-500/20 text-surface-400 border-surface-500/30',
  Upcoming: 'bg-warning/20 text-warning border-warning/30',
  Cancelled: 'bg-danger/20 text-danger border-danger/30',
  'At Risk': 'bg-danger/20 text-danger border-danger/30',
  Upgraded: 'bg-teal-500/20 text-teal-400 border-teal-500/30',
  Churned: 'bg-surface-500/20 text-surface-400 border-surface-500/30',
  Inactive: 'bg-surface-500/20 text-surface-400 border-surface-500/30',
};

export const STATUS_DOT_COLORS = {
  Active: 'bg-primary-500',
  Onboarding: 'bg-violet-500',
  Expansion: 'bg-healthy',
  Renewal: 'bg-warning',
  'In Process': 'bg-warning',
  Renewed: 'bg-healthy',
  Pending: 'bg-surface-500',
  Upcoming: 'bg-warning',
  Cancelled: 'bg-danger',
  'At Risk': 'bg-danger',
  Upgraded: 'bg-teal-500',
  Churned: 'bg-surface-500',
  Inactive: 'bg-surface-500',
};

export const PROJECT_STATUS_COLORS = {
  'Active(Published)': 'bg-primary-500/20 text-primary-400 border-primary-500/30',
  'Inactive(Closed)': 'bg-surface-500/20 text-surface-300 border-surface-500/30',
};

export const PROJECT_COLUMN_COLORS = {
  'Active(Published)': '#6366f1',
  'Inactive(Closed)': '#64748b',
};

export const RISK_COLORS = {
  Low: 'bg-healthy/20 text-healthy border-healthy/30',
  Medium: 'bg-warning/20 text-warning border-warning/30',
  High: 'bg-danger/20 text-danger border-danger/30',
  Critical: 'bg-red-600/20 text-red-400 border-red-600/30',
};

export const COMM_TYPE_ICONS = {
  Email: 'Mail',
  Chat: 'MessageSquare',
  Ticket: 'Ticket',
  Meeting: 'Video',
  'Phone Call': 'Phone',
  'Internal Note': 'StickyNote',
};

export const SEVERITY_COLORS = {
  low: 'bg-surface-500/20 text-surface-300',
  medium: 'bg-warning/20 text-warning',
  high: 'bg-danger/20 text-danger',
  critical: 'bg-red-600/20 text-red-400',
};

export const ESCALATION_TITLES = [
  'Escalation for a CSM',
  'Escalation for an AM',
  'Escalation to assist in client renewal',
];

export const ESCALATION_SEVERITIES = ['Low', 'Medium', 'High', 'Critical'];

export const ESCALATION_STATUS_COLORS = {
  'Pending TL Review': 'bg-amber-500/15 text-amber-500 border-amber-500/30',
  'Escalated to Management': 'bg-purple-500/15 text-purple-400 border-purple-500/30',
  'In Progress': 'bg-blue-500/15 text-blue-400 border-blue-500/30',
  'Resolved': 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30',
  'Closed': 'bg-surface-500/15 text-surface-400 border-surface-500/30',
};

export const ESCALATION_SEVERITY_BADGES = {
  Low: 'bg-slate-500/20 text-slate-300 border-slate-500/30',
  Medium: 'bg-amber-500/20 text-amber-400 border-amber-500/30',
  High: 'bg-orange-500/20 text-orange-400 border-orange-500/30',
  Critical: 'bg-rose-500/20 text-rose-400 border-rose-500/30 animate-pulse',
};

