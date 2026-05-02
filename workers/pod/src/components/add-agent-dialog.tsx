import { Plus, X } from '@phosphor-icons/react';
import { useEffect, useState } from 'react';
import { AGENT_TEMPLATES, TEMPLATE_LIST } from '~/agents/templates';
import { useCreateAgent } from '~/hooks/use-agent-mutations';
import type { AgentRoleString, AgentSummary } from '~/types';

export interface AddAgentDialogProps {
	agents: ReadonlyArray<AgentSummary>;
	/** Pre-select a role when the dialog opens — used by the empty-pod CTA. */
	initialRole?: AgentRoleString | null;
	onClose: () => void;
	open: boolean;
}

/**
 * Floating modal that lets the operator pick a role template and spawn a
 * new agent. The default reporting parent is the CEO (or whichever agent
 * has no parent of its own); operator can change it before submitting.
 */
export function AddAgentDialog({
	agents,
	initialRole = null,
	onClose,
	open,
}: AddAgentDialogProps) {
	const create = useCreateAgent();
	const [selectedRole, setSelectedRole] = useState<string | null>(null);
	const [name, setName] = useState('');
	const [parentId, setParentId] = useState<string>('');

	const defaultParent = agents.find((a) => a.parentAgentId === null) ?? agents[0];

	useEffect(() => {
		if (!open) {
			setSelectedRole(null);
			setName('');
			setParentId('');
			create.reset();
		} else {
			if (initialRole && !selectedRole) {
				setSelectedRole(initialRole);
				if (!name) setName(AGENT_TEMPLATES[initialRole].defaultName);
			}
			if (defaultParent && parentId === '') {
				setParentId(defaultParent.id);
			}
		}
	}, [open, defaultParent, parentId, create, initialRole, selectedRole, name]);

	if (!open) return null;

	const template = TEMPLATE_LIST.find((t) => t.role === selectedRole);

	async function submit() {
		if (!template) return;
		await create.mutateAsync({
			name: name.trim() || undefined,
			parentAgentId: parentId || null,
			role: template.role,
		});
		onClose();
	}

	return (
		<div
			role='dialog'
			aria-modal='true'
			aria-labelledby='add-agent-title'
			className='fixed inset-0 z-40 flex items-center justify-center bg-neutral-950/70 backdrop-blur-sm'
			onKeyDown={(e) => e.key === 'Escape' && onClose()}>
			<button
				type='button'
				aria-label='Close dialog'
				className='absolute inset-0 cursor-default'
				onClick={onClose}
			/>
			<div className='relative w-full max-w-2xl rounded-xl border border-neutral-800 bg-neutral-900/95 p-6 shadow-2xl backdrop-blur'>
				<button
					type='button'
					aria-label='Close'
					onClick={onClose}
					className='absolute top-4 right-4 rounded-md p-1 text-neutral-500 hover:bg-neutral-800 hover:text-neutral-100'>
					<X className='h-4 w-4' />
				</button>

				<h2
					id='add-agent-title'
					className='text-lg font-semibold text-neutral-100'>
					Add an agent
				</h2>
				<p className='mt-1 text-sm text-neutral-400'>
					Pick a role to start from. You can edit the name + persona after the
					agent is created.
				</p>

				<div className='mt-5 grid grid-cols-2 gap-2'>
					{TEMPLATE_LIST.map((tmpl) => {
						const Icon = tmpl.icon;
						const active = selectedRole === tmpl.role;
						return (
							<button
								key={tmpl.role}
								type='button'
								onClick={() => {
									setSelectedRole(tmpl.role);
									if (!name) setName(tmpl.defaultName);
								}}
								className={[
									'flex items-start gap-3 rounded-lg border p-3 text-left transition',
									active
										? 'border-neutral-600 bg-neutral-800/60'
										: 'border-neutral-800 bg-neutral-950/40 hover:border-neutral-700',
								].join(' ')}>
								<Icon
									weight='fill'
									className={`mt-0.5 h-5 w-5 ${tmpl.accent}`}
								/>
								<div className='min-w-0'>
									<p className='text-sm font-medium text-neutral-100'>
										{tmpl.label}
									</p>
									<p className='mt-0.5 text-xs text-neutral-500'>
										{tmpl.description}
									</p>
								</div>
							</button>
						);
					})}
				</div>

				{template && (
					<div className='mt-5 grid grid-cols-2 gap-3'>
						<label className='flex flex-col gap-1 text-xs text-neutral-400'>
							<span>Name</span>
							<input
								type='text'
								value={name}
								onChange={(e) => setName(e.target.value)}
								placeholder={template.defaultName}
								className='rounded-md border border-neutral-700 bg-neutral-950 px-3 py-2 text-sm text-neutral-100 focus:border-neutral-500 focus:outline-none'
							/>
						</label>
						<label className='flex flex-col gap-1 text-xs text-neutral-400'>
							<span>Reports to</span>
							<select
								value={parentId}
								onChange={(e) => setParentId(e.target.value)}
								className='rounded-md border border-neutral-700 bg-neutral-950 px-3 py-2 text-sm text-neutral-100 focus:border-neutral-500 focus:outline-none'>
								<option value=''>— no manager (root) —</option>
								{agents.map((a) => (
									<option
										key={a.id}
										value={a.id}>
										{a.name} ({a.role.toUpperCase()})
									</option>
								))}
							</select>
						</label>
						<p className='col-span-2 font-mono text-[11px] text-neutral-500'>
							{template.defaultModel}
						</p>
					</div>
				)}

				{create.error && (
					<p className='mt-3 rounded-md border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-300'>
						{create.error.message}
					</p>
				)}

				<div className='mt-5 flex justify-end gap-2'>
					<button
						type='button'
						onClick={onClose}
						className='rounded-md border border-neutral-700 px-3 py-2 text-sm text-neutral-300 hover:bg-neutral-800'>
						Cancel
					</button>
					<button
						type='button'
						disabled={!template || create.isPending}
						onClick={submit}
						className='inline-flex items-center gap-1.5 rounded-md bg-neutral-100 px-3 py-2 text-sm font-medium text-neutral-900 hover:bg-neutral-200 disabled:opacity-50'>
						<Plus className='h-4 w-4' />
						{create.isPending ? 'Adding…' : 'Add agent'}
					</button>
				</div>
			</div>
		</div>
	);
}
