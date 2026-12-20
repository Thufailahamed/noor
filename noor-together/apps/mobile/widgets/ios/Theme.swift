import SwiftUI

extension Color {
  init(hex: String) {
    var v: UInt64 = 0
    Scanner(string: hex.trimmingCharacters(in: CharacterSet(charactersIn: "#"))).scanHexInt64(&v)
    self.init(.sRGB, red: Double((v >> 16) & 0xFF) / 255, green: Double((v >> 8) & 0xFF) / 255, blue: Double(v & 0xFF) / 255, opacity: 1)
  }
}

/// Default palette (Azure Blue) used for placeholders and when no snapshot exists yet.
let fallbackTheme = WidgetTheme(key: "azure-blue", primary: "#4263EB", soft: "#E8EEFF", background: "#F7F9FE", text: "#18243D", muted: "#56627A",
                                dark: Palette(primary: "#8EA4FF", soft: "#1E2A4A", background: "#0F1626", text: "#EEF2FF", muted: "#A8B3CC"))

struct Colors {
  let primary: Color, soft: Color, background: Color, text: Color, muted: Color
  init(_ theme: WidgetTheme, appearance: String, scheme: ColorScheme) {
    let dark = appearance == "dark" || (appearance == "system" && scheme == .dark)
    let p = dark ? theme.dark : theme.light
    primary = Color(hex: p.primary); soft = Color(hex: p.soft); background = Color(hex: p.background); text = Color(hex: p.text); muted = Color(hex: p.muted)
  }
}

enum Fonts {
  static func display(_ size: CGFloat) -> Font { .system(size: size, weight: .semibold, design: .serif) }
  static func body(_ size: CGFloat, _ weight: Font.Weight = .regular) -> Font { .system(size: size, weight: weight, design: .rounded) }
}
