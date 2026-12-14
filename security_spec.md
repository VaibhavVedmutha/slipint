# LedgerSlip Security Specification (Phase 0)

## 1. Data Invariants
1. **Strict Single-Tenant Isolation**: Every document across `users`, `writers`, `dictionaryEntries`, `bills`, and `bills/{billId}/pages` is strictly owned by `request.auth.uid`. Cross-user reads, list queries, updates, or deletes are mathematically forbidden.
2. **Verified Identity Gate**: All write operations require `request.auth != null` and `request.auth.token.email_verified == true`.
3. **Master Gate on Subcollections**: Every read or write on `bills/{billId}/pages/{pageId}` performs a parent lookup on `/bills/{billId}` to verify existence and ownership (`parent.data.ownerId == request.auth.uid`), and blocks page mutations once the parent bill reaches `status == 'finalized'`.
4. **Terminal State Locking**: Once a `WholesaleBill` transitions to `status == 'finalized'`, further updates to that bill or its child pages are denied.
5. **Temporal & Immutable Integrity**: `ownerId`, `billId`, and `createdAt` are immutable after creation; `createdAt == request.time` on create and `updatedAt == request.time` on create/update.
6. **Bounded Arrays & String Limits**: Every string validates `.size()` against `firebase-blueprint.json` `maxLength`. `items` is strictly bounded to `<= 100` entries and `clarifications` to `<= 30` entries with first-element type validation.

## 2. The "Dirty Dozen" Payloads (All Must Return PERMISSION_DENIED)
1. **Identity Spoofing on Bill Create**: Authenticated as `uid_A`, creating `/bills/bill_1` with `ownerId: "uid_B"`.
2. **Shadow Field Injection on Writer Create**: Creating `/writers/w_1` with an extra undeclared field `isAdmin: true`.
3. **Unverified Email Write**: Authenticated with `email_verified: false` attempting to create `/dictionaryEntries/d_1`.
4. **ID Poisoning**: Creating `/bills/invalid!id$with%bad#chars` or a 200-char document ID.
5. **Oversized String Denial of Wallet**: Updating `/users/uid_A` with a 500-character `shopName` (exceeds maxLength 120).
6. **Client-Forged Timestamp**: Creating `/bills/bill_2` with `createdAt` set to a past client timestamp instead of `request.time`.
7. **Immutable Field Tampering**: Updating `/bills/bill_1` attempting to alter `createdAt` or `ownerId`.
8. **Terminal State Bypass**: Updating a bill whose existing `status == "finalized"` back to `status: "draft"`.
9. **Orphaned Subcollection Page**: Creating `/bills/nonexistent_bill/pages/page_1` when parent bill does not exist.
10. **Cross-Tenant Page Write**: Authenticated as `uid_B`, writing `/bills/bill_owned_by_A/pages/page_9`.
11. **Unbounded Array Injection**: Writing `/bills/bill_1/pages/page_1` with 101 items or non-map first element `items: ["bad"]`.
12. **Blanket List Query Scraping**: Authenticated as `uid_B`, issuing an unscoped `list` query on `/bills` or `/dictionaryEntries` without `where('ownerId', '==', 'uid_B')`.
