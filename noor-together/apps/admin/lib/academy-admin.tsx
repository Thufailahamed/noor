'use client';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { api } from './api';
import { useAdmin } from './shell';

type LessonRow = {
  id: string; course_id: string; slug: string; title: string; status: string;
  review_status: string; religious_review: string; professional_review: string; classification: string; version: number;
};
type StoryRow = { key: string; kind: string; category: string | null; title: string; status: string; review_status: string; version: number; duration_minutes: number; cover_key: string; updated_at: number };
type StoryDetail = {
  story: {
    key: string; kind: string; title: string; synopsis: string; objectives: string[]; durationMinutes: number;
    environmentKey: string; characterKeys: string[]; chapters: { id: string; title: string }[];
    nodes: unknown[]; startNodeId: string; sourceIds: string[]; skillKeys: string[];
    status: string; reviewStatus: string; version: number;
  };
  validation: { valid: boolean; errors: string[]; warnings: string[] };
  coverage: { valid: boolean; totalNodes: number; reachableNodes: string[]; totalChoices: number; reachableChoices: number; endings: string[]; paths: number; maxDepth: number; errors: string[]; warnings: string[] };
  reviews: { id: string; review_type: string; status: string; note: string | null; created_at: number }[];
};
type WorkshopRow = {
  key: string; title: string; synopsis: string; objectives: string[]; durationMinutes: number; coverKey: string;
  environmentKey: string; characterKeys: string[]; steps: { key: string; kind: string; title: string; share: string; minutes: number }[];
  sourceIds: string[]; action: { label: string; route: string } | null; status: string; reviewStatus: string; version: number; updatedAt: number;
};
type SourceRow = { id: string; type: string; title: string; reference: string; detail: string; review_status: string; last_verified: string | null };
type ReviewRow = { id: string; content_type: string; content_id: string; review_type: string; status: string; reviewer_id: string | null; note: string | null; created_at: number };

const text = (v: unknown) => (v === null || v === undefined ? '—' : String(v));
const dateText = (ms: unknown) => (typeof ms === 'number' && ms > 0 ? new Date(ms).toLocaleString() : '—');

const STORY_TEMPLATE = JSON.stringify({
  key: 'new-story-key', kind: 'story', title: 'New story title', synopsis: 'What this fictional story teaches.',
  objectives: ['One clear educational objective'], durationMinutes: 5, coverKey: 'academy/story/new-story-key',
  environmentKey: 'cozy-living-room', characterKeys: ['adam', 'maryam'],
  chapters: [{ id: 'ch1', title: 'Chapter one' }],
  nodes: [
    { id: 's1', kind: 'scene', chapterId: 'ch1', environmentKey: 'cozy-living-room', text: 'Open the scene with a specific everyday moment.', nextNodeId: 'd1' },
    { id: 'd1', kind: 'dialogue', chapterId: 'ch1', speaker: 'Maryam', characterKey: 'maryam', expression: 'thoughtful', text: '“An ordinary line of dialogue.”', nextNodeId: 'dec1' },
    { id: 'dec1', kind: 'decision', chapterId: 'ch1', text: 'What happens next?', choices: [
      { id: 'a', label: 'A constructive response', nextNodeId: 'end', explanation: 'Explain why this response helps.', perspective: 'The thoughtful partner', decisionKind: 'constructive' },
      { id: 'b', label: 'A defensive response', nextNodeId: 'end', explanation: 'Explain the trade-off without shaming.', perspective: 'The defensive partner', decisionKind: 'subjective' },
    ] },
    { id: 'end', kind: 'story_end', chapterId: 'ch1', text: 'Story complete — what did you notice?', nextNodeId: null },
  ],
  startNodeId: 's1', sourceIds: ['src-original-editorial'], skillKeys: [], status: 'draft', reviewStatus: 'draft',
}, null, 2);

const LESSON_TEMPLATE = JSON.stringify([
  { id: 'read-1', kind: 'illustrated_reading', title: 'Lesson reading', body: 'Original teaching text for the draft lesson.', illustrationKey: 'academy/draft/lesson', altText: 'Illustration showing a couple learning together at home.' },
  { id: 'check-1', kind: 'multiple_choice', prompt: 'Knowledge check question?', options: ['Correct option', 'Distractor option'], answerIndex: 0, explanation: 'Why the correct answer is right.' },
  { id: 'summary-1', kind: 'summary', title: 'Remember', points: ['One concise takeaway.'] },
], null, 2);

type Tab = 'overview' | 'lessons' | 'stories' | 'workshops' | 'sources' | 'validation';

/** Academy Studio (Phase 10.2): functional authoring and review workspace.
 *  - Create validated draft lessons and draft stories (typed JSON schema, server validated).
 *  - Record editorial/religious/professional reviews with notes and review history.
 *  - Publish only through server-side gates; corrections return content for re-review.
 *  - Inspect narrative branch coverage, workshop definitions, source registry and catalog validation.
 *  Private learner rows (journals, reflections, answers, progress) are never requested here. */
export function AcademyStudio() {
  const admin = useAdmin();
  const canManage = admin.permissions.includes('catalog.manage');
  const canReview = admin.permissions.includes('content.review');
  const [tab, setTab] = useState<Tab>('overview');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState('');

  const [overview, setOverview] = useState<Record<string, unknown> | null>(null);
  const [lessons, setLessons] = useState<LessonRow[]>([]);
  const [stories, setStories] = useState<StoryRow[]>([]);
  const [workshops, setWorkshops] = useState<WorkshopRow[]>([]);
  const [sources, setSources] = useState<SourceRow[]>([]);
  const [reviews, setReviews] = useState<ReviewRow[]>([]);
  const [catalogReport, setCatalogReport] = useState<Record<string, unknown> | null>(null);

  const [lessonFilter, setLessonFilter] = useState('all');
  const [lessonSearch, setLessonSearch] = useState('');
  const [selectedLesson, setSelectedLesson] = useState<LessonRow | null>(null);
  const [reviewNote, setReviewNote] = useState('');
  const [reviewType, setReviewType] = useState<'editorial' | 'religious' | 'professional'>('editorial');
  const [correctionReason, setCorrectionReason] = useState('');

  const [newLesson, setNewLesson] = useState({ courseId: '', slug: '', title: '', objective: '', minutes: '5', blocks: LESSON_TEMPLATE });
  const [newStoryJson, setNewStoryJson] = useState('');
  const [selectedStoryKey, setSelectedStoryKey] = useState('');
  const [storyDetail, setStoryDetail] = useState<StoryDetail | null>(null);
  const [storyJson, setStoryJson] = useState('');
  const [storyValidation, setStoryValidation] = useState<{ valid: boolean; errors: string[]; warnings: string[] } | null>(null);
  const [selectedWorkshopKey, setSelectedWorkshopKey] = useState('');
  const [workshopValidation, setWorkshopValidation] = useState<{ valid: boolean; errors: string[]; warnings: string[] } | null>(null);

  const loadAll = useCallback(() => {
    setError('');
    Promise.all([
      api.request<Record<string, unknown>>('GET', '/admin/academy/overview'),
      api.request<{ items: LessonRow[] }>('GET', '/admin/academy/lessons'),
      api.request<{ items: StoryRow[] }>('GET', '/admin/academy/stories'),
      api.request<{ items: WorkshopRow[] }>('GET', '/admin/academy/workshops'),
      api.request<{ items: SourceRow[] }>('GET', '/admin/academy/sources'),
      api.request<{ items: ReviewRow[] }>('GET', '/admin/academy/reviews'),
    ]).then(([o, l, s, w, src, rev]) => {
      setOverview(o); setLessons(l.items); setStories(s.items); setWorkshops(w.items); setSources(src.items); setReviews(rev.items);
      if (l.items.length && !newLesson.courseId) setNewLesson((v) => ({ ...v, courseId: l.items[0]!.course_id }));
      if (s.items.length && !selectedStoryKey) setSelectedStoryKey(s.items[0]!.key);
      if (w.items.length && !selectedWorkshopKey) setSelectedWorkshopKey(w.items[0]!.key);
    }, (e: Error) => setError(e.message));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(loadAll, [loadAll]);

  const loadStory = useCallback((key: string) => {
    if (!key) { setStoryDetail(null); return; }
    setBusy('story-load');
    api.request<StoryDetail>('GET', `/admin/academy/stories/${encodeURIComponent(key)}`).then((d) => {
      setStoryDetail(d);
      if (!storyJson) setStoryJson(JSON.stringify({ ...d.story, status: 'draft', reviewStatus: 'draft' }, null, 2));
      setStoryValidation(null);
    }, (e: Error) => setError(e.message)).finally(() => setBusy(''));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => { if (selectedStoryKey) loadStory(selectedStoryKey); }, [selectedStoryKey, loadStory]);

  const act = async (label: string, run: () => Promise<unknown>, after?: () => void) => {
    setBusy(label); setError('');
    try { await run(); after?.(); } catch (e) { setError(e instanceof Error ? e.message : 'Action failed'); } finally { setBusy(''); }
  };

  const createLesson = () => act('lesson-create', async () => {
    const blocks = JSON.parse(newLesson.blocks) as unknown;
    await api.request('POST', '/admin/academy/lessons', {
      courseId: newLesson.courseId, slug: newLesson.slug.trim(), title: newLesson.title.trim(),
      objective: newLesson.objective.trim() || undefined, minutes: Number(newLesson.minutes) || 5, blocks,
      sourceIds: ['src-original-editorial'], illustrationKey: `academy/lesson/${newLesson.slug.trim()}`,
    });
    setNewLesson((v) => ({ ...v, slug: '', title: '', objective: '', blocks: LESSON_TEMPLATE }));
    setReviewNote('Draft lesson created with validated blocks.');
  }, loadAll);

  const createStory = () => act('story-create', async () => {
    const definition = JSON.parse(newStoryJson) as Record<string, unknown>;
    await api.request('POST', '/admin/academy/stories', { definition });
    setNewStoryJson('');
  }, () => { loadAll(); if (selectedStoryKey) loadStory(selectedStoryKey); });

  const reviewStory = (status: 'approved' | 'changes_requested') => act('story-review', async () => {
    await api.request('POST', `/admin/academy/stories/${encodeURIComponent(selectedStoryKey)}/review`, { reviewType: 'editorial', status, note: reviewNote || undefined });
    setReviewNote('');
  }, () => { loadAll(); loadStory(selectedStoryKey); });

  const publishStory = () => act('story-publish', async () => {
    await api.request('POST', `/admin/academy/stories/${encodeURIComponent(selectedStoryKey)}/publish`, {});
  }, () => { loadAll(); loadStory(selectedStoryKey); });

  const validateStory = () => act('story-validate', async () => {
    let definition: Record<string, unknown>;
    try { definition = JSON.parse(storyJson) as Record<string, unknown>; }
    catch { setStoryValidation({ valid: false, errors: ['Story JSON could not be parsed.'], warnings: [] }); return; }
    const result = await api.request<{ valid: boolean; errors: string[]; warnings: string[] }>('POST', '/admin/academy/stories/validate', { definition });
    setStoryValidation(result);
  });

  const selectedWorkshop = useMemo(() => workshops.find((w) => w.key === selectedWorkshopKey) ?? null, [workshops, selectedWorkshopKey]);
  const validateWorkshop = () => {
    if (!selectedWorkshop) return;
    act('workshop-validate', async () => {
      const result = await api.request<{ valid: boolean; errors: string[]; warnings: string[] }>('POST', '/admin/academy/workshops/validate', { definition: selectedWorkshop });
      setWorkshopValidation(result);
    });
  };

  const runCatalogValidation = () => act('catalog-validation', async () => {
    const report = await api.request<Record<string, unknown>>('GET', '/admin/academy/content-validation');
    setCatalogReport(report);
  });

  const filteredLessons = useMemo(() => lessons.filter((l) => {
    if (lessonFilter !== 'all' && l.status !== lessonFilter) return false;
    const needle = lessonSearch.trim().toLowerCase();
    return !needle || `${l.title} ${l.slug} ${l.course_id}`.toLowerCase().includes(needle);
  }), [lessons, lessonFilter, lessonSearch]);

  if (error && !overview) return <p role="alert" className="rounded-xl bg-rose p-4">{error} <button onClick={loadAll} className="underline">Retry</button></p>;
  if (!overview) return <p role="status" className="p-4">Loading Academy Studio…</p>;

  const tabs: [Tab, string][] = [
    ['overview', 'Overview'], ['lessons', 'Lessons'], ['stories', 'Stories & simulations'],
    ['workshops', 'Workshops'], ['sources', 'Sources & reviews'], ['validation', 'Catalog validation'],
  ];
  const lessonCounts = overview.lessons as { published: number; draft: number; inReview: number };
  const workshopCounts = workshops.reduce((acc, w) => { acc[w.status] = (acc[w.status] ?? 0) + 1; return acc; }, {} as Record<string, number>);

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <nav aria-label="Academy Studio sections" className="flex flex-wrap gap-1 rounded-2xl border border-line bg-surface p-1">
          {tabs.map(([id, label]) => (
            <button key={id} type="button" onClick={() => setTab(id)} aria-current={tab === id ? 'page' : undefined}
              className={`rounded-xl px-3 py-1.5 text-sm font-semibold ${tab === id ? 'bg-forest text-white' : 'text-muted hover:bg-sage/40'}`}>{label}</button>
          ))}
        </nav>
        <button type="button" onClick={loadAll} disabled={busy !== ''} className="rounded-full border border-line px-4 py-1.5 text-sm font-semibold disabled:opacity-50">Refresh all</button>
      </div>
      {error ? <p role="alert" className="rounded-xl bg-rose p-3 text-sm">{error}</p> : null}

      {tab === 'overview' ? (
        <div className="grid gap-4">
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {[
              ['Published lessons', `${lessonCounts.published} · ${lessonCounts.draft} draft · ${lessonCounts.inReview} in review`],
              ['Stories & simulations', `${stories.filter((s) => s.kind === 'story').length} stories · ${stories.filter((s) => s.kind === 'simulation').length} simulations · ${stories.filter((s) => s.status === 'published').length} published`],
              ['Workshops', `${workshopCounts.published ?? 0} published · ${workshopCounts.draft ?? 0} draft`],
              ['Sources', `${sources.length} registered · ${sources.filter((s) => s.review_status === 'verification_pending').length} pending verification`],
              ['Pending religious review on published lessons', text(overview.pendingReligiousReviews)],
              ['Review records', `${reviews.length} recent decisions`],
            ].map(([label, value]) => (
              <div key={label} className="rounded-2xl border border-line bg-surface p-4">
                <p className="text-xs text-muted">{label}</p>
                <p className="mt-1 text-lg font-semibold">{value}</p>
              </div>
            ))}
          </div>
          <div className="rounded-2xl border border-line bg-surface p-4">
            <h2 className="font-semibold">Publishing gates</h2>
            <ul className="mt-2 list-inside list-disc text-sm text-muted">
              <li>Lessons: editorial approval; religious/professional classifications also require their matching review and sources.</li>
              <li>Stories/simulations: graph validation (references, reachability, dead ends, cycles, endings, assets, sources) plus approved review.</li>
              <li>Workshops: private-step privacy rules, assets, sources and approved review for publication; DB triggers enforce the review gate.</li>
              <li>Corrections create a new version and return content to re-review; history is preserved.</li>
            </ul>
          </div>
          <p className="rounded-xl bg-surface p-4 text-xs text-muted">{text(overview.privacy)}</p>
        </div>
      ) : null}

      {tab === 'lessons' ? (
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1.5fr)_minmax(300px,1fr)]">
          <div className="flex flex-col gap-3 rounded-2xl border border-line bg-surface p-4">
            <h2 className="font-semibold">Lesson catalog ({filteredLessons.length} of {lessons.length})</h2>
            <div className="flex flex-wrap gap-2">
              <input aria-label="Search lessons" placeholder="Search title, slug or course" value={lessonSearch} onChange={(e) => setLessonSearch(e.target.value)} className="min-w-48 flex-1 rounded-xl border border-line bg-transparent px-3 py-1.5 text-sm" />
              <select aria-label="Filter lessons by status" value={lessonFilter} onChange={(e) => setLessonFilter(e.target.value)} className="rounded-xl border border-line bg-transparent px-3 py-1.5 text-sm">
                {['all', 'published', 'draft', 'in_review', 'correction_required'].map((s) => <option key={s} value={s}>{s}</option>)}
              </select>
            </div>
            <div className="max-h-[420px] overflow-auto rounded-xl border border-line">
              <table className="w-full text-left text-xs">
                <thead><tr className="border-b border-line text-muted">{['Lesson', 'Course', 'Status', 'Review', 'Actions'].map((h) => <th key={h} className="p-2 font-medium">{h}</th>)}</tr></thead>
                <tbody>
                  {filteredLessons.slice(0, 80).map((l) => (
                    <tr key={l.id} className={`border-b border-line last:border-0 ${selectedLesson?.id === l.id ? 'bg-sage/30' : ''}`}>
                      <td className="p-2">{l.title}<br /><span className="text-muted">{l.slug} · v{l.version} · {l.classification}</span></td>
                      <td className="p-2">{l.course_id}</td>
                      <td className="p-2">{l.status}</td>
                      <td className="p-2">{l.review_status}</td>
                      <td className="p-2"><button type="button" onClick={() => { setSelectedLesson(l); setReviewType(l.classification === 'religious' ? 'religious' : l.classification === 'professional' ? 'professional' : 'editorial'); }} className="rounded-full border border-line px-2 py-0.5 font-semibold">Inspect</button></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="flex flex-col gap-4">
            {selectedLesson ? (
              <div className="rounded-2xl border border-line bg-surface p-4">
                <h3 className="font-semibold">Review & gate: {selectedLesson.title}</h3>
                <p className="mt-1 text-xs text-muted">{selectedLesson.course_id} · {selectedLesson.status} · editorial {selectedLesson.review_status} · religious {selectedLesson.religious_review} · professional {selectedLesson.professional_review}</p>
                <label className="mt-3 block text-xs text-muted">Review type
                  <select value={reviewType} onChange={(e) => setReviewType(e.target.value as typeof reviewType)} className="mt-1 w-full rounded-xl border border-line bg-transparent px-3 py-1.5 text-sm">
                    <option value="editorial">Editorial</option><option value="religious">Religious (scholarly)</option><option value="professional">Professional</option>
                  </select>
                </label>
                <label className="mt-2 block text-xs text-muted">Review note
                  <textarea value={reviewNote} onChange={(e) => setReviewNote(e.target.value)} rows={2} className="mt-1 w-full rounded-xl border border-line bg-transparent p-2 text-sm" placeholder="What was checked and by whom?" />
                </label>
                <div className="mt-2 flex flex-wrap gap-2">
                  {canReview ? <button type="button" disabled={busy !== ''} onClick={() => act('lesson-review', async () => { await api.request('POST', `/admin/academy/lessons/${selectedLesson.id}/review`, { reviewType, status: 'approved', note: reviewNote || undefined }); }, () => { loadAll(); setSelectedLesson(null); })} className="rounded-full border border-line px-3 py-1 text-xs font-semibold disabled:opacity-50">Approve {reviewType}</button> : null}
                  {canReview ? <button type="button" disabled={busy !== ''} onClick={() => act('lesson-changes', async () => { await api.request('POST', `/admin/academy/lessons/${selectedLesson.id}/review`, { reviewType, status: 'changes_requested', note: reviewNote || undefined }); }, loadAll)} className="rounded-full border border-line px-3 py-1 text-xs font-semibold disabled:opacity-50">Request changes</button> : null}
                  {canManage && selectedLesson.status !== 'published' ? <button type="button" disabled={busy !== ''} onClick={() => act('lesson-publish', async () => { await api.request('POST', `/admin/academy/lessons/${selectedLesson.id}/publish`, {}); }, () => { loadAll(); setSelectedLesson(null); })} className="rounded-full bg-forest px-3 py-1 text-xs font-semibold text-white disabled:opacity-50">Publish (gate re-checked)</button> : null}
                </div>
                {canManage && selectedLesson.status === 'published' ? (
                  <div className="mt-3 border-t border-line pt-3">
                    <label className="block text-xs text-muted">Correction reason (recorded in version history)
                      <input value={correctionReason} onChange={(e) => setCorrectionReason(e.target.value)} className="mt-1 w-full rounded-xl border border-line bg-transparent px-3 py-1.5 text-sm" placeholder="e.g. clarify a source reference" />
                    </label>
                    <button type="button" disabled={!correctionReason.trim() || busy !== ''} onClick={() => act('lesson-correct', async () => { await api.request('POST', `/admin/academy/lessons/${selectedLesson.id}/correct`, { reason: correctionReason.trim() }); setCorrectionReason(''); }, () => { loadAll(); setSelectedLesson(null); })} className="mt-2 rounded-full border border-line px-3 py-1 text-xs font-semibold disabled:opacity-50">Create correction v{selectedLesson.version + 1} (returns to review)</button>
                  </div>
                ) : null}
              </div>
            ) : <p className="rounded-2xl border border-dashed border-line p-4 text-sm text-muted">Select a lesson to review, publish or correct it.</p>}

            <div className="rounded-2xl border border-line bg-surface p-4">
              <h3 className="font-semibold">Create draft lesson</h3>
              <p className="mt-1 text-xs text-muted">Structured block JSON using the typed lesson-block schema. Invalid blocks are rejected server-side with per-block errors; no executable content is accepted.</p>
              {!canManage ? <p className="mt-2 text-xs text-muted">Your role does not include catalog.manage.</p> : (
                <div className="mt-2 flex flex-col gap-2">
                  <div className="grid grid-cols-2 gap-2">
                    <label className="text-xs text-muted">Course
                      <select value={newLesson.courseId} onChange={(e) => setNewLesson((v) => ({ ...v, courseId: e.target.value }))} className="mt-1 w-full rounded-xl border border-line bg-transparent px-2 py-1.5 text-sm">
                        {Array.from(new Set(lessons.map((l) => l.course_id))).map((c) => <option key={c} value={c}>{c}</option>)}
                      </select>
                    </label>
                    <label className="text-xs text-muted">Slug (a-z, 0-9, hyphens)
                      <input value={newLesson.slug} onChange={(e) => setNewLesson((v) => ({ ...v, slug: e.target.value }))} className="mt-1 w-full rounded-xl border border-line bg-transparent px-2 py-1.5 text-sm" />
                    </label>
                  </div>
                  <label className="text-xs text-muted">Title
                    <input value={newLesson.title} onChange={(e) => setNewLesson((v) => ({ ...v, title: e.target.value }))} className="mt-1 w-full rounded-xl border border-line bg-transparent px-2 py-1.5 text-sm" />
                  </label>
                  <div className="grid grid-cols-[1fr_80px] gap-2">
                    <label className="text-xs text-muted">Objective
                      <input value={newLesson.objective} onChange={(e) => setNewLesson((v) => ({ ...v, objective: e.target.value }))} className="mt-1 w-full rounded-xl border border-line bg-transparent px-2 py-1.5 text-sm" />
                    </label>
                    <label className="text-xs text-muted">Min
                      <input type="number" min={1} max={60} value={newLesson.minutes} onChange={(e) => setNewLesson((v) => ({ ...v, minutes: e.target.value }))} className="mt-1 w-full rounded-xl border border-line bg-transparent px-2 py-1.5 text-sm" />
                    </label>
                  </div>
                  <label className="text-xs text-muted">Blocks (JSON)
                    <textarea aria-label="Lesson blocks JSON" value={newLesson.blocks} onChange={(e) => setNewLesson((v) => ({ ...v, blocks: e.target.value }))} rows={7} spellCheck={false} className="mt-1 w-full rounded-xl border border-line bg-transparent p-2 font-mono text-[11px]" />
                  </label>
                  <button type="button" disabled={!newLesson.slug.trim() || !newLesson.title.trim() || busy !== ''} onClick={createLesson} className="rounded-full bg-forest px-4 py-1.5 text-sm font-semibold text-white disabled:opacity-50">Create validated draft</button>
                </div>
              )}
            </div>
          </div>
        </div>
      ) : null}

      {tab === 'stories' ? (
        <div className="grid gap-4 lg:grid-cols-[300px_minmax(0,1fr)]">
          <div className="flex flex-col gap-3 rounded-2xl border border-line bg-surface p-4">
            <h2 className="font-semibold">Stories & simulations</h2>
            <div className="max-h-[520px] overflow-auto">
              <ul className="flex flex-col gap-1">
                {stories.map((s) => (
                  <li key={s.key}>
                    <button type="button" onClick={() => { setSelectedStoryKey(s.key); setStoryJson(''); setStoryValidation(null); }} className={`w-full rounded-xl px-3 py-2 text-left text-xs ${selectedStoryKey === s.key ? 'bg-sage/50' : 'hover:bg-sage/25'}`}>
                      <span className="font-semibold">{s.title}</span><br />
                      <span className="text-muted">{s.kind} · {s.status} · review {s.review_status} · v{s.version}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          </div>
          <div className="flex flex-col gap-4">
            {storyDetail ? (
              <div className="rounded-2xl border border-line bg-surface p-4">
                <h3 className="font-semibold">{storyDetail.story.title}</h3>
                <p className="mt-1 text-xs text-muted">{storyDetail.story.kind} · {storyDetail.story.status} · review {storyDetail.story.reviewStatus} · v{storyDetail.story.version}</p>
                <p className="mt-2 text-sm">{storyDetail.story.synopsis}</p>
                <div className="mt-3 grid grid-cols-2 gap-2 text-xs md:grid-cols-4">
                  <div className="rounded-xl bg-cream p-2"><p className="text-muted">Graph valid</p><p className="font-semibold">{storyDetail.validation.valid ? 'Yes' : 'No'}</p></div>
                  <div className="rounded-xl bg-cream p-2"><p className="text-muted">Nodes reachable</p><p className="font-semibold">{storyDetail.coverage.reachableNodes.length}/{storyDetail.coverage.totalNodes}</p></div>
                  <div className="rounded-xl bg-cream p-2"><p className="text-muted">Choices reachable</p><p className="font-semibold">{storyDetail.coverage.reachableChoices}/{storyDetail.coverage.totalChoices}</p></div>
                  <div className="rounded-xl bg-cream p-2"><p className="text-muted">Endings / paths</p><p className="font-semibold">{storyDetail.coverage.endings.length} / {storyDetail.coverage.paths}</p></div>
                </div>
                {storyDetail.coverage.errors.length || storyDetail.coverage.warnings.length ? (
                  <div className="mt-2 text-xs">
                    {storyDetail.coverage.errors.map((e) => <p key={e} className="text-danger">• {e}</p>)}
                    {storyDetail.coverage.warnings.map((w) => <p key={w} className="text-muted">• {w}</p>)}
                  </div>
                ) : null}
                <div className="mt-3 flex flex-wrap gap-2">
                  <button type="button" onClick={() => loadStory(selectedStoryKey)} disabled={busy !== ''} className="rounded-full border border-line px-3 py-1 text-xs font-semibold disabled:opacity-50">Reload coverage</button>
                  {canReview ? <button type="button" disabled={busy !== ''} onClick={() => reviewStory('approved')} className="rounded-full border border-line px-3 py-1 text-xs font-semibold disabled:opacity-50">Record editorial approval</button> : null}
                  {canReview ? <button type="button" disabled={busy !== ''} onClick={() => reviewStory('changes_requested')} className="rounded-full border border-line px-3 py-1 text-xs font-semibold disabled:opacity-50">Request changes</button> : null}
                  {canManage ? <button type="button" disabled={busy !== '' || storyDetail.story.status === 'published'} onClick={publishStory} className="rounded-full bg-forest px-3 py-1 text-xs font-semibold text-white disabled:opacity-50">Publish (validated + reviewed)</button> : null}
                </div>
                <label className="mt-2 block text-xs text-muted">Review note
                  <input value={reviewNote} onChange={(e) => setReviewNote(e.target.value)} className="mt-1 w-full rounded-xl border border-line bg-transparent px-3 py-1.5 text-sm" />
                </label>
                {storyDetail.reviews.length ? (
                  <div className="mt-3">
                    <p className="text-xs font-semibold text-muted">Review history</p>
                    {storyDetail.reviews.slice(0, 5).map((r) => <p key={r.id} className="text-xs text-muted">{dateText(r.created_at)} · {r.review_type} · {r.status}{r.note ? ` — ${r.note}` : ''}</p>)}
                  </div>
                ) : null}
              </div>
            ) : <p className="rounded-2xl border border-dashed border-line p-4 text-sm text-muted">Select a story to inspect coverage and review state.</p>}

            <div className="rounded-2xl border border-line bg-surface p-4">
              <h3 className="font-semibold">Validate / edit selected story JSON</h3>
              <p className="mt-1 text-xs text-muted">Definitions are pure data (typed nodes, choices, conditions). Validation checks references, reachability, dead ends, cycles, endings, assets and sources.</p>
              <textarea aria-label="Story definition JSON" value={storyJson} onChange={(e) => setStoryJson(e.target.value)} rows={10} spellCheck={false} className="mt-2 w-full rounded-xl border border-line bg-transparent p-2 font-mono text-[11px]" />
              <div className="mt-2 flex flex-wrap gap-2">
                <button type="button" disabled={!storyJson.trim() || busy !== ''} onClick={validateStory} className="rounded-full border border-line px-3 py-1 text-xs font-semibold disabled:opacity-50">Validate graph</button>
                <button type="button" disabled={!storyJson.trim()} onClick={() => { try { setStoryJson(JSON.stringify(JSON.parse(storyJson), null, 2)); } catch { setStoryValidation({ valid: false, errors: ['Story JSON could not be parsed.'], warnings: [] }); } }} className="rounded-full border border-line px-3 py-1 text-xs font-semibold">Format JSON</button>
              </div>
              {storyValidation ? (
                <div className="mt-2 text-xs">
                  <p className={storyValidation.valid ? 'font-semibold text-forest' : 'font-semibold text-danger'}>{storyValidation.valid ? 'Graph is valid.' : 'Graph has blocking errors.'}</p>
                  {storyValidation.errors.map((e) => <p key={e} className="text-danger">• {e}</p>)}
                  {storyValidation.warnings.map((w) => <p key={w} className="text-muted">• {w}</p>)}
                </div>
              ) : null}
            </div>

            <div className="rounded-2xl border border-line bg-surface p-4">
              <h3 className="font-semibold">Create draft story / simulation</h3>
              <p className="mt-1 text-xs text-muted">Created as an unreviewed draft after server graph validation. {canManage ? '' : 'Your role does not include catalog.manage.'}</p>
              <div className="mt-2 flex flex-wrap gap-2">
                <button type="button" onClick={() => setNewStoryJson(STORY_TEMPLATE)} className="rounded-full border border-line px-3 py-1 text-xs font-semibold">Load starter template</button>
              </div>
              <textarea aria-label="New story definition JSON" value={newStoryJson} onChange={(e) => setNewStoryJson(e.target.value)} rows={8} spellCheck={false} placeholder="Paste a complete story definition JSON object, or load the starter template." className="mt-2 w-full rounded-xl border border-line bg-transparent p-2 font-mono text-[11px]" />
              <button type="button" disabled={!canManage || !newStoryJson.trim() || busy !== ''} onClick={createStory} className="mt-2 rounded-full bg-forest px-4 py-1.5 text-sm font-semibold text-white disabled:opacity-50">Create validated draft</button>
            </div>
          </div>
        </div>
      ) : null}

      {tab === 'workshops' ? (
        <div className="grid gap-4 lg:grid-cols-[300px_minmax(0,1fr)]">
          <div className="rounded-2xl border border-line bg-surface p-4">
            <h2 className="font-semibold">Workshop registry</h2>
            <ul className="mt-3 flex flex-col gap-1">
              {workshops.map((w) => (
                <li key={w.key}>
                  <button type="button" onClick={() => { setSelectedWorkshopKey(w.key); setWorkshopValidation(null); }} className={`w-full rounded-xl px-3 py-2 text-left text-xs ${selectedWorkshopKey === w.key ? 'bg-sage/50' : 'hover:bg-sage/25'}`}>
                    <span className="font-semibold">{w.title}</span><br /><span className="text-muted">{w.status} · review {w.reviewStatus} · {w.steps.length} steps · v{w.version}</span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
          <div className="rounded-2xl border border-line bg-surface p-4">
            {selectedWorkshop ? (
              <div>
                <h3 className="font-semibold">{selectedWorkshop.title}</h3>
                <p className="mt-1 text-sm">{selectedWorkshop.synopsis}</p>
                <p className="mt-2 text-xs text-muted">{selectedWorkshop.durationMinutes} min · environment {selectedWorkshop.environmentKey} · cast {selectedWorkshop.characterKeys.join(', ')} · sources {selectedWorkshop.sourceIds.join(', ')}</p>
                <ol className="mt-3 list-inside list-decimal text-sm">
                  {selectedWorkshop.steps.map((s) => <li key={s.key} className="py-1"><span className="font-semibold">{s.title}</span> <span className="text-xs text-muted">({s.kind}, {s.minutes} min, {s.share === 'explicit' ? 'explicit sharing' : 'private'})</span></li>)}
                </ol>
                {selectedWorkshop.action ? <p className="mt-2 text-xs text-muted">Explicit action: {selectedWorkshop.action.label} → {selectedWorkshop.action.route}</p> : null}
                <button type="button" disabled={busy !== ''} onClick={validateWorkshop} className="mt-3 rounded-full border border-line px-4 py-1.5 text-sm font-semibold disabled:opacity-50">Validate workshop definition</button>
                {workshopValidation ? (
                  <div className="mt-2 text-xs">
                    <p className={workshopValidation.valid ? 'font-semibold text-forest' : 'font-semibold text-danger'}>{workshopValidation.valid ? 'Workshop is valid.' : 'Workshop has blocking errors.'}</p>
                    {workshopValidation.errors.map((e) => <p key={e} className="text-danger">• {e}</p>)}
                    {workshopValidation.warnings.map((w) => <p key={w} className="text-muted">• {w}</p>)}
                  </div>
                ) : null}
                <p className="mt-3 text-xs text-muted">Workshop definitions are versioned catalog data. Authoring new workshops in this phase is done in the Academy package and seed pipeline; this panel inspects and validates live definitions and review state. Private participant responses are never exposed to Academy Studio.</p>
              </div>
            ) : <p className="text-sm text-muted">No workshop definitions.</p>}
          </div>
        </div>
      ) : null}

      {tab === 'sources' ? (
        <div className="grid gap-4 lg:grid-cols-2">
          <div className="rounded-2xl border border-line bg-surface p-4">
            <h2 className="font-semibold">Source registry</h2>
            <p className="mt-1 text-xs text-muted">Religious references remain verification_pending until a qualified reviewer approves them. Nothing here claims scholarly approval.</p>
            <div className="mt-3 max-h-[520px] overflow-auto">
              <table className="w-full text-left text-xs">
                <thead><tr className="border-b border-line text-muted">{['Source', 'Reference', 'Status', 'Verified'].map((h) => <th key={h} className="py-2 pr-2 font-medium">{h}</th>)}</tr></thead>
                <tbody>
                  {sources.map((s) => (
                    <tr key={s.id} className="border-b border-line last:border-0">
                      <td className="py-2 pr-2"><span className="font-semibold">{s.title}</span><br /><span className="text-muted">{s.id} · {s.type}</span></td>
                      <td className="py-2 pr-2">{s.reference}</td>
                      <td className="py-2 pr-2">{s.review_status}</td>
                      <td className="py-2 pr-2">{s.last_verified ?? '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
          <div className="rounded-2xl border border-line bg-surface p-4">
            <h2 className="font-semibold">Recent review decisions</h2>
            <div className="mt-3 max-h-[520px] overflow-auto">
              {reviews.length ? reviews.map((r) => (
                <div key={r.id} className="border-b border-line py-2 text-xs last:border-0">
                  <p><span className="font-semibold">{r.content_type} · {r.content_id}</span> — {r.review_type} · {r.status}</p>
                  <p className="text-muted">{dateText(r.created_at)}{r.note ? ` · ${r.note}` : ''}</p>
                </div>
              )) : <p className="text-sm text-muted">No review decisions recorded yet.</p>}
            </div>
          </div>
        </div>
      ) : null}

      {tab === 'validation' ? (
        <div className="rounded-2xl border border-line bg-surface p-4">
          <h2 className="font-semibold">Machine-readable catalog validation</h2>
          <p className="mt-1 text-sm text-muted">Runs the same domain validation pipeline used by CI: paths, courses, lesson blocks/objectives/sources, scenarios, daily lessons, programs, worksheets, skills, narrative graphs, workshops and design tokens are not included here (covered by unit tests).</p>
          <button type="button" disabled={busy !== ''} onClick={runCatalogValidation} className="mt-3 rounded-full bg-forest px-4 py-1.5 text-sm font-semibold text-white disabled:opacity-50">Run catalog validation</button>
          {catalogReport ? (
            <div className="mt-4">
              <p className={catalogReport.valid ? 'font-semibold text-forest' : 'font-semibold text-danger'}>{catalogReport.valid ? 'Catalog valid — no blocking errors.' : 'Catalog has blocking errors.'}</p>
              <pre className="mt-2 max-h-96 overflow-auto rounded-xl bg-cream p-3 text-[11px]">{JSON.stringify(catalogReport, null, 2)}</pre>
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
