// App Intents: which saved design a placed widget shows (Edit Widget), and interactive buttons.
import AppIntents
import WidgetKit
import Foundation

func designs(for kind: String) -> [(String, String)] {
  (NoorStore.loadBundle()?.snapshots ?? []).filter { $0.widgetKind == kind }.map { ($0.configurationId, $0.title) }
}

struct PetDesign: AppEntity {
  static var typeDisplayRepresentation: TypeDisplayRepresentation = "Our Pet design"
  static var defaultQuery = PetDesignQuery()
  let id: String
  let name: String
  var displayRepresentation: DisplayRepresentation { DisplayRepresentation(title: "\(name)") }
}
struct PetDesignQuery: EntityQuery {
  func entities(for identifiers: [String]) async throws -> [PetDesign] { designs(for: "our-pet").filter { identifiers.contains($0.0) }.map { PetDesign(id: $0.0, name: $0.1) } }
  func suggestedEntities() async throws -> [PetDesign] { designs(for: "our-pet").map { PetDesign(id: $0.0, name: $0.1) } }
  func defaultResult() async -> PetDesign? { try? await suggestedEntities().first }
}
struct PetConfig: WidgetConfigurationIntent {
  static var title: LocalizedStringResource = "Our Pet"
  static var description = IntentDescription("Choose one of the designs you saved in NOOR Together.")
  @Parameter(title: "Design") var design: PetDesign?
}

struct NotesDesign: AppEntity {
  static var typeDisplayRepresentation: TypeDisplayRepresentation = "Love Notes design"
  static var defaultQuery = NotesDesignQuery()
  let id: String
  let name: String
  var displayRepresentation: DisplayRepresentation { DisplayRepresentation(title: "\(name)") }
}
struct NotesDesignQuery: EntityQuery {
  func entities(for identifiers: [String]) async throws -> [NotesDesign] { designs(for: "love-notes").filter { identifiers.contains($0.0) }.map { NotesDesign(id: $0.0, name: $0.1) } }
  func suggestedEntities() async throws -> [NotesDesign] { designs(for: "love-notes").map { NotesDesign(id: $0.0, name: $0.1) } }
  func defaultResult() async -> NotesDesign? { try? await suggestedEntities().first }
}
struct NotesConfig: WidgetConfigurationIntent {
  static var title: LocalizedStringResource = "Love Notes"
  static var description = IntentDescription("Choose one of the designs you saved in NOOR Together.")
  @Parameter(title: "Design") var design: NotesDesign?
}

struct CanvasDesign: AppEntity {
  static var typeDisplayRepresentation: TypeDisplayRepresentation = "Love Canvas design"
  static var defaultQuery = CanvasDesignQuery()
  let id: String
  let name: String
  var displayRepresentation: DisplayRepresentation { DisplayRepresentation(title: "\(name)") }
}
struct CanvasDesignQuery: EntityQuery {
  func entities(for identifiers: [String]) async throws -> [CanvasDesign] { designs(for: "love-canvas").filter { identifiers.contains($0.0) }.map { CanvasDesign(id: $0.0, name: $0.1) } }
  func suggestedEntities() async throws -> [CanvasDesign] { designs(for: "love-canvas").map { CanvasDesign(id: $0.0, name: $0.1) } }
  func defaultResult() async -> CanvasDesign? { try? await suggestedEntities().first }
}
struct CanvasConfig: WidgetConfigurationIntent {
  static var title: LocalizedStringResource = "Love Canvas"
  static var description = IntentDescription("Choose one of the designs you saved in NOOR Together.")
  @Parameter(title: "Design") var design: CanvasDesign?
}

struct SinceDesign: AppEntity {
  static var typeDisplayRepresentation: TypeDisplayRepresentation = "Together Since design"
  static var defaultQuery = SinceDesignQuery()
  let id: String
  let name: String
  var displayRepresentation: DisplayRepresentation { DisplayRepresentation(title: "\(name)") }
}
struct SinceDesignQuery: EntityQuery {
  func entities(for identifiers: [String]) async throws -> [SinceDesign] { designs(for: "together-since").filter { identifiers.contains($0.0) }.map { SinceDesign(id: $0.0, name: $0.1) } }
  func suggestedEntities() async throws -> [SinceDesign] { designs(for: "together-since").map { SinceDesign(id: $0.0, name: $0.1) } }
  func defaultResult() async -> SinceDesign? { try? await suggestedEntities().first }
}
struct SinceConfig: WidgetConfigurationIntent {
  static var title: LocalizedStringResource = "Together Since"
  static var description = IntentDescription("Choose one of the designs you saved in NOOR Together.")
  @Parameter(title: "Design") var design: SinceDesign?
}

struct AffectionDesign: AppEntity {
  static var typeDisplayRepresentation: TypeDisplayRepresentation = "Thinking of You design"
  static var defaultQuery = AffectionDesignQuery()
  let id: String
  let name: String
  var displayRepresentation: DisplayRepresentation { DisplayRepresentation(title: "\(name)") }
}
struct AffectionDesignQuery: EntityQuery {
  func entities(for identifiers: [String]) async throws -> [AffectionDesign] { designs(for: "thinking-of-you").filter { identifiers.contains($0.0) }.map { AffectionDesign(id: $0.0, name: $0.1) } }
  func suggestedEntities() async throws -> [AffectionDesign] { designs(for: "thinking-of-you").map { AffectionDesign(id: $0.0, name: $0.1) } }
  func defaultResult() async -> AffectionDesign? { try? await suggestedEntities().first }
}
struct AffectionConfig: WidgetConfigurationIntent {
  static var title: LocalizedStringResource = "Thinking of You"
  static var description = IntentDescription("Choose one of the designs you saved in NOOR Together.")
  @Parameter(title: "Design") var design: AffectionDesign?
}

struct PrayerDesign: AppEntity {
  static var typeDisplayRepresentation: TypeDisplayRepresentation = "Prayer Times design"
  static var defaultQuery = PrayerDesignQuery()
  let id: String
  let name: String
  var displayRepresentation: DisplayRepresentation { DisplayRepresentation(title: "\(name)") }
}
struct PrayerDesignQuery: EntityQuery {
  func entities(for identifiers: [String]) async throws -> [PrayerDesign] { designs(for: "prayer-times").filter { identifiers.contains($0.0) }.map { PrayerDesign(id: $0.0, name: $0.1) } }
  func suggestedEntities() async throws -> [PrayerDesign] { designs(for: "prayer-times").map { PrayerDesign(id: $0.0, name: $0.1) } }
  func defaultResult() async -> PrayerDesign? { try? await suggestedEntities().first }
}
struct PrayerConfig: WidgetConfigurationIntent {
  static var title: LocalizedStringResource = "Prayer Times"
  static var description = IntentDescription("Choose one of the designs you saved in NOOR Together.")
  @Parameter(title: "Design") var design: PrayerDesign?
}

struct TasksDesign: AppEntity {
  static var typeDisplayRepresentation: TypeDisplayRepresentation = "Our Tasks design"
  static var defaultQuery = TasksDesignQuery()
  let id: String
  let name: String
  var displayRepresentation: DisplayRepresentation { DisplayRepresentation(title: "\(name)") }
}
struct TasksDesignQuery: EntityQuery {
  func entities(for identifiers: [String]) async throws -> [TasksDesign] { designs(for: "our-tasks").filter { identifiers.contains($0.0) }.map { TasksDesign(id: $0.0, name: $0.1) } }
  func suggestedEntities() async throws -> [TasksDesign] { designs(for: "our-tasks").map { TasksDesign(id: $0.0, name: $0.1) } }
  func defaultResult() async -> TasksDesign? { try? await suggestedEntities().first }
}
struct TasksConfig: WidgetConfigurationIntent {
  static var title: LocalizedStringResource = "Our Tasks"
  static var description = IntentDescription("Choose one of the designs you saved in NOOR Together.")
  @Parameter(title: "Design") var design: TasksDesign?
}

// MARK: - Interactive actions (iOS 17+). The tap gives immediate local feedback; the server decides.

enum WidgetActionRunner {
  static func run(kind: String, configurationId: String, ref: String, expectedRevision: Int?, params: [String: String]?, optimistic: (inout WidgetSnapshot) -> Void) async {
    NoorStore.update(configurationId, optimistic)
    let action = PendingAction(kind: kind, configurationId: configurationId, ref: ref, expectedRevision: expectedRevision,
                               idempotencyKey: UUID().uuidString.replacingOccurrences(of: "-", with: "").lowercased(),
                               createdAt: Date().timeIntervalSince1970 * 1000, params: params, attempts: 0)
    NoorStore.setPending(NoorStore.pending() + [action])
    await NoorApi.drain()
    // Pull the authoritative state (undoes the optimistic change if the server disagreed).
    _ = await NoorApi.refreshSnapshots()
    WidgetCenter.shared.reloadAllTimelines()
  }
}

struct PetCareIntent: AppIntent {
  static var title: LocalizedStringResource = "Care for our pet"
  static var isDiscoverable = false
  @Parameter(title: "Design") var configurationId: String
  @Parameter(title: "Care") var care: String
  init() {}
  init(configurationId: String, care: String) { self.configurationId = configurationId; self.care = care }
  func perform() async throws -> some IntentResult {
    await WidgetActionRunner.run(kind: "pet.care", configurationId: configurationId, ref: "world", expectedRevision: nil, params: ["care": care]) { s in
      if case .pet(var pet?) = s.data { pet.pose = care == "feed" ? "eating" : care == "play" ? "playing" : "curious"; pet.careToday += 1; s.data = .pet(pet) }
    }
    return .result()
  }
}

struct CompleteTaskIntent: AppIntent {
  static var title: LocalizedStringResource = "Complete task"
  static var isDiscoverable = false
  @Parameter(title: "Design") var configurationId: String
  @Parameter(title: "Task") var taskId: String
  @Parameter(title: "Version") var version: Int
  init() {}
  init(configurationId: String, taskId: String, version: Int) { self.configurationId = configurationId; self.taskId = taskId; self.version = version }
  func perform() async throws -> some IntentResult {
    await WidgetActionRunner.run(kind: "task.complete", configurationId: configurationId, ref: taskId, expectedRevision: version, params: nil) { s in
      if case .tasks(var t) = s.data, let i = t.items.firstIndex(where: { $0.id == taskId }) { t.items[i].done = true; t.openCount = max(0, t.openCount - 1); s.data = .tasks(t) }
    }
    return .result()
  }
}

struct SendGestureIntent: AppIntent {
  static var title: LocalizedStringResource = "Send a gesture"
  static var isDiscoverable = false
  @Parameter(title: "Design") var configurationId: String
  @Parameter(title: "Gesture") var key: String
  init() {}
  init(configurationId: String, key: String) { self.configurationId = configurationId; self.key = key }
  func perform() async throws -> some IntentResult {
    await WidgetActionRunner.run(kind: "affection.send", configurationId: configurationId, ref: key, expectedRevision: nil, params: nil) { _ in }
    return .result()
  }
}

struct ReactNoteIntent: AppIntent {
  static var title: LocalizedStringResource = "Send love back"
  static var isDiscoverable = false
  @Parameter(title: "Design") var configurationId: String
  @Parameter(title: "Note") var noteId: String
  init() {}
  init(configurationId: String, noteId: String) { self.configurationId = configurationId; self.noteId = noteId }
  func perform() async throws -> some IntentResult {
    await WidgetActionRunner.run(kind: "note.react", configurationId: configurationId, ref: noteId, expectedRevision: nil, params: ["reaction": "heart"]) { s in s.actions = [] }
    return .result()
  }
}
