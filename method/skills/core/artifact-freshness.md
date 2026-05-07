# Artifact Freshness

Use artifact body hashes to detect meaningful drift.

Metadata-only changes such as `updatedAt` do not make dependents stale. Body changes in source artifacts do. When stale artifacts are found, offer:

1. Regenerate downstream artifacts.
2. Continue explicitly with stale artifacts and record the decision.
3. Stop so the user can edit artifacts.

Before release, stale artifacts are flagged as warnings. The user decides whether to refresh, override, or proceed. Method does not block.
