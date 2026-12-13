# GurukulAI — Google Cloud (GCP) Plan

Last updated: 12 Dec 2026

## Thodkyat uttar

**Atta GCP signup karu naka.** Free trial **$300 credit, 90 divas** sathi asto. Countdown signup kelyabarobar suru hoto, ani to thambavta kinva vadhavta yet nahi.

- Aaj (12 Dec 2026) signup kela tar trial **12 March 2027** la samptel.
- Final demo April 2027 madhe aahe, mhanje tya veli credit sampleli asel.
- Mhanun **final demo chya ~80 divas aadhi** signup kara. Udaharan: demo 20 April 2027 asel tar **1 February 2027** la signup kara. Trial 2 May 2027 paryant chalel.

Tova paryant sagla development **local** ani **free tools** var kara.

## Mahatvache niyam (trial che)

| Goshta | Mahiti |
| --- | --- |
| Credit | $300, 90 divas, je aadhi sampel te |
| Kon gheu shakto | Jyane aadhi kadhich Google Cloud, Firebase kinva Maps sathi paise bharle nahit, ani aadhi trial ghetla nahi |
| Card | Credit kinva debit card lagel (identity verification sathi). Prepaid ani virtual card chalat nahit. India madhe INR billing account lagto |
| Paise katnar ka? | Nahi. Tumhi swataha "Upgrade to paid" kela tarach paise lagtat |
| Trial sampla ani upgrade nahi kela tar | Billing account band hoto, sagle services thambtat, ani data delete sathi mark hoto |
| **Gemini / AI** | **16 Nov 2026 nantar signup kelelyanna $300 credit Gemini (Vertex AI) kinva AI Studio sathi vaparta yet nahi.** LLM sathi Gemini API cha vegla free tier vapara |
| Always Free | Trial vegla. Kahi services darmahina free: Cloud Run (2 million requests/mahina), Cloud Storage 5 GB (fakt US regions), ek e2-micro VM |

## Phase 0 — Atta te January 2027: GCP shivay kaam

Kharch: ₹0.

| Kaam | Kasa karayche |
| --- | --- |
| Backend (Spring Boot) | Laptop var chalva |
| Database (PostgreSQL) + Redis | Laptop var Docker madhe chalva (`docker compose`) |
| SymPy verifier (Python) | Laptop var vegla chota service |
| React website | Laptop var dev server. Team la dakhvaycha asel tar Vercel kinva Firebase Hosting cha free plan |
| Flutter app | Emulator kinva phone var. Phone la laptop cha IP address deun backend shi jodta yeto |
| LLM (notes, questions) | Google AI Studio madhun **Gemini API free key** ghya. Card lagat nahi, pan rate limits astat |
| Sagalyanna ekach database hava asel tar | Neon kinva Supabase cha free PostgreSQL (limits aadhi check kara) |

**Secrets:** API keys `.env` file madhe theva ani `.env` kadhich commit karu naka. Web repo **public** aahe, tyamule commit zaleli key konalahi disel.

## Phase 1 — Signup cha divas (~1 Feb 2027)

Ha setup ekach divsat purna hoto.

1. **Kon signup karel:** Onkar (repo admin). Ekach account; teammates na project madhe add kara, swatacha trial gheu naka.
2. **Project banva:** `gurukulai` navacha ek project.
3. **Region:** `asia-south1` (Mumbai), mhanje Indian users sathi vegvan.
4. **Budget alert lava (sagalyat aadhi):** Billing → Budgets madhe $300 cha budget, 50%, 90% ani 100% var email alert.
5. **Team access (IAM):** Owner fakt Onkar. Shivam, Kajal ani Pranay la deploy karayla lagnare limited roles dya, Owner nahi.
6. **Secret Manager:** database password, Gemini key ani Razorpay keys ithe theva, code madhe nahi.
7. **"Upgrade to paid" kadhich dabu naka.** Trial sampla tari paise katnar nahit.

## Phase 2 — February te April 2027: deploy, pilot, demo

| Bhag | GCP service | Kharch (andaj) |
| --- | --- | --- |
| Spring Boot API | Cloud Run | Pilot sathi bahutek Always Free madhe |
| SymPy verifier | Cloud Run (vegla service) | Bahutek Always Free madhe |
| PostgreSQL | Cloud SQL, sagalyat lahan instance (shared CPU, 10 GB) | Google cha andaj ~$9.37/mahina, mhanje 3 mahinyat ~$30 |
| Redis | Managed Memorystore mahag padto. Free e2-micro VM var Redis chalva, kinva v1 madhe Redis vagla | ~$0 |
| Videos, images | Cloud Storage | Pilot madhe kami |
| React website | Firebase Hosting kinva Cloud Run | Kami |
| LLM | Gemini API free tier. Kami padla tar Gemini API che vegla billing (trial credit chalat nahi) | Free tier madhe ₹0 |

Dhyan theva: GPU, mothe VMs, Cloud SQL "High availability" ani Memorystore he credit lavkar sampavtat. Vaparat nastana Cloud SQL instance **Stop** kara.

## Phase 3 — Demo nantar (May 2027)

1. Trial sampnyachya aadhi database cha **backup export** kara.
2. Tharva: project band karayche, ki chalu thevayche. Chalu thevle tar Cloud SQL sathi darmahina paise lagtil.
3. Deck madhla backup plan: tech Docker containers college server var kinva swasta VPS var chalavta yetat.

## Ajun ek option: education credits

Google Cloud course sathi **education credits** pan deto. Hi credits faculty member request karto ani students redeem kartat. Prof. Nevase na vichara ki GurukulAI sathi te milu shaktat ka. Milale tar trial che 90 divas vachavta yetil.

## Sources

- [Free Google Cloud features and trial offer (official)](https://docs.cloud.google.com/free/docs/free-cloud-features)
- [Google Cloud Free Trial FAQs](https://cloud.google.com/signup-faqs?hl=en)
- [Supplemental T&Cs for Google Cloud Free Trial](https://cloud.google.com/terms/free-trial)
- [Use UPI for Google Cloud payments (India)](https://docs.cloud.google.com/billing/docs/resources/upi-payment-india)
- [Cloud Run pricing](https://cloud.google.com/run/pricing)
- [Cloud Storage pricing](https://cloud.google.com/storage/pricing)
- [Cloud SQL for PostgreSQL pricing examples](https://cloud.google.com/sql/docs/postgres/pricing-examples?hl=en)
- [Gemini API pricing](https://ai.google.dev/gemini-api/docs/pricing) · [Gemini API rate limits](https://ai.google.dev/gemini-api/docs/rate-limits)
- [Get and redeem education credits](https://docs.cloud.google.com/billing/docs/how-to/edu-grants)
