# Gifted Delights CRM

Simple manual CRM for Gifted Delights cake enquiries.

## What it tracks
- Customer name and phone
- Inquiry date, cake date and cake time
- Status: New / Qualified / Price Sent / Follow-up / Booked / Lost
- Assigned: Himani / Nitin bhai / Kunal
- Cake type, flavour, size, price, advance and balance due
- Next follow-up date and notes

## Views
- Follow-ups due today / overdue
- Due tomorrow
- Cakes in the next 7 days
- Booked orders with balance due
- Search and filters, WhatsApp and call buttons

## Run locally
Open `index.html` in a browser, or serve the folder:
```bash
python3 -m http.server 8000
```

## Data
First version stores leads in browser `localStorage` — no customer data is in this repo.
For shared data, create a Supabase project, run `supabase/schema.sql`, enable Auth + RLS
policies, then fill `config.js` with the project URL and **public anon key only**.
Never commit service-role keys or other secrets.

## Deploy on Netlify
Connect this GitHub repo in Netlify. `netlify.toml` publishes the root folder with no build step.
