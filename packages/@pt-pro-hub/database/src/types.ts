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
import type { habitLogs, habits } from './tenant/habits';
import type {
	conversationParticipants,
	conversations,
	messages,
} from './tenant/messages';
import type { notifications } from './tenant/notifications';
import type {
	dailyMacroLogs,
	macroTargets,
	mealItems,
	mealPlans,
	meals,
	supplements,
} from './tenant/nutrition';
import type { invoices, paymentPlans } from './tenant/payments';
import type {
	bodyMeasurements,
	exerciseLogs,
	personalRecords,
	progressPhotos,
} from './tenant/progress';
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

export type MacroTarget = typeof macroTargets.$inferSelect;
export type InsertMacroTarget = typeof macroTargets.$inferInsert;

export type DailyMacroLog = typeof dailyMacroLogs.$inferSelect;
export type InsertDailyMacroLog = typeof dailyMacroLogs.$inferInsert;

export type MealPlan = typeof mealPlans.$inferSelect;
export type InsertMealPlan = typeof mealPlans.$inferInsert;

export type Meal = typeof meals.$inferSelect;
export type InsertMeal = typeof meals.$inferInsert;

export type MealItem = typeof mealItems.$inferSelect;
export type InsertMealItem = typeof mealItems.$inferInsert;

export type Supplement = typeof supplements.$inferSelect;
export type InsertSupplement = typeof supplements.$inferInsert;

export type BodyMeasurement = typeof bodyMeasurements.$inferSelect;
export type InsertBodyMeasurement = typeof bodyMeasurements.$inferInsert;

export type ProgressPhoto = typeof progressPhotos.$inferSelect;
export type InsertProgressPhoto = typeof progressPhotos.$inferInsert;

export type ExerciseLog = typeof exerciseLogs.$inferSelect;
export type InsertExerciseLog = typeof exerciseLogs.$inferInsert;

export type PersonalRecord = typeof personalRecords.$inferSelect;
export type InsertPersonalRecord = typeof personalRecords.$inferInsert;

export type Habit = typeof habits.$inferSelect;
export type InsertHabit = typeof habits.$inferInsert;

export type HabitLog = typeof habitLogs.$inferSelect;
export type InsertHabitLog = typeof habitLogs.$inferInsert;

export type PaymentPlan = typeof paymentPlans.$inferSelect;
export type InsertPaymentPlan = typeof paymentPlans.$inferInsert;

export type Invoice = typeof invoices.$inferSelect;
export type InsertInvoice = typeof invoices.$inferInsert;

export type Conversation = typeof conversations.$inferSelect;
export type InsertConversation = typeof conversations.$inferInsert;

export type ConversationParticipant = typeof conversationParticipants.$inferSelect;
export type InsertConversationParticipant = typeof conversationParticipants.$inferInsert;

export type Message = typeof messages.$inferSelect;
export type InsertMessage = typeof messages.$inferInsert;

export type Notification = typeof notifications.$inferSelect;
export type InsertNotification = typeof notifications.$inferInsert;
