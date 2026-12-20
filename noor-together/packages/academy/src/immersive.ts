/** Immersive Learning Engine (Phase 10.1, §4, §12): typed narrative graphs for
 *  Our Stories and the Conversation Simulator. Definitions are pure data —
 *  no executable code — so stories publish via Academy Studio without app updates.
 *  Subjective choices carry perspectives and explanations, never scores. */

export type StoryNodeKind =
  | 'scene' | 'dialogue' | 'narration' | 'movement' | 'expression' | 'camera'
  | 'decision' | 'explanation' | 'exercise' | 'reflection' | 'transition'
  | 'chapter_end' | 'story_end';

export type StoryVarValue = string | number | boolean;
export type StoryCondition =
  | { var: string; op: 'eq' | 'ne' | 'gt' | 'gte' | 'lt' | 'lte'; value: StoryVarValue }
  | { all: StoryCondition[] }
  | { any: StoryCondition[] };

export interface StoryChoice {
  id: string; label: string; nextNodeId: string | null;
  explanation: string; perspective: string;
  /** e.g. 'harmful' | 'constructive' | 'subjective' | 'context_dependent' | 'factual' */
  decisionKind: 'harmful' | 'constructive' | 'subjective' | 'context_dependent' | 'factual';
  setVars?: Record<string, StoryVarValue>;
  condition?: StoryCondition;
  sourceId?: string;
}

export interface StoryNode {
  id: string; kind: StoryNodeKind; chapterId: string;
  text?: string; speaker?: string; characterKey?: string; expression?: string;
  environmentKey?: string; camera?: 'left' | 'center' | 'right' | 'wide' | 'close';
  choices?: StoryChoice[]; nextNodeId?: string | null;
  exerciseRef?: string; condition?: StoryCondition;
  setVars?: Record<string, StoryVarValue>;
}

export interface StoryChapter { id: string; title: string }
export interface StoryDefinition {
  key: string; kind: 'story' | 'simulation';
  title: string; synopsis: string; objectives: string[];
  durationMinutes: number; coverKey: string; environmentKey: string;
  characterKeys: string[]; chapters: StoryChapter[]; nodes: StoryNode[];
  startNodeId: string; sourceIds: string[]; skillKeys: string[];
  status: 'published' | 'draft'; reviewStatus: string;
  /** Simulations only: the Communication skill being practised. */
  category?: string;
}

export type StoryVariables = Record<string, StoryVarValue>;
export interface StorySession {
  storyKey: string; nodeId: string; variables: StoryVariables;
  history: string[]; completedChapters: string[]; finished: boolean;
  /** Choices the learner took, in order (choice ids only — no scores). */
  takenChoices: string[];
}

export function evaluateCondition(condition: StoryCondition | undefined, vars: StoryVariables): boolean {
  if (!condition) return true;
  if ('all' in condition) return condition.all.every((c) => evaluateCondition(c, vars));
  if ('any' in condition) return condition.any.some((c) => evaluateCondition(c, vars));
  const actual = vars[condition.var];
  switch (condition.op) {
    case 'eq': return actual === condition.value;
    case 'ne': return actual !== condition.value;
    case 'gt': return typeof actual === 'number' && typeof condition.value === 'number' && actual > condition.value;
    case 'gte': return typeof actual === 'number' && typeof condition.value === 'number' && actual >= condition.value;
    case 'lt': return typeof actual === 'number' && typeof condition.value === 'number' && actual < condition.value;
    case 'lte': return typeof actual === 'number' && typeof condition.value === 'number' && actual <= condition.value;
  }
}

export function createStorySession(def: StoryDefinition): StorySession {
  return { storyKey: def.key, nodeId: def.startNodeId, variables: {}, history: [def.startNodeId], completedChapters: [], finished: false, takenChoices: [] };
}

export function storyNodeOf(def: StoryDefinition, nodeId: string): StoryNode | undefined {
  return def.nodes.find((n) => n.id === nodeId);
}

export function availableChoices(def: StoryDefinition, session: StorySession): StoryChoice[] {
  const node = storyNodeOf(def, session.nodeId);
  if (!node?.choices) return [];
  const vars = { ...session.variables, ...(node.setVars ?? {}) };
  return node.choices.filter((c) => evaluateCondition(c.condition, vars));
}

/** Advance one step. With a choiceId, applies that choice's variables and follows it;
 *  otherwise follows the node's linear nextNodeId. Conditional nodes are skipped over. */
export function advanceStory(def: StoryDefinition, session: StorySession, choiceId?: string): { session: StorySession; node: StoryNode; explanation?: { explanation: string; perspective: string; decisionKind: StoryChoice['decisionKind'] } } {
  const current = storyNodeOf(def, session.nodeId);
  if (!current) throw new Error(`Unknown node ${session.nodeId}`);
  if (current.kind === 'story_end') throw new Error(`Story is already complete at ${current.id}`);
  const variables: StoryVariables = { ...session.variables };
  let nextId: string | null | undefined;
  let explanation: { explanation: string; perspective: string; decisionKind: StoryChoice['decisionKind'] } | undefined;
  // Apply the outgoing node's own variable writes (e.g. expression/scene nodes may set flags).
  Object.assign(variables, current.setVars ?? {});
  if (choiceId) {
    const choice = current.choices?.find((c) => c.id === choiceId);
    if (!choice) throw new Error(`Choice ${choiceId} is not available at node ${current.id}`);
    if (!evaluateCondition(choice.condition, variables)) throw new Error(`Choice ${choiceId} condition not met`);
    Object.assign(variables, choice.setVars ?? {});
    nextId = choice.nextNodeId;
    explanation = { explanation: choice.explanation, perspective: choice.perspective, decisionKind: choice.decisionKind };
  } else {
    nextId = current.nextNodeId ?? null;
  }
  // Resolve conditional entry: skip nodes whose condition fails by following their nextNodeId.
  let guard = 0;
  while (nextId) {
    const next = storyNodeOf(def, nextId);
    if (!next) throw new Error(`Unknown node ${nextId}`);
    if (!evaluateCondition(next.condition, variables)) {
      nextId = next.nextNodeId ?? null;
      if (++guard > 1000) throw new Error('Conditional skip loop detected');
      continue;
    }
    break;
  }
  const next = nextId ? storyNodeOf(def, nextId) : undefined;
  const completedChapters = [...session.completedChapters];
  if (current.kind === 'chapter_end' && !completedChapters.includes(current.chapterId)) completedChapters.push(current.chapterId);
  const finished = !next || next.kind === 'story_end';
  const finalNode = next ?? current;
  if ((finalNode.kind === 'chapter_end' || finalNode.kind === 'story_end') && !completedChapters.includes(finalNode.chapterId)) completedChapters.push(finalNode.chapterId);
  const nextSession: StorySession = {
    storyKey: def.key,
    nodeId: finalNode.id,
    variables,
    history: [...session.history, finalNode.id],
    completedChapters,
    finished,
    takenChoices: choiceId ? [...session.takenChoices, choiceId] : session.takenChoices,
  };
  return { session: nextSession, node: finalNode, explanation };
}

export interface StoryValidation { valid: boolean; errors: string[]; warnings: string[] }

const STORY_NODE_KINDS: StoryNodeKind[] = [
  'scene', 'dialogue', 'narration', 'movement', 'expression', 'camera', 'decision',
  'explanation', 'exercise', 'reflection', 'transition', 'chapter_end', 'story_end',
];
const STORY_CAMERAS = ['left', 'center', 'right', 'wide', 'close'] as const;
const DECISION_KINDS = ['harmful', 'constructive', 'subjective', 'context_dependent', 'factual'] as const;
const TEXT_REQUIRED_KINDS: StoryNodeKind[] = ['scene', 'dialogue', 'narration', 'decision', 'explanation', 'reflection', 'chapter_end', 'story_end'];
const nonEmptyText = (v: unknown): v is string => typeof v === 'string' && v.trim().length > 0;
const isVarValue = (v: unknown): v is StoryVarValue => typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean';

/** Pre-publication graph validation (§12, Phase 10.2 mastery): shape and review checks,
 *  missing node/choice/chapter/asset/condition references, dead ends and traps that cannot
 *  reach an ending, reachable failures, unreachable nodes, cycles without exits, duplicate
 *  ids, missing educational copy on choices, and unreviewed publication. Definitions remain
 *  pure data — no executable code is ever accepted. */
export function validateStoryGraph(
  def: StoryDefinition,
  registries: { characterKeys: string[]; environmentKey?: string; environmentKeys: string[]; sourceIds: string[]; skillKeys?: string[] },
): StoryValidation {
  const errors: string[] = [];
  const warnings: string[] = [];
  if (!def || typeof def !== 'object') return { valid: false, errors: ['story definition is missing'], warnings };
  if (!nonEmptyText(def.key)) errors.push('story key required');
  if (!nonEmptyText(def.title)) errors.push('story title required');
  if (!nonEmptyText(def.synopsis)) errors.push('story synopsis required');
  if (!['story', 'simulation'].includes(def.kind)) errors.push(`unknown story kind: ${String(def.kind)}`);
  if (!Array.isArray(def.objectives) || !def.objectives.every(nonEmptyText)) errors.push('story objectives required');
  else if (def.objectives.length < 1) errors.push('story needs at least one learning objective');
  if (!(typeof def.durationMinutes === 'number' && def.durationMinutes >= 1 && def.durationMinutes <= 60)) errors.push('story durationMinutes out of range');
  if (def.kind === 'simulation' && !nonEmptyText(def.category)) errors.push('simulation needs a category');

  const envSet = new Set(registries.environmentKeys);
  const charSet = new Set(registries.characterKeys);
  const srcSet = new Set(registries.sourceIds);
  const skillSet = new Set(registries.skillKeys ?? []);
  if (!envSet.has(def.environmentKey)) errors.push(`missing environment asset: ${def.environmentKey}`);
  if (!Array.isArray(def.characterKeys) || def.characterKeys.length === 0) errors.push('story has no characters');
  const cast = new Set<string>();
  for (const ck of def.characterKeys ?? []) {
    if (cast.has(ck)) errors.push(`duplicate character: ${ck}`);
    cast.add(ck);
    if (!charSet.has(ck)) errors.push(`missing character asset: ${ck}`);
  }
  if (!Array.isArray(def.sourceIds) || def.sourceIds.length === 0) errors.push('story needs at least one registered source');
  for (const sid of def.sourceIds ?? []) if (!srcSet.has(sid)) errors.push(`missing source: ${sid}`);
  for (const sk of def.skillKeys ?? []) if (skillSet.size && !skillSet.has(sk)) errors.push(`unknown skill reference: ${sk}`);
  if (!Array.isArray(def.chapters) || def.chapters.length === 0) errors.push('story has no chapters');
  const chapterIds = new Set<string>();
  for (const ch of def.chapters ?? []) {
    if (!nonEmptyText(ch.id) || !nonEmptyText(ch.title)) errors.push('chapter needs id and title');
    if (chapterIds.has(ch.id)) errors.push(`duplicate chapter id: ${ch.id}`);
    chapterIds.add(ch.id);
  }

  if (!Array.isArray(def.nodes) || def.nodes.length === 0) {
    errors.push('story has no nodes');
    return { valid: false, errors, warnings };
  }
  const byId = new Map<string, StoryNode>();
  for (const n of def.nodes) {
    if (!nonEmptyText(n.id)) { errors.push('node missing id'); continue; }
    if (byId.has(n.id)) errors.push(`duplicate node id: ${n.id}`);
    byId.set(n.id, n);
  }
  if (!byId.has(def.startNodeId)) errors.push(`start node missing: ${def.startNodeId}`);
  else if (byId.get(def.startNodeId)?.kind === 'story_end') errors.push('start node cannot be story_end');

  const edges = (n: StoryNode): string[] => {
    const out: string[] = [];
    if (n.kind !== 'decision' && n.nextNodeId) out.push(n.nextNodeId);
    for (const c of n.choices ?? []) if (c.nextNodeId) out.push(c.nextNodeId);
    return out;
  };
  const varsWritten = new Set<string>();
  const varsRead: { name: string; where: string }[] = [];
  const checkVarsMap = (map: Record<string, StoryVarValue> | undefined, where: string) => {
    if (!map) return;
    if (typeof map !== 'object' || Array.isArray(map)) { errors.push(`${where}: variables must be an object`); return; }
    for (const [k, v] of Object.entries(map)) {
      if (!nonEmptyText(k)) errors.push(`${where}: variable name required`);
      else varsWritten.add(k);
      if (!isVarValue(v)) errors.push(`${where}: variable ${k} must be a primitive value`);
    }
  };
  const checkCondition = (cond: StoryCondition | undefined, where: string): void => {
    if (cond === undefined) return;
    if (!cond || typeof cond !== 'object') { errors.push(`${where}: condition must be an object`); return; }
    if ('all' in cond || 'any' in cond) {
      const list = 'all' in cond ? cond.all : cond.any;
      if (!Array.isArray(list) || list.length === 0) { errors.push(`${where}: condition group needs at least one condition`); return; }
      for (const child of list) checkCondition(child, where);
      return;
    }
    if (!nonEmptyText(cond.var)) errors.push(`${where}: condition missing var`);
    else varsRead.push({ name: cond.var, where });
    if (!['eq', 'ne', 'gt', 'gte', 'lt', 'lte'].includes(cond.op)) errors.push(`${where}: invalid condition op ${String(cond.op)}`);
    if (!('value' in cond)) errors.push(`${where}: condition missing value`);
    if (['gt', 'gte', 'lt', 'lte'].includes(cond.op) && typeof cond.value !== 'number') errors.push(`${where}: condition ${cond.op} requires a numeric value`);
    if (cond.value !== undefined && !isVarValue(cond.value)) errors.push(`${where}: condition value must be primitive`);
  };

  const choiceIds = new Map<string, string>();
  for (const n of def.nodes) {
    if (!STORY_NODE_KINDS.includes(n.kind)) errors.push(`${n.id}: unknown node kind ${String(n.kind)}`);
    if (!chapterIds.has(n.chapterId)) errors.push(`${n.id}: unknown chapter ${n.chapterId}`);
    if (n.environmentKey && !envSet.has(n.environmentKey)) errors.push(`${n.id}: missing environment asset ${n.environmentKey}`);
    if (n.characterKey) {
      if (!charSet.has(n.characterKey)) errors.push(`${n.id}: missing character asset ${n.characterKey}`);
      else if (cast.size && !cast.has(n.characterKey)) errors.push(`${n.id}: character ${n.characterKey} is not in the story cast`);
    }
    if (n.expression !== undefined && !(EXPRESSIONS as readonly string[]).includes(n.expression)) errors.push(`${n.id}: invalid expression ${String(n.expression)}`);
    if (n.camera !== undefined && !(STORY_CAMERAS as readonly string[]).includes(n.camera)) errors.push(`${n.id}: invalid camera ${String(n.camera)}`);
    if (TEXT_REQUIRED_KINDS.includes(n.kind) && !nonEmptyText(n.text)) errors.push(`${n.id}: ${n.kind} without text`);
    if (n.kind === 'dialogue' && !nonEmptyText(n.speaker)) errors.push(`${n.id}: dialogue without speaker`);
    if (n.kind === 'decision') {
      if (!Array.isArray(n.choices) || n.choices.length < 2) errors.push(`${n.id}: decision needs at least two choices`);
      if (n.nextNodeId) errors.push(`${n.id}: decision must branch through choices, not nextNodeId`);
    } else if (n.choices?.length) {
      errors.push(`${n.id}: choices are only allowed on decision nodes`);
    }
    if (n.kind === 'exercise') {
      const ref = n.exerciseRef;
      const lab = typeof ref === 'string' && (ref.startsWith('labs:') || ref === 'finance-lab');
      if (!nonEmptyText(ref) || (!lab && skillSet.size > 0 && !skillSet.has(ref))) errors.push(`${n.id}: exercise requires a registered exerciseRef`);
    }
    if (n.kind === 'story_end' && (n.nextNodeId || n.choices?.length)) errors.push(`${n.id}: story_end must be terminal`);
    checkCondition(n.condition, n.id);
    checkVarsMap(n.setVars, n.id);
    if (n.kind !== 'decision' && n.nextNodeId && !byId.has(n.nextNodeId)) errors.push(`${n.id}: missing node reference ${n.nextNodeId}`);
    const seenChoices = new Set<string>();
    for (const c of n.choices ?? []) {
      if (!nonEmptyText(c.id)) errors.push(`${n.id}: choice missing id`);
      else {
        if (seenChoices.has(c.id)) errors.push(`${n.id}/${c.id}: duplicate choice id`);
        seenChoices.add(c.id);
        const prev = choiceIds.get(c.id);
        if (prev) errors.push(`${n.id}/${c.id}: duplicate choice id across nodes (also ${prev})`);
        else choiceIds.set(c.id, n.id);
      }
      if (!nonEmptyText(c.label)) errors.push(`${n.id}/${c.id}: choice label required`);
      if (!nonEmptyText(c.explanation)) errors.push(`${n.id}/${c.id}: choice without educational explanation`);
      if (!nonEmptyText(c.perspective)) errors.push(`${n.id}/${c.id}: choice without perspective`);
      if (!(DECISION_KINDS as readonly string[]).includes(c.decisionKind)) errors.push(`${n.id}/${c.id}: invalid decisionKind ${String(c.decisionKind)}`);
      if (!c.nextNodeId) errors.push(`${n.id}/${c.id}: choice needs a next node`);
      else if (!byId.has(c.nextNodeId)) errors.push(`${n.id}/${c.id}: missing node reference ${c.nextNodeId}`);
      if (c.sourceId && !srcSet.has(c.sourceId)) errors.push(`${n.id}/${c.id}: missing source ${c.sourceId}`);
      checkCondition(c.condition, `${n.id}/${c.id}`);
      checkVarsMap(c.setVars, `${n.id}/${c.id}`);
    }
  }
  for (const read of varsRead) {
    if (!varsWritten.has(read.name)) warnings.push(`${read.where}: condition reads variable "${read.name}" that is never set`);
  }

  // Reachability (BFS from start; condition-gated edges count as structurally reachable).
  const reachable = new Set<string>();
  const queue = [def.startNodeId];
  while (queue.length) {
    const id = queue.shift()!;
    if (reachable.has(id)) continue;
    reachable.add(id);
    const node = byId.get(id);
    if (node) queue.push(...edges(node));
  }
  for (const n of def.nodes) if (n.id && !reachable.has(n.id)) errors.push(`unreachable node: ${n.id}`);

  // Endings: at least one reachable story_end; every reachable node must be able to reach one.
  const storyEnds = def.nodes.filter((n) => n.kind === 'story_end');
  if (!storyEnds.length) errors.push('missing ending: no story_end node');
  else if (!storyEnds.some((n) => reachable.has(n.id))) errors.push('missing ending: no reachable story_end node');
  const reverse = new Map<string, string[]>();
  for (const n of def.nodes) {
    for (const target of edges(n)) {
      const list = reverse.get(target) ?? [];
      list.push(n.id);
      reverse.set(target, list);
    }
  }
  const canReachEnd = new Set<string>();
  const back = storyEnds.map((n) => n.id);
  while (back.length) {
    const id = back.shift()!;
    if (canReachEnd.has(id)) continue;
    canReachEnd.add(id);
    for (const prev of reverse.get(id) ?? []) if (!canReachEnd.has(prev)) back.push(prev);
  }
  for (const n of def.nodes) {
    if (!reachable.has(n.id)) continue;
    const outgoing = edges(n);
    if (n.kind === 'story_end') continue;
    if (outgoing.length === 0) errors.push(`${n.id}: dead end — no next node or choices`);
    else if (!canReachEnd.has(n.id)) errors.push(`${n.id}: dead end — cannot reach a story ending`);
  }

  // Unintended loops: a strongly connected cycle with no exit and no ending inside.
  const selfLoops = def.nodes.filter((n) => edges(n).includes(n.id));
  for (const n of selfLoops) errors.push(`unintended infinite loop: ${n.id} loops to itself`);
  const index = new Map<string, number>(); const low = new Map<string, number>(); const onStack = new Set<string>();
  const stack: string[] = []; let counter = 0; const sccs: string[][] = [];
  const strongconnect = (v: string) => {
    index.set(v, counter); low.set(v, counter); counter += 1; stack.push(v); onStack.add(v);
    for (const w of edges(byId.get(v)!)) {
      if (!byId.has(w)) continue;
      if (!index.has(w)) { strongconnect(w); low.set(v, Math.min(low.get(v)!, low.get(w)!)); }
      else if (onStack.has(w)) low.set(v, Math.min(low.get(v)!, index.get(w)!));
    }
    if (low.get(v) === index.get(v)) {
      const comp: string[] = [];
      for (;;) { const w = stack.pop()!; onStack.delete(w); comp.push(w); if (w === v) break; }
      sccs.push(comp);
    }
  };
  for (const n of def.nodes) if (n.id && !index.has(n.id)) strongconnect(n.id);
  for (const comp of sccs) {
    if (comp.length < 2) continue;
    const inComp = new Set(comp);
    const hasExit = comp.some((id) => edges(byId.get(id)!).some((t) => !inComp.has(t)));
    const hasEnd = comp.some((id) => byId.get(id)!.kind === 'story_end');
    if (!hasExit && !hasEnd && comp.every((id) => reachable.has(id))) errors.push(`unintended infinite loop: cycle ${comp.join(' -> ')} has no exit`);
  }

  // Published chapters must each carry at least one node; drafts may outline future chapters.
  for (const ch of def.chapters ?? []) {
    if (!def.nodes.some((n) => n.chapterId === ch.id)) {
      if (def.status === 'published') errors.push(`chapter has no nodes: ${ch.id}`);
      else warnings.push(`draft chapter has no nodes yet: ${ch.id}`);
    }
  }
  if (def.status === 'published') {
    if (!def.reviewStatus || def.reviewStatus === 'draft') errors.push('published story requires an approved review status');
    else if (!['editorial_approved', 'scholarly_approved', 'professionally_reviewed'].includes(def.reviewStatus)) errors.push(`published story review not approved: ${def.reviewStatus}`);
  }
  return { valid: errors.length === 0, errors, warnings };
}

/** Deterministic replay of the recorded choices up to `targetNodeId`. Returns null when
 *  the choice sequence cannot produce that checkpoint (missing, extra or unavailable choices).
 *  Used server-side to derive checkpoints instead of trusting client-supplied variables/history. */
export function replayStorySession(def: StoryDefinition, targetNodeId: string, takenChoices: string[]): StorySession | null {
  const targetNode = storyNodeOf(def, targetNodeId);
  if (!targetNode) return null;
  let session = createStorySession(def);
  if (session.nodeId === targetNodeId) return takenChoices.length === 0 ? session : null;
  let choiceIndex = 0;
  for (let guard = 0; guard < 1000; guard++) {
    const current = storyNodeOf(def, session.nodeId);
    if (!current || current.kind === 'story_end') return null;
    try {
      if (current.choices?.length) {
        if (choiceIndex >= takenChoices.length) return null;
        const choiceId = takenChoices[choiceIndex]!;
        const offered = availableChoices(def, session).some((c) => c.id === choiceId);
        if (!offered) return null;
        session = advanceStory(def, session, choiceId).session;
        choiceIndex += 1;
      } else {
        session = advanceStory(def, session).session;
      }
    } catch {
      return null;
    }
    if (session.nodeId === targetNodeId) {
      return choiceIndex === takenChoices.length ? session : null;
    }
  }
  return null;
}

export interface StoryBranchReport extends StoryValidation {
  totalNodes: number;
  reachableNodes: string[];
  totalChoices: number;
  reachableChoices: number;
  endings: string[];
  deadEnds: string[];
  paths: number;
  maxDepth: number;
}

/** Enumerates every reachable branch (choices + conditional paths) without executing code.
 *  Used by tests and Academy Studio to prove every branch reaches an ending and every
 *  authored choice is actually reachable. */
export function storyBranchReport(
  def: StoryDefinition,
  registries: { characterKeys: string[]; environmentKeys: string[]; sourceIds: string[]; skillKeys?: string[] },
): StoryBranchReport {
  const validation = validateStoryGraph(def, registries);
  const report: StoryBranchReport = {
    ...validation,
    errors: [...validation.errors],
    totalNodes: def.nodes.length,
    reachableNodes: [],
    totalChoices: def.nodes.reduce((n, node) => n + (node.choices?.length ?? 0), 0),
    reachableChoices: 0,
    endings: [],
    deadEnds: [],
    paths: 0,
    maxDepth: 0,
  };
  const start = storyNodeOf(def, def.startNodeId);
  if (!start) return report;
  const reachableNodes = new Set<string>(report.reachableNodes);
  const reachableChoiceKeys = new Set<string>();
  const endings = new Set<string>();
  const deadEnds = new Set<string>();
  const seenStates = new Set<string>();
  const stack: StorySession[] = [createStorySession(def)];
  let processed = 0;
  while (stack.length && processed < 10_000) {
    const session = stack.pop()!;
    const stateKey = `${session.nodeId}|${JSON.stringify(session.variables)}`;
    if (seenStates.has(stateKey)) continue;
    seenStates.add(stateKey);
    processed += 1;
    const node = storyNodeOf(def, session.nodeId);
    if (!node) continue;
    reachableNodes.add(node.id);
    report.maxDepth = Math.max(report.maxDepth, session.history.length);
    if (node.kind === 'story_end') {
      endings.add(node.id);
      report.paths += 1;
      continue;
    }
    if (node.choices?.length) {
      const offers = availableChoices(def, session);
      if (!offers.length) { deadEnds.add(node.id); continue; }
      for (const choice of offers) {
        reachableChoiceKeys.add(`${node.id}/${choice.id}`);
        try {
          const result = advanceStory(def, session, choice.id).session;
          stack.push(result);
        } catch (error) {
          report.errors.push(`${node.id}/${choice.id}: ${error instanceof Error ? error.message : 'cannot advance'}`);
        }
      }
      continue;
    }
    if (!node.nextNodeId) { deadEnds.add(node.id); continue; }
    try {
      stack.push(advanceStory(def, session).session);
    } catch (error) {
      report.errors.push(`${node.id}: ${error instanceof Error ? error.message : 'cannot advance'}`);
    }
  }
  report.reachableNodes = [...reachableNodes];
  report.reachableChoices = reachableChoiceKeys.size;
  report.endings = [...endings];
  report.deadEnds = [...deadEnds];
  for (const dead of deadEnds) {
    const message = `${dead}: dead end — cannot reach a story ending`;
    if (!report.errors.some((e) => e.includes(`${dead}: dead end`))) report.errors.push(message);
  }
  report.valid = validation.valid && report.errors.length === 0 && report.deadEnds.length === 0;
  return report;
}

// ---- Character universe (§7, §8) ------------------------------------------------------------------------------------

export const EXPRESSIONS = ['neutral', 'happy', 'thoughtful', 'concerned', 'surprised', 'tired', 'reflective'] as const;
export type CharacterExpression = (typeof EXPRESSIONS)[number];

export interface AcademyCharacter {
  key: string; name: string; coupleKey: string;
  bio: string; culturalNotes: string;
  palette: { skin: string; hair: string; clothing: string; accent: string; hijab?: string };
  poseNotes: string;
}
export interface AcademyCouple { key: string; names: [string, string]; stage: string; focus: string }

export const COUPLES: AcademyCouple[] = [
  { key: 'adam-maryam', names: ['Adam', 'Maryam'], stage: 'Newlyweds', focus: 'Shared routines and unspoken expectations' },
  { key: 'yusuf-amina', names: ['Yusuf', 'Amina'], stage: 'Working professionals', focus: 'Careers, schedules and intentional time' },
  { key: 'ibrahim-safiya', names: ['Ibrahim', 'Safiya'], stage: 'Parents', focus: 'Household responsibilities and family development' },
  { key: 'omar-hana', names: ['Omar', 'Hana'], stage: 'Long-distance marriage', focus: 'Communication across time zones and reunions' },
  { key: 'zayd-layla', names: ['Zayd', 'Layla'], stage: 'Young professionals', focus: 'Financial planning and shared future goals' },
  { key: 'hassan-khadija', names: ['Hassan', 'Khadija'], stage: 'Older married couple', focus: 'Changing family circumstances and lifelong companionship' },
];

const ch2 = (key: string, name: string, coupleKey: string, bio: string, culturalNotes: string, palette: AcademyCharacter['palette']): AcademyCharacter =>
  ({ key, name, coupleKey, bio, culturalNotes, palette, poseNotes: 'Front and three-quarter standing/sitting/conversation poses; expressions: ' + EXPRESSIONS.join(', ') });

export const CHARACTERS: AcademyCharacter[] = [
  ch2('adam', 'Adam', 'adam-maryam', 'Newlywed husband learning shared routines; earnest, sometimes quietly assumes rather than asks.', 'Levantine family background; tea-and-walk evenings.', { skin: '#C68E5E', hair: '#2B2118', clothing: '#327A62', accent: '#C5A46D' }),
  ch2('maryam', 'Maryam', 'adam-maryam', 'Newlywed wife; organised, warm, learning to name needs early instead of carrying them silently.', 'South Asian family background; weekend cooking with her mother nearby.', { skin: '#A9744F', hair: '#1E1710', clothing: '#B77D79', accent: '#80AC91', hijab: '#7A4E68' }),
  ch2('yusuf', 'Yusuf', 'yusuf-amina', 'Professional husband balancing a demanding job with home life; supportive, needs calendar honesty.', 'North African family background; weekend football with friends.', { skin: '#8F5E3B', hair: '#171310', clothing: '#26334D', accent: '#C5A46D' }),
  ch2('amina-fintech', 'Amina', 'yusuf-amina', 'Professional wife pursuing further study alongside work; ambitious and thoughtful.', 'West African family background; book-club evenings.', { skin: '#6E4525', hair: '#120D0A', clothing: '#C78D73', accent: '#327A62', hijab: '#24506B' }),
  ch2('ibrahim', 'Ibrahim', 'ibrahim-safiya', 'Father of two; hands-on dad working on sharing the mental load, not just tasks.', 'Turkish family background; park weekends.', { skin: '#D3A071', hair: '#3A2A1A', clothing: '#25463C', accent: '#E8DDCD' }),
  ch2('safiya', 'Safiya', 'ibrahim-safiya', 'Mother of two; values predictable routines and gentle honesty about exhaustion.', 'British Muslim convert background; library story-time rituals.', { skin: '#E8B98A', hair: '#5A3A22', clothing: '#A6A4C8', accent: '#FAF7EF', hijab: '#8A7CA8' }),
  ch2('omar', 'Omar', 'omar-hana', 'Husband working abroad; communicates in voice notes, learning scheduled calls beat late-night ones.', 'Egyptian family background; airport goodbyes are their ritual pain point.', { skin: '#B57E52', hair: '#201812', clothing: '#80AC91', accent: '#26334D' }),
  ch2('hana', 'Hana', 'omar-hana', 'Wife holding home ground; values planned calls over constant checking-in.', 'Indonesian family background; morning calls her-time.', { skin: '#D9A066', hair: '#241611', clothing: '#327A62', accent: '#C78D73', hijab: '#4E7A5E' }),
  ch2('zayd', 'Zayd', 'zayd-layla', 'Husband who loves spreadsheets; learning that saving together includes peace of mind.', 'Pakistani family background; Friday family calls.', { skin: '#9C6B43', hair: '#1C130C', clothing: '#C5A46D', accent: '#25463C' }),
  ch2('layla-finance', 'Layla', 'zayd-layla', 'Wife who plans generously; learning to pair spending joy with shared goals.', 'Moroccan family background; market Saturdays.', { skin: '#C98A5B', hair: '#2A1B12', clothing: '#B77D79', accent: '#80AC91', hijab: '#96604A' }),
  ch2('hassan', 'Hassan', 'hassan-khadija', 'Husband of 38 years; gardening, grandchildren, adapting as children move away.', 'Yemeni family background; courtyard mornings.', { skin: '#A97A4E', hair: '#8A8378', clothing: '#E8DDCD', accent: '#327A62' }),
  ch2('khadija-elder', 'Khadija', 'hassan-khadija', 'Wife of 38 years; keeper of family stories, learning new rhythms with an emptier house.', 'Sudanese family background; storytelling evenings.', { skin: '#7C5230', hair: '#4A4038', clothing: '#C78D73', accent: '#FAF7EF', hijab: '#6B4A3A' }),
];

export const characterByKey = (key: string): AcademyCharacter | undefined => CHARACTERS.find((c) => c.key === key);

// ---- Environments (§10) ----------------------------------------------------------------------------------------------

export interface AcademyEnvironment {
  key: string; title: string;
  day: { skyTop: string; skyBottom: string; ground: string; accent: string };
  night: { skyTop: string; skyBottom: string; ground: string; accent: string };
  objects: string[];
}

const env = (key: string, title: string, objects: string[], dayAccent = '#80AC91'): AcademyEnvironment => ({
  key, title, objects,
  day: { skyTop: '#F3E9D2', skyBottom: '#FAF7EF', ground: '#D9C7A7', accent: dayAccent },
  night: { skyTop: '#1E2A38', skyBottom: '#26334D', ground: '#3A4453', accent: '#C5A46D' },
});

export const ENVIRONMENTS: AcademyEnvironment[] = [
  env('cozy-living-room', 'Cozy Living Room', ['sofa', 'lamp', 'bookshelf', 'rug']),
  env('modern-apartment', 'Modern Apartment', ['window', 'kitchenette', 'desk', 'plant']),
  env('family-dining-room', 'Family Dining Room', ['dining-table', 'chairs', 'pendant-light']),
  env('peaceful-garden', 'Peaceful Garden', ['trees', 'bench', 'fountain', 'flowers'], '#327A62'),
  env('coffee-shop', 'Coffee Shop', ['counter', 'cups', 'window-seats', 'menu-board']),
  env('home-office', 'Home Office', ['desk', 'laptop', 'shelves', 'clock']),
  env('kitchen', 'Kitchen', ['counter', 'kettle', 'shelves', 'window']),
  env('family-courtyard', 'Family Courtyard', ['archway', 'fountain', 'lanterns', 'benches'], '#C78D73'),
  env('study-room', 'Study Room', ['bookshelves', 'desk', 'globe', 'reading-chair']),
  env('park', 'Park', ['trees', 'path', 'bench', 'lake'], '#327A62'),
  env('airport-waiting', 'Airport Waiting Area', ['seats', 'departures-board', 'windows-wall', 'luggage']),
  env('ramadan-dining', 'Ramadan Dining Environment', ['iftar-table', 'lanterns', 'dates-bowl', 'prayer-mats'], '#C5A46D'),
  env('evening-balcony', 'Quiet Evening Balcony', ['railing', 'city-lights', 'two-chairs', 'tea-tray']),
  env('family-gathering', 'Family Gathering Room', ['sofas', 'tea-table', 'photos-wall']),
  env('wedding-prep', 'Wedding Preparation', ['mirror', 'garlands', 'dresses-rack', 'flowers'], '#B77D79'),
  env('finance-workspace', 'Financial Planning Workspace', ['desk', 'notebooks', 'calculator', 'whiteboard']),
  env('childrens-playroom', 'Children’s Playroom', ['toy-shelves', 'rug', 'blocks', 'books']),
  env('traditional-courtyard', 'Traditional Courtyard', ['tile-wall', 'fountain', 'wooden-doors', 'plants'], '#C78D73'),
  env('rainy-afternoon-home', 'Rainy Afternoon Home', ['window-rain', 'sofa', 'lamp', 'books'], '#A6A4C8'),
  env('sunset-seaside', 'Sunset Seaside', ['horizon', 'pier', 'bench', 'gulls'], '#C78D73'),
];

export const environmentByKey = (key: string): AcademyEnvironment | undefined => ENVIRONMENTS.find((e) => e.key === key);
