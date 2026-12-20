// Codable mirror of @noor-together/widgets contracts (SNAPSHOT_SCHEMA_VERSION 1).
// Unknown fields are ignored; unknown kinds decode as nil data so older extensions degrade safely.
import Foundation

let kSnapshotSchemaMin = 1
let kSnapshotSchemaMax = 1

struct Palette: Codable, Hashable {
  let primary: String
  let soft: String
  let background: String
  let text: String
  let muted: String
}

struct WidgetTheme: Codable, Hashable {
  let key: String
  let primary: String
  let soft: String
  let background: String
  let text: String
  let muted: String
  let dark: Palette
  var light: Palette { Palette(primary: primary, soft: soft, background: background, text: text, muted: muted) }
}

struct SnapshotAction: Codable, Hashable {
  let kind: String
  let label: String
  let ref: String
  let expectedRevision: Int?
  let params: [String: String]?
}

struct PetDisplay: Codable, Hashable {
  var name: String
  var species: String
  var pose: String
  var accessory: String?
  var environment: String
  var ageStage: String
  var careToday: Int
}

struct LoveNoteDisplay: Codable, Hashable {
  let id: String
  let title: String?
  let excerpt: String?
  let stationery: String
  let from: String?
  let sentAt: Double
  let opened: Bool
}

struct DrawingStroke: Codable, Hashable { let c: String; let w: Double; let p: [Double] }
struct DrawingDisplay: Codable, Hashable {
  let id: String
  let background: String
  let aspect: Double
  let strokes: [DrawingStroke]
  let from: String?
  let sentAt: Double
}

struct TogetherDisplay: Codable, Hashable { let since: String; let label: String; let caption: String? }

struct PrayerTime: Codable, Hashable { let name: String; let at: String }
struct PrayerDay: Codable, Hashable { let day: String; let times: [PrayerTime] }
struct PrayerDisplay: Codable, Hashable { let timeZone: String; let method: String; let location: String?; let days: [PrayerDay]; let notice: String? }

struct TaskItem: Codable, Hashable { let id: String; let title: String; let shared: Bool; let version: Int; let due: String?; var done: Bool? }
struct TaskDisplay: Codable, Hashable { let listName: String?; var items: [TaskItem]; var openCount: Int }

struct Gesture: Codable, Hashable { let key: String; let label: String; let art: String }
struct LastGesture: Codable, Hashable { let label: String; let at: Double }
struct AffectionDisplay: Codable, Hashable { let gestures: [Gesture]; let lastReceived: LastGesture? }

enum SnapshotData: Hashable {
  case pet(PetDisplay?)
  case note(LoveNoteDisplay?)
  case drawing(DrawingDisplay?)
  case together(TogetherDisplay?)
  case affection(AffectionDisplay)
  case prayer(PrayerDisplay?)
  case tasks(TaskDisplay)
}

extension SnapshotData: Codable {
  private enum K: String, CodingKey { case kind, pet, note, drawing, together, affection, prayer, tasks }
  init(from decoder: Decoder) throws {
    let c = try decoder.container(keyedBy: K.self)
    switch try c.decode(String.self, forKey: .kind) {
    case "our-pet": self = .pet(try c.decodeIfPresent(PetDisplay.self, forKey: .pet))
    case "love-notes": self = .note(try c.decodeIfPresent(LoveNoteDisplay.self, forKey: .note))
    case "love-canvas": self = .drawing(try c.decodeIfPresent(DrawingDisplay.self, forKey: .drawing))
    case "together-since": self = .together(try c.decodeIfPresent(TogetherDisplay.self, forKey: .together))
    case "thinking-of-you": self = .affection(try c.decode(AffectionDisplay.self, forKey: .affection))
    case "prayer-times": self = .prayer(try c.decodeIfPresent(PrayerDisplay.self, forKey: .prayer))
    case "our-tasks": self = .tasks(try c.decode(TaskDisplay.self, forKey: .tasks))
    default: throw DecodingError.dataCorruptedError(forKey: .kind, in: c, debugDescription: "unknown kind")
    }
  }
  func encode(to encoder: Encoder) throws {
    var c = encoder.container(keyedBy: K.self)
    switch self {
    case .pet(let v): try c.encode("our-pet", forKey: .kind); try c.encodeIfPresent(v, forKey: .pet)
    case .note(let v): try c.encode("love-notes", forKey: .kind); try c.encodeIfPresent(v, forKey: .note)
    case .drawing(let v): try c.encode("love-canvas", forKey: .kind); try c.encodeIfPresent(v, forKey: .drawing)
    case .together(let v): try c.encode("together-since", forKey: .kind); try c.encodeIfPresent(v, forKey: .together)
    case .affection(let v): try c.encode("thinking-of-you", forKey: .kind); try c.encode(v, forKey: .affection)
    case .prayer(let v): try c.encode("prayer-times", forKey: .kind); try c.encodeIfPresent(v, forKey: .prayer)
    case .tasks(let v): try c.encode("our-tasks", forKey: .kind); try c.encode(v, forKey: .tasks)
    }
  }
}

struct WidgetSnapshot: Codable, Hashable {
  let schemaVersion: Int
  let widgetKind: String
  let configurationId: String
  let accountScope: String
  let generatedAt: Double
  let expiresAt: Double
  let revision: String
  var state: String
  let privacy: String
  let theme: WidgetTheme
  let appearance: String
  let size: String
  let title: String
  let link: String
  var actions: [SnapshotAction]
  var data: SnapshotData?

  enum CodingKeys: String, CodingKey { case schemaVersion, widgetKind, configurationId, accountScope, generatedAt, expiresAt, revision, state, privacy, theme, appearance, size, title, link, actions, data }
  init(from decoder: Decoder) throws {
    let c = try decoder.container(keyedBy: CodingKeys.self)
    schemaVersion = try c.decode(Int.self, forKey: .schemaVersion)
    widgetKind = try c.decode(String.self, forKey: .widgetKind)
    configurationId = try c.decode(String.self, forKey: .configurationId)
    accountScope = try c.decode(String.self, forKey: .accountScope)
    generatedAt = try c.decode(Double.self, forKey: .generatedAt)
    expiresAt = try c.decode(Double.self, forKey: .expiresAt)
    revision = try c.decode(String.self, forKey: .revision)
    state = try c.decode(String.self, forKey: .state)
    privacy = try c.decode(String.self, forKey: .privacy)
    theme = try c.decode(WidgetTheme.self, forKey: .theme)
    appearance = try c.decode(String.self, forKey: .appearance)
    size = try c.decode(String.self, forKey: .size)
    title = try c.decode(String.self, forKey: .title)
    link = try c.decode(String.self, forKey: .link)
    actions = (try? c.decode([SnapshotAction].self, forKey: .actions)) ?? []
    data = try? c.decodeIfPresent(SnapshotData.self, forKey: .data)
  }
  var expired: Bool { Date().timeIntervalSince1970 * 1000 > expiresAt }
}

struct SnapshotBundle: Codable {
  let schemaVersion: Int
  let accountScope: String
  let generatedAt: Double
  var snapshots: [WidgetSnapshot]
}

struct PendingAction: Codable, Hashable {
  let kind: String
  let configurationId: String
  let ref: String
  let expectedRevision: Int?
  let idempotencyKey: String
  let createdAt: Double
  let params: [String: String]?
  var attempts: Int
}

struct ActionReceipt: Codable { let status: String; let message: String }
