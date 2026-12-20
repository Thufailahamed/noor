/** Phase 10.2 Academy content validation pipeline (machine-readable for CI).
 *  Run from repo root: node_modules/.bin/tsx noor-together/scripts/validate-academy-content.mts
 *  Writes docs/academy-content-validation.json and exits non-zero on blocking errors. */
import { writeFileSync } from 'node:fs';
import {
  ACADEMY_COURSES, ACADEMY_PATHS, ACADEMY_SOURCES, SIMULATIONS, SKILLS, STORIES, WORKSHOPS,
  CHARACTERS, ENVIRONMENTS, storyBranchReport, validateAcademyCatalog,
} from '../packages/academy/src/index.js';

const report = validateAcademyCatalog();
const registries = {
  characterKeys: CHARACTERS.map((c) => c.key),
  environmentKeys: ENVIRONMENTS.map((e) => e.key),
  sourceIds: ACADEMY_SOURCES.map((s) => s.id),
  skillKeys: SKILLS.map((s) => s.key),
};
const narratives = [...STORIES, ...SIMULATIONS].map((def) => {
  const branch = storyBranchReport(def, registries);
  return {
    key: def.key, kind: def.kind, status: def.status, reviewStatus: def.reviewStatus,
    valid: branch.valid, errors: branch.errors, warnings: branch.warnings,
    totalNodes: branch.totalNodes, reachableNodes: branch.reachableNodes.length,
    totalChoices: branch.totalChoices, reachableChoices: branch.reachableChoices,
    endings: branch.endings, paths: branch.paths, maxDepth: branch.maxDepth,
  };
});
const output = {
  schemaVersion: 1,
  phase: '10.2',
  generatedAt: new Date().toISOString(),
  valid: report.valid && narratives.every((n) => n.valid),
  counts: report.counts,
  errors: report.errors,
  warnings: report.warnings,
  sources: ACADEMY_SOURCES.map((s) => ({ id: s.id, type: s.type, reference: s.reference, reviewStatus: s.reviewStatus, lastVerified: s.lastVerified })),
  courses: ACADEMY_COURSES.map((c) => ({ key: c.key, pathKey: c.pathKey, reviewStatus: c.reviewStatus, religiousReview: c.religiousReview, professionalReview: c.professionalReview, lessons: c.modules.flatMap((m) => m.lessons).length })),
  paths: ACADEMY_PATHS.map((p) => ({ key: p.key, status: p.status, sensitive: p.sensitive })),
  workspaces: WORKSHOPS.map((w) => ({ key: w.key, status: w.status, reviewStatus: w.reviewStatus, steps: w.steps.length })),
  narratives,
};
writeFileSync(new URL('../docs/academy-content-validation.json', import.meta.url), JSON.stringify(output, null, 2) + '\n', 'utf8');
console.log(`Academy validation: ${output.valid ? 'PASS' : 'FAIL'} · ${report.counts.courses} courses, ${report.counts.lessons} lessons, ${report.counts.sources} sources, ${report.counts.stories} stories, ${report.counts.simulations} simulations, ${report.counts.skills} skills, ${report.counts.workshops} workshops, ${narratives.length} narrative branch reports`);
if (!output.valid) {
  for (const e of report.errors) console.error(`ERROR ${e}`);
  for (const n of narratives) for (const e of n.errors) console.error(`ERROR ${n.key}: ${e}`);
  process.exit(1);
}
