# Release Desk

Release Desk is a small issue board for tracking software defects during release testing. Report a defect with reproduction steps and severity, filter the board, and move an issue through Open, In progress, and Resolved. Reopen an issue when its fix fails verification.

Built for the Frigga Cloud Software Developer Intern assessment.

## Screenshots

![Issue board with three sample defect reports](docs/screenshots/board.png)

![Defect detail with reproduction steps and a status control](docs/screenshots/detail.png)

## Run locally

Use Node.js 22.13 or later, npm and an accessible MongoDB instance. You can use a local MongoDB server or a MongoDB Atlas cluster.

1. Clone the repository and run `npm ci` from its root.
2. Copy `server/.env.example` to `server/.env`. The example connects to MongoDB locally. For Atlas, set `MONGODB_URI` to your connection string and ensure the cluster allows your client to connect.
3. Run `npm run dev`. Open the URL printed by Vite, usually `http://localhost:5173`. Vite forwards API requests to Express on port 3001. Keep the example port for development unless you also change the Vite proxy.

To serve the production build locally, run `npm run build` and `npm start`, then open `http://127.0.0.1:3001`.

## Architecture

React renders the board, report form and issue detail. Each view uses the same request function. Express validates body fields, identifiers and filters before calling Mongoose. MongoDB stores reports and timestamps. The API updates status with a single database operation and returns the saved document. The UI reloads the board after a confirmed write and retains the report input when a save fails.

| Location | Responsibility |
| --- | --- |
| `client/src/` | React views, request handling and styles |
| `server/src/app.js` | Express routes, input validation and error responses |
| `server/src/issue.js` | Mongoose schema, enums and response serialization |
| `server/src/index.js` | Database connection, HTTP startup and shutdown |
| `server/test/`, `tests/e2e/` | MongoDB integration and browser tests |

## API

| Method and path | Result |
| --- | --- |
| `POST /api/issues` | Create an open issue and return it with status 201 |
| `GET /api/issues?status=open&severity=high` | Return matching issues, newest first. Both filters are optional |
| `GET /api/issues/:id` | Return the saved issue |
| `PATCH /api/issues/:id` | Save the status and return the updated issue |

```json
{"title":"Export skips a row","steps":"Export a three-row report and inspect the final line.","severity":"high"}
```

Send `{"status":"resolved"}` in a PATCH request. The accepted statuses are `open`, `in_progress` and `resolved`. Invalid input returns HTTP 400, for example `{"error":"Choose a valid status."}`. A valid ID with no matching record returns HTTP 404 and `{"error":"Issue not found."}`.

## Tests

```sh
npm run test:api
npx playwright install chromium
npm run test:e2e
```

The API suite checks the response and stored MongoDB data. The browser suite runs the built app against its own MongoDB instance and checks reporting, filtering, resolving, reopening, reload, retry after a failed save and keyboard navigation at phone width. Test databases are disposable. The first run may download a MongoDB binary and Chromium.

The production build, eight API integration tests and three browser workflow tests passed. The API tests include an API process restart. The browser tests include keyboard navigation at phone width.

## Known limitations

Release Desk is designed for a single trusted team running one internal instance. It has no accounts, permissions, issue editing beyond status, or pagination.

## Code0 development activities

The Code0 VS Code extension was installed and opened. Account sign-in is pending, so there are no completed Code0 activities to report yet.
