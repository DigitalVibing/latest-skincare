'use strict';

require('dotenv').config();
const path = require('path');
const express = require('express');
const helmet = require('helmet');
const nodemailer = require('nodemailer');
const Stripe = require('stripe');

const required = ['STRIPE_SECRET_KEY', 'STRIPE_WEBHOOK_SECRET'];
for (const key of required) {
  if (!process.env[key]) console.warn(`[configuration] Missing ${key}`);
}

const stripe = new Stripe(
  process.env.STRIPE_SECRET_KEY || 'sk_test_placeholder',
  {
    apiVersion: '2025-03-31.basil'
  }
);
const app = express();
const port = Number(process.env.PORT || 3000);
const publicUrl = (process.env.PUBLIC_URL || `http://localhost:${port}`).replace(/\/$/, '');

app.use(helmet({contentSecurityPolicy: false}));

const priceIds = {
  Essential: process.env.STRIPE_PRICE_ESSENTIAL,
  Complete: process.env.STRIPE_PRICE_COMPLETE,
  Concierge: process.env.STRIPE_PRICE_CONCIERGE
};

function buildRecommendations(data) {
  const recs = [];
  const cleanser = data.skinType === 'Oily' || String(data.concern).includes('Acne')
    ? ['Gentle gel cleanser', 'Use morning and evening; avoid harsh scrubs.']
    : ['Cream or lotion cleanser', 'Use a non-stripping cleanser to protect the skin barrier.'];
  recs.push(cleanser);
  if (String(data.concern).includes('Acne')) recs.push(['Salicylic acid or benzoyl peroxide treatment', data.sensitivity === 'High' ? 'Start only 1–2 nights weekly and consider clinician guidance.' : 'Introduce gradually on alternate nights.']);
  if (String(data.concern).includes('Dark spots')) recs.push(['Brightening serum', 'Look for niacinamide, azelaic acid, or vitamin C; daily sunscreen is essential.']);
  if (String(data.concern).includes('Texture')) recs.push(['Leave-on exfoliant', 'Choose a gentle BHA or AHA and avoid combining multiple exfoliants.']);
  if (String(data.concern).includes('Fine lines')) recs.push(['Retinoid night treatment', data.sensitivity === 'High' ? 'Consider a low-strength option after speaking with a professional.' : 'Start 2 nights weekly, then increase slowly as tolerated.']);
  if (String(data.concern).includes('Redness')) recs.push(['Barrier-support serum', 'Look for ceramides, panthenol, centella, or colloidal oatmeal.']);
  if (String(data.concern).includes('Dullness')) recs.push(['Hydrating serum', 'Use humectants such as glycerin or hyaluronic acid on slightly damp skin.']);
  recs.push(['Moisturizer', data.skinType === 'Oily' ? 'Choose a lightweight, non-comedogenic gel-cream.' : 'Choose a richer ceramide-based cream.']);
  recs.push(['Broad-spectrum SPF 30+', 'Apply every morning; reapply during prolonged outdoor exposure.']);
  const max = data.steps === '3' ? 3 : data.steps === '5' ? 5 : 7;
  return recs.slice(0, max);
}

function clean(value, max = 100) {
  return String(value || '').replace(/[<>]/g, '').trim().slice(0, max);
}

function smtpTransport() {
  const port = Number(process.env.SMTP_PORT || 587);
  return nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port,
    secure: String(process.env.SMTP_SECURE).toLowerCase() === 'true',
    auth: process.env.SMTP_USER ? {user: process.env.SMTP_USER, pass: process.env.SMTP_PASS} : undefined
  });
}

async function sendRoutineEmail({email, name, plan, profile}) {
  if (!process.env.SMTP_HOST || !process.env.EMAIL_FROM) {
    throw new Error('SMTP is not configured; routine email was not sent.');
  }
  const recommendations = buildRecommendations(profile);
  const rows = recommendations.map(([title, text], index) => `
    <tr><td style="padding:14px 0;border-bottom:1px solid #eadfd6;vertical-align:top;width:34px;font-weight:700;color:#714329">${index + 1}</td>
    <td style="padding:14px 0;border-bottom:1px solid #eadfd6"><strong>${title}</strong><br><span style="color:#665d56">${text}</span></td></tr>`).join('');
  const textRoutine = recommendations.map(([title, text], i) => `${i + 1}. ${title} — ${text}`).join('\n');

  await smtpTransport().sendMail({
    from: process.env.EMAIL_FROM,
    to: email,
    subject: `Your Latest Skincare ${plan} routine`,
    text: `Hi ${name},\n\nThank you for subscribing to Latest Skincare ${plan}.\n\n${textRoutine}\n\nProfile: ${profile.skinType}; concern: ${profile.concern}; sensitivity: ${profile.sensitivity}; budget: ${profile.budget}.\n\nThese recommendations are educational and are not a diagnosis or promise to cure a condition. Patch-test new products and consult a licensed clinician for persistent or severe concerns.`,
    html: `<!doctype html><html><body style="margin:0;background:#f7f1e9;font-family:Arial,sans-serif;color:#211c18"><div style="max-width:640px;margin:auto;padding:32px 20px"><div style="background:#fffdfa;border-radius:24px;padding:34px"><div style="font-family:Georgia,serif;font-size:32px;color:#714329">Latest Skincare</div><p>Hi ${name},</p><p>Thank you for subscribing to the <strong>${plan}</strong> membership. Here is your personalized product-category routine:</p><table style="border-collapse:collapse;width:100%">${rows}</table><p style="margin-top:24px"><strong>Your profile:</strong> ${profile.skinType} skin · ${profile.concern} · ${profile.sensitivity} sensitivity · ${profile.budget} budget.</p><p style="font-size:12px;line-height:1.5;color:#665d56">These recommendations are educational and are not a medical diagnosis or a promise to cure a condition. Patch-test new products. Seek licensed clinical advice for persistent, painful, severe, or rapidly changing concerns.</p></div></div></body></html>`
  });
}

// Stripe requires the unparsed raw request body for signature verification.
app.post('/api/stripe-webhook', express.raw({type: 'application/json'}), async (req, res) => {
  let event;
  try {
    event = stripe.webhooks.constructEvent(req.body, req.headers['stripe-signature'], process.env.STRIPE_WEBHOOK_SECRET);
  } catch (error) {
    console.error('[stripe webhook] Signature verification failed:', error.message);
    return res.status(400).send(`Webhook Error: ${error.message}`);
  }

  if (event.type === 'checkout.session.completed') {
    const session = event.data.object;
    const metadata = session.metadata || {};
    const profile = {
      skinType: metadata.skinType,
      concern: metadata.concern,
      sensitivity: metadata.sensitivity,
      steps: metadata.steps,
      budget: metadata.budget,
      actives: metadata.actives
    };
    const email = session.customer_details?.email || session.customer_email;
    try {
      await sendRoutineEmail({
        email,
        name: metadata.customerName || session.customer_details?.name || 'there',
        plan: metadata.plan || 'membership',
        profile
      });
      console.log(`[fulfillment] Routine sent for Checkout Session ${session.id}`);
    } catch (error) {
      // Return 500 so Stripe retries the webhook. Use a durable job/database before high-volume production use.
      console.error('[fulfillment] Routine email failed:', error);
      return res.status(500).send('Fulfillment failed');
    }
  }
  res.json({received: true});
});

app.use(express.json({limit: '50kb'}));



function validEmail(value) {
  return /^\S+@\S+\.\S+$/.test(String(value || '').trim());
}

app.post('/api/free-guide', async (req, res) => {
  const email = clean(req.body?.email, 160).toLowerCase();
  if (!validEmail(email)) return res.status(400).json({error: 'Enter a valid email address.'});
  if (!process.env.SMTP_HOST || !process.env.EMAIL_FROM) return res.status(503).json({error: 'Email delivery is not configured yet.'});
  try {
    await smtpTransport().sendMail({
      from: process.env.EMAIL_FROM,
      to: email,
      subject: 'Your 7-Day Latest Skincare Reset',
      text: `Your 7-Day Skincare Reset\n\nDay 1: Pause new actives and note how your skin feels.\nDay 2: Use a gentle cleanser, moisturizer, and SPF only.\nDay 3: Patch-test one targeted product.\nDay 4: Keep the routine simple and monitor irritation.\nDay 5: Review hydration, tightness, and oiliness.\nDay 6: Continue only well-tolerated products.\nDay 7: Take the Latest Skincare survey to build your next routine.\n\nThis guide is educational and not medical advice.`,
      html: `<div style="font-family:Arial,sans-serif;max-width:620px;margin:auto;color:#211c18"><h1 style="font-family:Georgia,serif;color:#714329">Your 7-Day Skincare Reset</h1><ol><li>Pause new actives and note how your skin feels.</li><li>Use a gentle cleanser, moisturizer, and SPF only.</li><li>Patch-test one targeted product.</li><li>Keep the routine simple and monitor irritation.</li><li>Review hydration, tightness, and oiliness.</li><li>Continue only well-tolerated products.</li><li>Take the Latest Skincare survey to build your next routine.</li></ol><p style="font-size:12px;color:#665d56">Educational information only; not medical advice.</p></div>`
    });
    res.json({ok: true});
  } catch (error) {
    console.error('[free-guide]', error);
    res.status(500).json({error: 'The guide could not be sent right now.'});
  }
});

app.post('/api/contact', async (req, res) => {
  const name = clean(req.body?.name, 80);
  const email = clean(req.body?.email, 160).toLowerCase();
  const message = clean(req.body?.message, 2000);
  if (!name || !validEmail(email) || message.length < 5) return res.status(400).json({error: 'Complete all contact fields.'});
  const inbox = process.env.CONTACT_EMAIL || process.env.SMTP_USER;
  if (!process.env.SMTP_HOST || !process.env.EMAIL_FROM || !inbox) return res.status(503).json({error: 'Contact email is not configured yet.'});
  try {
    await smtpTransport().sendMail({
      from: process.env.EMAIL_FROM,
      to: inbox,
      replyTo: email,
      subject: `Latest Skincare contact from ${name}`,
      text: `Name: ${name}\nEmail: ${email}\n\n${message}`
    });
    res.json({ok: true});
  } catch (error) {
    console.error('[contact]', error);
    res.status(500).json({error: 'Your message could not be sent right now.'});
  }
});

app.post('/api/create-checkout-session', async (req, res) => {
  try {
    const plan = clean(req.body?.plan, 30);
    const customerName = clean(req.body?.customer?.name, 80);
    const customerEmail = clean(req.body?.customer?.email, 160).toLowerCase();
    const survey = req.body?.survey || {};
    const price = priceIds[plan];

    if (!price || !price.startsWith('price_')) return res.status(400).json({error: 'This membership is not configured in Stripe yet.'});
    if (!customerName || !/^\S+@\S+\.\S+$/.test(customerEmail)) return res.status(400).json({error: 'Enter a valid name and email address.'});

    const metadata = {
      plan,
      customerName,
      skinType: clean(survey.skinType),
      concern: clean(survey.concern),
      sensitivity: clean(survey.sensitivity),
      steps: clean(survey.steps, 10),
      budget: clean(survey.budget),
      actives: clean(survey.actives)
    };

    const session = await stripe.checkout.sessions.create({
      mode: 'subscription',
      customer_email: customerEmail,
      line_items: [{price, quantity: 1}],
      allow_promotion_codes: true,
      billing_address_collection: 'auto',
      metadata,
      subscription_data: {metadata},
      success_url: `${publicUrl}/?success=1&session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${publicUrl}/?canceled=1`
    });

    res.json({url: session.url});
  } catch (error) {
    console.error('[checkout]', error);
    res.status(500).json({error: 'Unable to start Stripe Checkout. Check the server configuration.'});
  }
});

app.use(express.static(path.join(__dirname, 'public')));
app.get('*', (_req, res) => res.sendFile(path.join(__dirname, 'public', 'index.html')));

app.listen(port, () => console.log(`Latest Skincare running at ${publicUrl}`));
