/**
 * Our Deen — Ramadan Together, fasting journal, meal planning, last ten nights and Eid.
 *
 * Everything is date-agnostic: Ramadan and Eid come from the configured Hijri converter with a
 * user offset for local moon sighting. Fasting records are private by default and never broadcast;
 * optional sharing is item-level and can be revoked. No competitive streaks or religious scores.
 */
import {
  EID_CARD_KEYS, addDays, buildReadingPlan, computeDayTimes, dailyIndex, daySegmentFor, hijriConverter, lastTenNights, nextEids, nextPrayer as computeNextPrayer, ramadanCalendar, ramadanContext, ramadanDayTimes, ramadanDates, upcomingEvents, weekRangeFor,
  type ReadingPlanInput,
} from '@noor-together/deen';
import type {
  EidMemoryDto, FastingRecordDto, GroceryItemDto, MealPlanDto, RamadanCalendarDto, RamadanDashboardDto, RecipeDto,
} from '@noor-together/types';
import {
  eidGreetingSchema, eidPlanSchema, fastingRecordSchema, fastingUpdateSchema, grocerySchema, groceryUpdateSchema, mealPlanSchema, ramadanPlanSchema, sharedPlanSchema, userRecipeSchema,
} from '@noor-together/validation';
import type { Hono } from 'hono';
import { z } from 'zod';
import { requireUser } from '../auth/session';
import type { AppEnv, Env } from '../env';
import { membershipOf, requireCouple } from '../lib/couple';
import {
  PUBLISHED_CONTENT_SQL, coordsFromPrefs, ensureDeenPrefs, hijriFor, mapContentRow, notifyDeen, prayerSettingsFromDto, prefsToDto as mapPrefsToDto, publishDeen, safeJson, todayIn, type ContentJoinRow,
} from '../lib/deen';
import { all, first, run, track, uid } from '../lib/db';
import { ApiError, notFound, readBody, validate } from '../lib/http';
import { register } from '../lib/router';
import { activeUpcomingSession } from '../lib/sessions';
import { journeyDayRow, journeyDayDto, sourcedDua, verifiedPassage } from '../lib/journey';

const CONTENT_COLS = 'i.*, s.title AS source_title';

async function dailyReflection(env: Env, day: string) {
  const rows = await all<ContentJoinRow>(env,
    `SELECT ${CONTENT_COLS} FROM islamic_content i LEFT JOIN content_sources s ON s.id=i.source_id
     WHERE ${PUBLISHED_CONTENT_SQL} AND i.content_type='reflection' ORDER BY i.id`);
  if (!rows.length) return null;
  const pick = mapContentRow(rows[dailyIndex(day, rows.length)]!);
  return { id: pick.id, title: pick.title, body: pick.body };
}

async function dailyDua(env: Env, day: string) {
  const rows = await all<ContentJoinRow>(env,
    `SELECT ${CONTENT_COLS} FROM islamic_content i LEFT JOIN content_sources s ON s.id=i.source_id
     WHERE ${PUBLISHED_CONTENT_SQL} AND i.content_type='dua' ORDER BY i.id`);
  if (!rows.length) return null;
  const pick = mapContentRow(rows[dailyIndex(day, rows.length)]!);
  const meta = safeJson<{ meaning?: string | null; titleAr?: string | null; quran?: unknown }>(JSON.stringify(pick.metadata), {});
  const quranic = Array.isArray(meta.quran) && meta.quran.length > 0;
  return { id: pick.id.replace(/^dua:/, ''), title: { en: pick.title, ar: meta.titleAr ?? '' }, arabic: quranic ? null : pick.body, meaning: meta.meaning ?? null, source: pick.sourceReference ?? '', quran: quranic ? meta.quran : null };
}

interface FastingRow {
  id: string; user_id: string; day: string; kind: FastingRecordDto['kind']; status: FastingRecordDto['status']; note: string | null;
  visibility: 'private' | 'shared'; created_at: number; updated_at: number;
}
const toFasting = (r: FastingRow, viewerId: string): FastingRecordDto => ({
  id: r.id, day: r.day, kind: r.kind, status: r.status, note: r.note, visibility: r.visibility, mine: r.user_id === viewerId, createdAt: r.created_at, updatedAt: r.updated_at,
});

interface MealRow { id: string; day: string; meal: MealPlanDto['meal']; title: string; notes: string | null; recipe_key: string | null; servings: number; assigned_to: string | null; guest_count: number; leftover_plan?: string | null; prep_tasks?: string; created_by: string; created_at: number; updated_at: number }
const toMeal = (r: MealRow): MealPlanDto => ({
  id: r.id, day: r.day, meal: r.meal, title: r.title, notes: r.notes, recipeKey: r.recipe_key, servings: r.servings, assignedTo: r.assigned_to,
  guestCount: r.guest_count, leftoverPlan: r.leftover_plan ?? null, prepTasks: safeJson<{ id: string; label: string; done: boolean }[]>(r.prep_tasks, []),
  createdBy: r.created_by, createdAt: r.created_at, updatedAt: r.updated_at,
});

/** Original recipe ideas with explicit allergen and food-safety notes. No medical or nutritional claims. */
export const RECIPES: RecipeDto[] = [
  { key: 'date-oat-bowl', title: 'Date and oat bowl', meal: 'suhoor', collection: 'simple-suhoor', region: 'Universal', summary: 'A slow-release bowl with oats, dates and yoghurt.', ingredients: ['Rolled oats', 'Milk or plant milk', 'Dates, chopped', 'Plain yoghurt', 'A few walnuts'], steps: ['Cook the oats in milk until creamy.', 'Stir in chopped dates and a spoon of yoghurt.', 'Top with walnuts and serve warm or chilled.'], allergens: ['Gluten (oats)', 'Dairy', 'Tree nuts'], foodSafety: 'Use pasteurised dairy. Refrigerate leftovers within 2 hours and use within 24 hours.', artKey: 'breakfast', original: true },
  { key: 'egg-avocado-toast', title: 'Egg and avocado toast', meal: 'suhoor', collection: 'simple-suhoor', region: 'Universal', summary: 'Wholegrain toast with egg and avocado.', ingredients: ['Wholegrain bread', 'Eggs', 'Avocado', 'Lemon juice', 'Chilli flakes (optional)'], steps: ['Toast the bread.', 'Mash avocado with lemon juice.', 'Cook eggs until both white and yolk are fully set.', 'Assemble and season.'], allergens: ['Gluten', 'Egg'], foodSafety: 'Cook eggs thoroughly; avoid raw or runny eggs for anyone pregnant, very young, elderly or immunocompromised.', artKey: 'breakfast', original: true },
  { key: 'lentil-soup', title: 'Warm lentil soup', meal: 'iftar', collection: 'quick-iftar', region: 'Middle Eastern', summary: 'A simple red lentil soup to open the fast.', ingredients: ['Red lentils', 'Onion', 'Carrot', 'Cumin', 'Vegetable stock', 'Olive oil', 'Lemon'], steps: ['Soften onion and carrot in olive oil.', 'Add lentils, cumin and stock; simmer until tender.', 'Blend partly if you like, season and finish with lemon.'], allergens: ['Celery (if stock contains it)'], foodSafety: 'Cool leftovers promptly, refrigerate within 2 hours and reheat until steaming hot.', artKey: 'dinner', original: true },
  { key: 'dates-yoghurt-cup', title: 'Dates and yoghurt cup', meal: 'iftar', collection: 'quick-iftar', region: 'Universal', summary: 'A no-cook iftar starter.', ingredients: ['Dates', 'Plain yoghurt', 'Cucumber, diced', 'Mint', 'A drizzle of honey (optional)'], steps: ['Spoon yoghurt into a cup.', 'Top with dates, cucumber and mint.', 'Add a little honey if desired.'], allergens: ['Dairy'], foodSafety: 'Keep chilled until serving. Use pasteurised dairy.', artKey: 'fruit', original: true },
  { key: 'chicken-rice-pot', title: 'One-pot chicken and rice', meal: 'iftar', collection: 'family', region: 'South Asian', summary: 'A family-style dish with spiced rice.', ingredients: ['Chicken thighs', 'Basmati rice', 'Onion', 'Carrots', 'Chicken stock', 'Cumin, coriander, turmeric'], steps: ['Brown chicken pieces in a deep pot.', 'Add onion and spices, then rice and stock.', 'Cover and cook until rice is tender and chicken reaches a safe internal temperature (75°C).'], allergens: ['Celery (if stock contains it)'], foodSafety: 'Cook chicken until the centre reaches 75°C (167°F). Do not leave cooked rice at room temperature for more than 2 hours.', artKey: 'dinner', original: true },
  { key: 'vegetable-curry', title: 'Simple vegetable curry', meal: 'iftar', collection: 'family', region: 'South Asian', summary: 'Chickpeas and vegetables in a mild sauce.', ingredients: ['Chickpeas (cooked)', 'Spinach', 'Tomato', 'Onion', 'Coconut milk', 'Curry powder', 'Rice to serve'], steps: ['Cook onion in a little oil.', 'Add tomato, curry powder and coconut milk; simmer.', 'Add chickpeas and spinach; cook until hot throughout.', 'Serve with rice.'], allergens: ['Tree nuts (coconut, depending on allergy guidance)'], foodSafety: 'Reheat leftovers until steaming hot. Refrigerate within 2 hours.', artKey: 'pasta', original: true },
  { key: 'fruit-platter', title: 'Fresh fruit platter', meal: 'both', collection: 'light', region: 'Universal', summary: 'A light platter for suhoor or iftar.', ingredients: ['Watermelon', 'Grapes', 'Orange', 'Apple', 'Lemon juice'], steps: ['Wash and cut fruit into bite-sized pieces.', 'Arrange on a platter and squeeze lemon over apple slices.'], allergens: [], foodSafety: 'Wash fruit well; keep cut fruit chilled until serving.', artKey: 'fruit', original: true },
  { key: 'tea-biscuits', title: 'Cardamom tea and simple biscuits', meal: 'both', collection: 'drinks', region: 'South Asian', summary: 'A warm cup with a light biscuit.', ingredients: ['Black tea', 'Milk or plant milk', 'Cardamom pods', 'Plain biscuits'], steps: ['Simmer tea with cardamom.', 'Add milk and serve hot alongside biscuits.'], allergens: ['Gluten (biscuits)', 'Dairy (if milk used)'], foodSafety: 'Check biscuit labels for allergens. Serve drinks warm, not scalding.', artKey: 'tea', original: true },
  { key: 'harira-style-soup', title: 'Harira-style tomato and chickpea soup', meal: 'iftar', collection: 'traditional', region: 'North African', summary: 'A warming tomato soup with lentils and chickpeas.', ingredients: ['Tomato passata', 'Cooked lentils', 'Cooked chickpeas', 'Onion', 'Celery', 'Coriander', 'Vegetable stock'], steps: ['Soften onion and celery in oil.', 'Add passata, stock, lentils and chickpeas.', 'Simmer for 20 minutes and finish with coriander.'], allergens: ['Celery (if stock contains it)'], foodSafety: 'Reheat thoroughly until steaming hot. Refrigerate within 2 hours.', artKey: 'iftar', original: true },
  { key: 'spinach-cheese-pastry', title: 'Spinach and cheese triangles', meal: 'both', collection: 'traditional', region: 'Middle Eastern', summary: 'Simple baked pastries for suhoor or iftar.', ingredients: ['Spring roll or filo pastry', 'Spinach, chopped', 'White cheese', 'Onion', 'Olive oil', 'Sumac (optional)'], steps: ['Cook onion and spinach until dry.', 'Mix with cheese and cool.', 'Fill pastry triangles and bake until golden at 200°C.'], allergens: ['Gluten', 'Dairy', 'Egg (check pastry labels)'], foodSafety: 'Cook until piping hot and golden. Cool leftovers within 2 hours and refrigerate.', artKey: 'dinner', original: true },
  { key: 'rice-pudding-cardamom', title: 'Cardamom rice pudding', meal: 'iftar', collection: 'desserts', region: 'Middle Eastern', summary: 'A gentle creamy dessert with cardamom and pistachio.', ingredients: ['Milk', 'Cooked short-grain rice', 'Sugar (to taste)', 'Cardamom', 'Pistachios, chopped'], steps: ['Simmer milk with cardamom.', 'Add rice and sugar; cook gently until thick.', 'Serve chilled topped with pistachios.'], allergens: ['Dairy', 'Tree nuts'], foodSafety: 'Cool quickly, refrigerate within 2 hours and keep chilled. Use pasteurised milk.', artKey: 'cupcake', original: true },
  { key: 'lemon-mint-cooler', title: 'Lemon and mint cooler', meal: 'both', collection: 'drinks', region: 'Universal', summary: 'A refreshing jug of lemon, mint and cold water.', ingredients: ['Lemons', 'Fresh mint', 'Cold water', 'Ice (optional)', 'Honey (optional)'], steps: ['Slice lemons and lightly crush mint.', 'Add to a jug of cold water.', 'Sweeten lightly if desired and chill.'], allergens: [], foodSafety: 'Use clean water and fresh mint; keep chilled.', artKey: 'tea', original: true },
  { key: 'oat-banana-pancakes', title: 'Oat and banana pancakes', meal: 'suhoor', collection: 'simple-suhoor', region: 'Universal', summary: 'Small pancakes with banana and oats.', ingredients: ['Bananas', 'Eggs', 'Rolled oats', 'Cinnamon', 'Oil for the pan'], steps: ['Mash bananas and mix with eggs and oats.', 'Rest the batter for 5 minutes.', 'Cook small pancakes over medium heat until set and browned.'], allergens: ['Gluten (oats)', 'Egg'], foodSafety: 'Cook until set through. Refrigerate leftovers within 2 hours.', artKey: 'breakfast', original: true },
  { key: 'roasted-vegetable-skewers', title: 'Grilled vegetable skewers with flatbread', meal: 'iftar', collection: 'light', region: 'Middle Eastern', summary: 'Simple skewers with aubergine, pepper and tomato.', ingredients: ['Aubergine', 'Bell pepper', 'Cherry tomatoes', 'Halloumi (optional)', 'Olive oil', 'Flatbread to serve'], steps: ['Cut vegetables into even chunks.', 'Toss with olive oil and thread onto skewers.', 'Grill or bake until tender and lightly charred.', 'Serve with warm flatbread.'], allergens: ['Gluten (flatbread)', 'Dairy (if halloumi)'], foodSafety: 'Cook halloumi and vegetables thoroughly; keep cooked food hot until serving.', artKey: 'fruit', original: true },
  { key: 'chickpea-cucumber-salad', title: 'Chickpea and cucumber salad', meal: 'both', collection: 'light', region: 'Universal', summary: 'A fresh salad with chickpeas, cucumber and herbs.', ingredients: ['Cooked chickpeas', 'Cucumber', 'Tomato', 'Parsley', 'Lemon', 'Olive oil'], steps: ['Dice cucumber and tomato.', 'Toss with chickpeas, parsley, lemon and olive oil.', 'Season and serve chilled.'], allergens: [], foodSafety: 'Keep chilled before serving; use washed produce.', artKey: 'fruit', original: true },
  { key: 'date-almond-bites', title: 'Date and almond bites', meal: 'both', collection: 'light', region: 'Universal', summary: 'No-bake bites with dates and ground almonds.', ingredients: ['Medjool dates', 'Ground almonds', 'Cocoa powder (optional)', 'Sesame seeds to coat (optional)', 'Pinch of salt'], steps: ['Blend dates and almonds to a sticky paste.', 'Roll into small balls and coat if desired.', 'Chill for 20 minutes.'], allergens: ['Tree nuts', 'Sesame (if used)'], foodSafety: 'Refrigerate in a covered container and consume within 3 days.', artKey: 'cupcake', original: true },
  { key: 'miso-style-barley-soup', title: 'Mushroom and barley soup', meal: 'both', collection: 'light', region: 'Universal', summary: 'A gentle vegetable and barley soup.', ingredients: ['Pearl barley', 'Mushrooms', 'Carrot', 'Onion', 'Vegetable stock', 'Parsley'], steps: ['Soften onion and carrot.', 'Add barley, mushrooms and stock.', 'Simmer until barley is tender and season.'], allergens: ['Gluten (barley)', 'Celery (if stock contains it)'], foodSafety: 'Cool promptly and refrigerate within 2 hours. Reheat until steaming hot.', artKey: 'dinner', original: true },
];
const recipeByKey = (key: string) => RECIPES.find((r) => r.key === key);
interface UserRecipeRow { id: string; couple_id: string; created_by: string | null; title: string; meal: RecipeDto['meal']; collection: string; summary: string; ingredients: string; steps: string; allergens: string; food_safety: string; created_at: number; updated_at: number }
function userRecipeByKey(key: string): string | null {
  return key.startsWith('user:') ? key.slice(5) : null;
}
function mapUserRecipe(r: UserRecipeRow, favorite = false): RecipeDto {
  return {
    key: `user:${r.id}`, id: r.id, title: r.title, meal: r.meal, collection: r.collection, region: 'Our kitchen', summary: r.summary,
    ingredients: safeJson<string[]>(r.ingredients, []), steps: safeJson<string[]>(r.steps, []), allergens: safeJson<string[]>(r.allergens, []),
    foodSafety: r.food_safety, artKey: r.meal === 'suhoor' ? 'breakfast' : 'iftar', original: true, favorite, userRecipe: true,
  };
}
async function recipeExistsForCouple(env: Env, coupleId: string, key: string): Promise<boolean> {
  if (recipeByKey(key)) return true;
  const id = userRecipeByKey(key);
  if (!id) return false;
  return Boolean(await first(env, 'SELECT 1 AS ok FROM deen_user_recipes WHERE id=? AND couple_id=?', id, coupleId));
}

export function deenRamadanRoutes(app: Hono<AppEnv>) {
  // ---- Ramadan dashboard & calendar ------------------------------------------------------------------------------
  register(app, { method: 'get', path: '/deen/ramadan/dashboard', summary: 'Ramadan Together dashboard with calculated timings and personal/shared plans', auth: 'user' }, requireUser, async (c) => {
    const userId = c.get('userId');
    const prefs = await ensureDeenPrefs(c.env, userId);
    const dto = mapPrefsToDto(prefs);
    const today = todayIn(dto.timeZone);
    const ctx = ramadanContext(today, dto.hijriMethod, dto.hijriOffsetDays);
    const coords = coordsFromPrefs(dto);
    const settings = prayerSettingsFromDto(dto);
    const now = new Date();
    const hour = Number(new Intl.DateTimeFormat('en-GB', { timeZone: dto.timeZone, hour: '2-digit', hourCycle: 'h23' }).format(now));
    let daySegment: RamadanDashboardDto['daySegment'] = daySegmentFor({ hour });
    let dayTimesForSegment: ReturnType<typeof ramadanDayTimes> = null;
    let timings: RamadanDashboardDto['timings'] = { available: false, suhoorEnds: null, iftar: null, imsak: null, formatted: null, countdown: { next: null, seconds: 0 }, notice: coords ? 'Timings could not be calculated for this location.' : 'Add a location in Salah settings to see suhoor and iftar times.' };
    let nextPrayer: RamadanDashboardDto['nextPrayer'] = null;
    if (coords) {
      const dayTimes = ramadanDayTimes(coords, today, settings, dto.imsakMinutes);
      dayTimesForSegment = dayTimes;
      if (dayTimes) {
        const suhoorMs = Date.parse(dayTimes.suhoorEnds);
        const iftarMs = Date.parse(dayTimes.iftar);
        let next: 'suhoor' | 'iftar' | null = null;
        let seconds = 0;
        if (now.getTime() < suhoorMs) { next = 'suhoor'; seconds = Math.floor((suhoorMs - now.getTime()) / 1000); }
        else if (now.getTime() < iftarMs) { next = 'iftar'; seconds = Math.floor((iftarMs - now.getTime()) / 1000); }
        else {
          const tomorrow = ramadanDayTimes(coords, addDays(today, 1), settings, dto.imsakMinutes);
          if (tomorrow) { next = 'suhoor'; seconds = Math.max(0, Math.floor((Date.parse(tomorrow.suhoorEnds) - now.getTime()) / 1000)); }
        }
        timings = {
          available: true, suhoorEnds: dayTimes.suhoorEnds, iftar: dayTimes.iftar, imsak: dayTimes.imsak,
          formatted: { suhoorEnds: dayTimes.formatted.suhoorEnds, iftar: dayTimes.formatted.iftar, imsak: dayTimes.formatted.imsak },
          countdown: { next, seconds },
          notice: 'Suhoor ends at Fajr and iftar is at Maghrib. Calculated times can differ from your local mosque timetable.',
        };
        // Next prayer comes from the typed prayer helper.
        const conv = hijriConverter(dto.hijriMethod, dto.hijriOffsetDays).convert;
        const p = computeNextPrayer(coords, now, settings, { isRamadan: (day) => conv(day).month === 9 });
        if (p) nextPrayer = { name: p.name, at: p.at, formatted: p.formatted, countdownSeconds: p.countdownSeconds };
      }
    }
    if (dayTimesForSegment) {
      const hourOfIso = (iso: string | null) => (iso ? Number(new Intl.DateTimeFormat('en-GB', { timeZone: dto.timeZone, hour: '2-digit', hourCycle: 'h23' }).format(new Date(iso))) : null);
      daySegment = daySegmentFor({ hour, fajr: hourOfIso(dayTimesForSegment.fajr), maghrib: hourOfIso(dayTimesForSegment.maghrib), isha: hourOfIso(dayTimesForSegment.isha) });
    }
    const m = await membershipOf(c.env, userId);
    const personalRow = await first<{ plan: string }>(c.env, 'SELECT plan FROM ramadan_personal_plans WHERE user_id=? AND hijri_year=?', userId, ctx.year);
    const sharedRow = m ? await first<{ plan: string }>(c.env, 'SELECT plan FROM ramadan_plans WHERE couple_id=? AND hijri_year=?', m.coupleId, ctx.year) : null;
    const activePlan = await first<{ title: string; kind: ReadingPlanInput['kind']; params: string; start_day: string; end_day: string; daily_target: number | null }>(c.env,
      "SELECT title,kind,params,start_day,end_day,daily_target FROM deen_reading_plans WHERE user_id=? AND status='active' ORDER BY updated_at DESC LIMIT 1", userId);
    let quranPlan: RamadanDashboardDto['quranPlan'] = null;
    if (activePlan) {
      const params = safeJson<Record<string, unknown>>(activePlan.params, {});
      const schedule = buildReadingPlan({ kind: activePlan.kind, ...(params as object), startDay: activePlan.start_day, endDay: activePlan.end_day, dailyTargetAyahs: activePlan.daily_target } as ReadingPlanInput);
      if (schedule) {
        const portion = schedule.days.find((d) => d.day === today) ?? schedule.days[0] ?? null;
        const fromMs = Date.parse(`${activePlan.start_day}T00:00:00Z`);
        const readRow = await first<{ total: number | null }>(c.env, 'SELECT SUM(ayah_to - ayah_from + 1) AS total FROM quran_reading_log WHERE user_id=? AND created_at>=?', userId, fromMs);
        const read = Math.min(schedule.totalAyahs, readRow?.total ?? 0);
        quranPlan = { title: activePlan.title, todayPortion: portion ? `${portion.from.surah}:${portion.from.ayah} – ${portion.to.surah}:${portion.to.ayah}` : null, percent: schedule.totalAyahs ? Math.round((read / schedule.totalAyahs) * 100) : 0 };
      }
    }
    const upcoming = upcomingEvents((day) => hijriFor(dto, day), today, 90).slice(0, 5).map((u) => ({ id: u.event.id, name: u.event.en.name, start: u.day, inDays: u.inDays }));
    const eids = nextEids(today, dto.hijriMethod, dto.hijriOffsetDays);
    const lastTenAll = ctx.phase === 'after' ? [] : lastTenNights(ctx.dates, today);
    const journeyLength = ctx.dates.length === 30 ? 30 : 29;
    let journeyToday: RamadanDashboardDto['journeyToday'] = null;
    if (ctx.phase === 'during' && ctx.dayNumber) {
      const jrow = await journeyDayRow(c.env, Math.min(ctx.dayNumber, journeyLength));
      if (jrow) {
        const jday = await journeyDayDto(c.env, jrow, undefined, dto.quranTranslationKey ? [dto.quranTranslationKey] : ['english_saheeh']);
        journeyToday = {
          ramadanDay: jday.ramadanDay, slug: jday.slug, title: jday.title, theme: jday.theme, environmentKey: jday.environmentKey,
          quran: { surah: jday.quran.surah, from: jday.quran.from, to: jday.quran.to },
          reflectionTitle: jday.reflectionTitle, reflectionBody: jday.reflectionBody, reflectionAttribution: jday.reflectionAttribution,
          activityTitle: jday.activityTitle, activityBody: jday.activityBody, journalPrompt: jday.journalPrompt,
          dua: jday.dua ? { id: jday.dua.id, title: jday.dua.title, arabic: jday.dua.arabic, meaning: jday.dua.meaning, source: jday.dua.source } : null,
        };
      }
    }
    const upcomingSession = m ? await activeUpcomingSession(c.env, userId, m.coupleId) : null;
    const data: RamadanDashboardDto = {
      today,
      daySegment,
      hijri: { formatted: ctx.hijri.formatted, monthName: ctx.hijri.monthName, offsetDays: ctx.hijri.offsetDays, method: ctx.hijri.method, fallback: ctx.hijri.fallback },
      context: { year: ctx.year, phase: ctx.phase, dayNumber: ctx.dayNumber, daysUntil: ctx.daysUntil, start: ctx.dates.start, end: ctx.dates.end, length: ctx.dates.length, notice: ctx.notice },
      nextPrayer,
      timings,
      personalPlan: safeJson<Record<string, unknown>>(personalRow?.plan, {}),
      sharedPlan: sharedRow ? safeJson<Record<string, unknown>>(sharedRow.plan, {}) : null,
      dailyReflection: await dailyReflection(c.env, today),
      dailyDua: await dailyDua(c.env, today),
      quranPlan,
      journeyToday,
      upcomingSession,
      upcoming,
      lastTen: { active: ctx.phase === 'during' && (ctx.dayNumber ?? 0) >= 21, nights: lastTenAll.map((n) => ({ night: n.night, day: n.day, odd: n.odd, today: n.today })) },
      eid: eids[0] ? { kind: eids[0].kind, name: eids[0].name, day: eids[0].day, inDays: eids[0].inDays, notice: eids[0].notice } : null,
      reviewNotice: 'Only source-verified content is shown. Ramadan rulings and reviewed educational material remain unpublished until qualified scholarly review.',
    };
    return c.json(data);
  });

  register(app, { method: 'get', path: '/deen/ramadan/calendar', summary: 'Calculated Ramadan calendar and timetable with day, week, month and agenda views', auth: 'user' }, requireUser, async (c) => {
    const q = validate(z.object({
      year: z.coerce.number().int().min(1400).max(1500).optional(),
      view: z.enum(['day', 'week', 'month', 'agenda']).default('month'),
      day: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
    }), c.req.query());
    const userId = c.get('userId');
    const prefs = await ensureDeenPrefs(c.env, userId);
    const dto = mapPrefsToDto(prefs);
    const today = todayIn(dto.timeZone);
    const ctx = ramadanContext(today, dto.hijriMethod, dto.hijriOffsetDays);
    const year = q.year ?? ctx.year;
    const { convert: conv } = hijriConverter(dto.hijriMethod, dto.hijriOffsetDays);
    const dates = ramadanDates(conv, year);
    const coords = coordsFromPrefs(dto);
    const settings = prayerSettingsFromDto(dto);
    const fmt = (iso: string | null | undefined) => (iso ? new Intl.DateTimeFormat('en', { hour: 'numeric', minute: '2-digit', timeZone: dto.timeZone }).format(new Date(iso)) : null);
    const days = ramadanCalendar(coords, settings, dates, dto.imsakMinutes).map((d) => {
      const hijri = conv(d.day);
      const full = coords ? computeDayTimes(coords, d.day, settings, { ramadan: true }) : null;
      const suhoor = fmt(d.fajr);
      const iftar = fmt(d.maghrib);
      return {
        day: d.day, ramadanDay: d.ramadanDay, weekday: d.weekday, fajr: d.fajr, maghrib: d.maghrib, imsak: d.imsak, isha: d.isha,
        hijri: { year: hijri.year, month: hijri.month, day: hijri.day },
        formatted: d.formatted ? { ...d.formatted, suhoorEnds: suhoor ?? undefined, iftar: iftar ?? undefined, imsak: fmt(d.imsak) ?? undefined, isha: fmt(d.isha) ?? undefined } : null,
        prayerTimes: full ? full.times.formatted : null,
      };
    });
    const focusDay = q.day ?? (today >= dates.start && today <= dates.end ? today : dates.start);
    const focusWeek = new Set(weekRangeFor(focusDay));
    const m = await membershipOf(c.env, userId);
    type AgendaItem = NonNullable<RamadanCalendarDto['agenda']>[number];
    const agenda: AgendaItem[] = [];
    if (m) {
      const meals = await all<{ day: string; meal: string; title: string; servings: number; guest_count: number }>(c.env,
        'SELECT day,meal,title,servings,guest_count FROM meal_plan_entries WHERE couple_id=? AND day BETWEEN ? AND ? ORDER BY day,meal', m.coupleId, dates.start, dates.end);
      for (const meal of meals) agenda.push({ day: meal.day, time: null, kind: 'meal', title: `${meal.meal === 'suhoor' ? 'Suhoor' : 'Iftar'}: ${meal.title}`, detail: `${meal.servings} servings${meal.guest_count ? ` · ${meal.guest_count} guests` : ''}`, shared: true });
      const events = await all<{ day: string; title: string; note: string | null }>(c.env,
        "SELECT day,title,note FROM deen_calendar_events WHERE couple_id=? AND visibility='shared' AND day BETWEEN ? AND ? ORDER BY day", m.coupleId, dates.start, dates.end);
      for (const ev of events) agenda.push({ day: ev.day, time: null, kind: 'event', title: ev.title, detail: ev.note, shared: true });
      const reading = await first<{ id: string; title: string | null; surah: number; status: string }>(c.env,
        "SELECT id,title,surah,status FROM quran_reading_sessions WHERE couple_id=? AND status IN ('invited','active','paused') ORDER BY updated_at DESC LIMIT 1", m.coupleId);
      if (reading) agenda.push({ day: today, time: null, kind: 'session', title: reading.title || `Shared reading · Surah ${reading.surah}`, detail: reading.status === 'invited' ? 'Invitation waiting for your spouse' : 'Shared reading session in progress', shared: true });
      const listening = await first<{ id: string; title: string | null; surah: number; status: string }>(c.env,
        "SELECT id,title,surah,status FROM quran_listening_sessions WHERE couple_id=? AND status IN ('invited','active','paused') ORDER BY updated_at DESC LIMIT 1", m.coupleId);
      if (listening) agenda.push({ day: today, time: null, kind: 'session', title: listening.title || `Shared listening · Surah ${listening.surah}`, detail: listening.status === 'invited' ? 'Listening invitation waiting' : 'Shared listening session open', shared: true });
    }
    const eids = nextEids(today, dto.hijriMethod, dto.hijriOffsetDays);
    for (const eid of eids) if (eid.day >= dates.start && eid.day <= addDays(dates.end, 10)) {
      agenda.push({ day: eid.day, time: null, kind: 'eid', title: eid.name, detail: 'Calculated date — local moon sighting may differ', shared: false });
    }
    for (const u of upcomingEvents((day) => hijriFor(dto, day), dates.start, dates.length + 5)) {
      if (u.day >= dates.start && u.day <= dates.end) agenda.push({ day: u.day, time: null, kind: 'occasion', title: u.event.en.name, detail: 'Calculated occasion — local date may differ', shared: false });
    }
    agenda.sort((a, b) => a.day.localeCompare(b.day));
    const scopedAgenda = q.view === 'day' ? agenda.filter((a) => a.day === focusDay)
      : q.view === 'week' ? agenda.filter((a) => focusWeek.has(a.day))
        : agenda;
    const data: RamadanCalendarDto & { timeZone: string; today: string; personalReminders: number } = {
      year, method: dto.hijriMethod, offsetDays: dto.hijriOffsetDays, start: dates.start, end: dates.end, days,
      view: q.view, focusDay, agenda: scopedAgenda, timeZone: dto.timeZone, today,
      personalReminders: (await first<{ n: number }>(c.env, "SELECT COUNT(*) AS n FROM deen_reminders WHERE user_id=? AND enabled=1 AND category IN ('ramadan','suhoor','iftar')", userId))?.n ?? 0,
      notice: `${ctx.notice} Shared calendar views show only explicitly shared plans; private fasting and prayer records never appear here.`,
    };
    return c.json(data);
  });

  // ---- Ramadan plans --------------------------------------------------------------------------------------------
  register(app, { method: 'get', path: '/deen/ramadan/plan', summary: 'Your private Ramadan plan', auth: 'user' }, requireUser, async (c) => {
    const q = validate(z.object({ year: z.coerce.number().int().min(1400).max(1500).optional() }), c.req.query());
    const prefs = await ensureDeenPrefs(c.env, c.get('userId'));
    const today = todayIn((await import('../lib/deen').then((m) => m.prefsToDto(prefs))).timeZone);
    const ctx = ramadanContext(today, prefs.hijri_method, prefs.hijri_offset_days);
    const year = q.year ?? ctx.year;
    const row = await first<{ plan: string; updated_at: number }>(c.env, 'SELECT plan,updated_at FROM ramadan_personal_plans WHERE user_id=? AND hijri_year=?', c.get('userId'), year);
    return c.json({ year, plan: safeJson<Record<string, unknown>>(row?.plan, {}), updatedAt: row?.updated_at ?? null });
  });

  register(app, { method: 'put', path: '/deen/ramadan/plan', summary: 'Save your private Ramadan plan', auth: 'user', body: ramadanPlanSchema }, requireUser, async (c) => {
    const input = await readBody(c, ramadanPlanSchema);
    const prefs = await ensureDeenPrefs(c.env, c.get('userId'));
    const dto = mapPrefsToDto(prefs);
    const ctx = ramadanContext(todayIn(dto.timeZone), dto.hijriMethod, dto.hijriOffsetDays);
    const year = input.year ?? ctx.year;
    const now = Date.now();
    await run(c.env,
      `INSERT INTO ramadan_personal_plans (user_id,hijri_year,plan,updated_at) VALUES (?,?,?,?)
       ON CONFLICT(user_id,hijri_year) DO UPDATE SET plan=excluded.plan, updated_at=excluded.updated_at`,
      c.get('userId'), year, JSON.stringify(input.plan), now);
    return c.json({ year, plan: input.plan, updatedAt: now });
  });

  register(app, { method: 'get', path: '/deen/ramadan/shared-plan', summary: 'Shared Ramadan plan for your couple space', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const prefs = await ensureDeenPrefs(c.env, c.get('userId'));
    const dto = mapPrefsToDto(prefs);
    const ctx = ramadanContext(todayIn(dto.timeZone), dto.hijriMethod, dto.hijriOffsetDays);
    const row = await first<{ plan: string; updated_at: number }>(c.env, 'SELECT plan,updated_at FROM ramadan_plans WHERE couple_id=? AND hijri_year=?', c.get('coupleId'), ctx.year);
    return c.json({ year: ctx.year, plan: safeJson<Record<string, unknown>>(row?.plan, {}), updatedAt: row?.updated_at ?? null });
  });

  register(app, { method: 'put', path: '/deen/ramadan/shared-plan', summary: 'Update the shared Ramadan plan together', auth: 'couple', body: sharedPlanSchema }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, sharedPlanSchema);
    const prefs = await ensureDeenPrefs(c.env, c.get('userId'));
    const dto = mapPrefsToDto(prefs);
    const ctx = ramadanContext(todayIn(dto.timeZone), dto.hijriMethod, dto.hijriOffsetDays);
    const now = Date.now();
    const id = uid();
    await run(c.env,
      `INSERT INTO ramadan_plans (id,couple_id,hijri_year,plan,title,created_by,visibility,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?)
       ON CONFLICT(couple_id,hijri_year) DO UPDATE SET plan=excluded.plan, created_by=excluded.created_by, updated_at=excluded.updated_at`,
      id, c.get('coupleId'), ctx.year, JSON.stringify(input.plan), 'Our Ramadan plan', c.get('userId'), 'shared', now, now);
    await publishDeen(c.env, c.get('coupleId'), 'deen.ramadan.plan.updated', c.get('userId'), { year: ctx.year });
    return c.json({ year: ctx.year, plan: input.plan, updatedAt: now });
  });

  // ---- Fasting journal (private by default) ---------------------------------------------------------------------
  register(app, { method: 'get', path: '/deen/fasting', summary: 'Your private fasting journal; shared spouse entries only if explicitly shared', auth: 'user' }, requireUser, async (c) => {
    const q = validate(z.object({ from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(), to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(), includeShared: z.enum(['1', 'true']).optional() }), c.req.query());
    const userId = c.get('userId');
    const rows = await all<FastingRow>(c.env,
      `SELECT * FROM fasting_records WHERE user_id=? AND (? IS NULL OR day>=?) AND (? IS NULL OR day<=?) ORDER BY day DESC, kind LIMIT 300`,
      userId, q.from ?? null, q.from ?? null, q.to ?? null, q.to ?? null);
    const items = rows.map((r) => toFasting(r, userId));
    let shared: FastingRecordDto[] = [];
    if (q.includeShared) {
      const m = await membershipOf(c.env, userId);
      if (m?.partnerId) {
        const sharedRows = await all<FastingRow>(c.env,
          `SELECT * FROM fasting_records WHERE user_id=? AND visibility='shared' AND (? IS NULL OR day>=?) AND (? IS NULL OR day<=?) ORDER BY day DESC LIMIT 200`,
          m.partnerId, q.from ?? null, q.from ?? null, q.to ?? null, q.to ?? null);
        shared = sharedRows.map((r) => toFasting(r, userId));
      }
    }
    return c.json({ items, shared, notice: 'Fasting records are private by default. Nothing is shared with your spouse unless you explicitly mark an entry as shared.' });
  });

  register(app, { method: 'put', path: '/deen/fasting', summary: 'Record or update a private fasting entry (no reason is required)', auth: 'user', body: fastingRecordSchema }, requireUser, async (c) => {
    const input = await readBody(c, fastingRecordSchema);
    const userId = c.get('userId');
    const m = await membershipOf(c.env, userId);
    const now = Date.now();
    await run(c.env,
      `INSERT INTO fasting_records (id,user_id,couple_id,day,kind,status,note,visibility,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?)
       ON CONFLICT(user_id,day,kind) DO UPDATE SET status=excluded.status, note=excluded.note, visibility=excluded.visibility, couple_id=excluded.couple_id, updated_at=excluded.updated_at`,
      uid(), userId, m?.coupleId ?? null, input.day, input.kind, input.status, input.note ?? null, input.visibility === 'shared' ? 'shared' : 'private', now, now);
    const row = await first<FastingRow>(c.env, 'SELECT * FROM fasting_records WHERE user_id=? AND day=? AND kind=?', userId, input.day, input.kind);
    await track(c.env, 'deen_fasting_saved', userId, m?.coupleId ?? null);
    return c.json(toFasting(row!, userId));
  });

  register(app, { method: 'patch', path: '/deen/fasting/:id', summary: 'Edit your fasting entry or change its visibility', auth: 'user', body: fastingUpdateSchema }, requireUser, async (c) => {
    const input = await readBody(c, fastingUpdateSchema);
    const userId = c.get('userId');
    const row = await first<FastingRow>(c.env, 'SELECT * FROM fasting_records WHERE id=? AND user_id=?', c.req.param('id')!, userId);
    if (!row) throw notFound();
    await run(c.env, 'UPDATE fasting_records SET status=?, note=?, visibility=?, updated_at=? WHERE id=? AND user_id=?',
      input.status ?? row.status, input.note === undefined ? row.note : input.note, input.visibility ?? row.visibility, Date.now(), row.id, userId);
    const fresh = await first<FastingRow>(c.env, 'SELECT * FROM fasting_records WHERE id=?', row.id);
    return c.json(toFasting(fresh!, userId));
  });

  register(app, { method: 'delete', path: '/deen/fasting/:id', summary: 'Delete your fasting entry', auth: 'user' }, requireUser, async (c) => {
    const res = await run(c.env, 'DELETE FROM fasting_records WHERE id=? AND user_id=?', c.req.param('id')!, c.get('userId'));
    if (!res.meta.changes) throw notFound();
    return c.body(null, 204);
  });

  register(app, { method: 'delete', path: '/deen/fasting', summary: 'Clear your entire private fasting history', auth: 'user', body: z.object({ confirm: z.literal('CLEAR') }) }, requireUser, async (c) => {
    await readBody(c, z.object({ confirm: z.literal('CLEAR') }));
    await run(c.env, 'DELETE FROM fasting_records WHERE user_id=?', c.get('userId'));
    return c.body(null, 204);
  });

  register(app, { method: 'get', path: '/deen/fasting/summary', summary: 'Private fasting summary (no streaks, scores or comparisons)', auth: 'user' }, requireUser, async (c) => {
    const userId = c.get('userId');
    const rows = await all<{ kind: string; status: string; n: number }>(c.env, 'SELECT kind,status,COUNT(*) AS n FROM fasting_records WHERE user_id=? GROUP BY kind,status', userId);
    const counts: Record<string, number> = {};
    for (const r of rows) counts[`${r.kind}_${r.status}`] = r.n;
    return c.json({
      counts, total: rows.reduce((s, r) => s + r.n, 0),
      notice: 'This summary is private to you and is only a record you chose to keep. Missed days are never shown as failure or shared with anyone.',
    });
  });

  // ---- Meal planning and groceries -------------------------------------------------------------------------------
  register(app, { method: 'get', path: '/deen/meals', summary: 'Shared suhoor and iftar plans plus grocery list', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const q = validate(z.object({ from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(), to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional() }), c.req.query());
    const rows = await all<MealRow>(c.env,
      `SELECT * FROM meal_plan_entries WHERE couple_id=? AND (? IS NULL OR day>=?) AND (? IS NULL OR day<=?) ORDER BY day, meal, created_at LIMIT 300`,
      c.get('coupleId'), q.from ?? null, q.from ?? null, q.to ?? null, q.to ?? null);
    const groceries = await all<{ id: string; label: string; quantity: string | null; checked: number; created_at: number }>(c.env,
      'SELECT id,label,quantity,checked,created_at FROM grocery_items WHERE couple_id=? ORDER BY checked, created_at LIMIT 200', c.get('coupleId'));
    return c.json({ items: rows.map(toMeal), groceries: groceries.map((g): GroceryItemDto => ({ id: g.id, label: g.label, quantity: g.quantity, checked: Boolean(g.checked), createdAt: g.created_at })) });
  });

  register(app, { method: 'post', path: '/deen/meals', summary: 'Add a shared suhoor or iftar meal plan', auth: 'couple', body: mealPlanSchema }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, mealPlanSchema);
    if (input.recipeKey && !(await recipeExistsForCouple(c.env, c.get('coupleId'), input.recipeKey))) throw new ApiError(400, 'validation_failed', 'Unknown recipe');
    if (input.assignedTo && input.assignedTo !== c.get('userId') && input.assignedTo !== c.get('partnerId')) throw new ApiError(400, 'validation_failed', 'Assignee must be one of the couple');
    const id = uid();
    const now = Date.now();
    await run(c.env,
      `INSERT INTO meal_plan_entries (id,couple_id,day,meal,title,notes,recipe_key,servings,assigned_to,guest_count,leftover_plan,prep_tasks,created_by,created_at,updated_at)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      id, c.get('coupleId'), input.day, input.meal, input.title, input.notes ?? null, input.recipeKey ?? null, input.servings, input.assignedTo ?? null, input.guestCount,
      input.leftoverPlan ?? null, JSON.stringify(input.prepTasks ?? []), c.get('userId'), now, now);
    await publishDeen(c.env, c.get('coupleId'), 'deen.meal.updated', c.get('userId'), { day: input.day, meal: input.meal });
    const row = await first<MealRow>(c.env, 'SELECT * FROM meal_plan_entries WHERE id=?', id);
    return c.json(toMeal(row!), 201);
  });

  register(app, { method: 'patch', path: '/deen/meals/:id', summary: 'Edit a shared meal plan', auth: 'couple', body: mealPlanSchema.partial() }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, mealPlanSchema.partial());
    const row = await first<MealRow>(c.env, 'SELECT * FROM meal_plan_entries WHERE id=? AND couple_id=?', c.req.param('id')!, c.get('coupleId'));
    if (!row) throw notFound();
    if (input.recipeKey && !(await recipeExistsForCouple(c.env, c.get('coupleId'), input.recipeKey))) throw new ApiError(400, 'validation_failed', 'Unknown recipe');
    if (input.assignedTo && input.assignedTo !== c.get('userId') && input.assignedTo !== c.get('partnerId')) throw new ApiError(400, 'validation_failed', 'Assignee must be one of the couple');
    await run(c.env,
      `UPDATE meal_plan_entries SET day=?, meal=?, title=?, notes=?, recipe_key=?, servings=?, assigned_to=?, guest_count=?, leftover_plan=?, prep_tasks=?, updated_at=? WHERE id=? AND couple_id=?`,
      input.day ?? row.day, input.meal ?? row.meal, input.title ?? row.title, input.notes === undefined ? row.notes : input.notes,
      input.recipeKey === undefined ? row.recipe_key : input.recipeKey, input.servings ?? row.servings,
      input.assignedTo === undefined ? row.assigned_to : input.assignedTo, input.guestCount ?? row.guest_count,
      input.leftoverPlan === undefined ? (row.leftover_plan ?? null) : input.leftoverPlan,
      input.prepTasks === undefined ? (row.prep_tasks ?? '[]') : JSON.stringify(input.prepTasks), Date.now(), row.id, c.get('coupleId'));
    await publishDeen(c.env, c.get('coupleId'), 'deen.meal.updated', c.get('userId'), { day: row.day, meal: row.meal });
    const fresh = await first<MealRow>(c.env, 'SELECT * FROM meal_plan_entries WHERE id=?', row.id);
    return c.json(toMeal(fresh!));
  });

  register(app, { method: 'delete', path: '/deen/meals/:id', summary: 'Remove a shared meal plan entry', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const res = await run(c.env, 'DELETE FROM meal_plan_entries WHERE id=? AND couple_id=?', c.req.param('id')!, c.get('coupleId'));
    if (!res.meta.changes) throw notFound();
    await publishDeen(c.env, c.get('coupleId'), 'deen.meal.updated', c.get('userId'), { removed: true });
    return c.body(null, 204);
  });

  register(app, { method: 'get', path: '/deen/meals/recipes', summary: 'Original recipe ideas, regional collections and shared user recipes', auth: 'user' }, requireUser, async (c) => {
    const q = validate(z.object({ collection: z.string().max(40).optional(), meal: z.enum(['suhoor', 'iftar', 'both']).optional(), search: z.string().trim().max(80).optional() }), c.req.query());
    const userId = c.get('userId');
    const favorites = new Set((await all<{ recipe_key: string }>(c.env, 'SELECT recipe_key FROM deen_recipe_favorites WHERE user_id=?', userId)).map((f) => f.recipe_key));
    const m = await membershipOf(c.env, userId);
    const userRows = m ? await all<UserRecipeRow>(c.env, 'SELECT * FROM deen_user_recipes WHERE couple_id=? ORDER BY updated_at DESC LIMIT 100', m.coupleId) : [];
    let items: RecipeDto[] = [
      ...RECIPES.map((r) => ({ ...r, favorite: favorites.has(r.key) })),
      ...userRows.map((r) => mapUserRecipe(r, favorites.has(`user:${r.id}`))),
    ];
    if (q.collection) items = items.filter((r) => r.collection === q.collection);
    if (q.meal) items = items.filter((r) => r.meal === q.meal || r.meal === 'both');
    if (q.search) {
      const needle = q.search.toLowerCase();
      items = items.filter((r) => `${r.title} ${r.summary} ${r.ingredients.join(' ')}`.toLowerCase().includes(needle));
    }
    const collections = [
      { key: 'quick-iftar', title: 'Quick Iftar meals' }, { key: 'simple-suhoor', title: 'Simple Suhoor meals' },
      { key: 'family', title: 'Family meals' }, { key: 'traditional', title: 'Traditional meals' },
      { key: 'light', title: 'Light meals' }, { key: 'desserts', title: 'Desserts' }, { key: 'drinks', title: 'Drinks' },
    ];
    return c.json({
      items, collections,
      notice: 'Original NOOR recipes and shared user-entered recipes. Allergen and food-safety notes are general reminders, not medical or nutritional advice. Check labels and adjust servings at the table.',
    });
  });

  register(app, { method: 'get', path: '/deen/meals/recipes/:key', summary: 'One recipe with ingredients, allergens and food safety notes', auth: 'user' }, requireUser, async (c) => {
    const key = c.req.param('key')!;
    const fav = Boolean(await first(c.env, 'SELECT 1 AS ok FROM deen_recipe_favorites WHERE user_id=? AND recipe_key=?', c.get('userId'), key));
    const staticRecipe = recipeByKey(key);
    if (staticRecipe) return c.json({ ...staticRecipe, favorite: fav });
    const id = userRecipeByKey(key);
    if (id) {
      const m = await membershipOf(c.env, c.get('userId'));
      if (m) {
        const row = await first<UserRecipeRow>(c.env, 'SELECT * FROM deen_user_recipes WHERE id=? AND couple_id=?', id, m.coupleId);
        if (row) return c.json(mapUserRecipe(row, fav));
      }
    }
    throw notFound();
  });

  register(app, { method: 'post', path: '/deen/meals/recipes', summary: 'Add a shared user-entered recipe for your household', auth: 'couple', body: userRecipeSchema }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, userRecipeSchema);
    const id = uid();
    const now = Date.now();
    await run(c.env,
      'INSERT INTO deen_user_recipes (id,couple_id,created_by,title,meal,collection,summary,ingredients,steps,allergens,food_safety,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)',
      id, c.get('coupleId'), c.get('userId'), input.title, input.meal, input.collection, input.summary,
      JSON.stringify(input.ingredients), JSON.stringify(input.steps), JSON.stringify(input.allergens), input.foodSafety, now, now);
    const row = await first<UserRecipeRow>(c.env, 'SELECT * FROM deen_user_recipes WHERE id=?', id);
    await publishDeen(c.env, c.get('coupleId'), 'deen.meal.updated', c.get('userId'), { recipe: true });
    return c.json(mapUserRecipe(row!), 201);
  });

  register(app, { method: 'patch', path: '/deen/meals/recipes/:id', summary: 'Edit a shared user-entered recipe', auth: 'couple', body: userRecipeSchema.partial() }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, userRecipeSchema.partial());
    const row = await first<UserRecipeRow>(c.env, 'SELECT * FROM deen_user_recipes WHERE id=? AND couple_id=?', c.req.param('id')!, c.get('coupleId'));
    if (!row) throw notFound();
    await run(c.env,
      'UPDATE deen_user_recipes SET title=?, meal=?, collection=?, summary=?, ingredients=?, steps=?, allergens=?, food_safety=?, updated_at=? WHERE id=? AND couple_id=?',
      input.title ?? row.title, input.meal ?? row.meal, input.collection ?? row.collection, input.summary ?? row.summary,
      input.ingredients ? JSON.stringify(input.ingredients) : row.ingredients, input.steps ? JSON.stringify(input.steps) : row.steps,
      input.allergens ? JSON.stringify(input.allergens) : row.allergens, input.foodSafety ?? row.food_safety, Date.now(), row.id, c.get('coupleId'));
    const fresh = await first<UserRecipeRow>(c.env, 'SELECT * FROM deen_user_recipes WHERE id=?', row.id);
    await publishDeen(c.env, c.get('coupleId'), 'deen.meal.updated', c.get('userId'), { recipe: true });
    return c.json(mapUserRecipe(fresh!));
  });

  register(app, { method: 'delete', path: '/deen/meals/recipes/:id', summary: 'Delete a shared user-entered recipe', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const res = await run(c.env, 'DELETE FROM deen_user_recipes WHERE id=? AND couple_id=?', c.req.param('id')!, c.get('coupleId'));
    if (!res.meta.changes) throw notFound();
    await run(c.env, 'DELETE FROM deen_recipe_favorites WHERE recipe_key=?', `user:${c.req.param('id')!}`);
    await publishDeen(c.env, c.get('coupleId'), 'deen.meal.updated', c.get('userId'), { recipe: true });
    return c.body(null, 204);
  });

  register(app, { method: 'post', path: '/deen/meals/recipes/:key/favorite', summary: 'Save an original recipe to your favourites', auth: 'user' }, requireUser, async (c) => {
    const key = decodeURIComponent(c.req.param('key')!);
    const id = userRecipeByKey(key);
    if (id) {
      const m = await membershipOf(c.env, c.get('userId'));
      const exists = m ? await first(c.env, 'SELECT 1 AS ok FROM deen_user_recipes WHERE id=? AND couple_id=?', id, m.coupleId) : null;
      if (!exists) throw notFound();
    } else if (!recipeByKey(key)) throw notFound();
    await run(c.env, 'INSERT OR IGNORE INTO deen_recipe_favorites (user_id,recipe_key,created_at) VALUES (?,?,?)', c.get('userId'), key, Date.now());
    return c.body(null, 204);
  });

  register(app, { method: 'delete', path: '/deen/meals/recipes/:key/favorite', summary: 'Remove a recipe from your favourites', auth: 'user' }, requireUser, async (c) => {
    await run(c.env, 'DELETE FROM deen_recipe_favorites WHERE user_id=? AND recipe_key=?', c.get('userId'), decodeURIComponent(c.req.param('key')!));
    return c.body(null, 204);
  });

  register(app, { method: 'get', path: '/deen/meals/groceries', summary: 'Shared grocery list', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const rows = await all<{ id: string; label: string; quantity: string | null; checked: number; created_at: number; updated_at: number }>(c.env, 'SELECT * FROM grocery_items WHERE couple_id=? ORDER BY checked, created_at LIMIT 200', c.get('coupleId'));
    return c.json({ items: rows.map((g): GroceryItemDto => ({ id: g.id, label: g.label, quantity: g.quantity, checked: Boolean(g.checked), createdAt: g.created_at })) });
  });

  register(app, { method: 'post', path: '/deen/meals/groceries', summary: 'Add an item to the shared grocery list', auth: 'couple', body: grocerySchema }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, grocerySchema);
    const id = uid();
    const now = Date.now();
    await run(c.env, 'INSERT INTO grocery_items (id,couple_id,label,quantity,checked,created_by,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?)', id, c.get('coupleId'), input.label, input.quantity ?? null, input.checked ? 1 : 0, c.get('userId'), now, now);
    await publishDeen(c.env, c.get('coupleId'), 'deen.meal.updated', c.get('userId'), { grocery: true });
    return c.json({ id, label: input.label, quantity: input.quantity ?? null, checked: Boolean(input.checked), createdAt: now } satisfies GroceryItemDto, 201);
  });

  register(app, { method: 'patch', path: '/deen/meals/groceries/:id', summary: 'Check off or edit a grocery item', auth: 'couple', body: groceryUpdateSchema }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, groceryUpdateSchema);
    const row = await first<{ id: string; label: string; quantity: string | null; checked: number; created_at: number }>(c.env, 'SELECT * FROM grocery_items WHERE id=? AND couple_id=?', c.req.param('id')!, c.get('coupleId'));
    if (!row) throw notFound();
    await run(c.env, 'UPDATE grocery_items SET label=?, quantity=?, checked=?, updated_at=? WHERE id=? AND couple_id=?',
      input.label ?? row.label, input.quantity === undefined ? row.quantity : input.quantity, input.checked === undefined ? row.checked : input.checked ? 1 : 0, Date.now(), row.id, c.get('coupleId'));
    const fresh = await first<{ id: string; label: string; quantity: string | null; checked: number; created_at: number }>(c.env, 'SELECT * FROM grocery_items WHERE id=?', row.id);
    await publishDeen(c.env, c.get('coupleId'), 'deen.meal.updated', c.get('userId'), { grocery: true });
    return c.json({ id: fresh!.id, label: fresh!.label, quantity: fresh!.quantity, checked: Boolean(fresh!.checked), createdAt: fresh!.created_at } satisfies GroceryItemDto);
  });

  register(app, { method: 'delete', path: '/deen/meals/groceries/:id', summary: 'Remove a grocery item', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const res = await run(c.env, 'DELETE FROM grocery_items WHERE id=? AND couple_id=?', c.req.param('id')!, c.get('coupleId'));
    if (!res.meta.changes) throw notFound();
    await publishDeen(c.env, c.get('coupleId'), 'deen.meal.updated', c.get('userId'), { grocery: true });
    return c.body(null, 204);
  });

  // ---- Last ten nights ------------------------------------------------------------------------------------------
  register(app, { method: 'get', path: '/deen/ramadan/last-ten', summary: 'Last ten nights immersive guide with verified Quran passage, duas, reflections and private plan', auth: 'user' }, requireUser, async (c) => {
    const userId = c.get('userId');
    const prefs = await ensureDeenPrefs(c.env, userId);
    const dto = mapPrefsToDto(prefs);
    const today = todayIn(dto.timeZone);
    const ctx = ramadanContext(today, dto.hijriMethod, dto.hijriOffsetDays);
    const nights = lastTenNights(ctx.dates, today);
    const row = await first<{ plan: string; updated_at: number }>(c.env, 'SELECT plan,updated_at FROM last_ten_plans WHERE user_id=? AND hijri_year=?', userId, ctx.year);
    const content = await all<ContentJoinRow>(c.env,
      `SELECT ${CONTENT_COLS} FROM islamic_content i LEFT JOIN content_sources s ON s.id=i.source_id
       WHERE ${PUBLISHED_CONTENT_SQL} AND i.content_type IN ('ramadan_content','reflection') ORDER BY i.id LIMIT 12`);
    const duas = await all<ContentJoinRow>(c.env,
      `SELECT ${CONTENT_COLS} FROM islamic_content i LEFT JOIN content_sources s ON s.id=i.source_id
       WHERE ${PUBLISHED_CONTENT_SQL} AND i.content_type IN ('dua','dhikr') AND i.metadata LIKE '%ramadan%' ORDER BY i.id LIMIT 12`);
    const translationKey = dto.quranTranslationKey ?? 'english_saheeh';
    const [qadrAyahs, qadrSurah, laylatDua, journeyRows, journalRows] = await Promise.all([
      verifiedPassage(c.env, 97, 1, 5, [translationKey]),
      first<{ name_simple: string; name_arabic: string }>(c.env, 'SELECT name_simple,name_arabic FROM quran_surahs WHERE number=97'),
      sourcedDua(c.env, 'laylat-al-qadr'),
      all<import('../lib/journey').JourneyDayRow>(c.env, "SELECT * FROM deen_ramadan_journey_days WHERE content_status='published' AND ramadan_day BETWEEN 21 AND ? ORDER BY ramadan_day", ctx.dates.length === 29 ? 29 : 30),
      all<{ id: string; context: 'ramadan_journey' | 'last_ten' | 'general'; ref_key: string | null; title: string | null; body: string; created_at: number; updated_at: number }>(c.env,
        "SELECT id,context,ref_key,title,body,created_at,updated_at FROM deen_journal_entries WHERE user_id=? AND context IN ('last_ten','ramadan_journey') AND deleted_at IS NULL ORDER BY updated_at DESC LIMIT 30", userId),
    ]);
    const journeyDays = await Promise.all(journeyRows.map((r) => journeyDayDto(c.env, r, userId, [translationKey])));
    return c.json({
      year: ctx.year, phase: ctx.phase, today,
      nights: nights.map((n) => ({ ...n, date: n.day })),
      plan: safeJson<Record<string, unknown>>(row?.plan, {}), updatedAt: row?.updated_at ?? null,
      content: content.map(mapContentRow),
      duas: duas.map(mapContentRow),
      laylatDua,
      qadrPassage: { surah: 97, surahName: qadrSurah?.name_simple ?? 'Al-Qadr', surahNameArabic: qadrSurah?.name_arabic ?? '', ayahs: qadrAyahs },
      journeyDays: journeyDays.map((d) => ({
        ramadanDay: d.ramadanDay, slug: d.slug, title: d.title, theme: d.theme, environmentKey: d.environmentKey,
        quran: d.quran, reflectionTitle: d.reflectionTitle, reflectionBody: d.reflectionBody, reflectionAttribution: d.reflectionAttribution,
        activityTitle: d.activityTitle, activityBody: d.activityBody, journalPrompt: d.journalPrompt,
        dua: d.dua ? { id: d.dua.id, title: d.dua.title, arabic: d.dua.arabic, meaning: d.dua.meaning, source: d.dua.source } : null,
        journalEntry: d.journalEntry,
      })),
      journalEntries: journalRows.map((j) => ({ id: j.id, context: j.context, refKey: j.ref_key, title: j.title, body: j.body, createdAt: j.created_at, updatedAt: j.updated_at })),
      shortcuts: [
        { key: 'quran', label: 'Quran reader', route: '/deen/quran' },
        { key: 'immersion', label: 'Quran Immersion', route: '/deen/immersion' },
        { key: 'charity', label: 'Charity planning', route: '/deen/charity' },
        { key: 'journey', label: 'Ramadan Journey', route: '/deen/ramadan-journey' },
      ],
      notice: 'Laylat al-Qadr is not dated here and no spiritual outcome is guaranteed. Seek it in the odd nights of the last ten as taught in the cited narrations; qualified review of Ramadan educational content is pending. The exact night is known only to Allah.',
    });
  });

  register(app, { method: 'put', path: '/deen/ramadan/last-ten/plan', summary: 'Save your private plan for the last ten nights', auth: 'user', body: sharedPlanSchema }, requireUser, async (c) => {
    const input = await readBody(c, sharedPlanSchema);
    const prefs = await ensureDeenPrefs(c.env, c.get('userId'));
    const dto = mapPrefsToDto(prefs);
    const ctx = ramadanContext(todayIn(dto.timeZone), dto.hijriMethod, dto.hijriOffsetDays);
    const now = Date.now();
    await run(c.env,
      `INSERT INTO last_ten_plans (user_id,hijri_year,plan,updated_at) VALUES (?,?,?,?)
       ON CONFLICT(user_id,hijri_year) DO UPDATE SET plan=excluded.plan, updated_at=excluded.updated_at`,
      c.get('userId'), ctx.year, JSON.stringify(input.plan), now);
    return c.json({ year: ctx.year, plan: input.plan, updatedAt: now });
  });

  // ---- Eid Together ---------------------------------------------------------------------------------------------
  register(app, { method: 'get', path: '/deen/eid', summary: 'Calculated Eid dates, shared plans, greetings, shared memories and preparation suggestions', auth: 'user' }, requireUser, async (c) => {
    const userId = c.get('userId');
    const prefs = await ensureDeenPrefs(c.env, userId);
    const dto = mapPrefsToDto(prefs);
    const today = todayIn(dto.timeZone);
    const eids = nextEids(today, dto.hijriMethod, dto.hijriOffsetDays);
    const next = eids[0] ?? null;
    const m = await membershipOf(c.env, userId);
    let plan: Record<string, unknown> = {};
    let greetings: { id: string; senderId: string; kind: string; message: string; cardKey: string; createdAt: number; openedAt: number | null }[] = [];
    let memories: EidMemoryDto[] = [];
    if (m) {
      if (next) {
        const row = await first<{ plan: string }>(c.env, 'SELECT plan FROM eid_plans WHERE couple_id=? AND hijri_year=? AND kind=?', m.coupleId, next.hijriYear, next.kind);
        plan = safeJson<Record<string, unknown>>(row?.plan, {});
      }
      const g = await all<{ id: string; sender_id: string; kind: string; message: string; card_key: string; created_at: number; opened_at: number | null }>(c.env,
        'SELECT id,sender_id,kind,message,card_key,created_at,opened_at FROM eid_greetings WHERE couple_id=? ORDER BY created_at DESC LIMIT 20', m.coupleId);
      greetings = g.map((x) => ({ id: x.id, senderId: x.sender_id, kind: x.kind, message: x.message, cardKey: x.card_key, createdAt: x.created_at, openedAt: x.opened_at }));
      const mem = await all<{ id: string; caption: string | null; media_id: string; created_by: string; created_at: number }>(c.env,
        'SELECT id,caption,media_id,created_by,created_at FROM eid_memories WHERE couple_id=? ORDER BY created_at DESC LIMIT 30', m.coupleId);
      memories = mem.map((x) => ({ id: x.id, caption: x.caption, mediaId: x.media_id, createdBy: x.created_by, mine: x.created_by === userId, createdAt: x.created_at }));
    }
    return c.json({
      eids,
      next,
      plan,
      greetings,
      memories,
      cardKeys: [...EID_CARD_KEYS],
      prepSuggestions: {
        checklist: ['Plan Eid prayer location and time', 'Arrange family visits', 'Choose a simple Eid meal', 'Prepare a small gift or gesture', 'Set aside a modest charity', 'Send an Eid greeting'],
        visits: ['Who would you like to visit?', 'Which visit needs the most preparation?', 'How long will you stay?'],
        gifts: ['Something thoughtful and affordable', 'A handmade card or note', 'A small gift for a child in the family'],
        meals: ['A simple breakfast or brunch', 'A shared family dish', 'A light dessert or tea'],
        charity: ['A small sadaqah for Eid morning', 'A local cause you both trust'],
      },
      notice: 'Eid dates are calculated from the chosen Hijri calendar and can differ by a day from local moon sighting. An estimated Eid date is never confirmed unless verified locally. Digital cards, decorations and memories are original or private and carry no religious merit. Shared photos stay private to your couple.',
    });
  });

  register(app, { method: 'put', path: '/deen/eid/plan', summary: 'Update shared Eid celebration plans', auth: 'couple', body: eidPlanSchema }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, eidPlanSchema);
    const prefs = await ensureDeenPrefs(c.env, c.get('userId'));
    const dto = mapPrefsToDto(prefs);
    const eids = nextEids(todayIn(dto.timeZone), dto.hijriMethod, dto.hijriOffsetDays);
    const chosen = input.kind ? eids.find((e) => e.kind === input.kind) : eids[0];
    if (!chosen) throw new ApiError(400, 'validation_failed', 'Could not determine the Eid date');
    const year = input.year ?? chosen.hijriYear;
    const now = Date.now();
    await run(c.env,
      `INSERT INTO eid_plans (couple_id,hijri_year,kind,plan,updated_at) VALUES (?,?,?,?,?)
       ON CONFLICT(couple_id,hijri_year,kind) DO UPDATE SET plan=excluded.plan, updated_at=excluded.updated_at`,
      c.get('coupleId'), year, chosen.kind, JSON.stringify(input.plan), now);
    return c.json({ year, kind: chosen.kind, plan: input.plan, updatedAt: now });
  });

  register(app, { method: 'post', path: '/deen/eid/greetings', summary: 'Send a personalized Eid greeting card to your spouse', auth: 'paired', body: eidGreetingSchema }, requireUser, requireCouple(true), async (c) => {
    const input = await readBody(c, eidGreetingSchema);
    const userId = c.get('userId');
    const partnerId = c.get('partnerId')!;
    const id = uid();
    const now = Date.now();
    await run(c.env, 'INSERT INTO eid_greetings (id,couple_id,sender_id,recipient_id,kind,message,card_key,created_at) VALUES (?,?,?,?,?,?,?,?)',
      id, c.get('coupleId'), userId, partnerId, input.kind, input.message, input.cardKey, now);
    await notifyDeen(c.env, { userId: partnerId, coupleId: c.get('coupleId'), category: 'eid', route: '/deen/eid' });
    await publishDeen(c.env, c.get('coupleId'), 'deen.eid.greeting', userId, { greetingId: id, kind: input.kind });
    return c.json({ id, senderId: userId, kind: input.kind, message: input.message, cardKey: input.cardKey, createdAt: now }, 201);
  });

  // ---- Eid greeting opening and shared memory photos -----------------------------------------------------------
  register(app, { method: 'post', path: '/deen/eid/greetings/:id/open', summary: 'Open an Eid greeting sent to you by your spouse', auth: 'user' }, requireUser, async (c) => {
    const userId = c.get('userId');
    const row = await first<{ id: string; recipient_id: string; couple_id: string; opened_at: number | null }>(c.env, 'SELECT id,recipient_id,couple_id,opened_at FROM eid_greetings WHERE id=?', c.req.param('id')!);
    if (!row) throw notFound();
    const m = await membershipOf(c.env, userId);
    if (row.recipient_id !== userId || !m || m.coupleId !== row.couple_id) throw notFound();
    const now = Date.now();
    if (row.opened_at === null) await run(c.env, 'UPDATE eid_greetings SET opened_at=? WHERE id=? AND recipient_id=?', now, row.id, userId);
    return c.json({ id: row.id, openedAt: row.opened_at ?? now });
  });

  register(app, { method: 'get', path: '/deen/eid/memories', summary: 'Shared private Eid photo memories for your couple', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const rows = await all<{ id: string; caption: string | null; media_id: string; created_by: string; created_at: number }>(c.env,
      'SELECT id,caption,media_id,created_by,created_at FROM eid_memories WHERE couple_id=? ORDER BY created_at DESC LIMIT 50', c.get('coupleId'));
    return c.json({ items: rows.map((x): EidMemoryDto => ({ id: x.id, caption: x.caption, mediaId: x.media_id, createdBy: x.created_by, mine: x.created_by === c.get('userId'), createdAt: x.created_at })) });
  });

  register(app, { method: 'post', path: '/deen/eid/memories', summary: 'Add a private shared Eid photo memory', auth: 'couple', body: z.object({ mediaId: z.string().min(1).max(80), caption: z.string().trim().max(300).nullable().optional() }) }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, z.object({ mediaId: z.string().min(1).max(80), caption: z.string().trim().max(300).nullable().optional() }));
    const asset = await first<{ id: string; mime: string }>(c.env, 'SELECT id,mime FROM media_assets WHERE id=? AND couple_id=?', input.mediaId, c.get('coupleId'));
    if (!asset) throw new ApiError(400, 'validation_failed', 'Upload the photo to your private couple media first');
    if (!asset.mime.startsWith('image/')) throw new ApiError(400, 'validation_failed', 'Eid memories accept photos only');
    const id = uid();
    const now = Date.now();
    await run(c.env, 'INSERT INTO eid_memories (id,couple_id,created_by,caption,media_id,created_at) VALUES (?,?,?,?,?,?)', id, c.get('coupleId'), c.get('userId'), input.caption ?? null, input.mediaId, now);
    await publishDeen(c.env, c.get('coupleId'), 'deen.eid.greeting', c.get('userId'), { memoryId: id, memory: true });
    return c.json({ id, caption: input.caption ?? null, mediaId: input.mediaId, createdBy: c.get('userId'), mine: true, createdAt: now } satisfies EidMemoryDto, 201);
  });

  register(app, { method: 'delete', path: '/deen/eid/memories/:id', summary: 'Remove a shared Eid memory from your couple space', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const res = await run(c.env, 'DELETE FROM eid_memories WHERE id=? AND couple_id=?', c.req.param('id')!, c.get('coupleId'));
    if (!res.meta.changes) throw notFound();
    return c.body(null, 204);
  });
}
