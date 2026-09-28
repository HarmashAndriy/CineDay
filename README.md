# Campus Companion

A mobile-first student planning prototype that brings classes, deadlines, commute timing, preparation and daily logistics into one calm Today view.

## Included in this prototype

- Today dashboard with next class, leave time, weather and packing context
- Daily timeline and between-class go-home calculation
- Weekly schedule
- USOS/iCalendar import from a private link or downloaded `.ics` file
- Interactive deadlines and preparation checklist
- Quick-add flow for assignments, exams, classes, projects and pickups
- Transport pass, timetable import and notification settings
- Light and dark themes
- Responsive desktop and mobile layouts
- Device-local persistence for tasks and preferences

## Run locally

```bash
pnpm install
pnpm dev
```

Create a production build with:

```bash
pnpm build
```

This is a frontend product prototype. Timetable import is functional and stored on-device; routing, live weather, notifications, accounts and cloud sync are currently represented as product states rather than connected services.
