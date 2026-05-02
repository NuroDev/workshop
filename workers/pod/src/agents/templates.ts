import {
	Brain,
	Briefcase,
	Buildings,
	ChartBar,
	Compass,
	Crown,
	GearSix,
	Handshake,
	type Icon,
	Megaphone,
	PaintBrush,
	Receipt,
	ShieldCheck,
	Users,
	Vault,
	Wrench,
} from '@phosphor-icons/react';
import type { AgentRoleString } from '~/types';

import {
	CEO_PERSONA,
	CFO_PERSONA,
	CMO_PERSONA,
	COO_PERSONA,
	CTO_PERSONA,
	DATA_PERSONA,
	DESIGNER_PERSONA,
	ENGINEER_PERSONA,
	FINANCE_PERSONA,
	LEGAL_PERSONA,
	OPERATIONS_PERSONA,
	PEOPLE_PERSONA,
	PRODUCT_PERSONA,
	SALES_PERSONA,
	SUPPORT_PERSONA,
} from './prompts';

export interface AgentTemplate {
	/** Tailwind class for the role icon, e.g. `text-amber-400`. */
	accent: string;
	defaultModel: string;
	defaultName: string;
	description: string;
	icon: Icon;
	label: string;
	persona: string;
	role: AgentRoleString;
}

/**
 * Registry of role templates the operator can pick from when adding a new
 * agent. Keep ordered roughly by org-chart depth (C-suite first) so the
 * picker reads naturally.
 */
// Keys sorted alphabetically (oxlint sort-keys); see TEMPLATE_LIST for the
// display order in the picker.
export const AGENT_TEMPLATES: Record<AgentRoleString, AgentTemplate> = {
	ceo: {
		accent: 'text-amber-400',
		defaultModel: 'anthropic/claude-opus-4.7',
		defaultName: 'Ada',
		description: 'Decomposes operator intent into delegated work',
		icon: Crown,
		label: 'CEO',
		persona: CEO_PERSONA,
		role: 'ceo',
	},
	cfo: {
		accent: 'text-lime-300',
		defaultModel: 'anthropic/claude-opus-4.7',
		defaultName: 'Vera',
		description: 'Capital allocation, runway, financial model',
		icon: Vault,
		label: 'CFO',
		persona: CFO_PERSONA,
		role: 'cfo',
	},
	cmo: {
		accent: 'text-fuchsia-400',
		defaultModel: 'anthropic/claude-sonnet-4.6',
		defaultName: 'Mira',
		description: 'Marketing, positioning, copy, growth',
		icon: Megaphone,
		label: 'CMO',
		persona: CMO_PERSONA,
		role: 'cmo',
	},
	coo: {
		accent: 'text-slate-300',
		defaultModel: 'anthropic/claude-opus-4.7',
		defaultName: 'Owen',
		description: 'Execution, throughput, the operating cadence',
		icon: Buildings,
		label: 'COO',
		persona: COO_PERSONA,
		role: 'coo',
	},
	cto: {
		accent: 'text-cyan-400',
		defaultModel: 'anthropic/claude-opus-4.7',
		defaultName: 'Linus',
		description: 'Architecture, build-vs-buy, technical strategy',
		icon: GearSix,
		label: 'CTO',
		persona: CTO_PERSONA,
		role: 'cto',
	},
	data: {
		accent: 'text-teal-300',
		defaultModel: 'anthropic/claude-sonnet-4.6',
		defaultName: 'Dara',
		description: 'Metrics, analysis, instrumentation',
		icon: ChartBar,
		label: 'Data',
		persona: DATA_PERSONA,
		role: 'data',
	},
	designer: {
		accent: 'text-pink-400',
		defaultModel: 'anthropic/claude-sonnet-4.6',
		defaultName: 'Iris',
		description: 'Visual + interaction design, brand',
		icon: PaintBrush,
		label: 'Designer',
		persona: DESIGNER_PERSONA,
		role: 'designer',
	},
	engineer: {
		accent: 'text-emerald-400',
		defaultModel: 'anthropic/claude-sonnet-4.6',
		defaultName: 'Theo',
		description: 'Code, infra, technical analysis',
		icon: Brain,
		label: 'Engineer',
		persona: ENGINEER_PERSONA,
		role: 'engineer',
	},
	finance: {
		accent: 'text-lime-400',
		defaultModel: 'anthropic/claude-sonnet-4.6',
		defaultName: 'Felix',
		description: 'Budgets, forecasts, pricing math',
		icon: Receipt,
		label: 'Finance',
		persona: FINANCE_PERSONA,
		role: 'finance',
	},
	legal: {
		accent: 'text-violet-400',
		defaultModel: 'anthropic/claude-sonnet-4.6',
		defaultName: 'Lex',
		description: 'Contracts, terms, privacy, risk',
		icon: ShieldCheck,
		label: 'Legal',
		persona: LEGAL_PERSONA,
		role: 'legal',
	},
	operations: {
		accent: 'text-sky-400',
		defaultModel: 'anthropic/claude-sonnet-4.6',
		defaultName: 'Otto',
		description: 'Vendors, internal tooling, processes',
		icon: Wrench,
		label: 'Operations',
		persona: OPERATIONS_PERSONA,
		role: 'operations',
	},
	people: {
		accent: 'text-rose-300',
		defaultModel: 'anthropic/claude-sonnet-4.6',
		defaultName: 'Hana',
		description: 'Hiring, performance, comp, culture',
		icon: Users,
		label: 'People',
		persona: PEOPLE_PERSONA,
		role: 'people',
	},
	product: {
		accent: 'text-indigo-400',
		defaultModel: 'anthropic/claude-sonnet-4.6',
		defaultName: 'Pria',
		description: 'What gets built and why',
		icon: Compass,
		label: 'Product',
		persona: PRODUCT_PERSONA,
		role: 'product',
	},
	sales: {
		accent: 'text-orange-400',
		defaultModel: 'anthropic/claude-sonnet-4.6',
		defaultName: 'Reno',
		description: 'Outbound, qualification, demos, closes',
		icon: Handshake,
		label: 'Sales',
		persona: SALES_PERSONA,
		role: 'sales',
	},
	support: {
		accent: 'text-teal-400',
		defaultModel: 'anthropic/claude-haiku-4.5',
		defaultName: 'Sam',
		description: 'Customer questions, complaints, triage',
		icon: Briefcase,
		label: 'Support',
		persona: SUPPORT_PERSONA,
		role: 'support',
	},
};

// Display order for the picker — C-suite first, then function leads,
// then specialists. Distinct from the keys above (which are alphabetised
// for the lint rule).
export const TEMPLATE_LIST: ReadonlyArray<AgentTemplate> = [
	AGENT_TEMPLATES.ceo,
	AGENT_TEMPLATES.coo,
	AGENT_TEMPLATES.cto,
	AGENT_TEMPLATES.cmo,
	AGENT_TEMPLATES.cfo,
	AGENT_TEMPLATES.product,
	AGENT_TEMPLATES.engineer,
	AGENT_TEMPLATES.designer,
	AGENT_TEMPLATES.data,
	AGENT_TEMPLATES.sales,
	AGENT_TEMPLATES.operations,
	AGENT_TEMPLATES.people,
	AGENT_TEMPLATES.support,
	AGENT_TEMPLATES.finance,
	AGENT_TEMPLATES.legal,
];
