/**
 * GuideHub seed.
 *
 * Two stages:
 *   - reference (default): countries, cities, languages, expertise, plans,
 *     promotion and platform settings. Safe to run against production.
 *   - demo (`--demo` or SEED_DEMO=true): users, guides, agencies, listings,
 *     applications, offers, assignments, reviews and notifications. Never run
 *     this stage against a production database.
 *
 * Both stages are idempotent: reference uses upserts, demo is guarded by
 * `seed.demo.version` (the legacy `seed.version` key also counts as present).
 * Demo password for every seeded account: GuideHubDemo1!
 */
import { mkdir, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { PrismaClient } from "@prisma/client";
import { hashPassword } from "../src/lib/auth/password";
import { addDays, startOfUtcDay, toIsoDate } from "../src/lib/dates";

const prisma = new PrismaClient();
const DEMO_PASSWORD = "GuideHubDemo1!";
const now = startOfUtcDay(new Date());
const future = (days: number) => addDays(now, days);
const past = (days: number) => addDays(now, -days);

type SeedCity = { slug: string; en: string; tr: string; aliases?: string[] };

const COUNTRIES: { code: string; en: string; tr: string; cities: SeedCity[] }[] = [
  {
    code: "FI",
    en: "Finland",
    tr: "Finlandiya",
    cities: [
      { slug: "helsinki", en: "Helsinki", tr: "Helsinki" },
      { slug: "rovaniemi", en: "Rovaniemi", tr: "Rovaniemi", aliases: ["Lapland", "Laponya"] },
      { slug: "turku", en: "Turku", tr: "Turku" },
    ],
  },
  {
    code: "EE",
    en: "Estonia",
    tr: "Estonya",
    cities: [{ slug: "tallinn", en: "Tallinn", tr: "Tallinn" }, { slug: "tartu", en: "Tartu", tr: "Tartu" }],
  },
  {
    code: "LV",
    en: "Latvia",
    tr: "Letonya",
    cities: [{ slug: "riga", en: "Riga", tr: "Riga" }],
  },
  {
    code: "LT",
    en: "Lithuania",
    tr: "Litvanya",
    cities: [{ slug: "vilnius", en: "Vilnius", tr: "Vilnius" }, { slug: "kaunas", en: "Kaunas", tr: "Kaunas" }],
  },
  {
    code: "SE",
    en: "Sweden",
    tr: "İsveç",
    cities: [{ slug: "stockholm", en: "Stockholm", tr: "Stockholm" }, { slug: "gothenburg", en: "Gothenburg", tr: "Göteborg" }],
  },
  {
    code: "PL",
    en: "Poland",
    tr: "Polonya",
    cities: [{ slug: "krakow", en: "Kraków", tr: "Krakov" }, { slug: "warsaw", en: "Warsaw", tr: "Varşova" }],
  },
  {
    code: "CZ",
    en: "Czech Republic",
    tr: "Çekya",
    cities: [{ slug: "prague", en: "Prague", tr: "Prag" }],
  },
  {
    code: "TR",
    en: "Türkiye",
    tr: "Türkiye",
    cities: [
      { slug: "istanbul", en: "Istanbul", tr: "İstanbul" },
      { slug: "antalya", en: "Antalya", tr: "Antalya" },
      { slug: "izmir", en: "Izmir", tr: "İzmir" },
    ],
  },
];

const LANGUAGES = [
  { code: "tr", native: "Türkçe", en: "Turkish", tr: "Türkçe" },
  { code: "en", native: "English", en: "English", tr: "İngilizce" },
  { code: "fi", native: "Suomi", en: "Finnish", tr: "Fince" },
  { code: "ru", native: "Русский", en: "Russian", tr: "Rusça" },
  { code: "de", native: "Deutsch", en: "German", tr: "Almanca" },
  { code: "pl", native: "Polski", en: "Polish", tr: "Lehçe" },
  { code: "sv", native: "Svenska", en: "Swedish", tr: "İsveççe" },
  { code: "no", native: "Norsk", en: "Norwegian", tr: "Norveççe" },
  { code: "da", native: "Dansk", en: "Danish", tr: "Danca" },
  { code: "lv", native: "Latviešu", en: "Latvian", tr: "Letonca" },
  { code: "lt", native: "Lietuvių", en: "Lithuanian", tr: "Litvanca" },
  { code: "et", native: "Eesti", en: "Estonian", tr: "Estonca" },
];

const EXPERTISE = [
  { slug: "cultural-tours", en: "Cultural tours", tr: "Kültür turları" },
  { slug: "nature-lapland", en: "Nature and Lapland", tr: "Doğa ve Lapland" },
  { slug: "city-tours", en: "City tours", tr: "Şehir turları" },
  { slug: "gastronomy", en: "Gastronomy", tr: "Gastronomi" },
  { slug: "cruise-port", en: "Cruise and port excursions", tr: "Kruvaziyer ve liman turları" },
  { slug: "mice", en: "MICE and conferences", tr: "MICE ve konferans" },
  { slug: "adventure", en: "Adventure tourism", tr: "Macera turizmi" },
  { slug: "winter", en: "Winter tours", tr: "Kış turları" },
  { slug: "historical", en: "Historical tours", tr: "Tarih turları" },
  { slug: "museum", en: "Museum tours", tr: "Müze turları" },
  { slug: "corporate", en: "Corporate travel", tr: "Kurumsal seyahat" },
];

function minimalPdf(text: string): Buffer {
  const escaped = text.replace(/[()\\]/g, " ");
  const content = `BT /F1 16 Tf 56 780 Td (${escaped}) Tj ET`;
  return Buffer.from(
    `%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj\n3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 595 842]/Resources<</Font<</F1 5 0 R>>>>/Contents 4 0 R>>endobj\n4 0 obj<</Length ${content.length}>>stream\n${content}\nendstream\nendobj\n5 0 obj<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF`,
    "utf8",
  );
}

async function createDemoDocument(guideProfileId: string, ownerId: string, type: "GUIDE_LICENSE" | "CERTIFICATE", label: string, status: "PENDING" | "APPROVED") {
  const dir = resolve(process.cwd(), "storage/private/demo");
  await mkdir(dir, { recursive: true });
  const key = `private/demo/${type.toLowerCase()}-${guideProfileId}.pdf`;
  const buffer = minimalPdf(`GuideHub demonstration document: ${label}`);
  await writeFile(resolve(process.cwd(), "storage", key), buffer);

  const file = await prisma.fileObject.create({
    data: {
      storageKey: key,
      originalName: `${label}.pdf`,
      mimeType: "application/pdf",
      sizeBytes: buffer.length,
      visibility: "PRIVATE",
      purpose: "guide_document",
      ownerUserId: ownerId,
    },
  });

  const expires = type === "GUIDE_LICENSE" ? future(500) : null;
  return prisma.guideDocument.create({
    data: {
      guideProfileId,
      fileId: file.id,
      type,
      status,
      issuedBy: type === "GUIDE_LICENSE" ? "Finnish National Agency for Education" : "GuideHub Academy",
      expiresAt: expires,
      reviewedAt: status === "APPROVED" ? past(5) : null,
      reviewNotes: status === "APPROVED" ? "Document verified against the issuing registry." : null,
    },
  });
}

async function main() {
  const mode = process.argv.includes("--demo") || process.env.SEED_DEMO === "true" ? "demo" : "reference";
  console.log(mode === "demo" ? "Seeding reference + demo data…" : "Seeding reference data…");

  // ---------------------------------------------------------------- settings
  await prisma.platformSetting.createMany({
    data: [
      { key: "seed.reference.version", value: { version: 1, seededAt: new Date().toISOString() } },
      {
        key: "listing.durations",
        value: [7, 14, 30],
        description: "Allowed listing publication durations in days.",
      },
    ],
    skipDuplicates: true,
  });

  // ------------------------------------------------------------ reference data
  for (const country of COUNTRIES) {
    await prisma.country.upsert({
      where: { code: country.code },
      update: { nameEn: country.en, nameTr: country.tr },
      create: { code: country.code, nameEn: country.en, nameTr: country.tr },
    });
    for (const city of country.cities) {
      await prisma.city.upsert({
        where: { countryCode_slug: { countryCode: country.code, slug: city.slug } },
        update: { nameEn: city.en, nameTr: city.tr, aliases: city.aliases ?? [] },
        create: {
          countryCode: country.code,
          slug: city.slug,
          nameEn: city.en,
          nameTr: city.tr,
          aliases: city.aliases ?? [],
        },
      });
    }
  }

  for (const [index, language] of LANGUAGES.entries()) {
    await prisma.language.upsert({
      where: { code: language.code },
      update: { nameNative: language.native, nameEn: language.en, nameTr: language.tr },
      create: { code: language.code, nameNative: language.native, nameEn: language.en, nameTr: language.tr, sortOrder: index },
    });
  }

  for (const [index, category] of EXPERTISE.entries()) {
    await prisma.expertiseCategory.upsert({
      where: { slug: category.slug },
      update: { nameEn: category.en, nameTr: category.tr },
      create: { slug: category.slug, nameEn: category.en, nameTr: category.tr, sortOrder: index },
    });
  }

  const city = async (slug: string) => {
    const found = await prisma.city.findFirst({ where: { slug } });
    if (!found) throw new Error(`Missing city ${slug}`);
    return found;
  };
  const language = async (code: string) => {
    const found = await prisma.language.findUnique({ where: { code } });
    if (!found) throw new Error(`Missing language ${code}`);
    return found;
  };
  const expertise = async (slug: string) => {
    const found = await prisma.expertiseCategory.findUnique({ where: { slug } });
    if (!found) throw new Error(`Missing category ${slug}`);
    return found;
  };

  // -------------------------------------------------------------------- plans
  const starter = await prisma.subscriptionPlan.upsert({
    where: { code: "guide_starter" },
    update: {},
    create: {
      code: "guide_starter",
      audience: "GUIDE",
      nameEn: "Guide Starter",
      nameTr: "Rehber Başlangıç",
      descriptionEn: "Create a profile, submit verification and apply to three listings per month.",
      descriptionTr: "Profil oluşturun, doğrulama gönderin ve ayda üç ilana başvurun.",
      priceMonthlyCents: 0,
      applicationLimit: 3,
      sortOrder: 1,
      features: ["Profile and verification", "Basic messaging", "3 applications / month"],
    },
  });
  const pro = await prisma.subscriptionPlan.upsert({
    where: { code: "guide_pro" },
    update: {},
    create: {
      code: "guide_pro",
      audience: "GUIDE",
      nameEn: "Guide Pro",
      nameTr: "Rehber Pro",
      descriptionEn: "Unlimited applications, visibility in every destination and priority messaging.",
      descriptionTr: "Sınırsız başvuru, tüm destinasyonlarda görünürlük ve öncelikli mesajlaşma.",
      priceMonthlyCents: 1900,
      applicationLimit: null,
      prioritySupport: true,
      sortOrder: 2,
      features: ["Unlimited applications", "All destinations", "Profile statistics", "Pro badge"],
    },
  });
  await prisma.subscriptionPlan.upsert({
    where: { code: "guide_featured" },
    update: {},
    create: {
      code: "guide_featured",
      audience: "GUIDE",
      nameEn: "Guide Featured",
      nameTr: "Rehber Öne Çıkan",
      descriptionEn: "Enhanced placement and featured visibility, in addition to Guide Pro.",
      descriptionTr: "Guide Pro'ya ek olarak gelişmiş sıralama ve öne çıkan görünürlük.",
      priceMonthlyCents: 2900,
      applicationLimit: null,
      featuredPlacement: true,
      prioritySupport: true,
      isAddOn: true,
      sortOrder: 3,
      features: ["Everything in Pro", "Featured placement", "Enhanced visibility"],
    },
  });
  const agencyStandard = await prisma.subscriptionPlan.upsert({
    where: { code: "agency_standard" },
    update: {},
    create: {
      code: "agency_standard",
      audience: "AGENCY",
      nameEn: "Agency Standard",
      nameTr: "Acente Standard",
      descriptionEn: "Guide search, listings and application management with a 15% platform commission.",
      descriptionTr: "Rehber arama, ilan ve başvuru yönetimi, %15 platform komisyonu ile.",
      priceMonthlyCents: 0,
      commissionRateBp: 1500,
      messagingLimit: 50,
      sortOrder: 1,
      features: ["Guide search", "Job listings", "50 messages / month", "15% commission"],
    },
  });
  await prisma.subscriptionPlan.upsert({
    where: { code: "agency_pro" },
    update: {},
    create: {
      code: "agency_pro",
      audience: "AGENCY",
      nameEn: "Agency Pro",
      nameTr: "Acente Pro",
      descriptionEn: "Unlimited search and messaging, priority support and a reduced 10% commission.",
      descriptionTr: "Sınırsız arama ve mesajlaşma, öncelikli destek ve %10 indirimli komisyon.",
      priceMonthlyCents: 4900,
      commissionRateBp: 1000,
      messagingLimit: null,
      prioritySupport: true,
      sortOrder: 2,
      features: ["Unlimited search", "Unlimited messaging", "Priority support", "10% commission"],
    },
  });

  await prisma.promotion.upsert({
    where: { code: "first200" },
    update: {},
    create: {
      code: "first200",
      name: "First 200 guides",
      capacity: 200,
      startsAt: past(30),
      endsAt: future(365),
      planCode: "guide_pro",
      durationDays: 365,
      isActive: true,
    },
  });

  if (mode === "reference") {
    console.log("Reference seed complete (countries, cities, languages, expertise, plans, promotion, settings).");
    return;
  }

  const demoExisting =
    (await prisma.platformSetting.findUnique({ where: { key: "seed.demo.version" } })) ??
    (await prisma.platformSetting.findUnique({ where: { key: "seed.version" } }));
  if (demoExisting) {
    console.log("Demo data already present; reference data was refreshed. Delete the demo rows to seed them again.");
    return;
  }

  // ------------------------------------------------------------------- users
  const passwordHash = await hashPassword(DEMO_PASSWORD);

  async function makeUser(input: {
    email: string;
    role: "GUIDE" | "AGENCY" | "ADMIN";
    firstName: string;
    lastName: string;
    phone?: string;
    locale?: string;
  }) {
    return prisma.user.upsert({
      where: { email: input.email },
      update: {},
      create: {
        email: input.email,
        passwordHash,
        role: input.role,
        firstName: input.firstName,
        lastName: input.lastName,
        phone: input.phone ?? null,
        locale: input.locale ?? "en",
        emailVerifiedAt: past(20),
        notificationPreference: { create: { emailEnabled: false, marketingOptIn: false } },
      },
    });
  }

  const admin = await makeUser({
    email: "admin@demo.guidehub.fi",
    role: "ADMIN",
    firstName: "Platform",
    lastName: "Administrator",
    locale: "en",
  });

  const guidesSeed = [
    {
      email: "aino@demo.guidehub.fi",
      firstName: "Aino",
      lastName: "Virtanen",
      citySlug: "helsinki",
      headline: "Licensed Helsinki city guide and archipelago specialist",
      title: "Licensed tour guide (FKF)",
      type: "LICENSED_GUIDE" as const,
      years: 12,
      daily: 32000,
      halfDay: 19000,
      group: 25,
      languages: [
        ["fi", "NATIVE"],
        ["en", "FLUENT"],
        ["sv", "PROFESSIONAL"],
        ["de", "INTERMEDIATE"],
      ],
      expertise: ["city-tours", "cultural-tours", "museum-tours", "archipelago"],
      destinations: ["helsinki", "turku"],
      bio: "I am a licensed Helsinki guide with twelve years of experience guiding cultural, architectural and design-focused city tours. I work with international agencies on multi-day programmes and know how to keep a group moving without losing the story. My specialities are Helsinki's architecture, the Suomenlinna sea fortress and the archipelago.",
      status: "APPROVED" as const,
      badges: ["VERIFIED_PROFILE", "LICENSED_GUIDE"] as const,
      featured: true,
      verified: true,
    },
    {
      email: "mikko@demo.guidehub.fi",
      firstName: "Mikko",
      lastName: "Laine",
      citySlug: "rovaniemi",
      headline: "Lapland nature guide, winter programmes and photography tours",
      title: "Wilderness and aurora guide",
      type: "LOCAL_EXPERT" as const,
      years: 9,
      daily: 42000,
      halfDay: 25000,
      group: 12,
      languages: [
        ["fi", "NATIVE"],
        ["en", "FLUENT"],
        ["de", "PROFESSIONAL"],
      ],
      expertise: ["nature-lapland", "winter", "adventure"],
      destinations: ["rovaniemi"],
      bio: "Based in Rovaniemi, I lead winter nature programmes: aurora hunts, snowshoe treks and forest photography walks. I hold a wilderness first-aid certificate and work with small groups, typically 8 to 12 guests. Agencies use me for guests who want a calm, well-briefed nature experience rather than a motorised safari.",
      status: "APPROVED" as const,
      badges: ["VERIFIED_PROFILE", "LOCAL_EXPERT"] as const,
      featured: false,
      verified: true,
    },
    {
      email: "elif@demo.guidehub.fi",
      firstName: "Elif",
      lastName: "Yılmaz",
      citySlug: "istanbul",
      headline: "Istanbul historian and licensed cultural guide",
      title: "Licensed tour guide",
      type: "LICENSED_GUIDE" as const,
      years: 9,
      daily: 25000,
      group: 30,
      languages: [
        ["tr", "NATIVE"],
        ["en", "FLUENT"],
      ],
      expertise: ["historical", "cultural-tours", "gastronomy"],
      destinations: ["istanbul"],
      bio: "I guide historical and culinary programmes in Istanbul, from the Sultanahmet peninsula to neighbourhood food walks in Kadıköy. I hold a national guide licence and a degree in art history, and I regularly work with European group operators who need a guide comfortable with both academic depth and practical logistics.",
      status: "APPROVED" as const,
      badges: ["VERIFIED_PROFILE", "LICENSED_GUIDE"] as const,
      featured: true,
      verified: true,
    },
    {
      email: "jonas@demo.guidehub.fi",
      firstName: "Jonas",
      lastName: "Petrauskas",
      citySlug: "vilnius",
      headline: "Baltic tour leader for multi-country group programmes",
      title: "Tour leader",
      type: "TOUR_LEADER" as const,
      years: 6,
      daily: 21000,
      group: 45,
      languages: [
        ["lt", "NATIVE"],
        ["en", "FLUENT"],
        ["pl", "PROFESSIONAL"],
        ["ru", "INTERMEDIATE"],
      ],
      expertise: ["cultural-tours", "historical", "mice"],
      destinations: ["vilnius", "kaunas", "riga"],
      bio: "I work as a tour leader across Lithuania, Latvia and Estonia for cultural group series. My role covers logistics, local introductions and evening briefings, and I am used to coordinating with local step-on guides. My licence documents are currently in review.",
      status: "PENDING" as const,
      badges: [] as const,
      featured: false,
      verified: false,
    },
    {
      email: "sofia@demo.guidehub.fi",
      firstName: "Sofia",
      lastName: "Berg",
      citySlug: "stockholm",
      headline: "Stockholm city walks, museums and corporate programmes",
      title: "City and museum guide",
      type: "LOCAL_GUIDE" as const,
      years: 7,
      daily: 38000,
      group: 20,
      languages: [
        ["sv", "NATIVE"],
        ["en", "FLUENT"],
        ["de", "PROFESSIONAL"],
      ],
      expertise: ["city-tours", "museum", "mice", "corporate"],
      destinations: ["stockholm"],
      bio: "I design and guide museum visits and city walks in Stockholm with a focus on design, architecture and contemporary Swedish culture. I also work with corporate groups and conference delegates, including evening programmes and venue introductions.",
      status: "APPROVED" as const,
      badges: ["VERIFIED_PROFILE"] as const,
      featured: false,
      verified: true,
    },
    {
      email: "kertu@demo.guidehub.fi",
      firstName: "Kertu",
      lastName: "Saar",
      citySlug: "tallinn",
      headline: "Tallinn old town and cruise excursion guide",
      title: "Local guide",
      type: "LOCAL_GUIDE" as const,
      years: 5,
      daily: 19000,
      halfDay: 12000,
      group: 35,
      languages: [
        ["et", "NATIVE"],
        ["en", "FLUENT"],
        ["ru", "PROFESSIONAL"],
        ["fi", "INTERMEDIATE"],
      ],
      expertise: ["city-tours", "cruise-port", "historical"],
      destinations: ["tallinn", "tartu"],
      bio: "I guide cruise passengers and city visitors through Tallinn's medieval old town and the Kalamaja district. I am used to tight turnaround times on port calls and provide clear meeting-point instructions for large groups.",
      status: "APPROVED" as const,
      badges: ["VERIFIED_PROFILE", "LOCAL_EXPERT"] as const,
      featured: false,
      verified: true,
    },
  ];

  const guideProfiles: Record<string, { userId: string; profileId: string }> = {};

  for (const seed of guidesSeed) {
    const user = await makeUser({
      email: seed.email,
      role: "GUIDE",
      firstName: seed.firstName,
      lastName: seed.lastName,
      phone: "+358 40 123 4567",
      locale: seed.email === "elif@demo.guidehub.fi" ? "tr" : "en",
    });
    const baseCity = await city(seed.citySlug);
    const profile = await prisma.guideProfile.upsert({
      where: { userId: user.id },
      update: {},
      create: {
        userId: user.id,
        displayName: `${seed.firstName} ${seed.lastName}`,
        headline: seed.headline,
        professionalTitle: seed.title,
        bio: seed.bio,
        guideType: seed.type,
        yearsExperience: seed.years,
        dailyRateCents: seed.daily,
        halfDayRateCents: seed.halfDay ?? null,
        currency: "EUR",
        maxGroupSize: seed.group,
        baseCityId: baseCity.id,
        verificationStatus: seed.status,
        verificationSubmittedAt: past(14),
        verifiedAt: seed.verified ? past(10) : null,
        badges: [...seed.badges],
        featuredUntil: seed.featured ? future(30) : null,
        demoData: true,
      },
    });

    for (const [code, proficiency] of seed.languages) {
      const lang = await language(code);
      await prisma.guideLanguage.upsert({
        where: { guideProfileId_languageCode: { guideProfileId: profile.id, languageCode: lang.code } },
        update: {},
        create: { guideProfileId: profile.id, languageCode: lang.code, proficiency: proficiency as "NATIVE" },
      });
    }
    for (const slug of seed.expertise) {
      const category = await expertise(slug).catch(() => null);
      if (!category) continue;
      await prisma.guideExpertise.upsert({
        where: { guideProfileId_categoryId: { guideProfileId: profile.id, categoryId: category.id } },
        update: {},
        create: { guideProfileId: profile.id, categoryId: category.id },
      });
    }
    for (const destinationSlug of seed.destinations) {
      const destination = await city(destinationSlug);
      await prisma.guideDestination.upsert({
        where: { guideProfileId_cityId: { guideProfileId: profile.id, cityId: destination.id } },
        update: {},
        create: { guideProfileId: profile.id, cityId: destination.id },
      });
    }

    // Weekly availability: available Monday–Friday, unavailable Sundays.
    await prisma.availabilityRule.createMany({
      data: [
        { guideProfileId: profile.id, weekday: 0, type: "UNAVAILABLE", note: "Rest day" },
        ...[1, 2, 3, 4, 5].map((weekday) => ({
          guideProfileId: profile.id,
          weekday,
          type: "AVAILABLE" as const,
        })),
        { guideProfileId: profile.id, weekday: 6, type: "AVAILABLE" },
      ],
      skipDuplicates: true,
    });

    if (seed.status === "APPROVED") {
      await createDemoDocument(profile.id, user.id, "GUIDE_LICENSE", `${seed.firstName} ${seed.lastName} guide licence`, "APPROVED");
      await prisma.guideVerification.create({
        data: {
          guideProfileId: profile.id,
          status: "APPROVED",
          badge: seed.badges.includes("LICENSED_GUIDE" as never) ? "LICENSED_GUIDE" : "VERIFIED_PROFILE",
          reviewerId: admin.id,
          notes: "Licence matches the national register. Badge granted.",
        },
      });
    } else if (seed.status === "PENDING") {
      const doc = await createDemoDocument(profile.id, user.id, "GUIDE_LICENSE", `${seed.firstName} ${seed.lastName} guide licence`, "PENDING");
      await prisma.guideVerification.create({
        data: {
          guideProfileId: profile.id,
          status: "PENDING",
          documentId: doc.id,
          notes: "Awaiting review of submitted licence.",
        },
      });
    }

    guideProfiles[seed.email] = { userId: user.id, profileId: profile.id };
  }

  // Unavailable week for Aino so search shows real availability differences.
  await prisma.availabilityBlock.create({
    data: {
      guideProfileId: guideProfiles["aino@demo.guidehub.fi"].profileId,
      startDate: future(21),
      endDate: future(27),
      type: "UNAVAILABLE",
      note: "Private family commitment",
    },
  });

  // Promo subscription for the first guide.
  await prisma.promotionClaim.create({
    data: { promotionId: (await prisma.promotion.findUniqueOrThrow({ where: { code: "first200" } })).id, userId: guideProfiles["aino@demo.guidehub.fi"].userId },
  });
  await prisma.subscription.create({
    data: {
      planId: pro.id,
      userId: guideProfiles["aino@demo.guidehub.fi"].userId,
      status: "ACTIVE",
      currentPeriodStart: past(10),
      currentPeriodEnd: future(355),
      promoGrant: true,
      provider: "promotion",
    },
  });

  for (const email of ["mikko@demo.guidehub.fi", "elif@demo.guidehub.fi", "jonas@demo.guidehub.fi", "sofia@demo.guidehub.fi", "kertu@demo.guidehub.fi"]) {
    await prisma.subscription.create({
      data: {
        planId: starter.id,
        userId: guideProfiles[email].userId,
        status: "ACTIVE",
        currentPeriodStart: past(10),
        currentPeriodEnd: future(20),
        provider: "manual",
      },
    });
  }

  // ----------------------------------------------------------------- agencies
  const agencyOwner = await makeUser({
    email: "agency@demo.guidehub.fi",
    role: "AGENCY",
    firstName: "Laura",
    lastName: "Korhonen",
    phone: "+358 40 555 0100",
    locale: "en",
  });
  const operationsUser = await makeUser({
    email: "ops@demo.guidehub.fi",
    role: "AGENCY",
    firstName: "Peter",
    lastName: "Niemi",
    locale: "en",
  });
  const secondAgencyOwner = await makeUser({
    email: "riga@demo.guidehub.fi",
    role: "AGENCY",
    firstName: "Ilze",
    lastName: "Ozola",
    locale: "en",
  });
  const thirdAgencyOwner = await makeUser({
    email: "istanbul@demo.guidehub.fi",
    role: "AGENCY",
    firstName: "Murat",
    lastName: "Demir",
    locale: "tr",
  });

  const helsinki = await city("helsinki");
  const rovaniemi = await city("rovaniemi");
  const tallinn = await city("tallinn");
  const istanbulCity = await city("istanbul");
  const riga = await city("riga");

  const nordic = await prisma.agency.create({
    data: {
      name: "Nordic Journeys Oy",
      slug: "nordic-journeys-oy",
      ownerUserId: agencyOwner.id,
      countryCode: "FI",
      cityId: helsinki.id,
      registrationNumber: "FI-3382917-4",
      website: "https://nordic-journeys.example",
      email: "bookings@nordic-journeys.example",
      phone: "+358 9 1234 567",
      description:
        "Group tour operator specialised in Nordic and Baltic cultural programmes for Central European agencies. Demonstration agency created for evaluation.",
      agencyType: "TOUR_OPERATOR",
      customerMarkets: ["DE", "AT", "CH", "NL"],
      verificationStatus: "VERIFIED",
      verifiedAt: past(30),
      verificationSubmittedAt: past(35),
      demoData: true,
      members: {
        create: [
          { userId: agencyOwner.id, role: "OWNER" },
          { userId: operationsUser.id, role: "OPERATIONS" },
        ],
      },
      destinations: {
        create: [{ cityId: helsinki.id }, { cityId: tallinn.id }, { cityId: rovaniemi.id }],
      },
      verifications: {
        create: { status: "VERIFIED", reviewerId: admin.id, notes: "Company registration checked." },
      },
    },
  });

  const baltic = await prisma.agency.create({
    data: {
      name: "Baltic Horizon Travel",
      slug: "baltic-horizon-travel",
      ownerUserId: secondAgencyOwner.id,
      countryCode: "LV",
      cityId: riga.id,
      email: "groups@baltic-horizon.example",
      description: "Incoming agency arranging Baltic group programmes. Demonstration data.",
      agencyType: "INCOMING_DMC",
      customerMarkets: ["FI", "SE"],
      verificationStatus: "VERIFIED",
      verifiedAt: past(20),
      demoData: true,
      members: { create: { userId: secondAgencyOwner.id, role: "OWNER" } },
      destinations: { create: [{ cityId: riga.id }, { cityId: tallinn.id }, { cityId: rovaniemi.id }] },
    },
  });

  const anatolia = await prisma.agency.create({
    data: {
      name: "Anatolia DMC",
      slug: "anatolia-dmc",
      ownerUserId: thirdAgencyOwner.id,
      countryCode: "TR",
      cityId: istanbulCity.id,
      email: "info@anatolia-dmc.example",
      description: "Istanbul-based DMC serving European cultural groups. Verification pending. Demonstration data.",
      agencyType: "INCOMING_DMC",
      customerMarkets: ["DE", "FR"],
      verificationStatus: "PENDING",
      verificationSubmittedAt: past(3),
      demoData: true,
      members: { create: { userId: thirdAgencyOwner.id, role: "OWNER" } },
      destinations: { create: [{ cityId: istanbulCity.id }] },
    },
  });

  await prisma.subscription.createMany({
    data: [
      {
        planId: (await prisma.subscriptionPlan.findUniqueOrThrow({ where: { code: "agency_pro" } })).id,
        userId: agencyOwner.id,
        agencyId: nordic.id,
        status: "ACTIVE",
        currentPeriodStart: past(12),
        currentPeriodEnd: future(18),
        provider: "manual",
      },
      {
        planId: agencyStandard.id,
        userId: secondAgencyOwner.id,
        agencyId: baltic.id,
        status: "ACTIVE",
        currentPeriodStart: past(4),
        currentPeriodEnd: future(26),
        provider: "manual",
      },
      {
        planId: agencyStandard.id,
        userId: thirdAgencyOwner.id,
        agencyId: anatolia.id,
        status: "ACTIVE",
        currentPeriodStart: past(4),
        currentPeriodEnd: future(26),
        provider: "manual",
      },
    ],
  });

  // ---------------------------------------------------------------- listings
  const listingOne = await prisma.jobListing.create({
    data: {
      agencyId: nordic.id,
      createdById: operationsUser.id,
      title: "Licensed Helsinki city guide for a 3-day German group programme",
      slug: "helsinki-city-guide-3-day-german-group",
      countryCode: "FI",
      cityId: helsinki.id,
      startDate: future(18),
      endDate: future(20),
      groupSize: 22,
      guideType: "LICENSED_GUIDE",
      dailyBudgetCents: 34000,
      description:
        "Three-day cultural programme for a German group of 22 guests. Day one covers the city centre and the cathedral, day two Suomenlinna, day three a design and architecture walk. The guide travels with the group by public transport and joins one group dinner.",
      requirements: "Licensed guide preferred. Comfortable guiding in German for the full programme. Group dinner attendance on day two.",
      applicationDeadline: future(10),
      publishedUntil: future(17),
      status: "PUBLISHED",
      publishedAt: past(2),
      languages: { create: [{ languageCode: "de" }, { languageCode: "en" }] },
      expertise: {
        create: [
          { categoryId: (await expertise("city-tours")).id },
          { categoryId: (await expertise("cultural-tours")).id },
        ],
      },
    },
  });

  const listingTwo = await prisma.jobListing.create({
    data: {
      agencyId: nordic.id,
      createdById: operationsUser.id,
      title: "Aurora and snowshoe guide for a 2-day Lapland extension",
      slug: "lapland-aurora-snowshoe-guide",
      countryCode: "FI",
      cityId: rovaniemi.id,
      startDate: future(25),
      endDate: future(26),
      groupSize: 10,
      guideType: "LOCAL_EXPERT",
      dailyBudgetCents: 43000,
      description:
        "Two evening programmes for a small group of ten: an aurora hunt with snowshoes and a forest photography walk. Equipment is provided by the accommodation partner. The guide must hold wilderness first aid.",
      requirements: "Wilderness first aid certificate. Experience with small groups and winter conditions.",
      applicationDeadline: future(15),
      publishedUntil: future(24),
      status: "PUBLISHED",
      publishedAt: past(1),
      languages: { create: [{ languageCode: "en" }] },
      expertise: { create: [{ categoryId: (await expertise("winter")).id }, { categoryId: (await expertise("nature-lapland")).id }] },
    },
  });

  const listingThree = await prisma.jobListing.create({
    data: {
      agencyId: baltic.id,
      createdById: secondAgencyOwner.id,
      title: "Tallinn cruise excursion guide for a 6-hour port call",
      slug: "tallinn-cruise-excursion-guide",
      countryCode: "EE",
      cityId: tallinn.id,
      startDate: future(9),
      endDate: future(9),
      groupSize: 35,
      guideType: "LOCAL_GUIDE",
      dailyBudgetCents: 21000,
      description:
        "A single six-hour port call with 35 cruise passengers. Old town walking tour, free time and a coach transfer back to the terminal. Clear English required; Finnish is a plus.",
      requirements: "Cruise terminal experience. Ability to manage a 35-person group with a tight schedule.",
      applicationDeadline: future(5),
      publishedUntil: future(8),
      status: "PUBLISHED",
      publishedAt: past(3),
      languages: { create: [{ languageCode: "en" }, { languageCode: "fi" }] },
      expertise: { create: [{ categoryId: (await expertise("cruise-port")).id }, { categoryId: (await expertise("city-tours")).id }] },
    },
  });

  const listingFour = await prisma.jobListing.create({
    data: {
      agencyId: anatolia.id,
      createdById: thirdAgencyOwner.id,
      title: "Istanbul historical guide for a 4-day cultural group",
      slug: "istanbul-historical-guide-4-day-group",
      countryCode: "TR",
      cityId: istanbulCity.id,
      startDate: future(30),
      endDate: future(33),
      groupSize: 18,
      guideType: "LICENSED_GUIDE",
      dailyBudgetCents: 26000,
      description:
        "Four-day programme covering Sultanahmet, the Topkapı Palace, a Bosphorus crossing and a Kadıköy food walk. Group of 18 German-speaking guests. National guide licence required by law.",
      requirements: "National guide licence. German and English.",
      applicationDeadline: future(20),
      publishedUntil: future(29),
      status: "PENDING_APPROVAL",
      languages: { create: [{ languageCode: "de" }, { languageCode: "en" }] },
      expertise: { create: [{ categoryId: (await expertise("historical")).id }] },
    },
  });

  // Avoid unused variable warnings while keeping slugs readable.
  void listingFour;

  // ------------------------------------------------------------- applications
  const aino = guideProfiles["aino@demo.guidehub.fi"];
  const mikko = guideProfiles["mikko@demo.guidehub.fi"];
  const kertu = guideProfiles["kertu@demo.guidehub.fi"];
  const elif = guideProfiles["elif@demo.guidehub.fi"];

  const appOne = await prisma.application.create({
    data: {
      listingId: listingOne.id,
      guideProfileId: aino.profileId,
      coverMessage:
        "I have guided this exact route for German agencies for six seasons and hold the national guide licence. I am comfortable with the public transport logistics and can join the group dinner on day two.",
      requestedRateCents: 33000,
      availabilityConfirmed: true,
      status: "SHORTLISTED",
      createdAt: past(1),
    },
  });
  await prisma.application.create({
    data: {
      listingId: listingOne.id,
      guideProfileId: kertu.profileId,
      coverMessage:
        "I am based in Tallinn but travel to Helsinki regularly and would be glad to take this programme. My German is intermediate, so I would guide in English unless the group prefers otherwise.",
      requestedRateCents: 31000,
      availabilityConfirmed: true,
      status: "SUBMITTED",
    },
  });
  const appThree = await prisma.application.create({
    data: {
      listingId: listingTwo.id,
      guideProfileId: mikko.profileId,
      coverMessage:
        "Winter nature programmes are my main work. I hold a wilderness first-aid certificate and can supply snowshoes for ten guests through my local partner.",
      requestedRateCents: 42000,
      availabilityConfirmed: true,
      status: "ACCEPTED",
      decidedAt: past(1),
    },
  });
  void appThree;

  await prisma.favorite.create({ data: { agencyId: nordic.id, guideProfileId: aino.profileId } });
  await prisma.favorite.create({ data: { agencyId: nordic.id, guideProfileId: elif.profileId } });

  // -------------------------------------------------------------- conversation
  const conversation = await prisma.conversation.create({
    data: {
      agencyId: nordic.id,
      guideProfileId: aino.profileId,
      listingId: listingOne.id,
      applicationId: appOne.id,
      lastMessageAt: past(0),
      participants: {
        create: [{ userId: agencyOwner.id }, { userId: aino.userId }],
      },
      messages: {
        create: [
          {
            senderId: agencyOwner.id,
            body: "Hello Aino, thank you for applying. Could you confirm whether you are available for the full three days, including the evening dinner on day two?",
            createdAt: past(1),
            readAt: past(1),
          },
          {
            senderId: aino.userId,
            body: "Hello Laura, yes — all three days are free and I can join the dinner. I would guide in German throughout and can send a short day-by-day outline if that helps.",
            createdAt: past(1),
            readAt: past(1),
          },
          {
            senderId: agencyOwner.id,
            body: "That would be great. Please send the outline and we will prepare a formal offer.",
            createdAt: new Date(Date.now() - 3 * 60 * 60 * 1000),
          },
        ],
      },
    },
  });
  void conversation;

  // --------------------------------------------------------- offer + assignment
  const offerAccepted = await prisma.offer.create({
    data: {
      agencyId: nordic.id,
      guideProfileId: mikko.profileId,
      listingId: listingTwo.id,
      applicationId: appThree.id,
      createdById: operationsUser.id,
      destinationCityId: rovaniemi.id,
      startDate: future(25),
      endDate: future(26),
      dailyRateCents: 42000,
      totalAmountCents: 84000,
      serviceDescription:
        "Two evening programmes: aurora snowshoe walk and forest photography walk for ten guests, including safety briefing and route planning.",
      conditions: "Equipment provided by the accommodation partner. Cancellation by either party at least 7 days before the start date.",
      expiresAt: future(5),
      status: "ACCEPTED",
      sentAt: past(2),
      viewedAt: past(2),
      respondedAt: past(1),
    },
  });

  const upcomingAssignment = await prisma.assignment.create({
    data: {
      offerId: offerAccepted.id,
      agencyId: nordic.id,
      guideProfileId: mikko.profileId,
      startDate: future(25),
      endDate: future(26),
      dailyRateCents: 42000,
      totalAmountCents: 84000,
      status: "CONFIRMED",
      acceptedAt: past(1),
      confirmedAt: past(1),
      demoData: true,
    },
  });

  const commissionPro = await prisma.subscriptionPlan.findUniqueOrThrow({ where: { code: "agency_pro" } });
  const commissionCents = Math.floor((84000 * (commissionPro.commissionRateBp ?? 1000) + 5000) / 10000);
  await prisma.commissionLedgerEntry.create({
    data: {
      assignmentId: upcomingAssignment.id,
      agencyId: nordic.id,
      grossAmountCents: 84000,
      baseAmountCents: 84000,
      rateBp: commissionPro.commissionRateBp ?? 1000,
      commissionCents,
      agencyPlanCode: commissionPro.code,
      status: "PENDING",
      notes: "Recorded automatically when the assignment was confirmed.",
    },
  });

  // A completed assignment with two-sided reviews.
  const completedOffer = await prisma.offer.create({
    data: {
      agencyId: nordic.id,
      guideProfileId: aino.profileId,
      createdById: agencyOwner.id,
      destinationCityId: helsinki.id,
      startDate: past(40),
      endDate: past(38),
      dailyRateCents: 32000,
      totalAmountCents: 96000,
      serviceDescription: "Three-day Helsinki cultural programme for a Swiss group of 20 guests.",
      conditions: "Standard agency terms.",
      expiresAt: past(45),
      status: "ACCEPTED",
      sentAt: past(50),
      viewedAt: past(50),
      respondedAt: past(49),
    },
  });

  const completedAssignment = await prisma.assignment.create({
    data: {
      offerId: completedOffer.id,
      agencyId: nordic.id,
      guideProfileId: aino.profileId,
      startDate: past(40),
      endDate: past(38),
      dailyRateCents: 32000,
      totalAmountCents: 96000,
      status: "COMPLETED",
      acceptedAt: past(49),
      confirmedAt: past(49),
      completedAt: past(37),
      demoData: true,
    },
  });

  await prisma.commissionLedgerEntry.create({
    data: {
      assignmentId: completedAssignment.id,
      agencyId: nordic.id,
      grossAmountCents: 96000,
      baseAmountCents: 96000,
      rateBp: commissionPro.commissionRateBp ?? 1000,
      commissionCents: Math.floor((96000 * (commissionPro.commissionRateBp ?? 1000) + 5000) / 10000),
      agencyPlanCode: commissionPro.code,
      status: "PAID",
      invoiceReference: "GH-2026-0001",
      notes: "Paid by bank transfer after the invoice was issued.",
    },
  });

  await prisma.review.create({
    data: {
      assignmentId: completedAssignment.id,
      direction: "AGENCY_TO_GUIDE",
      authorId: agencyOwner.id,
      guideProfileId: aino.profileId,
      professionalism: 5,
      punctuality: 5,
      communication: 5,
      languageSkill: 5,
      localKnowledge: 5,
      overall: 5,
      comment:
        "Aino managed a demanding three-day programme with complete calm. The group feedback was excellent and her German was better than we expected.",
      createdAt: past(36),
    },
  });

  await prisma.review.create({
    data: {
      assignmentId: completedAssignment.id,
      direction: "GUIDE_TO_AGENCY",
      authorId: aino.userId,
      agencyId: nordic.id,
      professionalism: 4,
      punctuality: 4,
      communication: 5,
      languageSkill: 4,
      localKnowledge: 4,
      overall: 4,
      comment: "Clear briefings and a well-prepared group. Communication with the operations team was quick.",
      createdAt: past(36),
    },
  });

  // Notifications
  await prisma.notification.createMany({
    data: [
      {
        userId: aino.userId,
        type: "NEW_MESSAGE",
        titleKey: "notify.newMessage.title",
        bodyKey: "notify.newMessage.body",
        params: { name: "Laura Korhonen" },
        link: "/en/dashboard/guide/messages",
        createdAt: new Date(Date.now() - 3 * 60 * 60 * 1000),
      },
      {
        userId: aino.userId,
        type: "GUIDE_VERIFICATION_APPROVED",
        titleKey: "notify.guideVerificationApproved.title",
        bodyKey: "notify.guideVerificationApproved.body",
        link: "/en/dashboard/guide/verification",
        readAt: past(9),
      },
      {
        userId: mikko.userId,
        type: "ASSIGNMENT_CONFIRMED",
        titleKey: "notify.assignmentConfirmed.title",
        bodyKey: "notify.assignmentConfirmed.body",
        params: { dates: "upcoming" },
        link: "/en/dashboard/guide/assignments",
      },
      {
        userId: agencyOwner.id,
        type: "NEW_APPLICATION",
        titleKey: "notify.newApplication.title",
        bodyKey: "notify.newApplication.body",
        params: { guide: "Kertu Saar", listing: "Helsinki city guide" },
        link: "/en/dashboard/agency/listings",
      },
    ],
  });

  await prisma.analyticsEvent.createMany({
    data: [
      { type: "guide.profile_view", guideProfileId: aino.profileId, cityId: helsinki.id },
      { type: "guide.profile_view", guideProfileId: aino.profileId, cityId: helsinki.id },
      { type: "search.performed", cityId: helsinki.id },
      { type: "application.submitted", guideProfileId: aino.profileId },
    ],
  });

  await prisma.supportTicket.create({
    data: {
      name: "Demo Agency",
      email: "agency@demo.guidehub.fi",
      subject: "How is commission collected?",
      message:
        "We are evaluating GuideHub. Could you explain how the agency commission is collected when we pay the guide directly? (Demonstration ticket.)",
      status: "OPEN",
    },
  });

  await prisma.auditLog.create({
    data: {
      actorId: admin.id,
      action: "seed.demo_data_created",
      entityType: "Platform",
      metadata: { version: 1, note: "Demonstration dataset created." },
    },
  });

  await prisma.platformSetting.upsert({
    where: { key: "seed.demo.version" },
    create: {
      key: "seed.demo.version",
      value: { version: 1, seededAt: new Date().toISOString(), demo: true },
    },
    update: {},
  });

  console.log("Seed complete.");
  console.log("Demo accounts (development only):");
  console.log("  Guide:  aino@demo.guidehub.fi / GuideHubDemo1!");
  console.log("  Agency: agency@demo.guidehub.fi / GuideHubDemo1!");
  console.log("  Admin:  admin@demo.guidehub.fi / GuideHubDemo1!");
  console.log(`Listing reference dates start ${toIsoDate(future(9))} and run through ${toIsoDate(future(33))}.`);
}

main()
  .then(async () => {
    await prisma.$disconnect();
  })
  .catch(async (error) => {
    console.error(error);
    await prisma.$disconnect();
    process.exit(1);
  });
