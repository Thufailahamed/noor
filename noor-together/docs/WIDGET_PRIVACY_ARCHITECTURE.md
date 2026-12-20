# Widget Privacy Architecture

- Defaults: every privacy key is off. Love notes, drawings and personal tasks render a neutral state until the owner opts in.
- Choices are per person (`widget_privacy_preferences`), applied by the server before a snapshot is produced. A spouse
  cannot read or change them, and one spouse's choices never change the other's widgets.
- Lock screen: sensitive kinds stay neutral on accessory sizes unless `lockScreenSensitive` is on.
- Spouse name only with `showSpouseName`.
- Storage: snapshots in the App Group container / app-private files; credential in the keychain (iOS) or Keystore-encrypted
  (Android). Simulator fallback: protected `.credential` file (signing-less builds only).
- Not stored in shared storage, logs or analytics: tokens other than the scoped widget credential, message bodies beyond
  the excerpt, photos, media URLs, email addresses. Analytics events are counts by kind/outcome only.
- Admins can manage rollout flags; there is no admin route that reads widget snapshots, notes or drawings.
- No end-to-end encryption is claimed.
