# Academy Security Audit (Phase 10.2)

See `ACADEMY_PRIVACY_AUDIT.md` and `PHASE_10_2_MASTER_AUDIT.md` for defect details. Summary:

- **Defects fixed with tests:** journal/worksheet re-pair leak & missing shared worksheet read;
  story checkpoint forgery; Learn Together role/state/revision/leave/expiry holes; missing adult
  guards (lesson check, assessment, certificate, bookmark); downloads content validation;
  dashboard sensitive aggregates; realtime invalidation.
- **Workshops added secure:** private prep cannot be shared (422); partner shared only on explicit
  steps current couple; outsider/third couple 404; guest-only accept; revision required (400/409);
  unlink cancels runs; admin validation endpoints permission-gated/audited; no private rows.
- **New server-derived invariants:** `replayStorySession`; couple-scoped shared worksheet;
  unlink resets journal/worksheet shares; explicit re-share required after re-pair.
- **Automated actors:** Spouse A/B, third user, outsider couple, re-paired spouse/ex-spouse,
  unauthenticated, non-admin, authorized admin owner. 14 new mastery tests + existing academy
  tests; full API suite 20 files/251 tests pass with `--maxWorkers=2`; database 14 tests.
- **Publication gates:** lesson/story/workshop API checks + DB triggers; corrections versioned.
- **Residual/inherited risks:** admin tokens in `sessionStorage` (P1-06); no E2EE claim; no
  external penetration test/security certification; no device OS/log-bucket audit; rate-limit
  tuning for workshop endpoints relies on global limiter; no malware/media scanning because no
  uploaded Academy media exists.
- **Verdict:** no known unresolved critical Academy authorization/privacy defect in tested
  surface; NOT production-certified until external audit/inherited fixes/device QA complete.
