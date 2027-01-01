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

## Data, login & roles
Leads live in Supabase (`public.leads`). The CRM requires Supabase Auth login;
nobody can see leads with just the link. `config.js` holds only the project URL
and publishable/anon key — RLS in `supabase/schema.sql` restricts data to active
employees in `public.profiles`:
- **admin** (Kunal): everything + Admin · Employees panel (add/remove/deactivate
  employees, change roles)
- **manager** (Nitin bhai): view/add/edit/delete leads
- **sales** (Himani): view/add/edit leads

Setup: run `supabase/schema.sql` in the Supabase SQL Editor (edit the three seed
emails first), then each person opens the CRM and uses
“First time? Set your password” with their added email — or the admin sets a
temporary password for them in the Admin panel. Never commit service-role keys.

## Deploy on Netlify
Connect this GitHub repo in Netlify. `netlify.toml` publishes the root folder with no build step.
