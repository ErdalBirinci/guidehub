# GDPR and data protection

This is an engineering description of how the platform handles personal data. It is not legal advice; the privacy policy and this document require review by qualified counsel before launch.

## Roles

- **Controller:** GuideHub Oy for account, profile, marketplace and security data.
- **Independent controllers:** an agency and a guide for personal data they exchange and process while performing an assignment (for example traveller details shared after confirmation). The platform does not process traveller data itself.
- **Processors:** hosting/database provider, email provider (Resend), payment provider (Stripe, when billing is activated). Each needs a DPA and a transfer assessment.

## Data map

| Category | Examples | Storage | Purpose | Lawful basis |
| --- | --- | --- | --- | --- |
| Account | name, email, password hash, locale, phone (optional) | `User` | authentication, service delivery | contract |
| Guide profile | title, bio, languages, cities, expertise, rates, availability | `GuideProfile`, related tables | marketplace matching | contract |
| Agency profile | company name, country, VAT/registration, contacts, team | `Agency`, `AgencyMember` | marketplace matching, team access | contract |
| Verification documents | licence, certificate, ID | `Document` + `storage/` | trust and safety, badge issuance | consent / legal obligation |
| Marketplace activity | listings, applications, offers, assignments, messages, reviews | respective tables | performing the service, dispute handling | contract |
| Billing | plan, subscription, commission ledger, invoices | `Subscription`, `CommissionLedgerEntry` | accounting, tax | contract / legal obligation |
| Security | sessions, IP, user agent, audit log, login attempts | `Session`, `AuditLog`, `User` counters | security, abuse prevention | legitimate interest |
| Preferences | notification and marketing consent, timestamps | `NotificationPreference` | respecting communication choices | consent |
| Support | contact form tickets | `SupportTicket` | answering enquiries | legitimate interest / consent |

Special-category data is not intentionally collected. Identity documents may reveal it incidentally; access is restricted and retention is minimised.

## Retention (implemented or configured)

| Data | Retention |
| --- | --- |
| Active account and profile | while the account exists |
| Sessions | 30 days, or until logout/reset |
| Verification tokens | 24 hours (email verification), 60 minutes (password reset) |
| Messages | 24 months after last conversation activity (policy; requires a scheduled job) |
| Audit and security logs | 24 months (policy; requires a scheduled job) |
| Invoices and commission ledger | statutory accounting period (typically 6–10 years depending on jurisdiction) |
| Support tickets | 24 months after closure |
| Deleted account | profile and documents removed/anonymised; financial records retained |

The application currently has **no background job runner**, so time-based deletion must be operated externally (SQL job or scheduled task). This is listed as an open item in `docs/PROGRESS.md`.

## Rights and how they are handled

| Right | Implementation |
| --- | --- |
| Access / portability | Account page → request data export. An `AccountRequest` of type `EXPORT` is created; an administrator fulfils it from the admin console. The agency workspace also offers a company JSON export. |
| Rectification | Profile and company settings; locked commercial records go through support. |
| Erasure | Account page → request deletion (typed confirmation). Creates an `AccountRequest` of type `DELETION`, reviewed by an administrator. Financial records required by law are retained and the requester is told why. |
| Restriction / objection | Support request; administrators can suspend processing while a request is assessed. |
| Consent withdrawal | Account settings toggles marketing consent; withdrawal is timestamped and does not affect transactional messages. |
| Complaint | Privacy contact and supervisory authority are named in the privacy policy. |

Requests are tracked in `AccountRequest` with status so they can be answered within the one-month statutory deadline.

## Security measures relevant to GDPR

- Password hashing with scrypt; hashed session and token storage.
- Role- and object-level authorization on every mutation.
- Private document storage with signed, expiring access and audit logging.
- Data minimisation in public profiles: contact details are shown only to signed-in agencies; documents are never public.
- No advertising cookies or third-party analytics pixels.

## International transfers

Email, hosting and payments may involve processors outside the EEA. Transfers must rely on an adequacy decision or Standard Contractual Clauses plus a transfer impact assessment. Maintain the processor list and DPAs before launch.

## Open items before launch

1. Legal review of the privacy policy, terms and cookie notice.
2. Signed DPAs and a maintained processor/subprocessor list.
3. Scheduled retention jobs for messages, audit logs and closed tickets.
4. Documented backup retention and restore testing (backups contain personal data).
5. Breach response procedure (72-hour notification) and an incident log.
6. DPIA screening for verification-document processing and any profiling; document the outcome.
7. Records of Processing Activities (RoPA) generated from the data map above.
8. Data processing addendum for agencies that use the platform as part of their own services.
