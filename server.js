// server.js
//
// All 5 Konduyt scenario demos, consolidated into ONE app -- previously five
// separate Render services, each with its own environment variables and its
// own point of failure. These are demos of one product, not five separate
// customer projects, so they're deployed as one thing now: one Render
// service, one set of credentials, one thing to keep alive.
//
// Uses ONE Konduyt project's keys for all five scenarios. That project needs:
//   - Two connected providers (e.g. Paystack + Flutterwave)
//   - A shared method (e.g. mpesa) with Paystack as primary and Flutterwave
//     added as a fallback -- this single setup satisfies the recurring demo
//     (needs Paystack specifically, for charge_authorization), the failover
//     demo (needs the primary+fallback chain), and incidentally makes the
//     cross-border demo more interesting if the two providers cover
//     different countries. One-time-purchase and pay-as-you-go have no
//     special requirement beyond any connected provider.
// See README.md for the full, real setup steps.

require('dotenv').config();
const express = require('express');
const path = require('path');
const app = express();

// Explicit routes for each scenario page, registered BEFORE express.static.
// Registering them after (as an earlier version of this file did) meant
// they were actually dead code: express.static matches the /recurring
// directory first and 301-redirects to /recurring/ itself, which then
// resolves to public/recurring/index.html on its own -- works for a real
// browser (redirects are followed automatically) but never actually
// reaches these handlers, and returns a 301 rather than serving the page
// directly. Registering them first means they genuinely run.
for (const route of ['recurring', 'onetime', 'failover', 'crossborder', 'payg']) {
  app.get(`/${route}`, (req, res) => {
    res.sendFile(path.join(__dirname, 'public', route, 'index.html'));
  });
}

app.use(express.static('public'));
app.use(express.json());

const KONDUYT_API = process.env.KONDUYT_API_BASE || 'https://konduyt-api.onrender.com';
const SECRET_KEY = process.env.KONDUYT_SECRET_KEY;
const PUBLISHABLE_KEY = process.env.KONDUYT_PUBLISHABLE_KEY;
const PORT = process.env.PORT || 3000;
const FAILOVER_METHOD = process.env.DEMO_METHOD || 'mpesa';

if (!SECRET_KEY) {
  console.warn(
    '\n[warning] KONDUYT_SECRET_KEY is not set.\n' +
    'Copy .env.example to .env and fill in the real keys from your one\n' +
    'Konduyt demos project -- see README.md for the exact setup.\n' +
    'Pages will load, but every "create" action will fail until this is set.\n'
  );
}
if (!PUBLISHABLE_KEY) {
  console.warn('\n[warning] KONDUYT_PUBLISHABLE_KEY is not set -- the one-time-purchase demo needs it.\n');
}

// ---------- Landing page: lists all five, no separate deploy needed ----------
app.get('/api/demos', (req, res) => {
  res.json({
    configured: !!SECRET_KEY,
    demos: [
      { id: 'recurring', name: 'Recurring subscription', path: '/recurring' },
      { id: 'onetime', name: 'One-time purchase', path: '/onetime' },
      { id: 'failover', name: 'Failed payment + rerouting', path: '/failover' },
      { id: 'crossborder', name: 'Cross-border payment', path: '/crossborder' },
      { id: 'payg', name: 'Pay-as-you-go', path: '/payg' },
    ],
  });
});

// ---------- Recurring subscription ----------
// (was konduyt-test-recurring-subscription -- same real logic, routes prefixed)
const PLAN = { name: 'Pro Plan', amount: 1000000, currency: 'KES', interval: 'monthly' };

app.get('/api/recurring/plan', (req, res) => {
  res.json(PLAN);
});

app.post('/api/recurring/create-session', async (req, res) => {
  if (!SECRET_KEY) {
    return res.status(500).json({ error: 'server_not_configured', message: 'KONDUYT_SECRET_KEY is not set on this server.' });
  }
  try {
    const r = await fetch(`${KONDUYT_API}/v1/payment_sessions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${SECRET_KEY}` },
      body: JSON.stringify({
        amount: PLAN.amount, currency: PLAN.currency,
        recurring: true, interval: PLAN.interval,
        reference: `sub_test_${Date.now()}`,
      }),
    });
    const data = await r.json();
    if (!r.ok) return res.status(r.status).json(data);
    res.json({ ...data, plan: PLAN });
  } catch (e) {
    res.status(502).json({ error: 'konduyt_unreachable', message: String(e) });
  }
});

// ---------- One-time purchase ----------
// (was konduyt-test-onetime-purchase)
const ITEM = { name: 'Wireless Headphones', amount: 499900, currency: 'KES' };

app.get('/api/onetime/item', (req, res) => {
  res.json({ ...ITEM, publishableKey: PUBLISHABLE_KEY || null });
});

app.post('/api/onetime/create-charge', async (req, res) => {
  if (!SECRET_KEY) {
    return res.status(500).json({ error: 'server_not_configured', message: 'KONDUYT_SECRET_KEY is not set on this server.' });
  }
  const method = req.body && req.body.method;
  try {
    const r = await fetch(`${KONDUYT_API}/v1/payments`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${SECRET_KEY}` },
      body: JSON.stringify({ amount: ITEM.amount, currency: ITEM.currency, method, customer: {} }),
    });
    const data = await r.json();
    res.status(r.status).json(data);
  } catch (e) {
    res.status(502).json({ error: 'konduyt_unreachable', message: String(e) });
  }
});

// ---------- Failed payment + rerouting ----------
// (was konduyt-test-failover-demo)
const FAILOVER_ITEM = { name: 'Failover Demo Purchase', amount: 500000, currency: 'KES', method: FAILOVER_METHOD };

app.get('/api/failover/item', (req, res) => {
  res.json({ ...FAILOVER_ITEM, configured: !!SECRET_KEY });
});

app.post('/api/failover/create-payment', async (req, res) => {
  if (!SECRET_KEY) {
    return res.status(500).json({ error: 'server_not_configured', message: 'KONDUYT_SECRET_KEY is not set on this server.' });
  }
  try {
    const r = await fetch(`${KONDUYT_API}/v1/payments`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${SECRET_KEY}` },
      body: JSON.stringify({ amount: FAILOVER_ITEM.amount, currency: FAILOVER_ITEM.currency, method: FAILOVER_ITEM.method }),
    });
    const data = await r.json();
    const r2 = await fetch(`${KONDUYT_API}/v1/payments/${data.id}`, { headers: { Authorization: `Bearer ${SECRET_KEY}` } });
    const full = await r2.json();
    res.status(r.status).json(full);
  } catch (e) {
    res.status(502).json({ error: 'konduyt_unreachable', message: String(e) });
  }
});

// ---------- Cross-border payment ----------
// (was konduyt-test-crossborder)
const XB_AMOUNT = 500000;
const XB_CURRENCY = 'KES';

app.get('/api/crossborder/config', (req, res) => {
  res.json({ publishableKey: PUBLISHABLE_KEY || null, amount: XB_AMOUNT, currency: XB_CURRENCY });
});

app.get('/api/crossborder/eligible/:country', async (req, res) => {
  if (!PUBLISHABLE_KEY) {
    return res.status(500).json({ error: 'server_not_configured' });
  }
  try {
    const r = await fetch(
      `${KONDUYT_API}/checkout/config?pk=${PUBLISHABLE_KEY}&amount=${XB_AMOUNT}&currency=${XB_CURRENCY}&customer_country=${req.params.country}`
    );
    const data = await r.json();
    res.status(r.status).json(data);
  } catch (e) {
    res.status(502).json({ error: 'konduyt_unreachable', message: String(e) });
  }
});

// ---------- Pay-as-you-go ----------
// (was konduyt-test-payg)
const PAYG_PRICE_PER_UNIT = 250;
const PAYG_CURRENCY = 'KES';

function currentUsage() {
  return 20 + Math.floor(Math.random() * 180);
}

app.get('/api/payg/bill', (req, res) => {
  const units = currentUsage();
  res.json({ units, pricePerUnit: PAYG_PRICE_PER_UNIT, currency: PAYG_CURRENCY,
            amount: units * PAYG_PRICE_PER_UNIT, configured: !!SECRET_KEY });
});

app.post('/api/payg/create-session', async (req, res) => {
  if (!SECRET_KEY) {
    return res.status(500).json({ error: 'server_not_configured', message: 'KONDUYT_SECRET_KEY is not set on this server.' });
  }
  const amount = req.body && req.body.amount;
  if (!Number.isInteger(amount) || amount <= 0) {
    return res.status(400).json({ error: 'invalid_amount' });
  }
  try {
    const r = await fetch(`${KONDUYT_API}/v1/payment_sessions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${SECRET_KEY}` },
      body: JSON.stringify({ amount, currency: PAYG_CURRENCY, recurring: false, reference: `usage_${Date.now()}` }),
    });
    const data = await r.json();
    res.status(r.status).json(data);
  } catch (e) {
    res.status(502).json({ error: 'konduyt_unreachable', message: String(e) });
  }
});

app.listen(PORT, () => {
  console.log(`Konduyt demos running at http://localhost:${PORT}`);
});
