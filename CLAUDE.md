# Student Attendance System — CLAUDE.md

## Project Overview

University Student Attendance Management System — a full-stack web app for tracking student attendance with role-based access for Admins, Teachers, and Students.

## Tech Stack

| Layer | Tech |
|---|---|
| Runtime | Node.js (v12+) |
| Server | Express.js 4.18.2 |
| Database | SQLite 3 via better-sqlite3 9.4.3 |
| Auth | JWT (jsonwebtoken 9.0.2), 8-hour expiry |
| Passwords | bcryptjs 2.4.3, 10 salt rounds |
| PDF Export | PDFKit 0.14.0 |
| Frontend | Vanilla JS, Bootstrap 5.3.2, Font Awesome 6.5.0 |
| Dev Server | nodemon 3.0.2 |

## Project Structure

```
student-attendance-system/
├── server.js                # Express entry point
├── package.json
├── db/
│   └── database.js          # SQLite schema + admin seed
├── middleware/
│   └── auth.js              # JWT verify + role authorization
├── routes/
│   ├── auth.js              # POST /api/auth/login, GET /api/auth/me
│   ├── admin.js             # Admin CRUD (users, courses, depts, reports)
│   ├── teacher.js           # Sessions + attendance marking
│   └── student.js           # Attendance viewing
└── public/
    ├── index.html           # Login page
    ├── admin.html
    ├── teacher.html
    ├── student.html
    ├── css/style.css
    └── js/
        ├── auth.js          # Shared: token storage, API wrapper, toasts
        ├── admin.js
        ├── teacher.js
        └── student.js
```

## Running the Project

```bash
npm install          # Install dependencies
npm run dev          # Development (nodemon auto-reload)
npm start            # Production
```

App runs at `http://localhost:3000`.

**Environment variables:**
- `PORT` — default `3000`
- `JWT_SECRET` — default `uni_attendance_jwt_secret_2024` (override in production)

## Database

- SQLite file: `db/attendance.db` (auto-created on first run)
- WAL mode and foreign keys enabled
- Admin account auto-seeded on init: `admin@university.edu` / `admin123`

### Tables

| Table | Key Columns |
|---|---|
| `users` | id, name, email, password (bcrypt), role, student_id, department_id |
| `departments` | id, name, code |
| `courses` | id, name, code, department_id, teacher_id, credits, semester, year |
| `enrollments` | id, student_id, course_id — UNIQUE(student_id, course_id) |
| `sessions` | id, course_id, date, topic, created_by |
| `attendance` | id, session_id, student_id, status (present/absent/late), note — UNIQUE(session_id, student_id) |

Cascading deletes: deleting a user removes all related attendance and enrollment records.

## Authentication Flow

1. POST `/api/auth/login` with email + password
2. JWT returned, stored in `localStorage`
3. All API requests send `Authorization: Bearer <token>`
4. Middleware in `middleware/auth.js` validates token and enforces role
5. Expired/invalid token triggers auto-logout on the client

## Roles & Permissions

| Role | Access |
|---|---|
| `admin` | Full system: users, departments, courses, enrollments, all reports |
| `teacher` | Assigned courses only: create sessions, mark attendance, export course reports |
| `student` | Read-only: view enrolled courses and own attendance records |

## API Routes Summary

**Auth** — no token required
`POST /api/auth/login` · `GET /api/auth/me`

**Admin** — `admin` role
`/api/admin/dashboard` · `/api/admin/users` · `/api/admin/departments` · `/api/admin/courses` · `/api/admin/enrollments` · `/api/admin/reports` · `/api/admin/reports/export?format=csv|pdf`

**Teacher** — `teacher` or `admin` role
`/api/teacher/courses` · `/api/teacher/sessions` · `/api/teacher/sessions/:id/attendance` · `/api/teacher/courses/:id/report` · `/api/teacher/courses/:id/export`

**Student** — authenticated
`/api/student/courses` · `/api/student/courses/:id/attendance` · `/api/student/summary`

## Frontend Patterns

- No framework — plain DOM manipulation with `document.getElementById` / `querySelector`
- `public/js/auth.js` exports shared utilities: `getToken()`, `getUser()`, `apiFetch()` (wrapper that injects Bearer token), `showToast()`, `logout()`
- Toast notifications for all user feedback
- Bootstrap modals for all create/edit forms
- Event delegation for dynamically rendered table rows and lists
- Attendance rate formula: `(present + late) / total_sessions × 100`
- Courses below 75% attendance show a warning badge

## Code Conventions

- JavaScript: camelCase variables/functions
- Database columns: snake_case
- SQL uses prepared statements (better-sqlite3) — no string interpolation in queries
- Batch attendance saves use SQLite transactions
- `escapeHtml()` utility used when inserting user content into innerHTML (XSS prevention)
- Emails normalized to lowercase + trimmed before storage and lookup

## Security Notes

- Never use string concatenation in SQL — always use better-sqlite3 prepared statements
- Passwords must go through bcryptjs — never store plaintext
- Role checks happen server-side in middleware, not just client-side
- In production: set a strong `JWT_SECRET`, enable HTTPS, add rate limiting on `/api/auth/login`
- CORS is not configured — assumes same-origin or trusted network

## Export / Reporting

- CSV: plain text, comma-separated, streamed as download
- PDF: generated with PDFKit, includes formatted attendance table with color-coded rates
- Both formats available for admin (all courses) and teacher (per course)
