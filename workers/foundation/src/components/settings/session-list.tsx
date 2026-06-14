import { useNavigate } from '@tanstack/react-router';
import { type JSX, useState } from 'react';
import LogOutIcon from '~/assets/icons/logout.svg?react';
import MonitorIcon from '~/assets/icons/monitor.svg?react';
import { Button } from '~/components/ui/button';
import { authClient, signOut } from '~/lib/auth/client';

interface Session {
	createdAt: Date;
	expiresAt: Date;
	id: string;
	ipAddress?: string | null | undefined;
	token: string;
	userAgent?: string | null | undefined;
}

interface SessionListProps {
	currentToken: string | null;
	initialSessions: Array<Session>;
}

/**
 * Lists active sessions and allows revoking them, signing out when the
 * current session is revoked.
 */
export function SessionList({
	currentToken,
	initialSessions,
}: SessionListProps): JSX.Element {
	const navigate = useNavigate();

	const [error, setError] = useState<string>('');
	const [revoking, setRevoking] = useState<string | null>(null);
	const [sessions, setSessions] = useState<Array<Session>>(initialSessions);

	async function handleRevoke(token: string): Promise<void> {
		setError('');
		const isCurrentSession = token === currentToken;
		setRevoking(token);

		if (isCurrentSession) {
			await signOut();
			navigate({ to: '/' });
			return;
		}

		const result = await authClient.revokeSession({ token });
		setRevoking(null);

		if (result.error) {
			setError(result.error.message ?? 'Failed to revoke session');
			return;
		}

		setSessions((prev) => prev.filter((s) => s.token !== token));
	}

	if (sessions.length === 0)
		return <p className='text-text-muted text-sm'>No active sessions.</p>;

	return (
		<div className='space-y-2'>
			{error && <p className='text-danger text-sm'>{error}</p>}
			<ul className='space-y-2'>
				{sessions.map((session) => {
					const isCurrent = session.token === currentToken;
					const browser = parseBrowser(session.userAgent);

					return (
						<li
							className='border-border bg-surface-secondary h-16 rounded-lg border px-4 py-3'
							key={session.id}>
							<div className='flex items-center justify-between'>
								<div className='flex items-center gap-3'>
									<MonitorIcon />
									<div>
										<p className='text-text-primary flex items-center gap-2 text-sm font-medium'>
											{browser}
											{isCurrent && (
												<span className='bg-accent/10 text-accent rounded-full px-2 py-0.5 text-xs'>
													Current
												</span>
											)}
										</p>
										<div className='text-text-muted mt-0.5 flex gap-3 text-xs'>
											{session.ipAddress && (
												<span>{session.ipAddress}</span>
											)}
											<span>
												Created{' '}
												{new Date(
													session.createdAt,
												).toLocaleDateString()}
											</span>
										</div>
									</div>
								</div>
								<Button
									className='flex items-center gap-1'
									disabled={revoking === session.token}
									onClick={() => handleRevoke(session.token)}
									size='sm'
									variant='ghost'>
									<LogOutIcon className='h-3 w-3' />
									<span>
										{revoking === session.token
											? 'Revoking...'
											: 'Revoke'}
									</span>
								</Button>
							</div>
						</li>
					);
				})}
			</ul>
		</div>
	);
}

function parseBrowser(userAgent: string | null | undefined): string {
	if (!userAgent) return 'Unknown browser';

	if (userAgent.includes('Firefox')) return 'Firefox';
	if (userAgent.includes('Edg/')) return 'Edge';
	if (userAgent.includes('Chrome')) return 'Chrome';
	if (userAgent.includes('Safari')) return 'Safari';
	if (userAgent.includes('Opera') || userAgent.includes('OPR')) return 'Opera';

	return 'Unknown browser';
}
