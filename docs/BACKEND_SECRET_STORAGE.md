# Backend Secret Storage Plan

The Chrome extension must not store provider API keys. Extension storage is fine
for UI preferences, local thread cache, selected model, and backend URL, but not
for long-lived OpenAI, Google, Anthropic, Perplexity, MoonshotAI, or xAI keys.

## Is A Database Required?

Not for the current local developer setup. For local use, provider keys can stay
in `apps/api/.env.local`, and the extension only calls the backend.

A database becomes required when the product supports user-managed provider keys
from the Settings UI. At that point the backend needs a durable per-user secret
store because keys cannot safely live in the extension bundle or browser storage.

## Required Backend Pieces

- Authentication, so a stored key belongs to a specific user.
- A `users` table or equivalent account record.
- A `provider_credentials` table keyed by user and provider.
- Encryption at rest for API keys before database write.
- A key-management boundary such as KMS, hosted secret storage, or an encrypted
  application secret that is not committed to the repo.
- API routes for create/update/delete/list status:
  - `GET /api/provider-keys`
  - `PUT /api/provider-keys/:provider`
  - `DELETE /api/provider-keys/:provider`
- Status-only responses to the extension, for example `configured: true`, never
  the raw API key.

## Suggested Shape

```txt
users
  id
  email
  created_at

provider_credentials
  id
  user_id
  provider
  encrypted_api_key
  created_at
  updated_at
  last_validated_at
```

## Extension Contract

The extension Settings UI may collect a key temporarily in a password field and
send it directly to the backend over HTTPS. It should not save the key to
`chrome.storage.local`, IndexedDB, localStorage, sync storage, or the extension
bundle.

Until this backend exists, provider key fields in the extension should be shown
as backend-managed and disabled.
