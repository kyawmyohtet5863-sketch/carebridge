# CareBridge API Conventions

## Base URL

```text
/api/v1
```

## Format

- HTTPS in non-local environments
- JSON request and response bodies
- ISO 8601 date and time values
- UUIDs or non-sequential public identifiers for externally exposed records
- Consistent pagination, validation, and error envelopes

## Example success response

```json
{
  "data": {
    "id": "student-public-id",
    "name": "Example Student"
  }
}
```

## Example validation error

```json
{
  "message": "The submitted data is invalid.",
  "code": "validation_failed",
  "errors": {
    "mark": ["The mark must not exceed the configured maximum."]
  },
  "error_codes": {
    "mark": ["max"]
  }
}
```

## Error codes

Every error response carries a stable `code` so clients can show the message in the reader's language (planning report v1.1, section 7). `message` and `errors` stay in English and are the fallback for codes a client does not know.

| Status | `code` |
| --- | --- |
| 400 | `bad_request` |
| 401 | `unauthenticated` |
| 403 | `forbidden` |
| 404 | `not_found` |
| 405 | `method_not_allowed` |
| 409 | `conflict` |
| 422 | `validation_failed` |
| 429 | `too_many_requests` |
| Other | `server_error` |

A `422` also carries `error_codes`: for each field, one code per failed rule, named after the Laravel rule in snake case (`required`, `max`, `date`, `in`, ...). Custom rule classes give `invalid`. Some errors have their own code, for example `auth.failed` for wrong sign-in details.

Codes are part of the contract: renaming one is a breaking change. Text written by people (names, comments, reasons) is never translated.

## Authorization

Every protected request must check authentication and resource authorization. Controllers must not depend on frontend role checks.

Examples:

- A teacher requesting a student must have an active assignment covering the student's section and requested subject.
- A guardian requesting a student must have an active `guardian_students` relationship.
- A guardian requesting a report must also satisfy `status = published`.

## Initial endpoint groups

```text
POST   /api/v1/auth/login
POST   /api/v1/auth/logout
GET    /api/v1/me

GET    /api/v1/students
GET    /api/v1/students/{student}
GET    /api/v1/classes/{class}/students

GET    /api/v1/attendance
POST   /api/v1/attendance/bulk

GET    /api/v1/exam-periods
POST   /api/v1/results/bulk

GET    /api/v1/monthly-reports/{report}
POST   /api/v1/monthly-reports/{report}/submit
POST   /api/v1/monthly-reports/{report}/return
POST   /api/v1/monthly-reports/{report}/publish
```

The final endpoint design must be represented in an OpenAPI document and tested against both React and Flutter clients.
