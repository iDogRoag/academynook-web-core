# AcademyNook - Master AI Developer Scope

## 1. Project Overview
**AcademyNook** is a secure, B2B2C multi-sided marketplace connecting parents with verified tutors for in-person individual and small-group tutoring. 
* **Primary Value Prop:** Streamlines the friction of finding educators, forming collaborative learning pods (up to 5 students), and handling automated payment splitting via escrow. 
* **Retention Strategy:** Enforces on-platform retention through encrypted messaging (soft-fencing external contact info), Stripe auto-split payments, and built-in insurance protections.

## 2. Target Tech Stack
* **Framework:** Next.js (App Router)
* **Styling:** Tailwind CSS + Shadcn UI (or similar accessible component library)
* **Database/Auth:** Supabase or Firebase (PostgreSQL/NoSQL)
* **Payments:** Stripe Connect (critical for complex multi-party routing, auto-splits, and escrow holding)
* **Icons:** Lucide React

## 3. Design System & UI Directives
**Typography:**
* Headings: `font-poppins` or `font-nunito` (friendly, geometric sans-serif)
* Body/UI: `font-inter` (highly legible for dense data)

**Color Palette:**
* Primary (Trust/Action): Slate Blue (`bg-blue-600`, `#2563EB`)
* Secondary (Growth/Success): Emerald (`bg-emerald-500`, `#10B981`)
* Backgrounds: Soft Off-White (`bg-slate-50`, `#F8FAFC`)
* Text: Dark Slate (`text-slate-800`, `#1E293B`)
* Alerts: Amber (`text-amber-500` for warnings), Red (`text-red-500` for destructive)

**UX/UI Agent Rules (CRITICAL):**
1. **No Monolithic Forms:** Use progressive disclosure. Delay asking for full addresses or child details until a parent actively books a session. Use multi-step wizards for Tutor onboarding.
2. **Soft Fencing:** Do not use harsh error blocks if a user types an email/phone number in chat. Instead, trigger a gentle tooltip explaining that off-platform booking voids their platform insurance.
3. **Optimistic UI:** Dashboard widgets and the "Group Ledger" should update instantly on click while the database syncs in the background.

## 4. Core Database Entities (High-Level Schema)
* **Users:** `id`, `role` (parent | tutor | admin | corporate), `name`, `auth_provider`, `wallet_balance_cents`, `subscription_tier`.
* **TutorProfiles:** `user_id`, `bio`, `hourly_rate_cents`, `subjects`, `verified_status`.
* **Groups (Learning Pods):** `id`, `creator_id`, `title`, `subject`, `max_students`, `status`.
* **GroupMembers (The Join Table):** `group_id`, `parent_id`, `student_name`.
* **Sessions:** `id`, `group_id`, `tutor_id`, `duration_hours`, `scheduled_time`, `status` (pending | confirmed | completed | disputed).
* **Ledger_Entries (The Auto-Split):** `session_id`, `parent_id`, `amount_due_cents`, `fee_cents`, `payment_status`, `voucher_applied`.

## 5. Phase 1 (MVP) Feature Requirements

### A. Authentication & Onboarding
* **Parents:** Google/Email SSO. Skip heavy profile setup. Land immediately on the Tutor Search directory.
* **Tutors:** Asynchronous setup. Let them build their public profile (photo, rate, bio) first. Lock job applications behind a "Verification Upload" step (degrees, background checks).

### B. Tutor Search & Group Formation
* **Search:** Filterable directory of tutors (subject, rate, location).
* **Unified Booking & Bidding:** Parents can send a direct "Group Request" to a specific tutor OR post an open job to the marketplace for multiple tutors to submit proposals to.
* **In-App Interviews:** A dedicated UI state within the secure messaging system for parents to interview shortlisted candidates before officially clicking "Hire".
* **Group Shared Space:** A distinct view for assembled parents featuring a Chat Discussion tab, a Calendar tab, and a Ledger tab.

### C. The Group Ledger & Payments (The Core Engine)
* **Auto-Split Logic:** The total session cost is automatically divided by the number of participating students.
* **Corporate Vouchers:** The checkout UI must prioritize and automatically apply corporate B2B credits if they exist in the parent's wallet before charging their personal card.
* **Escrow Holding:** Funds are captured and held in a Stripe connected account.
* **Release Trigger:** Tutor marks attendance AND submits pedagogical **Session Notes** -> Parent confirms completion -> Escrow releases funds to Tutor. 
* **Cancellation Edge Case:** If a parent cancels 24-48 hours prior (50% refund), the UI must prompt the remaining group members to approve a recalculated auto-split to cover the missing escrow funds.
* **Vacation Pausing:** Groups must have the ability to temporarily pause their ongoing schedules and billing during school holidays without losing their assembled pod or their tutor.

### D. Dashboards
* **Parent Dashboard:** Features an "Up Next" widget showing the very next booked session, and an "Urgency Matrix" separating critical alerts (e.g., "Confirm payment release") from standard notifications.
* **Tutor Command Center:** Visual earnings charts, a feed of algorithmic job matches, and a gamified progress bar showing steps to unlock their next "Reputation Badge".
* **Admin Mediation Panel:** A triage view combining session data, location update logs, and encrypted chat history to resolve parent/tutor disputes.

## 6. Accessibility (a11y) Directives
All generated UI components must strictly adhere to WCAG 2.1 AA standards.

* **Semantic HTML First:** Use native `<button>`, `<nav>`, `<dialog>`, and `<form>` elements rather than attaching click handlers to `<div>` tags.
* **ARIA Attributes:** Apply explicit `aria-label` or `aria-labelledby` tags to icon-only buttons, custom widgets, and complex components like the Group Ledger. 
* **Dynamic States:** Use `aria-live="polite"` for asynchronous updates, such as successful Stripe payment notifications or new messages in the group chat.
* **Keyboard Focus:** Ensure a highly visible `:focus-visible` utility class is applied globally to all interactive elements. Do not suppress focus rings.
* **Color Contrast & Indicators:** Ensure text contrast meets the minimum 4.5:1 ratio. Never use color as the sole indicator of an error or success state; always pair it with an icon or explicit text (e.g., a warning triangle icon for failed payments).

## 7. Monetization & B2B Economics

### A. The Transactional Engine (Trust & Support Fee)
* **Model:** The platform charges a percentage-based fee on top of the tutor's base rate for every session.
* **UX Strategy:** This fee must be explicitly broken out as a line item at checkout named the "Trust & Support Fee." This reminds users they are paying for escrow security, background checks, and session insurance, heavily discouraging off-platform circumvention.

### B. SaaS Subscriptions (AcademyNook Plus)
* **Model:** A recurring monthly/annual subscription for parents that unlocks premium features.
* **Features:** Zero Trust & Support Fees, Priority Matchmaking (bumped to the top of the tutor job board), and Vacation Pausing capabilities.
* **Inline Upsell UX:** The subscription must be pitched directly *inside* the checkout flow as an expanding component, not on a separate pricing page. When a parent clicks the upsell, the UI must dynamically recalculate their cart, striking through the current session's fee to show immediate ROI. 

### C. Corporate B2B Vouchers
* **Model:** Selling bulk blocks of prepaid session credits to corporate HR departments as an employee wellness benefit.
* **B2B Dashboard UX:** The corporate admin portal must focus purely on ROI reporting (e.g., "Hours of Employee Time Saved," "Utilization Rate"). It must ensure absolute privacy, showing anonymized redemption data without revealing student names or subjects.