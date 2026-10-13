# Source-only investigation of unresolved recording references

Source `3a417ee02d7846ddf58d555f402ead316cb05673`, branch `codex/metadata-reference-policy`, based on preserved corrected validation `7339761`. This phase performs no device command, installation, aggregate, playback, backup/export/restore, data movement/deletion, login, server change or push. No original URI/path, record content or voice was read or reported. It uses current source and the already recorded anonymous totals only.

## What the observed totals establish

The previous successful aggregate had21 distinct referenced asset identifiers, 0 confirmed referenced files, 0 missing and21 unsafe. The allowed recording folders had30 confirmed regular files, no missing/unsafe, total9,850,755bytes and max2,185,178bytes. These are different populations. Folder inventory includes unreferenced files, and the SQL references union spans several learning relationships. Their difference does not establish lost, deleted, corrupted or duplicated user data. Confirmed reference0bytes does not establish empty audio.

The old success payload did not collect reason-specific bins. The actual21 may be rejected at URI presence/syntax, alias/root containment, duplicate reference or filesystem type/link/owner/canonical checks. Generic unsafe is not an observed OS access denial. An explicit permission error from lstat would abort the aggregate through the existing safe failure transport. Actual causes and transfer fit remain UNVERIFIED.

## Confirmed source defect and minimal correction

Old reference preprocessing recognized one hardcoded platform alias, then compared other spellings lexically with canonical recording roots. When Context's declared files base and canonical base have the opposite layout, a legitimate recording can be rejected before file stat. The old rewrite also guessed a primary-user alias instead of deriving the current Context's own base.

The shared resolver now accepts only Context's declared files base and its proven canonical base. Constructor proof requires both to resolve to the same canonical base; native preflight requires Context's files directory to be a directory owned by the current UID, with no leaf symlink. Only the same two recording subdirectories are eligible. No other-user/package guess, arbitrary submitted-path canonical fallback, cache search, registry root, whole-files-root search or additional permitted recording directory was added.

After this lexical normalization, the existing lstat owner, symlink, regular-file, single-hardlink and canonical-equality checks still run. Traversal is rejected from the decoded spelling before File normalization. Permission/I/O failures still propagate and stop rather than being converted into safe files. No stored URI, registry binding, row or file is rewritten.

Synthetic production-helper fixtures reproduce the old21-unsafe/30-physical result from one legitimate alias layout. With the correction,21 references resolve and the9 other files remain unreferenced. The opposite alias layout also passes. This is confirmation of a code defect and its repair, **not confirmation of the actual phone's URI/base layout or cause**.

## Registry and recording design

The legacy recording service chooses DOCUMENT recording storage and saves the recorder-provided URI. The installed Expo recorder source places that recording in the document Audio directory. The account-native recorder uses the same allowed recording area. The legacy secondary document recording folder remains eligible. Metadata includes both existing roots but never opens or initializes the separate no-backup ownership registry.

Registry exclusion prevents auth restoration, account binding and ownership-marker mutation during the anonymous all-local aggregate. Registry initialization cannot directly explain the old reference policy rejection because it is not called by this route. It also means this aggregate is not account ownership/export authorization. Normal account access, inode identity, export/restore and server gates are unchanged.

## Safe classification for a later authorized observation

New optional `referenceIssues` exposes exactly12 fixed numeric bins, whose sum must equal `referencedAudio.unsafe`. No paths, names, IDs, raw messages or original URI schemes are returned.

| Stage | Fixed code |
|---|---|
| REFERENCES | ASSET_MISSING, URI_MISSING, URI_INVALID, PATH_TRAVERSAL, OUTSIDE_ALLOWED_ROOT |
| REFERENCED_AUDIO | DUPLICATE_REFERENCE, ROOT_INVALID, OWNER_MISMATCH, SYMBOLIC_LINK, NOT_REGULAR, HARD_LINK, CANONICAL_MISMATCH |

The existing left join now adds only a derived missing-asset boolean, allowing an absent asset row to be distinguished from an invalid URI. The source set and referenced asset identifiers are unchanged; no raw identifiers cross the bridge. Legacy snapshots without bins remain accepted as **unclassified**, never inferred to have zero issues. Unknown keys, nonnumeric bins or mismatched totals are rejected. The Debug UI shows only code/stage/count.

## Verification and next boundary

Related5 suites /36 PASS; Java reference-policy6 + existing stat-policy9 PASS; TypeScript, diff check and Debug Kotlin compile PASS. Synthetic checks cover both proven alias layouts,21 references versus30 physical files, other user/package/cache/registry rejection, prefix confusion, traversal/relative/NUL rejection, unproven alias denial, duplicates/dangling-asset bins and access refusal without fallback. Existing symlink/hardlink/owner checks remain tested. The actual fixed SQL is exercised against a readonly host fixture with no DB-byte change.

No new full-suite or Android runtime result is inferred from these targeted checks. No APK was created or installed. The phone still has the prior corrected implementation. To determine the actual cause, the minimum next step is a separately approved build/update and one numeric-only observation of the fixed bins; no original paths, user content or voice are needed. ACCESS_DENIED must stop. OUTSIDE_ALLOWED_ROOT or owner/link failures do not authorize searching elsewhere or migrating records. Any root expansion, account binding, data repair or movement requires a concrete separate decision. Existing recordings and registry stay untouched; actual cap fit and preservation comparison remain unverified.

## Subsequently authorized device verification

The parent subsequently authorized one corrected update/aggregate. All21 references became confirmed, missing/unsafe and reason bins0; the previous other aggregate values match. The referenced audio-size/count condition now passes. Prior no-device/unknown statements describe the investigation phase. See [actual verification and remaining limits](VERORY_FLIP5_REFERENCE_UPDATE_2026-10-13.md). No extra observation or root expansion followed.
