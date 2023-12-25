interface NoteOGProps {
	title: string;
}

export const NoteOG = ({ title }: NoteOGProps) => (
	// <div
	// 	style={{ background: '#f7f8e8' }}
	// 	tw='w-full h-full flex items-center justify-center relative px-22'>
	// 	<div tw='w-[200px] h-[200px] flex rounded-3xl overflow-hidden'></div>

	// 	<div tw='pl-10 shrink flex'>
	// 		<div style={{ fontSize: '48px' }}>{title}</div>
	// 	</div>

	// 	<div tw='absolute right-[40px] bottom-[40px] flex items-center'>
	// 		<div tw='text-blue-600 text-3xl'>Dzmitry Kozhukh</div>
	// 		<div style={{ fontSize: '30px' }} tw='px-2 text-3xl'>
	// 			|
	// 		</div>
	// 		<div tw='text-3xl'>Blog</div>
	// 	</div>
	// </div>

	<div
		style={{
			height: '100%',
			width: '100%',
			display: 'flex',
			flexDirection: 'column',
			alignItems: 'center',
			justifyContent: 'center',
			backgroundColor: 'white',
		}}
	>
		<div tw='bg-gray-50 flex'>
			<div tw='flex flex-col md:flex-row w-full py-12 px-4 md:items-center justify-between p-8'>
				<h2 tw='flex flex-col text-3xl sm:text-4xl font-bold tracking-tight text-gray-900 text-left'>
					<span>Ready to dive in?</span>
					<span tw='text-indigo-600'>Start your free trial today.</span>
				</h2>
				<div tw='mt-8 flex md:mt-0'>
					<div tw='flex rounded-md shadow'>
						<a
							href='#'
							tw='flex items-center justify-center rounded-md border border-transparent bg-indigo-600 px-5 py-3 text-base font-medium text-white'
						>
							Get started
						</a>
					</div>
					<div tw='ml-3 flex rounded-md shadow'>
						<a
							href='#'
							tw='flex items-center justify-center rounded-md border border-transparent bg-white px-5 py-3 text-base font-medium text-indigo-600'
						>
							Learn more
						</a>
					</div>
				</div>
			</div>
		</div>
	</div>
);
