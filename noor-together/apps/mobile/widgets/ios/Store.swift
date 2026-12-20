// Shared storage between the app and the widget extension (App Group container + shared keychain).
import Foundation
import Security
import WidgetKit

enum NoorStore {
  static let group = "group.app.noor.together"
  static let keychainService = "app.noor.together.widget"

  static var container: URL? { FileManager.default.containerURL(forSecurityApplicationGroupIdentifier: group) }
  private static func file(_ name: String) -> URL? { container?.appendingPathComponent(name) }

  // MARK: snapshots

  static func loadBundle() -> SnapshotBundle? {
    guard let url = file("snapshots.json"), let data = try? Data(contentsOf: url) else { return nil }
    guard let bundle = try? JSONDecoder().decode(SnapshotBundle.self, from: data) else { return nil }
    guard bundle.schemaVersion >= kSnapshotSchemaMin, bundle.schemaVersion <= kSnapshotSchemaMax else { return nil }
    // Drop snapshots that belong to a different signed-in account.
    if let scope = credential()?.scope, scope != bundle.accountScope { return nil }
    return bundle
  }

  static func saveBundle(_ bundle: SnapshotBundle) {
    guard let url = file("snapshots.json"), let data = try? JSONEncoder().encode(bundle) else { return }
    try? data.write(to: url, options: [.atomic, .completeFileProtectionUntilFirstUserAuthentication])
  }

  static func snapshot(id: String?, kind: String) -> WidgetSnapshot? {
    let all = loadBundle()?.snapshots.filter { $0.widgetKind == kind } ?? []
    if let id, let match = all.first(where: { $0.configurationId == id }) { return match }
    return all.first
  }

  static func update(_ id: String, _ change: (inout WidgetSnapshot) -> Void) {
    guard var bundle = loadBundle(), let i = bundle.snapshots.firstIndex(where: { $0.configurationId == id }) else { return }
    change(&bundle.snapshots[i])
    saveBundle(bundle)
  }

  // MARK: pending actions (offline queue)

  static func pending() -> [PendingAction] {
    guard let url = file("pending-actions.json"), let data = try? Data(contentsOf: url) else { return [] }
    return (try? JSONDecoder().decode([PendingAction].self, from: data)) ?? []
  }

  static func setPending(_ items: [PendingAction]) {
    guard let url = file("pending-actions.json") else { return }
    let now = Date().timeIntervalSince1970 * 1000
    // 24 h expiry and a bounded queue: stale or runaway actions are dropped, never replayed late.
    let kept = items.filter { now - $0.createdAt < 86_400_000 && $0.attempts < 6 }.suffix(50)
    if let data = try? JSONEncoder().encode(Array(kept)) { try? data.write(to: url, options: [.atomic, .completeFileProtectionUntilFirstUserAuthentication]) }
  }

  // MARK: credential

  struct Credential: Codable { let token: String; let api: String; let scope: String }

  private static var baseQuery: [String: Any] {
    [kSecClass as String: kSecClassGenericPassword, kSecAttrService as String: keychainService, kSecAttrAccount as String: "credential", kSecAttrAccessGroup as String: group]
  }

  static func credential() -> Credential? {
    var query = baseQuery
    query[kSecReturnData as String] = true
    query[kSecMatchLimit as String] = kSecMatchLimitOne
    var out: AnyObject?
    if SecItemCopyMatching(query as CFDictionary, &out) == errSecSuccess, let data = out as? Data {
      return try? JSONDecoder().decode(Credential.self, from: data)
    }
    // Simulator / unsigned fallback: protected file in the App Group container.
    guard let url = file(".credential"), let data = try? Data(contentsOf: url) else { return nil }
    return try? JSONDecoder().decode(Credential.self, from: data)
  }

  static func setCredential(_ cred: Credential?) {
    SecItemDelete(baseQuery as CFDictionary)
    if let url = file(".credential") { try? FileManager.default.removeItem(at: url) }
    guard let cred, let data = try? JSONEncoder().encode(cred) else { return }
    var add = baseQuery
    add[kSecValueData as String] = data
    add[kSecAttrAccessible as String] = kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly
    if SecItemAdd(add as CFDictionary, nil) != errSecSuccess, let url = file(".credential") {
      try? data.write(to: url, options: [.atomic, .completeFileProtectionUntilFirstUserAuthentication])
    }
  }

  /// Logout, account switch, unlink: drop everything the widgets could show or do.
  static func clearAll() {
    setCredential(nil)
    for name in ["snapshots.json", "pending-actions.json"] { if let url = file(name) { try? FileManager.default.removeItem(at: url) } }
    WidgetCenter.shared.reloadAllTimelines()
  }
}
