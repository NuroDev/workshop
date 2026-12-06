export interface BirthdayDate {
	/** 1-based day of the month (1 to 31). */
	day: number;
	/** 1-based month (1 = January, 12 = December). */
	month: number;
}

/**
 * Whether the given date falls on the birthday (visitor-local time), ignoring the year.
 */
export function isBirthday(date: Date, birthday: BirthdayDate): boolean {
	return date.getDate() === birthday.day && date.getMonth() + 1 === birthday.month;
}
