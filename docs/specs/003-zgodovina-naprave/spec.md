# Spec 003 – Equipment loan history (US-10)

- User story: **US-10 – Zgodovina posamezne naprave** (`docs/05-uporabniske-zgodbe.md`), functionality F10
- Issue: #16
- Status: implemented in PR `feat/16-zgodovina-naprave`

## User story

**As** an equipment manager **I want** to see all loans and damage of one piece of equipment
**so that** I can find damage patterns and responsibility.

## Context

- All data already exists in `izposoja`, `zapis_stanja` and `uporabnik`
  (`docs/03-podatkovni-model.md`), so **no schema change**.
- The damage rule already exists (`POSKODBA_SQL` in `services/izposoje.js`): the rating at return
  is worse than the rating at issue. The history must use the same rule.
- ADR 0009: reading is a `GET` route with the shared error format. ADR 0008: SQL lives in `services/`.

## Requirements

1. A manager (`skrbnik`) or `admin` sees every loan of the equipment, in **all** states:
   member name, term (from–to) and state.
2. A returned loan shows both ratings (at issue and at return) with their notes.
3. A loan with a worse rating at return than at issue is marked **Poškodba**.
4. A member (`clan`) does not see the section and gets `403` from the API.
5. The newest term is listed first (as in US-09).
6. The history is also available for equipment that is not `na_voljo`, including `arhivirana`.

## API

`GET /api/oprema/:id/zgodovina` – requires role `skrbnik` or `admin`.

`200` returns an array:

```json
[
  {
    "id": 7,
    "termin_od": "2026-11-08T09:00:00.000Z",
    "termin_do": "2026-11-09T09:00:00.000Z",
    "status": "vrnjena",
    "clan": "Ime Priimek",
    "ocena_izdaja": "brez_poskodb",
    "opomba_izdaja": null,
    "ocena_vrnitev": "poskodovano",
    "opomba_vrnitev": "Razbit zaslon",
    "poskodba": true
  }
]
```

Ratings and notes are `null` when the record does not exist yet; `poskodba` is then `null`.

| Case | Response |
|---|---|
| success | `200` array (empty if the equipment was never requested) |
| not logged in | `401 NI_PRIJAVE` |
| invalid id | `400 NEVELJAVEN_VNOS` |
| equipment does not exist | `404 NI_NAJDENO` |
| logged in as member | `403 NI_DOVOLJENJA` |

The checks run in the order of the table, so existence (`404`) is checked before the role (`403`),
as issue #16 asks. This reveals nothing new: every logged-in user can already read
`GET /api/oprema/:id`.

## Acceptance criteria (from US-10)

1. The equipment page (`OpremaView.vue`) has a section "Zgodovina" that shows all loans of this
   equipment: member, term and state.
2. For every returned loan the ratings at issue and at return are visible, with both notes.
3. Loans whose rating at return is worse than at issue are marked "Poškodba".
4. A member does not see the section; a direct API call returns `403`.

## Out of scope

- Pagination, filtering and export of the history.
- History of equipment status changes (US-11).
- Statistics over several pieces of equipment (US-12).
