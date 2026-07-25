# NovaCareer — Open Source Job Portal

A full-stack job board web application built with Flask and SQLite. NovaCareer connects **job seekers** and **employers** through a single platform: employers post and manage listings, seekers search and apply, and both sides track applications through their lifecycle.

## Features

- **Dual user roles** — separate seeker and employer accounts with role-based access control
- **Authentication** — registration and login with PBKDF2-HMAC password hashing (salted, 100,000 iterations) and bearer-token session auth
- **Profiles** — editable profile info (bio, skills, experience, website, avatar, contact details)
- **Job listings**
  - Employers can create, edit, delete, and mark listings as filled/active
  - Public search/filter by keyword, location, and job type
  - Employers can view all of their own listings (including filled ones) with applicant counts
- **Applications**
  - Seekers apply with a cover letter (one application per job)
  - Seekers can track the status of their submitted applications
  - Employers can view applicants for their listings and update application status (`pending`, `reviewing`, `interviewing`, `accepted`, `rejected`)
- **Server-rendered frontend** — single-page-style UI served via Flask templates with separate JS modules for seeker and employer dashboards

## Tech Stack

- **Backend:** Python 3, Flask
- **Database:** SQLite (via Python's built-in `sqlite3` module)
- **Frontend:** HTML, CSS, vanilla JavaScript
- **Auth:** Custom token-based sessions (no external auth library)

## Project Structure

```
.
├── app.py                  # Flask app: routes, auth, jobs, applications APIs
├── database.py              # SQLite connection helper and schema initialization
├── database.db               # SQLite database file
├── test_api.py               # Unit tests for the API (uses a separate test database)
├── templates/
│   └── index.html             # Main HTML page
└── static/
    ├── css/
    │   └── style.css            # Styling
    └── js/
        ├── app.js                # Shared/core frontend logic
        ├── seeker.js              # Job seeker dashboard logic
        └── employer.js            # Employer dashboard logic
```

## Database Schema

- **users** — email, password hash + salt, role (`seeker` or `employer`)
- **sessions** — auth tokens linked to users
- **profiles** — name, contact info, bio, skills, experience, website, avatar
- **jobs** — title, description, requirements, location, job type, salary, deadline, filled status, owning employer
- **applications** — links a seeker to a job with a cover letter and status, unique per (job, seeker)

Tables are created automatically on first run via `init_db()` in `database.py`.

## Getting Started

### Prerequisites

- Python 3.9+
- Flask (`pip install flask`)

### Setup

1. Clone or extract the project files.
2. (Optional) Create a virtual environment:
   ```bash
   python3 -m venv venv
   source venv/bin/activate
   ```
3. Install dependencies:
   ```bash
   pip install flask
   ```
4. (Optional) Set a persistent secret key for signing sessions:
   ```bash
   export SECRET_KEY="your-secret-key-here"
   ```
   If omitted, a random key is generated on each restart (existing sessions will be invalidated).
5. Run the app:
   ```bash
   python3 app.py
   ```
6. Visit `http://localhost:5000` in your browser.

The SQLite database (`database.db`) is created and initialized automatically on first run.

### Running Tests

```bash
python3 test_api.py
```

Tests run against a separate `test_database.db` file so your development data isn't affected.

## API Overview

| Endpoint | Method | Auth | Description |
|---|---|---|---|
| `/api/auth/register` | POST | — | Register a new seeker or employer |
| `/api/auth/login` | POST | — | Log in and receive a session token |
| `/api/auth/logout` | POST | Bearer token | Invalidate the current session |
| `/api/auth/me` | GET | Bearer token | Get current user + profile |
| `/api/profiles/me` | PUT | Bearer token | Update current user's profile |
| `/api/jobs` | GET | — | Search/list active job postings |
| `/api/jobs` | POST | Employer | Create a job listing |
| `/api/jobs/my-listings` | GET | Employer | List the employer's own listings |
| `/api/jobs/<id>` | PUT | Employer (owner) | Edit a listing |
| `/api/jobs/<id>` | DELETE | Employer (owner) | Delete a listing |
| `/api/jobs/<id>/fill` | POST | Employer (owner) | Mark a listing filled/active |
| `/api/jobs/<id>/apply` | POST | Seeker | Apply to a job with a cover letter |
| `/api/applications/seeker` | GET | Seeker | List the seeker's own applications |
| `/api/jobs/<id>/applicants` | GET | Employer (owner) | List applicants for a listing |
| `/api/applications/<id>/status` | PUT | Employer (owner) | Update an applicant's status |

Authenticated requests use the header: `Authorization: Bearer <token>`.

## Notes

- This project uses a hand-rolled auth system for learning purposes — sessions never expire server-side unless explicitly logged out, and there's no rate limiting or CSRF protection. Harden these before any production use.
- The database file (`database.db`) is included with sample/existing data; delete it to start fresh (it will be recreated on the next run).

## License

No license specified — add one if you plan to reuse or distribute this code.
