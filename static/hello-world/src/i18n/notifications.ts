import type { Notification } from '../types';
import { formatCurrency } from '../utils/format';
import { getLocale, t, tCount } from './index';

/**
 * Notification localisation.
 *
 * Notifications are stored as English sentences so the shared workspace keeps
 * one canonical record and the audit trail stays stable. The UI translates
 * them when it renders. Static titles go through the normal catalogue; the
 * generated messages use the small set of patterns below.
 *
 * Only system-generated text is matched. A note typed by a person is passed
 * through unchanged, which is why the rejection rule keeps its second group
 * verbatim.
 */

type Rule = {
  pattern: RegExp;
  format: (...groups: string[]) => string;
};

/** Number words that appear in seeded notification ages. */
const AGES: Record<string, string> = {
  'one day': 'bir gün',
  'two days': 'iki gün',
  'three days': 'üç gün',
  'four days': 'dört gün',
  'five days': 'beş gün',
  'six days': 'altı gün',
  'a week': 'bir hafta',
};

/** Leave types are data values, not free text, so they can be mapped safely. */
const LEAVE_TYPES: Record<string, string> = {
  annual: 'yıllık',
  sick: 'hastalık',
  parental: 'ebeveyn',
  unpaid: 'ücretsiz',
};

const RISK_MESSAGES: Record<string, [string, string]> = {
  'approval-backlog': ['{count} budget request has waited at least two days.', '{count} budget requests have waited at least two days.'],
  'budget-limit': ['{count} department has used at least 90% of its budget.', '{count} departments have used at least 90% of their budgets.'],
  'overdue-tasks': ['{count} delivery task is overdue.', '{count} delivery tasks are overdue.'],
  'blocked-projects': ['{count} project is blocked.', '{count} projects are blocked.'],
  'stalled-workflows': ['{count} workflow has stalled for at least two weeks.', '{count} workflows have stalled for at least two weeks.'],
  'leave-backlog': ['{count} leave request has waited at least two days.', '{count} leave requests have waited at least two days.'],
  'campaign-budget': ['{count} active campaign has used all of its budget.', '{count} active campaigns have used all of their budgets.'],
  'late-deals': ['{count} open deal is past its forecast close date.', '{count} open deals are past their forecast close dates.'],
};

function localizeUsd(amount: string): string {
  return formatCurrency(Number(amount.replace(/[$,]/g, '')), { decimals: amount.includes('.') });
}

const TR_RULES: Rule[] = [
  // Seeded and generated budget/expense messages.
  {
    pattern: /^(.+) · (\$[\d,.]+) is waiting for Finance review\.$/,
    format: (name, amount) => `${name} · ${localizeUsd(amount)} finans incelemesini bekliyor.`,
  },
  {
    pattern: /^(.+) · (\$[\d,.]+) is awaiting Finance approval\.$/,
    format: (name, amount) => `${name} · ${localizeUsd(amount)} finans onayını bekliyor.`,
  },
  {
    pattern: /^(.+) · (\$[\d,.]+) is awaiting Finance review\.$/,
    format: (name, amount) => `${name} · ${localizeUsd(amount)} finans incelemesini bekliyor.`,
  },
  {
    pattern: /^(.+) · (\$[\d,.]+) has been pending for (.+)\.$/,
    format: (name, amount, age) => `${name} · ${localizeUsd(amount)} ${AGES[age] ?? age} süredir bekliyor.`,
  },
  {
    pattern: /^Finance approved the budget for (.+)\. Assign the delivery team\.$/,
    format: (name) => `Finance, ${name} için bütçeyi onayladı. Teslimat ekibini atayın.`,
  },
  // Workflow and delivery messages.
  {
    pattern: /^(.+) is fully delivered\.$/,
    format: (name) => `${name} tamamen teslim edildi.`,
  },
  {
    pattern: /^(.+) needs additional delivery work\.$/,
    format: (name) => `${name} için ek teslimat çalışması gerekiyor.`,
  },
  {
    pattern: /^(.+) is ready for Operations planning with (\d+) assignee\(s\)\.$/,
    format: (name, count) => `${name}, ${count} kişiyle Operations planlamasına hazır.`,
  },
  {
    pattern: /^(.+) moved to active\. (\d+) operational tasks are being tracked\.$/,
    format: (name, count) => `${name} aktif duruma geçti. ${count} operasyonel görev izleniyor.`,
  },
  {
    pattern: /^(.+) and (.+) are awaiting a People team decision\.$/,
    format: (first, second) => `${first} ve ${second} People ekibinin kararını bekliyor.`,
  },
  // Leave.
  {
    pattern: /^(\d+) day\(s\) of (\w+) leave is awaiting approval\.$/,
    format: (days, type) => `${days} gün ${LEAVE_TYPES[type] ?? type} izni onay bekliyor.`,
  },
  // Budget decision messages. The note is user-authored and stays verbatim.
  {
    pattern: /^(.+) was approved\. HR can now assign the team\.$/,
    format: (title) => `${title} onaylandı. HR artık ekibi atayabilir.`,
  },
  {
    pattern: /^(.+) was approved\. The expense can be processed\.$/,
    format: (title) => `${title} onaylandı. Masraf işlenebilir.`,
  },
  {
    pattern: /^(.+) was rejected\. (.+)$/,
    format: (title, note) => `${title} reddedildi. ${note}`,
  },
  // Seeded campaign and overdue-task messages.
  {
    pattern: /^(.+) finished (\d+)% under budget with (.+) influenced revenue\.$/,
    format: (name, percent, revenue) =>
      `${name} bütçenin %${percent} altında tamamlandı; ${revenue} etkilenen gelir.`,
  },
  {
    pattern: /^(.+) · (.+) is one day overdue\.$/,
    format: (key, title) => `${key} · ${title} bir gün gecikmiş.`,
  },
];

export type LocalizedNotification = {
  title: string;
  message: string;
};

export function localizeNotification({ title, message, risk }: Notification): LocalizedNotification {
  const templates = risk && RISK_MESSAGES[risk.rule];
  if (risk && templates) return { title: t(title), message: tCount(risk.count, ...templates) };
  if (getLocale() !== 'tr') return { title, message };
  const translatedTitle = t(title);
  for (const rule of TR_RULES) {
    const match = message.match(rule.pattern);
    if (match) return { title: translatedTitle, message: rule.format(...match.slice(1)) };
  }
  // Unknown system text falls back to an exact catalogue hit, then the source.
  return { title: translatedTitle, message: t(message) };
}
