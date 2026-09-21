import type { FactoryConfig } from './schemas/config';
import type { Classification, FactoryEvent, Reproduction } from './schemas/contracts';

export type {
	Classification,
	FactoryEvent,
	Fix,
	Reproduction,
} from './schemas/contracts';
export type Action = FactoryEvent['action'];

export interface Job extends FactoryEvent {
	baseSha: string;
	body: string;
	config: FactoryConfig;
	defaultBranch: string;
	fingerprint: string;
	startedAt: number;
	title: string;
}

export interface Preview {
	branch: string;
	delivery: string;
	packages: Array<{ name: string; url: string }>;
	sha: string;
	startedAt: number;
	status: 'ready' | 'pending' | 'published' | 'failed';
}

export interface ReproductionArtifact {
	expiresAt: number;
	key: string;
	url: string;
}

export interface FactoryState {
	active?: Job;
	classification?: Classification;
	commentId?: number;
	event?: FactoryEvent;
	message?: string;
	preview?: Preview;
	queue: Array<FactoryEvent>;
	reproduction?: Reproduction & {
		artifact?: ReproductionArtifact;
		approvedBy: string;
		baseSha: string;
		fingerprint: string;
	};
	seen: Array<string>;
}

/** Repository IDs survive renames, and issue/PR numbers share one namespace. */
export function getObjectName(
	event: Pick<FactoryEvent, 'repositoryId' | 'number'>,
): string {
	return `repo-${event.repositoryId}-issue-${event.number}`;
}
