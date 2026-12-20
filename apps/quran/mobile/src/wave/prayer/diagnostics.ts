/**
 * Developer diagnostics for a point and an instant: the sun, the method's angles, the exact schedule, the
 * grid cell the globe draws there and how far the two differ. Used by the development inspector only.
 */
import {
  cellTimes,
  methodParameters,
  PRAYER_NAMES,
  solarAltitude,
  solarTransit,
  sunPosition,
  type GlobalField,
  type PrayerSettings,
} from '@noor/lifestyle';
import { placeReport } from './place';

const hhmm = (d: Date | null | undefined, tz: string) => {
  if (!d) return '—';
  try {
    return new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: tz }).format(d);
  } catch {
    return d.toISOString().slice(11, 16) + 'Z';
  }
};

export function prayerDiagnostics(point: { latitude: number; longitude: number }, utc: number, settings: PrayerSettings, field?: GlobalField | null): string[] {
  const sun = sunPosition(utc);
  const report = placeReport(point, utc, settings);
  const tz = report.zone.tz;
  const params = methodParameters(settings);
  const lines = [
    `point ${point.latitude.toFixed(3)}, ${point.longitude.toFixed(3)} · zone ${tz} (${report.zone.source})`,
    `utc ${new Date(utc).toISOString()} · day ${report.day}`,
    `sun decl ${sun.declination.toFixed(3)}° · EoT ${sun.equationOfTime.toFixed(2)} min · elevation ${solarAltitude(point.latitude, point.longitude, utc).toFixed(2)}°`,
    `solar noon ${hhmm(new Date(solarTransit(point.longitude, utc)), tz)}`,
    `method ${settings.method} · fajr ${params.fajrAngle}° · isha ${params.ishaInterval > 0 ? `${params.ishaInterval} min` : `${params.ishaAngle}°`} · maghrib ${params.maghribAngle ?? 0}° · asr ${settings.madhab} · high-lat ${settings.highLatitude}`,
  ];
  const times = report.times;
  if (!times) lines.push('schedule unavailable');
  else {
    lines.push(PRAYER_NAMES.map((n) => `${n} ${hhmm(times[n], tz)}${times.basis?.[n] && times.basis[n] !== 'astronomical' ? `(${times.basis[n]})` : ''}`).join(' · '));
    lines.push(`sunset ${hhmm(times.sunset, tz)} · middle ${hhmm(times.middleOfNight, tz)} · last third ${hhmm(times.lastThird, tz)}${times.polar ? ` · polar ${times.polar}` : ''}`);
  }
  lines.push(`now ${report.current?.name ?? '—'} → next ${report.next?.name ?? '—'} · night ${report.night?.phase ?? '—'}`);
  if (field && times) {
    const cell = cellTimes(field, point.latitude, point.longitude, utc);
    const diff = (['fajr', 'sunrise', 'dhuhr', 'asr', 'maghrib', 'isha'] as const).map((n) => {
      const a = cell.times[n];
      const b = times[n];
      if (!a) return `${n} n/a`;
      // The cell's day may be a neighbour of the place's: compare on the clock.
      let d = (a.getTime() - b.getTime()) / 60_000;
      d = ((((d + 720) % 1440) + 1440) % 1440) - 720;
      return `${n} ${d >= 0 ? '+' : ''}${d.toFixed(1)}`;
    });
    lines.push(`cell #${cell.cell} (${cell.latitude.toFixed(2)}, ${cell.longitude.toFixed(2)}) flags ${cell.flags} · ${field.spec.cols}×${field.spec.rows} · field ${field.computeMs.toFixed(0)} ms`);
    lines.push(`grid − exact (min): ${diff.join(' · ')}`);
  }
  return lines;
}
