// SwiftUI widget views. Discrete states only: no continuous animation in widgets.
import SwiftUI
import WidgetKit
import AppIntents

// MARK: - Shared chrome

struct Chrome<Content: View>: View {
  let entry: NoorEntry
  @Environment(\.colorScheme) var scheme
  @Environment(\.widgetRenderingMode) var renderingMode
  @ViewBuilder let content: (Colors) -> Content

  var body: some View {
    let theme = entry.snapshot?.theme ?? fallbackTheme
    let colors = Colors(theme, appearance: entry.snapshot?.appearance ?? "system", scheme: scheme)
    content(colors)
      .foregroundStyle(colors.text)
      .containerBackground(for: .widget) { renderingMode == .fullColor ? AnyView(colors.background) : AnyView(Color.clear) }
      .widgetURL(URL(string: entry.snapshot?.link ?? "noortogether://w/widgets/gallery"))
  }
}

/// Shown for signed-out, unpaired, unavailable, expired or not-yet-synced widgets. Never personal.
struct StatusView: View {
  let entry: NoorEntry
  let colors: Colors
  var body: some View {
    VStack(alignment: .leading, spacing: 6) {
      Image(systemName: icon).font(.title3).foregroundStyle(colors.primary).accessibilityHidden(true)
      Spacer(minLength: 0)
      Text(title).font(Fonts.body(14, .semibold)).lineLimit(2)
      Text(detail).font(Fonts.body(11)).foregroundStyle(colors.muted).lineLimit(3)
    }
    .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
    .accessibilityElement(children: .combine)
  }
  var state: String {
    guard let s = entry.snapshot else { return "signed_out" }
    return s.expired ? "expired" : s.state
  }
  var icon: String {
    switch state { case "needs_pairing": "person.2"; case "needs_setup": "slider.horizontal.3"; case "expired": "clock.arrow.circlepath"; case "unavailable": "wifi.slash"; default: "heart" }
  }
  var title: String {
    switch state {
    case "needs_pairing": "Invite your spouse"
    case "needs_setup": "Finish setup"
    case "expired": "Open to refresh"
    case "unavailable": "Not available yet"
    case "empty": entry.snapshot?.title ?? "Nothing yet"
    default: "NOOR Together"
    }
  }
  var detail: String {
    switch state {
    case "needs_pairing": "This widget comes alive once you are paired."
    case "needs_setup": "Tap to finish setting this up in the app."
    case "expired": "This widget has not refreshed for a while."
    case "unavailable": "Tap to open NOOR Together."
    case "empty": "Nothing to show right now."
    default: "Open the app and choose a widget design."
    }
  }
}

func isReady(_ entry: NoorEntry) -> Bool { entry.snapshot.map { !$0.expired && $0.state == "ready" } ?? false }

// MARK: - Our Pet

struct PetArt: View {
  let pet: PetDisplay
  var body: some View {
    Image("pet-\(pet.species)-\(pet.pose)").resizable().scaledToFit()
      .accessibilityLabel("\(pet.name) is \(pet.pose)")
  }
}

struct EnvironmentBackdrop: View {
  let environment: String
  var body: some View {
    let (image, tint): (String, Color) = switch environment {
    case "flower-garden", "botanical-greenhouse": ("env-terrace", .clear)
    case "moonlit-courtyard": ("env-terrace", Color(hex: "#101A3A").opacity(0.55))
    case "ramadan-lantern-room": ("env-nook", Color(hex: "#3A2A08").opacity(0.35))
    case "rainy-window", "winter-window": ("env-nook", Color(hex: "#3B5D86").opacity(0.35))
    case "warm-fireplace", "cozy-bedroom": ("env-nook", Color(hex: "#A5522A").opacity(0.18))
    case "minimal-pastel": ("", .clear)
    default: ("env-nook", .clear)
    }
    ZStack {
      if !image.isEmpty { Image(image).resizable().scaledToFill() }
      tint
    }
    .accessibilityHidden(true)
  }
}

struct PetView: View {
  let entry: NoorEntry
  @Environment(\.widgetFamily) var family
  var body: some View {
    Chrome(entry: entry) { colors in
      if entry.placeholder { PetPlaceholder(colors: colors) }
      else if isReady(entry), case .pet(let pet?)? = entry.snapshot?.data { content(pet, colors) }
      else { StatusView(entry: entry, colors: colors).padding(16) }
    }
  }

  @ViewBuilder func content(_ pet: PetDisplay, _ colors: Colors) -> some View {
    let actions = entry.snapshot?.actions.filter { $0.kind == "pet.care" } ?? []
    let id = entry.snapshot!.configurationId
    ZStack(alignment: .bottom) {
      EnvironmentBackdrop(environment: pet.environment)
      VStack(spacing: 4) {
        HStack {
          Text(pet.name).font(Fonts.display(family == .systemSmall ? 15 : 18)).foregroundStyle(Color(hex: "#2B2118"))
            .padding(.horizontal, 8).padding(.vertical, 3).background(.ultraThinMaterial, in: Capsule())
          Spacer()
        }
        Spacer(minLength: 0)
        HStack(alignment: .bottom, spacing: 8) {
          PetArt(pet: pet).frame(maxHeight: family == .systemLarge ? 190 : family == .systemMedium ? 110 : 84)
          if family != .systemSmall {
            VStack(spacing: 6) {
              ForEach(actions.prefix(3), id: \.self) { a in
                Button(intent: PetCareIntent(configurationId: id, care: a.params?["care"] ?? "pet")) {
                  Label(a.label, systemImage: a.params?["care"] == "feed" ? "fork.knife" : a.params?["care"] == "play" ? "circle.hexagonpath" : "hand.raised")
                    .font(Fonts.body(12, .semibold)).frame(minWidth: 72, minHeight: 28)
                }
                .buttonStyle(.plain).foregroundStyle(.white).background(colors.primary, in: Capsule())
                .accessibilityLabel("\(a.label) \(pet.name)")
              }
            }
          }
        }
      }
      // The pet widget disables system content margins so the scene can bleed to the edges;
      // the overlay supplies its own margins to stay clear of the rounded corners.
      .padding(12)
    }
  }
}

struct PetPlaceholder: View {
  let colors: Colors
  var body: some View {
    ZStack { EnvironmentBackdrop(environment: "sunny-living-room"); Image("pet-snow-sitting").resizable().scaledToFit().padding(18) }
  }
}

// MARK: - Love Notes

struct NoteView: View {
  let entry: NoorEntry
  @Environment(\.widgetFamily) var family
  var body: some View {
    Chrome(entry: entry) { colors in
      if entry.placeholder { NoteCard(title: "For you", excerpt: "A note from your spouse will appear here, only if you choose.", from: nil, colors: colors, stationery: "rose-garden") }
      else if isReady(entry), case .note(let note?)? = entry.snapshot?.data {
        if entry.snapshot?.privacy == "visible" {
          VStack(alignment: .leading, spacing: 6) {
            NoteCard(title: note.title, excerpt: note.excerpt, from: note.from, colors: colors, stationery: note.stationery)
            if family != .systemSmall, let react = entry.snapshot?.actions.first(where: { $0.kind == "note.react" }) {
              Button(intent: ReactNoteIntent(configurationId: entry.snapshot!.configurationId, noteId: react.ref)) {
                Label(react.label, systemImage: "heart.fill").font(Fonts.body(12, .semibold))
              }.buttonStyle(.plain).foregroundStyle(colors.primary)
            }
          }
        } else {
          NeutralEnvelope(colors: colors, text: note.opened ? "A note from your spouse" : "A new note is waiting")
        }
      } else { StatusView(entry: entry, colors: colors) }
    }
  }
}

struct NoteCard: View {
  let title: String?
  let excerpt: String?
  let from: String?
  let colors: Colors
  let stationery: String
  var body: some View {
    VStack(alignment: .leading, spacing: 6) {
      HStack(spacing: 6) {
        Image(systemName: "envelope.open").foregroundStyle(colors.primary).accessibilityHidden(true)
        Text(from.map { "From \($0)" } ?? "Love note").font(Fonts.body(11, .semibold)).foregroundStyle(colors.muted)
      }
      if let title { Text(title).font(Fonts.display(16)).lineLimit(1) }
      if let excerpt { Text(excerpt).font(Fonts.display(14)).italic().lineLimit(6).minimumScaleFactor(0.85) }
      Spacer(minLength: 0)
    }
    .padding(10)
    .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
    .background(RoundedRectangle(cornerRadius: 14).fill(colors.soft))
    .overlay(alignment: .bottomTrailing) { StationeryMark(key: stationery, colors: colors).padding(6) }
    .accessibilityElement(children: .combine)
  }
}

/// Original stationery marks drawn in code (no third-party art): a small sprig/seal per collection.
struct StationeryMark: View {
  let key: String
  let colors: Colors
  var body: some View {
    let symbol = switch key {
    case "rose-garden", "blossom-pink": "camera.macro"
    case "midnight-letter": "moon.stars"
    case "ocean-blue": "water.waves"
    case "botanical-paper": "leaf"
    case "ramadan-lanterns": "moon"
    case "golden-anniversary": "sparkles"
    default: "heart"
    }
    Image(systemName: symbol).font(.caption).foregroundStyle(colors.primary.opacity(0.55)).accessibilityHidden(true)
  }
}

struct NeutralEnvelope: View {
  let colors: Colors
  let text: String
  var body: some View {
    VStack(spacing: 8) {
      Image(systemName: "envelope.fill").font(.system(size: 30)).foregroundStyle(colors.primary).accessibilityHidden(true)
      Text(text).font(Fonts.body(13, .semibold)).multilineTextAlignment(.center)
      Text("Tap to read in the app").font(Fonts.body(10)).foregroundStyle(colors.muted)
    }
    .frame(maxWidth: .infinity, maxHeight: .infinity)
    .accessibilityElement(children: .combine)
  }
}

// MARK: - Love Canvas

struct DrawingCanvas: View {
  let drawing: DrawingDisplay
  var body: some View {
    Canvas { ctx, size in
      // Points are normalized to 0...1000 of the longer side.
      let scale = size.width / (drawing.aspect >= 1 ? 1000 : 1000 * max(drawing.aspect, 0.01))
      for stroke in drawing.strokes {
        var path = Path()
        var i = 0
        while i + 1 < stroke.p.count {
          let pt = CGPoint(x: stroke.p[i] * scale, y: stroke.p[i + 1] * scale)
          if i == 0 { path.move(to: pt) } else { path.addLine(to: pt) }
          i += 2
        }
        ctx.stroke(path, with: .color(Color(hex: stroke.c)), style: StrokeStyle(lineWidth: max(1, stroke.w * scale), lineCap: .round, lineJoin: .round))
      }
    }
    .aspectRatio(drawing.aspect, contentMode: .fit)
    .background(RoundedRectangle(cornerRadius: 10).fill(Color(hex: drawing.background == "cream" ? "#FFF8EC" : "#FFFFFF")))
    .accessibilityLabel(drawing.from.map { "A drawing from \($0)" } ?? "A drawing from your spouse")
  }
}

struct CanvasView: View {
  let entry: NoorEntry
  var body: some View {
    Chrome(entry: entry) { colors in
      if entry.placeholder { NeutralEnvelope(colors: colors, text: "Drawings from your spouse") }
      else if isReady(entry), case .drawing(let d?)? = entry.snapshot?.data {
        if entry.snapshot?.privacy == "visible" && !d.strokes.isEmpty {
          VStack(spacing: 4) {
            DrawingCanvas(drawing: d)
            Text("Tap to draw back").font(Fonts.body(10)).foregroundStyle(colors.muted)
          }
        } else { NeutralEnvelope(colors: colors, text: "A drawing is waiting") }
      } else if entry.snapshot?.state == "empty" {
        VStack(spacing: 6) {
          Image(systemName: "scribble.variable").font(.system(size: 28)).foregroundStyle(colors.primary).accessibilityHidden(true)
          Text("Draw something for your spouse").font(Fonts.body(12, .semibold)).multilineTextAlignment(.center)
        }.frame(maxWidth: .infinity, maxHeight: .infinity)
      } else { StatusView(entry: entry, colors: colors) }
    }
  }
}

// MARK: - Together Since (computed on device from the date; mirrors packages/widgets/src/time.ts)

enum Together {
  static func parts(_ s: String) -> (Int, Int, Int)? {
    let p = s.split(separator: "-").compactMap { Int($0) }
    return p.count == 3 ? (p[0], p[1], p[2]) : nil
  }
  static func leap(_ y: Int) -> Bool { (y % 4 == 0 && y % 100 != 0) || y % 400 == 0 }
  static func dim(_ y: Int, _ m: Int) -> Int { [31, leap(y) ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][m - 1] }
  static func days(_ y: Int, _ m: Int, _ d: Int) -> Int {
    var c = DateComponents(); c.year = y; c.month = m; c.day = d
    var cal = Calendar(identifier: .gregorian); cal.timeZone = TimeZone(identifier: "UTC")!
    return Int(cal.date(from: c)!.timeIntervalSince1970 / 86400)
  }
  static func elapsed(since: String, today: Date) -> (years: Int, months: Int, days: Int, total: Int)? {
    guard let (ay, am, ad) = parts(since) else { return nil }
    let t = Calendar.current.dateComponents([.year, .month, .day], from: today)
    let (by, bm, bd) = (t.year!, t.month!, t.day!)
    if days(by, bm, bd) < days(ay, am, ad) { return nil }
    var years = by - ay, months = bm - am
    if months < 0 { years -= 1; months += 12 }
    func anchor(_ yy: Int, _ mm: Int) -> (Int, Int, Int) {
      let y = ay + yy + (am - 1 + mm) / 12, m = (am - 1 + mm) % 12 + 1
      return (y, m, min(ad, dim(y, m)))
    }
    var at = anchor(years, months)
    if days(at.0, at.1, at.2) > days(by, bm, bd) {
      months -= 1; if months < 0 { years -= 1; months += 12 }
      at = anchor(years, months)
    }
    return (years, months, days(by, bm, bd) - days(at.0, at.1, at.2), days(by, bm, bd) - days(ay, am, ad))
  }
}

struct TogetherView: View {
  let entry: NoorEntry
  @Environment(\.widgetFamily) var family
  var body: some View {
    Chrome(entry: entry) { colors in
      if let t = together, let e = Together.elapsed(since: t.since, today: entry.date) {
        switch family {
        case .accessoryInline: Text("\(t.label) · \(e.total) days")
        case .accessoryCircular:
          VStack(spacing: 0) { Text("\(e.years)").font(.title2.bold()); Text("yrs").font(.caption2) }.accessibilityLabel("\(e.years) years together")
        case .accessoryRectangular:
          VStack(alignment: .leading) { Text(t.label).font(.headline); Text("\(e.years)y \(e.months)m \(e.days)d").font(.body.monospacedDigit()) }
        default:
          VStack(alignment: .leading, spacing: 4) {
            Text(t.label.uppercased()).font(Fonts.body(10, .semibold)).foregroundStyle(colors.muted).tracking(1)
            Spacer(minLength: 0)
            HStack(alignment: .firstTextBaseline, spacing: 10) {
              unit(e.years, "years", colors); unit(e.months, "months", colors); unit(e.days, "days", colors)
            }
            Text("\(e.total.formatted()) days together").font(Fonts.body(11)).foregroundStyle(colors.muted)
            if let caption = t.caption, family != .systemSmall { Text(caption).font(Fonts.display(13)).italic().lineLimit(1) }
          }
          .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
          .accessibilityElement(children: .combine)
        }
      } else if entry.placeholder {
        VStack(alignment: .leading) { Text("TOGETHER SINCE").font(Fonts.body(10, .semibold)); Spacer(); Text("6 · 7 · 4").font(Fonts.display(28)) }
      } else { StatusView(entry: entry, colors: colors) }
    }
  }
  var together: TogetherDisplay? {
    guard let s = entry.snapshot, s.state == "ready", case .together(let t?)? = s.data else { return nil }
    return t
  }
  func unit(_ n: Int, _ label: String, _ colors: Colors) -> some View {
    VStack(alignment: .leading, spacing: 0) {
      Text("\(n)").font(Fonts.display(family == .systemSmall ? 26 : 32)).foregroundStyle(colors.primary).monospacedDigit()
      Text(label).font(Fonts.body(10)).foregroundStyle(colors.muted)
    }
  }
}

// MARK: - Thinking of You

struct AffectionView: View {
  let entry: NoorEntry
  @Environment(\.widgetFamily) var family
  var body: some View {
    Chrome(entry: entry) { colors in
      if isReady(entry), case .affection(let a)? = entry.snapshot?.data {
        let id = entry.snapshot!.configurationId
        if family == .accessoryCircular, let g = a.gestures.first {
          Button(intent: SendGestureIntent(configurationId: id, key: g.key)) { Image(systemName: symbol(g.key)).font(.title2) }.buttonStyle(.plain).accessibilityLabel("Send \(g.label)")
        } else {
          VStack(alignment: .leading, spacing: 8) {
            Text("Thinking of you").font(Fonts.display(15))
            LazyVGrid(columns: Array(repeating: GridItem(.flexible(), spacing: 8), count: family == .systemSmall ? 2 : 4), spacing: 8) {
              ForEach(a.gestures.prefix(4), id: \.key) { g in
                Button(intent: SendGestureIntent(configurationId: id, key: g.key)) {
                  VStack(spacing: 2) {
                    Image(systemName: symbol(g.key)).font(.system(size: 20)).foregroundStyle(colors.primary)
                    if family != .systemSmall { Text(g.label).font(Fonts.body(9)).lineLimit(1).minimumScaleFactor(0.7) }
                  }
                  .frame(maxWidth: .infinity, minHeight: 44).background(colors.soft, in: RoundedRectangle(cornerRadius: 12))
                }
                .buttonStyle(.plain).accessibilityLabel("Send \(g.label)")
              }
            }
            if let last = a.lastReceived, family != .systemSmall {
              Text("Last received: \(last.label)").font(Fonts.body(10)).foregroundStyle(colors.muted)
            }
          }
        }
      } else { StatusView(entry: entry, colors: colors) }
    }
  }
  func symbol(_ key: String) -> String {
    switch key {
    case let k where k.hasPrefix("hug"): "figure.2.arms.open"
    case "flower": "camera.macro"
    case "heart": "heart.fill"
    case "smile": "face.smiling"
    case "tea": "cup.and.saucer"
    case "good-morning": "sun.max"
    case "good-night", "peaceful-day": "moon.stars"
    case "thank-you", "made-my-day", "proud-of-you": "sparkles"
    default: "heart.text.square"
    }
  }
}

// MARK: - Prayer Times

struct PrayerView: View {
  let entry: NoorEntry
  @Environment(\.widgetFamily) var family
  static let labels = ["fajr": "Fajr", "sunrise": "Sunrise", "dhuhr": "Dhuhr", "asr": "Asr", "maghrib": "Maghrib", "isha": "Isha"]
  static let arabic = ["fajr": "الفجر", "sunrise": "الشروق", "dhuhr": "الظهر", "asr": "العصر", "maghrib": "المغرب", "isha": "العشاء"]

  var body: some View {
    Chrome(entry: entry) { colors in
      if let p = prayer, let next = nextPrayer(p) {
        let tz = TimeZone(identifier: p.timeZone) ?? .current
        switch family {
        case .accessoryInline: Text("\(Self.labels[next.name] ?? next.name) \(time(next.date, tz))")
        case .accessoryCircular:
          VStack(spacing: 0) { Text(Self.labels[next.name] ?? "").font(.caption2); Text(next.date, style: .timer).font(.caption.monospacedDigit()).multilineTextAlignment(.center) }
        case .accessoryRectangular:
          VStack(alignment: .leading) { Text("\(Self.labels[next.name] ?? "") · \(time(next.date, tz))").font(.headline); Text(next.date, style: .relative).font(.caption) }
        default:
          VStack(alignment: .leading, spacing: 6) {
            HStack(alignment: .firstTextBaseline) {
              VStack(alignment: .leading, spacing: 0) {
                Text("NEXT").font(Fonts.body(10, .semibold)).foregroundStyle(colors.muted).tracking(1)
                Text(Self.labels[next.name] ?? next.name).font(Fonts.display(22))
              }
              Spacer()
              Text(Self.arabic[next.name] ?? "").font(.system(size: 18, weight: .regular)).environment(\.layoutDirection, .rightToLeft)
            }
            Text(time(next.date, tz)).font(Fonts.body(18, .semibold)).foregroundStyle(colors.primary).monospacedDigit()
            Text(next.date, style: .relative).font(Fonts.body(11)).foregroundStyle(colors.muted)
            if family != .systemSmall {
              Divider()
              HStack(spacing: 0) {
                ForEach(today(p), id: \.name) { t in
                  VStack(spacing: 2) {
                    Text(Self.labels[t.name] ?? "").font(Fonts.body(9, t.name == next.name ? .bold : .regular))
                    Text(time(t.date, tz)).font(Fonts.body(10)).monospacedDigit()
                  }
                  .frame(maxWidth: .infinity)
                  .foregroundStyle(t.name == next.name ? colors.primary : colors.text)
                  .accessibilityElement(children: .combine)
                }
              }
            }
            if family == .systemLarge, let notice = p.notice { Text(notice).font(Fonts.body(9)).foregroundStyle(colors.muted).lineLimit(3) }
          }
          .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
        }
      } else { StatusView(entry: entry, colors: colors) }
    }
  }

  var prayer: PrayerDisplay? {
    // Prayer schedules stay valid offline for three days even past expiresAt.
    guard let s = entry.snapshot, s.state == "ready", case .prayer(let p?)? = s.data else { return nil }
    return p
  }
  struct Slot { let name: String; let date: Date }
  func slots(_ p: PrayerDisplay) -> [Slot] { p.days.flatMap { d in d.times.compactMap { t in Timelines.date(t.at).map { Slot(name: t.name, date: $0) } } } }
  func nextPrayer(_ p: PrayerDisplay) -> Slot? { slots(p).first { $0.date > entry.date && $0.name != "sunrise" } }
  func today(_ p: PrayerDisplay) -> [Slot] {
    guard let next = nextPrayer(p), let day = p.days.first(where: { $0.times.contains { Timelines.date($0.at) == next.date } }) else { return [] }
    return day.times.compactMap { t in Timelines.date(t.at).map { Slot(name: t.name, date: $0) } }
  }
  func time(_ d: Date, _ tz: TimeZone) -> String {
    let f = DateFormatter(); f.timeZone = tz; f.timeStyle = .short; f.dateStyle = .none
    return f.string(from: d)
  }
}

// MARK: - Our Tasks

struct TasksView: View {
  let entry: NoorEntry
  @Environment(\.widgetFamily) var family
  var body: some View {
    Chrome(entry: entry) { colors in
      if let s = entry.snapshot, !s.expired, s.state == "ready" || s.state == "empty", case .tasks(let t)? = s.data {
        VStack(alignment: .leading, spacing: 6) {
          HStack {
            Text("Today").font(Fonts.display(16))
            Spacer()
            Text("\(t.openCount) open").font(Fonts.body(11)).foregroundStyle(colors.muted)
          }
          if t.items.isEmpty { Spacer(); Text("All clear for today").font(Fonts.body(13)).foregroundStyle(colors.muted); Spacer() }
          ForEach(t.items.prefix(family == .systemLarge ? 6 : family == .systemMedium ? 3 : 2), id: \.id) { item in
            let done = item.done ?? false
            Button(intent: CompleteTaskIntent(configurationId: s.configurationId, taskId: item.id, version: item.version)) {
              HStack(spacing: 8) {
                Image(systemName: done ? "checkmark.circle.fill" : "circle").foregroundStyle(colors.primary).font(.system(size: 18))
                Text(item.title).font(Fonts.body(13)).strikethrough(done).foregroundStyle(done ? colors.muted : colors.text).lineLimit(1)
                Spacer(minLength: 0)
                if item.shared { Image(systemName: "person.2").font(.caption2).foregroundStyle(colors.muted).accessibilityLabel("Shared") }
              }
              .frame(minHeight: 28)
              .contentShape(Rectangle())
            }
            .buttonStyle(.plain)
            .disabled(done)
            .accessibilityLabel(done ? "\(item.title), done" : "Complete \(item.title)")
          }
          Spacer(minLength: 0)
        }
      } else { StatusView(entry: entry, colors: colors) }
    }
  }
}
