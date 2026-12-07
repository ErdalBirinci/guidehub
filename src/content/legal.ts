export type LegalDocKey = "privacy" | "terms" | "cookies" | "gdpr";

export type LegalSection = { heading: string; paragraphs: string[]; bullets?: string[] };

export type LegalDoc = {
  title: string;
  updated: string;
  intro: string;
  sections: LegalSection[];
};

type LegalSet = Record<LegalDocKey, LegalDoc>;

const updated = "7 December 2026";

const en: LegalSet = {
  privacy: {
    title: "Privacy policy",
    updated,
    intro:
      "This policy explains what personal data GuideHub processes, why we process it, how long we keep it and what rights you have. It is a technical draft describing how the platform actually behaves.",
    sections: [
      {
        heading: "Who controls your data",
        paragraphs: [
          "GuideHub Oy (Finland) is the controller for account, profile and marketplace data. You can reach our privacy contact at privacy@guidehub.fi.",
          "When an agency and a guide agree an assignment, each party is independently responsible for the personal data it processes in performing that assignment.",
        ],
      },
      {
        heading: "What we collect",
        paragraphs: ["We collect only what a marketplace needs to match guides and agencies:"],
        bullets: [
          "Account data: name, email, password hash, preferred language, optional phone number.",
          "Guide profile: professional title, biography, languages, destinations, expertise, rates, availability.",
          "Agency profile: company name, registration country, business contact details, team members.",
          "Verification documents: licences, certificates and identification, stored privately.",
          "Marketplace activity: listings, applications, offers, assignments, reviews and messages.",
          "Technical data: session identifiers, IP address and user agent for security and abuse prevention.",
        ],
      },
      {
        heading: "Why we process it (lawful bases)",
        paragraphs: [
          "Account, profile and marketplace data are processed to perform our contract with you (Art. 6(1)(b) GDPR).",
          "Security logging, fraud prevention and abuse handling rely on our legitimate interest in operating a safe service (Art. 6(1)(f)).",
          "Marketing email is sent only with your consent (Art. 6(1)(a)) and is separate from transactional notifications.",
          "Verification documents are processed with your consent and, where the law requires verified professionals, to comply with legal obligations (Art. 6(1)(c)).",
        ],
      },
      {
        heading: "Who receives data",
        paragraphs: [
          "Guide profile information you publish is visible to visitors and registered agencies. Contact details are not shown to guests.",
          "Verification documents are visible only to you and to authorised reviewers, through short-lived signed links. They are never served from a public URL.",
          "Processors we rely on: hosting and database providers, an email delivery provider (Resend) and, when billing is enabled, a payment provider (Stripe). Each is bound by a data processing agreement.",
        ],
      },
      {
        heading: "Retention",
        paragraphs: [
          "Active accounts are kept while the account exists. On deletion, profile and document data are removed or anonymised, except records we must keep for accounting, tax or dispute purposes.",
          "Messages are retained for 24 months after the last activity in a conversation, unless a dispute or legal obligation requires longer.",
          "Audit and security logs are kept for 24 months.",
        ],
      },
      {
        heading: "Your rights",
        paragraphs: [
          "You can access, correct, export or delete your data from your account page, or by writing to privacy@guidehub.fi. You may object to processing based on legitimate interest, and withdraw marketing consent at any time.",
          "You have the right to lodge a complaint with your national supervisory authority (in Finland, the Office of the Data Protection Ombudsman).",
        ],
      },
      {
        heading: "International transfers",
        paragraphs: [
          "Where a processor is outside the EEA, transfers rely on the European Commission's Standard Contractual Clauses together with supplementary measures. The specific provider list is reviewed before commercial launch.",
        ],
      },
    ],
  },
  terms: {
    title: "Terms of service",
    updated,
    intro:
      "These terms govern the use of GuideHub, a marketplace that helps travel agencies find professional guides. They are a technical draft pending legal review before commercial launch.",
    sections: [
      {
        heading: "The role of GuideHub",
        paragraphs: [
          "GuideHub provides discovery, communication and record-keeping tools. We are not a party to the agreement between an agency and a guide and we do not employ guides.",
          "Agencies and guides settle fees directly between themselves. GuideHub does not hold, transfer or guarantee guide fees, and does not operate an escrow service.",
        ],
      },
      {
        heading: "Accounts",
        paragraphs: [
          "You must provide accurate information and keep your credentials secure. One person may hold one guide account; agencies may add team members under the company account.",
          "We may suspend an account that breaches these terms, misrepresents credentials, or uses the platform for spam or unlawful activity.",
        ],
      },
      {
        heading: "Verification",
        paragraphs: [
          "Verification badges indicate that a specific document was reviewed and accepted. They are not a guarantee of the quality of any service and do not replace the agency's own due diligence.",
          "Uploading a document does not create a badge. Falsified documents lead to immediate suspension.",
        ],
      },
      {
        heading: "Subscriptions and commission",
        paragraphs: [
          "Paid plans renew monthly until cancelled. Current prices and limits are shown on the pricing page and may change with notice before the next renewal.",
          "Guides pay no commission on their earnings. Agency commission rates are recorded against confirmed assignments. The collection method for agency commission is a configurable business policy and is disclosed in the pricing documentation.",
        ],
      },
      {
        heading: "Content and conduct",
        paragraphs: [
          "You retain ownership of the content you upload and grant GuideHub a licence to display it within the marketplace. Do not upload content you have no right to use.",
          "Reviews may only be written by parties to a completed assignment. Abusive, discriminatory or knowingly false content may be removed.",
        ],
      },
      {
        heading: "Liability",
        paragraphs: [
          "To the extent permitted by law, GuideHub is not liable for the acts or omissions of agencies or guides, for missed tours, or for losses arising from agreements concluded between users.",
          "Nothing in these terms limits liability that cannot be limited under applicable law.",
        ],
      },
      {
        heading: "Governing law",
        paragraphs: [
          "Finnish law applies, and disputes are heard by the courts of Helsinki, without prejudice to mandatory consumer protections.",
        ],
      },
    ],
  },
  cookies: {
    title: "Cookie notice",
    updated,
    intro:
      "GuideHub uses a minimal set of first-party cookies. There are no advertising or cross-site tracking cookies on this platform.",
    sections: [
      {
        heading: "Strictly necessary cookies",
        paragraphs: ["These are required for the service to function and cannot be switched off:"],
        bullets: [
          "gh_session — an httpOnly session identifier that keeps you signed in.",
          "gh_locale — remembers whether you prefer English or Turkish.",
        ],
      },
      {
        heading: "What we do not use",
        paragraphs: [
          "No advertising cookies, no third-party analytics pixels and no cross-site tracking. Analytics figures are aggregated first-party counters stored in our own database.",
        ],
      },
      {
        heading: "Managing cookies",
        paragraphs: [
          "You can delete or block cookies in your browser. Blocking the session cookie will prevent you from signing in.",
        ],
      },
    ],
  },
  gdpr: {
    title: "Your data rights",
    updated,
    intro:
      "This page explains how to exercise your GDPR rights on GuideHub, and what happens to each request.",
    sections: [
      {
        heading: "Access and portability",
        paragraphs: [
          "Your account page offers a data export request. The exported archive contains your profile, listings, applications, offers, assignments and review data in a machine-readable format.",
        ],
      },
      {
        heading: "Correction",
        paragraphs: [
          "Most data can be corrected directly in your profile or company settings. If a field is locked because it belongs to a completed commercial record, contact privacy@guidehub.fi.",
        ],
      },
      {
        heading: "Deletion",
        paragraphs: [
          "You can request account deletion in your account settings. Because deletion affects confirmed assignments and legal retention duties, it is reviewed by an administrator before execution.",
          "We retain invoices, commission ledger entries and audit records for the statutory period, and explain what was kept and why when a request is completed.",
        ],
      },
      {
        heading: "Objection and restriction",
        paragraphs: [
          "You may object to processing based on legitimate interest, for example security logging retention beyond the standard period. We respond within one month.",
        ],
      },
      {
        heading: "Consent",
        paragraphs: [
          "Marketing consent is optional, recorded with a timestamp, and can be withdrawn in one click from account settings. Withdrawal does not affect transactional email.",
        ],
      },
    ],
  },
};

const tr: LegalSet = {
  privacy: {
    title: "Gizlilik politikası",
    updated,
    intro:
      "Bu politika GuideHub'ın hangi kişisel verileri hangi amaçla işlediğini, ne kadar sakladığını ve haklarınızın neler olduğunu açıklar. Platformun gerçek davranışını tanımlayan teknik bir taslaktır.",
    sections: [
      {
        heading: "Verilerinizi kim yönetiyor",
        paragraphs: [
          "Hesap, profil ve pazar yeri verileri için veri sorumlusu GuideHub Oy'dir (Finlandiya). Gizlilik iletişim adresi: privacy@guidehub.fi.",
          "Bir acente ile rehber arasında görev kararlaştırıldığında, her taraf bu görevi yürütürken işlediği kişisel verilerden bağımsız olarak sorumludur.",
        ],
      },
      {
        heading: "Hangi verileri topluyoruz",
        paragraphs: ["Yalnızca rehber ve acenteleri eşleştirmek için gereken verileri topluyoruz:"],
        bullets: [
          "Hesap verileri: ad, e-posta, şifre özeti, tercih edilen dil, isteğe bağlı telefon.",
          "Rehber profili: unvan, özgeçmiş, diller, destinasyonlar, uzmanlık, ücretler, müsaitlik.",
          "Acente profili: şirket adı, kayıtlı ülke, kurumsal iletişim, ekip üyeleri.",
          "Doğrulama belgeleri: lisans, sertifika ve kimlik belgeleri, özel olarak saklanır.",
          "Pazar yeri faaliyeti: ilanlar, başvurular, teklifler, görevler, değerlendirmeler ve mesajlar.",
          "Teknik veriler: güvenlik ve kötüye kullanımı önleme amacıyla oturum kimliği, IP adresi ve tarayıcı bilgisi.",
        ],
      },
      {
        heading: "İşleme amaçları ve hukuki dayanaklar",
        paragraphs: [
          "Hesap, profil ve pazar yeri verileri sözleşmenin ifası için işlenir (GDPR md. 6(1)(b)).",
          "Güvenlik kayıtları ve kötüye kullanım önleme, güvenli bir hizmet işletme meşru menfaatine dayanır (md. 6(1)(f)).",
          "Pazarlama e-postaları yalnızca açık rızanızla gönderilir (md. 6(1)(a)) ve işlemsel bildirimlerden ayrıdır.",
          "Doğrulama belgeleri açık rızanızla ve ilgili mevzuatın zorunlu kıldığı durumlarda yasal yükümlülük kapsamında işlenir (md. 6(1)(c)).",
        ],
      },
      {
        heading: "Verileri kimler alıyor",
        paragraphs: [
          "Yayınladığınız rehber bilgileri ziyaretçilere ve kayıtlı acentelere görünür. İletişim bilgileri ziyaretçilere gösterilmez.",
          "Doğrulama belgeleri yalnızca sizin ve yetkili inceleyicilerin erişimine açıktır; kısa ömürlü imzalı bağlantılarla sunulur ve herkese açık URL'den asla yayınlanmaz.",
          "Kullandığımız işleyiciler: barındırma ve veritabanı sağlayıcıları, e-posta sağlayıcısı (Resend) ve faturalandırma etkinleştirildiğinde ödeme sağlayıcısı (Stripe). Her biri veri işleme sözleşmesiyle bağlıdır.",
        ],
      },
      {
        heading: "Saklama süreleri",
        paragraphs: [
          "Aktif hesaplar hesap var olduğu sürece saklanır. Silme sonrasında profil ve belge verileri kaldırılır veya anonimleştirilir; muhasebe, vergi ve uyuşmazlık için tutulması gereken kayıtlar hariç.",
          "Mesajlar, konuşmadaki son faaliyetten itibaren 24 ay saklanır; uyuşmazlık veya yasal yükümlülük daha uzun süre gerektiriyorsa bu süre uzayabilir.",
          "Denetim ve güvenlik kayıtları 24 ay saklanır.",
        ],
      },
      {
        heading: "Haklarınız",
        paragraphs: [
          "Hesap sayfanızdan veya privacy@guidehub.fi adresine yazarak verilerinize erişebilir, düzeltebilir, dışa aktarabilir veya sildirebilirsiniz. Meşru menfaate dayalı işlemeye itiraz edebilir, pazarlama rızanızı istediğiniz zaman geri çekebilirsiniz.",
          "Ulusal denetim otoritenize (Finlandiya'da Veri Koruma Ombudsmanlığı) şikâyet hakkınız vardır.",
        ],
      },
      {
        heading: "Uluslararası aktarımlar",
        paragraphs: [
          "Bir işleyici AEA dışındaysa aktarımlar Avrupa Komisyonu'nun Standart Sözleşme Maddeleri ve ek güvencelere dayanır. Sağlayıcı listesi ticari lansmandan önce gözden geçirilir.",
        ],
      },
    ],
  },
  terms: {
    title: "Kullanım koşulları",
    updated,
    intro:
      "Bu koşullar, seyahat acentelerinin profesyonel rehber bulmasına yardımcı olan GuideHub pazar yerinin kullanımını düzenler. Ticari lansmandan önce hukuki inceleme gerektiren teknik bir taslaktır.",
    sections: [
      {
        heading: "GuideHub'ın rolü",
        paragraphs: [
          "GuideHub keşif, iletişim ve kayıt araçları sağlar. Acente ile rehber arasındaki anlaşmanın tarafı değiliz ve rehberleri istihdam etmiyoruz.",
          "Ücretleri acente ile rehber kendi aralarında öder. GuideHub rehber ücretlerini tutmaz, transfer etmez veya garanti etmez; emanet (escrow) hizmeti sunmaz.",
        ],
      },
      {
        heading: "Hesaplar",
        paragraphs: [
          "Doğru bilgi vermek ve giriş bilgilerinizi korumakla yükümlüsünüz. Bir kişi bir rehber hesabına sahip olabilir; acenteler şirket hesabı altına ekip üyesi ekleyebilir.",
          "Bu koşulları ihlal eden, belgelerini yanlış beyan eden veya platformu spam ya da hukuka aykırı faaliyet için kullanan hesaplar askıya alınabilir.",
        ],
      },
      {
        heading: "Doğrulama",
        paragraphs: [
          "Doğrulama rozetleri belirli bir belgenin incelenip kabul edildiğini gösterir. Hizmet kalitesi garantisi değildir ve acentenin kendi durum tespitinin yerini almaz.",
          "Belge yüklemek rozet oluşturmaz. Sahte belgeler derhal askıya almayla sonuçlanır.",
        ],
      },
      {
        heading: "Abonelikler ve komisyon",
        paragraphs: [
          "Ücretli planlar iptal edilene kadar aylık yenilenir. Güncel fiyat ve limitler fiyatlar sayfasında gösterilir ve bir sonraki yenilemeden önce bildirimle değişebilir.",
          "Rehberler kazançlarından komisyon ödemez. Acente komisyon oranları onaylanmış görevlerde kaydedilir. Acente komisyonunun tahsil yöntemi yapılandırılabilir bir iş politikasıdır ve fiyatlandırma belgelerinde açıklanır.",
        ],
      },
      {
        heading: "İçerik ve davranış",
        paragraphs: [
          "Yüklediğiniz içeriğin sahibi sizsiniz ve GuideHub'a bu içeriği pazar yeri içinde gösterme lisansı verirsiniz. Kullanma hakkınız olmayan içerik yüklemeyin.",
          "Değerlendirmeler yalnızca tamamlanmış bir görevin taraflarınca yazılabilir. Kötüye kullanım, ayrımcılık veya bilerek yanlış içerik kaldırılabilir.",
        ],
      },
      {
        heading: "Sorumluluk",
        paragraphs: [
          "Hukukun izin verdiği ölçüde GuideHub; acentelerin veya rehberlerin eylem ve ihmallerinden, kaçırılan turlardan ya da kullanıcılar arasında kurulan anlaşmalardan doğan zararlardan sorumlu değildir.",
          "Bu koşullar, uygulanabilir hukuk uyarınca sınırlandırılamayacak sorumlulukları sınırlamaz.",
        ],
      },
      {
        heading: "Uygulanacak hukuk",
        paragraphs: [
          "Finlandiya hukuku uygulanır ve uyuşmazlıklar Helsinki mahkemelerinde görülür; emredici tüketici korumaları saklıdır.",
        ],
      },
    ],
  },
  cookies: {
    title: "Çerez bildirimi",
    updated,
    intro:
      "GuideHub en az sayıda birinci taraf çerez kullanır. Platformda reklam veya siteler arası izleme çerezi yoktur.",
    sections: [
      {
        heading: "Zorunlu çerezler",
        paragraphs: ["Hizmetin çalışması için gereklidir ve kapatılamaz:"],
        bullets: [
          "gh_session — sizi oturumda tutan httpOnly oturum kimliği.",
          "gh_locale — İngilizce mi Türkçe mi tercih ettiğinizi hatırlar.",
        ],
      },
      {
        heading: "Kullanmadıklarımız",
        paragraphs: [
          "Reklam çerezi, üçüncü taraf analitik pikseli ve siteler arası izleme kullanmıyoruz. Analitik rakamlar kendi veritabanımızda tutulan toplu birinci taraf sayaçlardır.",
        ],
      },
      {
        heading: "Çerezleri yönetme",
        paragraphs: ["Tarayıcınızdan çerezleri silebilir veya engelleyebilirsiniz. Oturum çerezini engellemek giriş yapmanızı engeller."],
      },
    ],
  },
  gdpr: {
    title: "Veri haklarınız",
    updated,
    intro: "Bu sayfa GuideHub üzerinde GDPR haklarınızı nasıl kullanacağınızı ve her talebin nasıl işlendiğini açıklar.",
    sections: [
      {
        heading: "Erişim ve taşınabilirlik",
        paragraphs: [
          "Hesap sayfanız veri dışa aktarma talebi sunar. Aktarılan arşiv profil, ilan, başvuru, teklif, görev ve değerlendirme verilerinizi makine tarafından okunabilir biçimde içerir.",
        ],
      },
      {
        heading: "Düzeltme",
        paragraphs: [
          "Çoğu veriyi profil veya şirket ayarlarından doğrudan düzeltebilirsiniz. Tamamlanmış bir ticari kayda ait olduğu için kilitli bir alan varsa privacy@guidehub.fi ile iletişime geçin.",
        ],
      },
      {
        heading: "Silme",
        paragraphs: [
          "Hesap ayarlarınızdan hesap silme talebinde bulunabilirsiniz. Silme; onaylanmış görevleri ve yasal saklama yükümlülüklerini etkilediği için uygulanmadan önce bir yönetici tarafından incelenir.",
          "Faturalar, komisyon defteri kayıtları ve denetim kayıtları yasal süre boyunca tutulur; talebin tamamlanmasında neyin neden saklandığı açıklanır.",
        ],
      },
      {
        heading: "İtiraz ve kısıtlama",
        paragraphs: [
          "Meşru menfaate dayalı işlemeye, örneğin standart süreyi aşan güvenlik kaydı saklamaya itiraz edebilirsiniz. Bir ay içinde yanıt veririz.",
        ],
      },
      {
        heading: "Rıza",
        paragraphs: [
          "Pazarlama rızası isteğe bağlıdır, zaman damgasıyla kaydedilir ve hesap ayarlarından tek tıkla geri çekilebilir. Geri çekme işlemsel e-postaları etkilemez.",
        ],
      },
    ],
  },
};

export const legalDocs: Record<"en" | "tr", LegalSet> = { en, tr };

export function getLegalDoc(locale: string, key: LegalDocKey): LegalDoc {
  return legalDocs[locale === "tr" ? "tr" : "en"][key];
}
