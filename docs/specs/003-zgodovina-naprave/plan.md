# Plan 003 – Equipment loan history (US-10)

Technical plan prepared by the agent from `spec.md`.
Skills used: `add-api-endpoint` and `write-backend-test`.

## Approach

A read-only route and a section on the equipment page. No migration, no new library, no ADR
(follows ADR 0008 and 0009).

## Backend

### Service – `backend/src/services/izposoje.js`

`zgodovinaOpreme(opremaId)`: one query over `izposoja` joined with `uporabnik`, with a
`LEFT JOIN` on `zapis_stanja` for each type (`izdaja`, `vrnitev`), ordered by `termin_od DESC`.
It lives next to the other loan queries so it can reuse `POSKODBA_SQL` – the damage rule stays
in one place.

### Route – `backend/src/routes/oprema.js`

`GET /:id/zgodovina`:
`zahtevajPrijavo` → `param('id')` + `preveriVnos` → existence check with `podrobnosti(id)` (`404`)
→ `zahtevajVlogo('skrbnik', 'admin')` (`403`) → `zgodovinaOpreme(id)`.

### Tests – `backend/test/zgodovina.test.js`

- loans in several states are listed, newest term first, without loans of other equipment
- returned loan has both ratings and notes; worse return → `poskodba: true`
- same or better rating → `poskodba: false`; not returned → `poskodba: null`
- equipment without loans → `[]`
- HTTP: `401` without login, `200` for `skrbnik`, `403` for member, `404` for missing equipment
  (also for a member), `400` for an invalid id

## Frontend

`OpremaView.vue`: for `skrbnik`/`admin` a section **Zgodovina** below the existing content, a
table with member, term, state (`STANJA`), rating and note at issue and at return (`OCENE`) and a
**Poškodba** badge. Empty history and API errors are shown as text. No new helper is needed
(`lepDatum`, `STANJA` and `OCENE` already exist).

## E2E

`e2e/tests/06-zgodovina.spec.js`: request → approve → issue → return with damage → the manager
sees the row with both ratings and "Poškodba"; the member does not see the section.

## Risks

- The response contains names of members, so the role check must be on the server.
- Test files run in parallel and the first HTTP login creates the `session` table. With a second
  HTTP test file this became a race on a fresh database, so both files log in through `prijava`
  in `test/pomocnik.js`, which serialises logins with an advisory lock.
- Seed data is shared between E2E tests: the test returns the equipment, so it does not stay busy.
