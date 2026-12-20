// One timeline provider for every widget kind. Entries are precomputed around real boundaries
// (prayer times, local midnight, snapshot expiry); WidgetKit decides when it actually reloads.
import WidgetKit
import AppIntents
import Foundation

struct NoorEntry: TimelineEntry {
  let date: Date
  let kind: String
  let snapshot: WidgetSnapshot?
  /// True when the widget is rendering the gallery placeholder, not real data.
  var placeholder = false
}

enum Timelines {
  static let iso: ISO8601DateFormatter = { let f = ISO8601DateFormatter(); f.formatOptions = [.withInternetDateTime, .withFractionalSeconds]; return f }()
  static let isoPlain = ISO8601DateFormatter()
  static func date(_ s: String) -> Date? { iso.date(from: s) ?? isoPlain.date(from: s) }

  static func refreshMinutes(_ kind: String) -> Double {
    switch kind {
    case "prayer-times", "together-since": return 720
    case "thinking-of-you": return 120
    case "our-pet": return 60
    default: return 30
    }
  }

  static func entries(kind: String, snapshot: WidgetSnapshot?, now: Date = Date()) -> ([NoorEntry], Date) {
    var dates: [Date] = [now]
    if let s = snapshot {
      switch s.data {
      case .prayer(let p?):
        dates += p.days.flatMap { $0.times.compactMap { date($0.at) } }.filter { $0 > now }
      case .together:
        let cal = Calendar.current
        let start = cal.startOfDay(for: now)
        dates += (1...7).compactMap { cal.date(byAdding: .day, value: $0, to: start) }
      default: break
      }
      let expiry = Date(timeIntervalSince1970: s.expiresAt / 1000)
      if expiry > now { dates.append(expiry) }
    }
    let unique = Array(Set(dates)).sorted().prefix(40)
    let reload = min(now.addingTimeInterval(refreshMinutes(kind) * 60), unique.last.map { $0.addingTimeInterval(60) } ?? .distantFuture)
    return (unique.map { NoorEntry(date: $0, kind: kind, snapshot: snapshot) }, max(reload, now.addingTimeInterval(15 * 60)))
  }
}

struct NoorProvider<Intent: WidgetConfigurationIntent>: AppIntentTimelineProvider {
  let kind: String
  let designId: (Intent) -> String?

  func placeholder(in context: Context) -> NoorEntry { NoorEntry(date: Date(), kind: kind, snapshot: nil, placeholder: true) }

  func snapshot(for configuration: Intent, in context: Context) async -> NoorEntry {
    if context.isPreview, NoorStore.snapshot(id: nil, kind: kind) == nil { return placeholder(in: context) }
    return NoorEntry(date: Date(), kind: kind, snapshot: NoorStore.snapshot(id: designId(configuration), kind: kind))
  }

  func timeline(for configuration: Intent, in context: Context) async -> Timeline<NoorEntry> {
    // Opportunistic refresh: flush queued taps, then fetch. Falls back to the cached snapshot offline.
    await NoorApi.drain()
    _ = await NoorApi.refreshSnapshots()
    let snap = NoorStore.snapshot(id: designId(configuration), kind: kind)
    let (entries, reload) = Timelines.entries(kind: kind, snapshot: snap)
    return Timeline(entries: entries, policy: .after(reload))
  }
}
