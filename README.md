# Latest Skincare — Stripe subscriptions + routine email

This version replaces the demo card form with Stripe-hosted subscription Checkout. After Stripe sends a verified `checkout.session.completed` webhook, the server rebuilds the customer’s skincare routine and sends it through your SMTP provider. Stripe can separately send its own receipt/paid-invoice email.

## 1. Install

```bash
npm install
cp .env.example .env
```

## 2. Create Stripe products and recurring prices

In Stripe Dashboard, create three products with monthly recurring prices:

- Essential — $19/month
- Complete — $39/month
- Concierge — $69/month

Copy each `price_...` ID into `.env`.

## 3. Add Stripe keys

Put your **test secret key** in `STRIPE_SECRET_KEY`. Never place the secret key in `public/index.html` or commit `.env`.

For local webhook testing, install Stripe CLI and run:

```bash
stripe login
stripe listen --forward-to localhost:3000/api/stripe-webhook
```

Copy the printed `whsec_...` value to `STRIPE_WEBHOOK_SECRET`.

## 4. Configure custom email delivery

Stripe sends payment receipts, but the personalized routine is a custom transactional email, so configure an SMTP account in `.env`. This works with providers such as Postmark, SendGrid SMTP, Mailgun SMTP, Amazon SES, or a business mailbox that permits SMTP.

## 5. Run

```bash
npm start
```

Open `http://localhost:3000`. For Stripe test Checkout, use Stripe’s standard test card `4242 4242 4242 4242`, any future expiration date, and any three-digit CVC.

## 6. Production deployment

Set `PUBLIC_URL` to your HTTPS domain and create a Stripe Dashboard webhook endpoint:

`https://yourdomain.com/api/stripe-webhook`

Subscribe it to `checkout.session.completed`, then set the endpoint’s signing secret as `STRIPE_WEBHOOK_SECRET`. Add all environment variables in the host’s settings. Deploy to a Node-capable host such as Render, Railway, Fly.io, or a server/VPS; a static-only Netlify upload cannot run `server.js` without converting the backend to serverless functions.

In Stripe Dashboard, enable automatic customer receipts under **Settings → Business → Customer emails → Successful payments**. For subscription invoice emails, review **Settings → Billing → Subscriptions and emails**.

## Important production notes

- The webhook is the payment source of truth; do not fulfill only from the success page.
- Stripe retries failed webhooks. This sample returns HTTP 500 when email delivery fails so Stripe can retry.
- Before significant traffic, record fulfilled Checkout Session IDs in a database to guarantee idempotency and prevent duplicate routine emails.
- Add Terms, Privacy, cancellation/refund language, and appropriate consent before launching subscriptions.
- The routine is educational, not medical diagnosis or treatment.

## Added growth and trust features
The landing page now includes an ingredient library, SEO-oriented educational guides, email lead magnet, contact form, FAQ, trust disclosures, affiliate disclosure, medical disclaimer, privacy summary, membership terms, refund-policy placeholder, social content positioning, and a future-feature roadmap. Configure `CONTACT_EMAIL` and SMTP variables for the new forms.

Before launch, replace policy placeholders with business-specific terms and obtain legal review for the markets where you sell.
