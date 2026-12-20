// Minimal network client for the extension. Short timeouts: a widget must never hang its timeline.
import Foundation

enum NoorApi {
  static func refreshSnapshots() async -> SnapshotBundle? {
    guard let cred = NoorStore.credential(), let url = URL(string: cred.api + "/api/v1/widgets/snapshots") else { return nil }
    var request = URLRequest(url: url, timeoutInterval: 8)
    request.setValue("Widget \(cred.token)", forHTTPHeaderField: "Authorization")
    guard let (data, response) = try? await URLSession.shared.data(for: request), let http = response as? HTTPURLResponse else { return nil }
    if http.statusCode == 401 {
      // Credential revoked (logout, unlink, expiry): show nothing personal until the app re-issues one.
      NoorStore.clearAll()
      return nil
    }
    guard http.statusCode == 200, let bundle = try? JSONDecoder().decode(SnapshotBundle.self, from: data) else { return nil }
    guard bundle.accountScope == cred.scope else { return nil }
    NoorStore.saveBundle(bundle)
    return bundle
  }

  /// Returns the receipt, or nil when the network is unavailable (the action stays queued).
  static func send(_ action: PendingAction) async -> ActionReceipt? {
    guard let cred = NoorStore.credential(), let url = URL(string: cred.api + "/api/v1/widgets/actions") else { return nil }
    var request = URLRequest(url: url, timeoutInterval: 8)
    request.httpMethod = "POST"
    request.setValue("Widget \(cred.token)", forHTTPHeaderField: "Authorization")
    request.setValue("application/json", forHTTPHeaderField: "Content-Type")
    var body: [String: Any] = ["kind": action.kind, "configurationId": action.configurationId, "ref": action.ref, "idempotencyKey": action.idempotencyKey, "createdAt": Int(action.createdAt)]
    if let r = action.expectedRevision { body["expectedRevision"] = r }
    if let p = action.params { body["params"] = p }
    request.httpBody = try? JSONSerialization.data(withJSONObject: body)
    guard let (data, response) = try? await URLSession.shared.data(for: request), let http = response as? HTTPURLResponse else { return nil }
    if http.statusCode == 401 { return ActionReceipt(status: "rejected", message: "Open NOOR Together") }
    return try? JSONDecoder().decode(ActionReceipt.self, from: data)
  }

  /// Sends everything queued; keeps only what could not reach the server.
  static func drain() async {
    var left: [PendingAction] = []
    for var item in NoorStore.pending() {
      if await send(item) == nil { item.attempts += 1; left.append(item) }
    }
    NoorStore.setPending(left)
  }
}
