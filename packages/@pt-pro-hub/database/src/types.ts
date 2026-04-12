// ──────────────────────────────────────────
// Control plane types
// ──────────────────────────────────────────

import type { customDomains } from './control-plane/custom-domains';
import type { tenants } from './control-plane/tenants';

export type Tenant = typeof tenants.$inferSelect;
export type InsertTenant = typeof tenants.$inferInsert;

export type CustomDomain = typeof customDomains.$inferSelect;
export type InsertCustomDomain = typeof customDomains.$inferInsert;

// ──────────────────────────────────────────
// Tenant types — auth
// ──────────────────────────────────────────

import type { account, passkey, session, user } from './tenant/users';

export type User = typeof user.$inferSelect;
export type InsertUser = typeof user.$inferInsert;

export type Session = typeof session.$inferSelect;
export type InsertSession = typeof session.$inferInsert;

export type Account = typeof account.$inferSelect;
export type InsertAccount = typeof account.$inferInsert;

export type Passkey = typeof passkey.$inferSelect;
export type InsertPasskey = typeof passkey.$inferInsert;

// ──────────────────────────────────────────
// Tenant types — domain
// ──────────────────────────────────────────

import type { clients } from './tenant/clients';
import type { exercises } from './tenant/exercises';
import type { sessionAttendees, sessions } from './tenant/sessions';
import type { tenantSettings } from './tenant/settings';
import type { workoutExercises, workoutSections, workouts } from './tenant/workouts';

export type Client = typeof clients.$inferSelect;
export type InsertClient = typeof clients.$inferInsert;

export type Exercise = typeof exercises.$inferSelect;
export type InsertExercise = typeof exercises.$inferInsert;

export type Workout = typeof workouts.$inferSelect;
export type InsertWorkout = typeof workouts.$inferInsert;

export type WorkoutSection = typeof workoutSections.$inferSelect;
export type InsertWorkoutSection = typeof workoutSections.$inferInsert;

export type WorkoutExercise = typeof workoutExercises.$inferSelect;
export type InsertWorkoutExercise = typeof workoutExercises.$inferInsert;

export type TrainingSession = typeof sessions.$inferSelect;
export type InsertTrainingSession = typeof sessions.$inferInsert;

export type SessionAttendee = typeof sessionAttendees.$inferSelect;
export type InsertSessionAttendee = typeof sessionAttendees.$inferInsert;

export type TenantSettings = typeof tenantSettings.$inferSelect;
export type InsertTenantSettings = typeof tenantSettings.$inferInsert;
