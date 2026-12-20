import WidgetKit
import SwiftUI

@main
struct NoorWidgetsBundle: WidgetBundle {
  var body: some Widget {
    OurPetWidget()
    LoveNotesWidget()
    LoveCanvasWidget()
    TogetherSinceWidget()
    ThinkingOfYouWidget()
    PrayerTimesWidget()
    OurTasksWidget()
  }
}

struct OurPetWidget: Widget {
  var body: some WidgetConfiguration {
    AppIntentConfiguration(kind: "our-pet", intent: PetConfig.self, provider: NoorProvider<PetConfig>(kind: "our-pet") { $0.design?.id }) { PetView(entry: $0) }
      .configurationDisplayName("Our Pet").description("Your shared companion. Pet, feed or play from here.")
      .supportedFamilies([.systemSmall, .systemMedium, .systemLarge]).contentMarginsDisabled()
  }
}
struct LoveNotesWidget: Widget {
  var body: some WidgetConfiguration {
    AppIntentConfiguration(kind: "love-notes", intent: NotesConfig.self, provider: NoorProvider<NotesConfig>(kind: "love-notes") { $0.design?.id }) { NoteView(entry: $0) }
      .configurationDisplayName("Love Notes").description("The latest note from your spouse. Hidden until you allow it.")
      .supportedFamilies([.systemSmall, .systemMedium, .systemLarge])
  }
}
struct LoveCanvasWidget: Widget {
  var body: some WidgetConfiguration {
    AppIntentConfiguration(kind: "love-canvas", intent: CanvasConfig.self, provider: NoorProvider<CanvasConfig>(kind: "love-canvas") { $0.design?.id }) { CanvasView(entry: $0) }
      .configurationDisplayName("Love Canvas").description("A drawing from your spouse. Tap to draw back.")
      .supportedFamilies([.systemSmall, .systemMedium, .systemLarge])
  }
}
struct TogetherSinceWidget: Widget {
  var body: some WidgetConfiguration {
    AppIntentConfiguration(kind: "together-since", intent: SinceConfig.self, provider: NoorProvider<SinceConfig>(kind: "together-since") { $0.design?.id }) { TogetherView(entry: $0) }
      .configurationDisplayName("Together Since").description("Years, months and days together.")
      .supportedFamilies([.systemSmall, .systemMedium, .accessoryInline, .accessoryCircular, .accessoryRectangular])
  }
}
struct ThinkingOfYouWidget: Widget {
  var body: some WidgetConfiguration {
    AppIntentConfiguration(kind: "thinking-of-you", intent: AffectionConfig.self, provider: NoorProvider<AffectionConfig>(kind: "thinking-of-you") { $0.design?.id }) { AffectionView(entry: $0) }
      .configurationDisplayName("Thinking of You").description("Send a hug, a flower or a smile in one tap.")
      .supportedFamilies([.systemSmall, .systemMedium, .accessoryCircular])
  }
}
struct PrayerTimesWidget: Widget {
  var body: some WidgetConfiguration {
    AppIntentConfiguration(kind: "prayer-times", intent: PrayerConfig.self, provider: NoorProvider<PrayerConfig>(kind: "prayer-times") { $0.design?.id }) { PrayerView(entry: $0) }
      .configurationDisplayName("Prayer Times").description("Next prayer and today’s schedule. Works offline for three days.")
      .supportedFamilies([.systemSmall, .systemMedium, .systemLarge, .accessoryInline, .accessoryCircular, .accessoryRectangular])
  }
}
struct OurTasksWidget: Widget {
  var body: some WidgetConfiguration {
    AppIntentConfiguration(kind: "our-tasks", intent: TasksConfig.self, provider: NoorProvider<TasksConfig>(kind: "our-tasks") { $0.design?.id }) { TasksView(entry: $0) }
      .configurationDisplayName("Our Tasks").description("Today’s shared tasks. Tick one off from here.")
      .supportedFamilies([.systemSmall, .systemMedium, .systemLarge])
  }
}
