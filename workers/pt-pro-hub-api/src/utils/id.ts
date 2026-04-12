import { nanoid } from 'nanoid';

const ID_PREFIXES = {
	attendee: 'att',
	client: 'cli',
	conversation: 'cnv',
	customDomain: 'dom',
	exercise: 'exe',
	habit: 'hab',
	invoice: 'inv',
	meal: 'mel',
	mealItem: 'mi',
	mealPlan: 'mp',
	measurement: 'msr',
	message: 'msg',
	paymentPlan: 'pp',
	photo: 'pho',
	programme: 'prg',
	record: 'pr',
	section: 'wks',
	session: 'bks',
	settings: 'set',
	tenant: 'ten',
	workout: 'wkt',
	workoutExercise: 'wke',
} as const;

type IdPrefix = keyof typeof ID_PREFIXES;

export function generateId(prefix: IdPrefix): string {
	return `${ID_PREFIXES[prefix]}_${nanoid()}`;
}
