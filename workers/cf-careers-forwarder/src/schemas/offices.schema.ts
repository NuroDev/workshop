import { z } from 'zod';

const JobSchema = z.object({
	absolute_url: z.url(),
	id: z.int(),
	title: z.string().trim(),
});

const DepartmentSchema = z.object({
	jobs: z.array(JobSchema),
	name: z.string(),
});

const OfficeSchema = z.object({
	departments: z.array(DepartmentSchema),
	name: z.string(),
});

export const OfficesSchema = z.object({
	offices: z.array(OfficeSchema),
});

export type Offices = z.infer<typeof OfficesSchema>;
