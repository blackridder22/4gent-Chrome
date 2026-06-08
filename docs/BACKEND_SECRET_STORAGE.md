# Local Provider Key Storage

The current local-first Chrome extension stores provider API keys directly in
`chrome.storage.local`.

This is intentionally simple for self-hosted and local usage. There is no
encrypted vault, passphrase, unlock flow, auth system, backend database, or
backend-managed provider key storage in this phase.

## Storage Location

The extension uses `chrome.storage.local` as its local database for:

- Chat sessions
- Settings
- Backend API URL
- Selected model
- Context preference
- Provider API keys

Provider keys are stored under:

```ts
const PROVIDER_KEYS_STORAGE_KEY = "agent-chrome:provider-api-keys:v1";
```

Shape:

```ts
type ProviderApiKeys = Partial<Record<CloudProvider, string>>;
```

Example:

```json
{
  "openai": "sk-...",
  "google": "AIza...",
  "anthropic": "sk-ant-..."
}
```

## Guardrails

- Saved keys are not rendered back into password inputs.
- The UI shows only saved status and a masked suffix.
- Keys are not saved into chat messages or local history.
- Keys are not logged by extension code.
- Chat and title requests send only the active model provider's key.
- Ollama requests send no provider credential.
- `chrome.storage.local.setAccessLevel({ accessLevel: "TRUSTED_CONTEXTS" })`
  is used so content scripts cannot read extension storage.

## Backend Usage

For each `/api/chat` or `/api/title` request, the extension may include one
transient credential:

```ts
credential?: {
  provider: CloudProvider;
  apiKey: string;
  source: "chrome-storage";
};
```

The backend uses that key only for the current request. If no transient
credential is sent, the backend falls back to its environment variable for the
selected provider.

## Future SaaS Warning

This is not an enterprise security model. A public SaaS version should revisit
provider key management with user auth, server-side encrypted storage, status
only responses, and a clear key-management boundary such as KMS or hosted secret
storage.
