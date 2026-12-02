# CareBridge React Web Application

The web application serves administrators, teachers, and parents.

## Running locally

```bash
cp .env.example .env   # set VITE_API_URL to the Laravel API
npm install
npm run dev            # http://localhost:5173
```

| Command | Purpose |
| --- | --- |
| `npm run dev` | Start the development server |
| `npm run build` | Type-check and build for production |
| `npm run lint` | Run the linter |

## Current base

- React, TypeScript, Vite, Tailwind CSS, React Router
- `src/api/client.ts`: typed fetch wrapper with the `{ message, errors }` error envelope
- Routes: `/` (home), `/login` (form wired to `POST /auth/login`), and a 404 page

Still to add: server-state management, form validation, route guards by role, component tests, and browser end-to-end tests.

Follow the feature structure in [PROJECT_STRUCTURE.md](../PROJECT_STRUCTURE.md). The application must consume the Laravel API and must not connect directly to PostgreSQL.
