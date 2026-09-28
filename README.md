# Campus Companion

A mobile-first student planning prototype that brings classes, deadlines, commute timing, preparation and daily logistics into one calm Today view.

## Included in this prototype

- Today dashboard with next class, leave time, weather and packing context
- Daily timeline and between-class go-home calculation using Transitous, with a user-set fallback
- Weekly schedule
- USOS/iCalendar import from a private link or downloaded `.ics` file
- Interactive deadlines and preparation checklist
- Quick-add flow for assignments, exams, classes, projects and pickups
- Transport pass, timetable import and notification settings
- Light and dark themes
- Responsive desktop and mobile layouts
- Supabase accounts and per-user cloud persistence

## Run locally

```bash
pnpm install
pnpm dev
```

Create a production build with:

```bash
pnpm build
```

Public-transport routing is provided by [Transitous](https://transitous.org/) using OpenStreetMap and open timetable data. Campus caches route results and falls back to the user's typical one-way trip time when routing is unavailable. This project is intended to remain open-source and non-commercial while it uses the community Transitous endpoint.
