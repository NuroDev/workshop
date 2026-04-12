import {
	Link,
	Outlet,
	createFileRoute,
	redirect,
	useLocation,
} from '@tanstack/react-router';
import {
	Calendar,
	ClipboardList,
	Dumbbell,
	Home,
	LogOut,
	MessageSquare,
	Settings,
	Users,
	Utensils,
	Wallet,
} from 'lucide-react';
import { signOut } from '~/lib/auth/client';
import { cn } from '~/lib/cn';

export const Route = createFileRoute('/_protected')({
	beforeLoad: ({ context }) => {
		if (!context.session)
			throw redirect({
				to: '/login',
			});

		return {
			session: context.session,
		};
	},
	component: ProtectedLayout,
});

const NAV_ITEMS = [
	{ href: '/dashboard', icon: Home, label: 'Dashboard' },
	{ href: '/clients', icon: Users, label: 'Clients' },
	{ href: '/exercises', icon: Dumbbell, label: 'Exercises' },
	{ href: '/workouts', icon: ClipboardList, label: 'Workouts' },
	{ href: '/sessions', icon: Calendar, label: 'Sessions' },
	{ href: '/nutrition', icon: Utensils, label: 'Nutrition' },
	{ href: '/payments', icon: Wallet, label: 'Payments' },
	{ href: '/messages', icon: MessageSquare, label: 'Messages' },
	{ href: '/settings', icon: Settings, label: 'Settings' },
] as const;

function ProtectedLayout() {
	const location = useLocation();
	const { session } = Route.useRouteContext();

	return (
		<div className='flex min-h-screen'>
			{/* Sidebar */}
			<aside className='border-border bg-surface-secondary fixed top-0 left-0 flex h-full w-64 flex-col border-r'>
				<div className='border-border border-b p-6'>
					<h1 className='text-lg font-bold'>PT Pro Hub</h1>
				</div>

				<nav className='flex-1 space-y-1 p-3'>
					{NAV_ITEMS.map((item) => {
						const isActive =
							location.pathname === item.href ||
							location.pathname.startsWith(`${item.href}/`);

						return (
							<Link
								className={cn(
									'flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors',
									isActive
										? 'bg-accent-light text-accent'
										: 'text-text-secondary hover:bg-surface-tertiary hover:text-text-primary',
								)}
								key={item.href}
								to={item.href}>
								<item.icon size={18} />
								{item.label}
							</Link>
						);
					})}
				</nav>

				{/* User footer */}
				<div className='border-border border-t p-3'>
					<div className='mb-2 px-3 py-1'>
						<p className='truncate text-sm font-medium'>
							{session.user.name}
						</p>
						<p className='text-text-tertiary truncate text-xs'>
							{session.user.email}
						</p>
					</div>
					<button
						className='text-text-secondary hover:bg-surface-tertiary hover:text-text-primary flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors'
						onClick={() => signOut()}
						type='button'>
						<LogOut size={18} />
						Sign Out
					</button>
				</div>
			</aside>

			{/* Main content */}
			<main className='ml-64 flex-1 p-8'>
				<Outlet />
			</main>
		</div>
	);
}
