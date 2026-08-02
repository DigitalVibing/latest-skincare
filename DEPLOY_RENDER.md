# Deploy Latest Skincare on Render

This project is ready for a free Render web-service deployment and will receive a free `onrender.com` subdomain.

## Before deploying

1. Create the three recurring monthly products/prices in Stripe.
2. Copy the Stripe secret key and the three `price_...` IDs.
3. Choose an SMTP provider for custom recommendation emails.
4. Never upload a completed `.env` file to GitHub.

## GitHub upload

Create a new empty GitHub repository, then run these commands from this project folder:

```bash
git init
git add .
git commit -m "Deploy Latest Skincare"
git branch -M main
git remote add origin https://github.com/YOUR_USERNAME/latest-skincare.git
git push -u origin main
```

## Render deployment

1. Sign in to Render with GitHub.
2. Select **New > Blueprint**.
3. Choose the `latest-skincare` repository.
4. Render will detect `render.yaml`.
5. Enter all secret environment variables when prompted.
6. Set `PUBLIC_URL` to your Render address after it is assigned, for example:

```text
https://latest-skincare.onrender.com
```

7. Deploy again after setting `PUBLIC_URL`.

## Stripe webhook

Create a Stripe webhook endpoint at:

```text
https://YOUR-RENDER-SUBDOMAIN.onrender.com/api/stripe-webhook
```

Subscribe to `checkout.session.completed`. Copy the endpoint signing secret (`whsec_...`) into Render as `STRIPE_WEBHOOK_SECRET`, then redeploy.

## Test

Use Stripe test mode and test card `4242 4242 4242 4242`, any future expiration date, and any 3-digit CVC.

## Important

A free Render subdomain is not a custom domain. A custom domain such as `latestskincare.com` usually must be purchased separately. Render's free service may sleep when inactive, so the first load can take longer.
