import ExpoModulesCore
import Foundation
import Security
import WidgetKit

/// App-side half of the shared widget store. Must stay in sync with widgets/ios/Store.swift.
public class NoorWidgetsModule: Module {
  static let group = "group.app.noor.together"
  static let service = "app.noor.together.widget"

  private var container: URL? { FileManager.default.containerURL(forSecurityApplicationGroupIdentifier: Self.group) }
  private func file(_ name: String) -> URL? { container?.appendingPathComponent(name) }
  private var keychainQuery: [String: Any] {
    [kSecClass as String: kSecClassGenericPassword, kSecAttrService as String: Self.service, kSecAttrAccount as String: "credential", kSecAttrAccessGroup as String: Self.group]
  }
  private func write(_ data: Data, _ name: String) {
    guard let url = file(name) else { return }
    try? data.write(to: url, options: [.atomic, .completeFileProtectionUntilFirstUserAuthentication])
  }

  public func definition() -> ModuleDefinition {
    Name("NoorWidgets")

    Function("isSupported") { () -> Bool in
      if #available(iOS 17.0, *) { return self.container != nil }
      return false
    }

    Function("writeSnapshots") { (json: String) in
      self.write(Data(json.utf8), "snapshots.json")
      WidgetCenter.shared.reloadAllTimelines()
    }

    Function("setCredential") { (token: String, api: String, scope: String) in
      SecItemDelete(self.keychainQuery as CFDictionary)
      if let url = self.file(".credential") { try? FileManager.default.removeItem(at: url) }
      let data = try JSONSerialization.data(withJSONObject: ["token": token, "api": api, "scope": scope])
      var add = self.keychainQuery
      add[kSecValueData as String] = data
      add[kSecAttrAccessible as String] = kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly
      // Simulator builds without a signing team cannot share keychain items: fall back to a
      // protected file in the App Group container (documented in WIDGET_PRIVACY_ARCHITECTURE.md).
      if SecItemAdd(add as CFDictionary, nil) != errSecSuccess { self.write(data, ".credential") }
    }

    Function("clearAll") {
      SecItemDelete(self.keychainQuery as CFDictionary)
      for name in [".credential", "snapshots.json", "pending-actions.json"] {
        if let url = self.file(name) { try? FileManager.default.removeItem(at: url) }
      }
      WidgetCenter.shared.reloadAllTimelines()
    }

    Function("reloadAll") { WidgetCenter.shared.reloadAllTimelines() }

    Function("takePendingActions") { () -> String in
      guard let url = self.file("pending-actions.json"), let data = try? Data(contentsOf: url) else { return "[]" }
      try? FileManager.default.removeItem(at: url)
      return String(data: data, encoding: .utf8) ?? "[]"
    }

    AsyncFunction("installedWidgets") { (promise: Promise) in
      WidgetCenter.shared.getCurrentConfigurations { result in
        let items = ((try? result.get()) ?? []).map { ["kind": $0.kind, "family": String(describing: $0.family)] }
        let data = (try? JSONSerialization.data(withJSONObject: items)) ?? Data("[]".utf8)
        promise.resolve(String(data: data, encoding: .utf8) ?? "[]")
      }
    }
  }
}
