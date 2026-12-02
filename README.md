# Office Building Floor Plan Designer

Next.js (App Router) · TypeScript · MongoDB/Mongoose · Tailwind · React Konva · Zustand · Zod

## Getting started
```powershell
Copy-Item .env.example .env.local
# Set MONGODB_URI in .env.local, then:
npm install
npm run dev
```
Check the database connection at `/api/health`.

Run the project checks with `npm run lint`, `npm run typecheck`,
`npm run test:geometry`, `npm run test:autosave`, `npm run test:export`, and
`npm run build`.

## Dashboard and building API
The dashboard lists, searches, filters, creates, edits, and deletes building
projects. New and edited projects open the building configuration screen for
type, footprint, dimensions, units, height and floor-by-floor settings. Building
configuration is stored through Mongoose:

- `GET` / `POST` `/api/buildings`
- `PATCH` / `DELETE` `/api/buildings/:buildingId`
- `GET` `/api/buildings/:buildingId`

New projects start with a 24 m × 18 m rectangular footprint, 12 m total height,
and three floors. Measurements and polygon vertices are stored in millimetres;
unit selection changes display and input conversion only. Floor configuration
is embedded on the building, while existing floor layouts and design elements
remain separate and are not changed when configuration is edited. Deleting a
building still removes its floors, elements, and design versions.

## Floor management
Creating a building generates floor records from its floor configuration. Use
`/buildings/:buildingId/floors` to review and manage floors; the dashboard also
links directly to each building's floor list. Floor creation, editing, and
deletion are available through:

- `GET` / `POST` `/api/buildings/:buildingId/floors`
- `GET` / `PATCH` / `DELETE` `/api/buildings/:buildingId/floors/:floorId`
- `POST` `/api/buildings/:buildingId/floors/:floorId/duplicate`
- `POST` `/api/buildings/:buildingId/floors/generate`

Floor numbers are unique within a building. Changing the configured floor count
never removes existing floors or saved designs; increases offer to generate new
floor records, while reductions require separate, confirmed deletion from floor
management. Duplicating a floor copies its configuration and elements into new
records with independent IDs.

The editor at `/buildings/:buildingId/floors/:floorId/editor` provides a
React-Konva 2D workspace with drawing tools for walls, rooms, rectangles,
doors, windows, columns, stairs, elevators and dimension annotations. It
supports millimetre-based snapping to wall endpoints and intersections,
alignment guides, live wall/opening dimensions, room area and perimeter,
boundary/overlap/opening warnings, and display in metres, centimetres,
millimetres, feet, or inches. Selection, dragging, resizing, rotation, precise element
properties, undo/redo, save and reload remain available. Element coordinates,
dimensions and annotation units/offsets are persisted in millimetres;
`/api/buildings/:buildingId/floors/:floorId/elements` loads and replaces only
the selected floor's layout. Run `npm run test:geometry` for geometry utility
tests. Layout edits are autosaved after a short debounce; the editor header
shows save state, and manual save remains available. Floor revisions prevent
stale editor sessions from overwriting newer layouts. The History panel lists,
previews, and restores saved layout snapshots after confirmation:

- `GET` `/api/buildings/:buildingId/floors/:floorId/versions`
- `GET` / `POST` `/api/buildings/:buildingId/floors/:floorId/versions/:versionId`

Each snapshot contains the complete element list for that floor. The current
application has no authentication provider, so versions record `anonymous`
as the modifier.

## Vector export and print sheets
The editor's Export panel downloads editable SVG in millimetre coordinates and
ASCII DXF with millimetre units, a boundary layer, element-category layers, and
dimension labels. Print sheets support A4, A3, or A2 in portrait or landscape,
with a fit-checked 1:50, 1:100, 1:200, or 1:500 scale, title block, designer and
revision fields, north indicator, scale bar, element legend, and configurable
display precision. Print / Save
as PDF opens the browser's print dialog; select "Save as PDF" and keep print
scaling at 100% to retain the stated scale. PDF creation is performed by the
browser. DWG export/import and arbitrary external-format imports are not
supported.

## Backups and current limitations
Back up MongoDB regularly with these PowerShell commands. Configure
`MONGODB_RESTORE_URI` for a separate, verified database before restoring, then validate
the restored buildings, floors, elements, and version history before directing
users to it. Store backup archives securely and test restores routinely.

```powershell
mongodump --uri "$env:MONGODB_URI" --archive="floorplan-backup.archive.gz" --gzip
mongorestore --uri "$env:MONGODB_RESTORE_URI" --archive="floorplan-backup.archive.gz" --gzip
```

Authentication, organization ownership, role-based access, project invitations,
review comments/statuses, and audit logs are not implemented. APIs currently
have no user identity or authorization boundary and must not be exposed as a
multi-user production service. The geometric warnings are drafting checks only;
they are not structural engineering analysis or building-code certification.

## Target folder structure
```
src/
├── app/                    # Routes only (pages, layouts, route handlers)
│   ├── dashboard/
│   ├── buildings/[buildingId]/floors/[floorId]/editor/
│   └── api/                # buildings, floors, elements, layout, versions
├── components/ui/          # Reusable, domain-free UI (Button, Modal, Input...)
├── features/               # Client code grouped by domain
│   ├── buildings/          # components, hooks, api (fetch wrappers)
│   ├── floors/
│   └── editor/
│       ├── components/     # toolbar, properties, canvas (React Konva)
│       ├── tools/          # one module per drawing tool
│       ├── store/          # Zustand slices (document, viewport, history)
│       ├── hooks/
│       └── geometry/       # Pure functions: units, area, snapping, hit-tests
├── server/                 # Server-only code
│   ├── db/                 # connection utility
│   ├── models/             # Mongoose models
│   ├── services/           # Business logic (route handlers stay thin)
│   └── http/               # Error + response helpers
├── schemas/                # Zod schemas shared by client and server
├── constants/              # Enums and unit tables (single source of truth)
├── config/                 # Validated environment
├── lib/                    # Generic helpers
└── types/                  # Shared TypeScript types
```

## Key conventions
- **Geometry is stored in millimetres.** Pixels exist only at render time.
- Route handlers: parse with Zod, call a service, return via `ok()/created()`, wrapped in `handle()`.
- Enums are defined once in `src/constants` and reused by Mongoose, Zod and the UI.
- The application is a 2D floor-plan designer; 3D features are out of scope.
