import { z } from "zod";

export const emailSchema = z
  .string({ required_error: "error.required" })
  .trim()
  .toLowerCase()
  .min(3, "error.invalidEmail")
  .max(254, "error.invalidEmail")
  .email("error.invalidEmail");

export const passwordSchema = z
  .string({ required_error: "error.required" })
  .min(10, "error.passwordTooShort")
  .max(200, "error.outOfRange");

export const nameSchema = z.string().trim().min(2, "error.required").max(80, "error.outOfRange");
export const phoneSchema = z
  .string()
  .trim()
  .max(32)
  .regex(/^[+()\d\s.-]{6,32}$/, "error.invalidPhone");

const optionalText = (max = 2000) =>
  z
    .string()
    .trim()
    .max(max, "error.outOfRange")
    .optional()
    .transform((v) => (v === "" ? undefined : v));

export const registerGuideSchema = z
  .object({
    firstName: nameSchema,
    lastName: nameSchema,
    email: emailSchema,
    password: passwordSchema,
    confirmPassword: z.string(),
    phone: phoneSchema.optional().or(z.literal("")),
    terms: z.literal("on", { errorMap: () => ({ message: "error.termsRequired" }) }),
    marketing: z.string().optional(),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: "error.passwordMismatch",
    path: ["confirmPassword"],
  });

export const registerAgencySchema = z
  .object({
    firstName: nameSchema,
    lastName: nameSchema,
    email: emailSchema,
    password: passwordSchema,
    confirmPassword: z.string(),
    companyName: z.string().trim().min(2, "error.required").max(120, "error.outOfRange"),
    companyCountry: z.string().trim().length(2, "error.required"),
    phone: phoneSchema.optional().or(z.literal("")),
    terms: z.literal("on", { errorMap: () => ({ message: "error.termsRequired" }) }),
    marketing: z.string().optional(),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: "error.passwordMismatch",
    path: ["confirmPassword"],
  });

export const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, "error.required"),
});

export const forgotPasswordSchema = z.object({ email: emailSchema });

export const resetPasswordSchema = z
  .object({
    token: z.string().min(10),
    password: passwordSchema,
    confirmPassword: z.string(),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: "error.passwordMismatch",
    path: ["confirmPassword"],
  });

export const contactSchema = z.object({
  name: z.string().trim().min(2, "error.required").max(120),
  email: emailSchema,
  subject: z.string().trim().min(3, "error.required").max(160),
  message: z.string().trim().min(20, "error.required").max(4000, "error.outOfRange"),
  consent: z.literal("on", { errorMap: () => ({ message: "error.termsRequired" }) }),
});

/* ------------------------------- Guide profile --------------------------- */

const guideTypes = [
  "LICENSED_GUIDE",
  "TOUR_LEADER",
  "LOCAL_GUIDE",
  "DRIVER_GUIDE",
  "LOCAL_EXPERT",
] as const;

export const guideBasicsSchema = z.object({
  displayName: z.string().trim().min(2, "error.required").max(120),
  headline: optionalText(160),
  professionalTitle: optionalText(120),
  phone: phoneSchema.optional().or(z.literal("")),
  baseCityId: z.string().trim().min(1, "error.required"),
  guideType: z.enum(guideTypes, { errorMap: () => ({ message: "error.required" }) }),
});

export const guideExperienceSchema = z.object({
  yearsExperience: z.coerce.number().int().min(0, "error.outOfRange").max(70, "error.outOfRange"),
  bio: z.string().trim().min(60, "error.required").max(4000, "error.outOfRange"),
  maxGroupSize: z.coerce.number().int().min(1, "error.outOfRange").max(500).optional(),
  portfolio: optionalText(1000),
});

export const guidePricingSchema = z
  .object({
    dailyRateCents: z.coerce.number().int().min(1000, "error.outOfRange").max(500_000, "error.outOfRange"),
    halfDayRateCents: z.coerce.number().int().min(0).max(500_000).optional(),
    hourlyRateCents: z.coerce.number().int().min(0).max(100_000).optional(),
  })
  .refine(
    (data) => !data.halfDayRateCents || data.halfDayRateCents < data.dailyRateCents,
    { message: "error.outOfRange", path: ["halfDayRateCents"] },
  );

/* --------------------------------- Listings ------------------------------ */

export const listingSchema = z
  .object({
    title: z.string().trim().min(8, "error.required").max(160),
    countryCode: z.string().trim().length(2, "error.required"),
    cityId: z.string().trim().min(1, "error.required"),
    startDate: z.string().trim().min(10, "error.required"),
    endDate: z.string().trim().min(10, "error.required"),
    groupSize: z.coerce.number().int().min(1, "error.outOfRange").max(5000),
    dailyBudgetCents: z.coerce.number().int().min(1000, "error.outOfRange").max(1_000_000),
    guideType: z.enum(guideTypes).optional(),
    description: z.string().trim().min(40, "error.required").max(5000),
    requirements: optionalText(3000),
    applicationDeadline: z.string().trim().min(10, "error.required"),
    durationDays: z.coerce.number().int().refine((v) => [7, 14, 30].includes(v), "error.outOfRange"),
    languageCodes: z.array(z.string()).min(1, "error.required"),
    expertiseIds: z.array(z.string()).optional(),
  })
  .refine((d) => new Date(d.endDate) >= new Date(d.startDate), {
    message: "error.dateOrder",
    path: ["endDate"],
  })
  .refine((d) => new Date(d.applicationDeadline) <= new Date(d.startDate), {
    message: "error.dateOrder",
    path: ["applicationDeadline"],
  });

export const applicationSchema = z.object({
  listingId: z.string().min(1),
  coverMessage: z.string().trim().min(40, "error.required").max(3000),
  requestedRateCents: z.coerce.number().int().min(1000).max(1_000_000),
  confirmAvailability: z.literal("on", { errorMap: () => ({ message: "error.required" }) }),
});

export const offerSchema = z
  .object({
    guideProfileId: z.string().min(1),
    listingId: z.string().optional(),
    applicationId: z.string().optional(),
    destinationCityId: z.string().min(1, "error.required"),
    startDate: z.string().min(10, "error.required"),
    endDate: z.string().min(10, "error.required"),
    dailyRateCents: z.coerce.number().int().min(1000, "error.outOfRange").max(1_000_000),
    serviceDescription: z.string().trim().min(20, "error.required").max(4000),
    conditions: optionalText(2000),
    expiresAt: z.string().min(10, "error.required"),
  })
  .refine((d) => new Date(d.endDate) >= new Date(d.startDate), {
    message: "error.dateOrder",
    path: ["endDate"],
  });

export const reviewSchema = z.object({
  assignmentId: z.string().min(1),
  professionalism: z.coerce.number().int().min(1).max(5),
  punctuality: z.coerce.number().int().min(1).max(5),
  communication: z.coerce.number().int().min(1).max(5),
  languageSkill: z.coerce.number().int().min(1).max(5),
  localKnowledge: z.coerce.number().int().min(1).max(5),
  overall: z.coerce.number().int().min(1).max(5),
  comment: optionalText(2000),
});

export const availabilityBlockSchema = z
  .object({
    startDate: z.string().min(10, "error.required"),
    endDate: z.string().min(10, "error.required"),
    type: z.enum(["AVAILABLE", "UNAVAILABLE"]),
    note: optionalText(200),
  })
  .refine((d) => new Date(d.endDate) >= new Date(d.startDate), {
    message: "error.dateOrder",
    path: ["endDate"],
  });

export const documentUploadSchema = z.object({
  type: z.enum([
    "GUIDE_LICENSE",
    "PROFESSIONAL_ID",
    "CERTIFICATE",
    "EXPERIENCE_LETTER",
    "INSURANCE",
    "OTHER",
  ]),
  issuedBy: optionalText(160),
  expiresAt: optionalText(20),
});

/* ---------------------------------- Admin -------------------------------- */

export const countrySchema = z.object({
  code: z.string().trim().length(2).transform((v) => v.toUpperCase()),
  nameEn: z.string().trim().min(2).max(80),
  nameTr: z.string().trim().min(2).max(80),
});

export const citySchema = z.object({
  countryCode: z.string().length(2),
  nameEn: z.string().trim().min(2).max(80),
  nameTr: z.string().trim().min(2).max(80),
  slug: z
    .string()
    .trim()
    .min(2)
    .max(80)
    .regex(/^[a-z0-9-]+$/, "error.invalidInput"),
  aliases: z.string().optional(),
});

export const languageSchema = z.object({
  code: z.string().trim().min(2).max(8).regex(/^[a-z]{2}(-[A-Za-z]{2,4})?$/, "error.invalidInput"),
  nameNative: z.string().trim().min(2).max(60),
  nameEn: z.string().trim().min(2).max(60),
  nameTr: z.string().trim().min(2).max(60),
});

export const expertiseSchema = z.object({
  slug: z.string().trim().min(2).max(60).regex(/^[a-z0-9-]+$/, "error.invalidInput"),
  nameEn: z.string().trim().min(2).max(80),
  nameTr: z.string().trim().min(2).max(80),
});

export const teamMemberSchema = z.object({
  email: emailSchema,
  role: z.enum(["ADMIN", "OPERATIONS", "BOOKING", "STAFF"]),
});

export const companyProfileSchema = z.object({
  name: z.string().trim().min(2, "error.required").max(160),
  countryCode: z.string().length(2, "error.required"),
  cityId: z.string().optional(),
  registrationNumber: optionalText(60),
  website: optionalText(200),
  email: emailSchema,
  phone: phoneSchema.optional().or(z.literal("")),
  description: optionalText(3000),
  agencyType: z.enum(["TOUR_OPERATOR", "INCOMING_DMC", "GROUP_TRAVEL", "MICE", "CRUISE_EXCURSION", "CORPORATE", "OTHER"]),
  customerMarkets: optionalText(300),
});

export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, "error.required"),
    newPassword: passwordSchema,
    confirmPassword: z.string(),
  })
  .refine((d) => d.newPassword === d.confirmPassword, {
    message: "error.passwordMismatch",
    path: ["confirmPassword"],
  });

export type FormFieldErrors = Record<string, string>;
