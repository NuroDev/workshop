// ──────────────────────────────────────────
// User roles
// ──────────────────────────────────────────

export const USER_ROLES = ['owner', 'trainer', 'client'] as const;
export type UserRole = (typeof USER_ROLES)[number];

// ──────────────────────────────────────────
// Client status
// ──────────────────────────────────────────

export const CLIENT_STATUSES = ['active', 'inactive', 'archived'] as const;
export type ClientStatus = (typeof CLIENT_STATUSES)[number];

// ──────────────────────────────────────────
// Exercise enums
// ──────────────────────────────────────────

export const EXERCISE_CATEGORIES = [
	'band',
	'barbell',
	'bodyweight',
	'cable',
	'cardio',
	'dumbbell',
	'flexibility',
	'kettlebell',
	'machine',
	'olympic',
	'other',
	'plyometric',
	'strength',
] as const;
export type ExerciseCategory = (typeof EXERCISE_CATEGORIES)[number];

export const MUSCLE_GROUPS = [
	'abs',
	'back',
	'biceps',
	'calves',
	'chest',
	'forearms',
	'full_body',
	'glutes',
	'hamstrings',
	'hip_flexors',
	'lats',
	'obliques',
	'other',
	'quadriceps',
	'shoulders',
	'traps',
	'triceps',
] as const;
export type MuscleGroup = (typeof MUSCLE_GROUPS)[number];

export const EXERCISE_DIFFICULTIES = ['beginner', 'intermediate', 'advanced'] as const;
export type ExerciseDifficulty = (typeof EXERCISE_DIFFICULTIES)[number];

export const VIDEO_TYPES = ['upload', 'youtube', 'vimeo'] as const;
export type VideoType = (typeof VIDEO_TYPES)[number];

// ──────────────────────────────────────────
// Workout enums
// ──────────────────────────────────────────

export const WORKOUT_TYPES = [
	'cardio',
	'circuit',
	'custom',
	'flexibility',
	'hiit',
	'strength',
] as const;
export type WorkoutType = (typeof WORKOUT_TYPES)[number];

export const SECTION_TYPES = ['amrap', 'circuit', 'emom', 'normal', 'superset'] as const;
export type SectionType = (typeof SECTION_TYPES)[number];

// ──────────────────────────────────────────
// Session enums
// ──────────────────────────────────────────

export const SESSION_TYPES = ['assessment', 'group', 'one_on_one', 'online'] as const;
export type SessionType = (typeof SESSION_TYPES)[number];

export const SESSION_STATUSES = [
	'cancelled',
	'completed',
	'confirmed',
	'in_progress',
	'no_show',
	'scheduled',
] as const;
export type SessionStatus = (typeof SESSION_STATUSES)[number];

export const ATTENDEE_STATUSES = [
	'attended',
	'confirmed',
	'declined',
	'invited',
	'no_show',
] as const;
export type AttendeeStatus = (typeof ATTENDEE_STATUSES)[number];

// ──────────────────────────────────────────
// Tenant / control plane enums
// ──────────────────────────────────────────

export const TENANT_STATUSES = [
	'active',
	'deleted',
	'provisioning',
	'suspended',
] as const;
export type TenantStatus = (typeof TENANT_STATUSES)[number];

export const TENANT_PLANS = ['enterprise', 'pro', 'starter', 'trial'] as const;
export type TenantPlan = (typeof TENANT_PLANS)[number];

export const CUSTOM_DOMAIN_STATUSES = ['active', 'failed', 'pending'] as const;
export type CustomDomainStatus = (typeof CUSTOM_DOMAIN_STATUSES)[number];

// ──────────────────────────────────────────
// Gender
// ──────────────────────────────────────────

export const GENDERS = ['female', 'male', 'other', 'prefer_not_to_say'] as const;
export type Gender = (typeof GENDERS)[number];

// ──────────────────────────────────────────
// Progress photo angles
// ──────────────────────────────────────────

export const PHOTO_ANGLES = ['back', 'front', 'side_left', 'side_right'] as const;
export type PhotoAngle = (typeof PHOTO_ANGLES)[number];

// ──────────────────────────────────────────
// Payment enums
// ──────────────────────────────────────────

export const PAYMENT_PLAN_TYPES = ['one_off', 'package', 'recurring'] as const;
export type PaymentPlanType = (typeof PAYMENT_PLAN_TYPES)[number];

export const PAYMENT_PLAN_STATUSES = [
	'active',
	'cancelled',
	'completed',
	'past_due',
] as const;
export type PaymentPlanStatus = (typeof PAYMENT_PLAN_STATUSES)[number];

export const INVOICE_STATUSES = [
	'cancelled',
	'draft',
	'overdue',
	'paid',
	'sent',
] as const;
export type InvoiceStatus = (typeof INVOICE_STATUSES)[number];

// ──────────────────────────────────────────
// Messaging
// ──────────────────────────────────────────

export const CONVERSATION_TYPES = ['direct', 'group'] as const;
export type ConversationType = (typeof CONVERSATION_TYPES)[number];

// ──────────────────────────────────────────
// Macro target types
// ──────────────────────────────────────────

export const MACRO_TARGET_TYPES = ['rest', 'training'] as const;
export type MacroTargetType = (typeof MACRO_TARGET_TYPES)[number];
