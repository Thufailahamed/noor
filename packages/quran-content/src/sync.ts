/**
 * Three way merge of bookmarks, as "surah:ayah" keys. The base is what the device and the account
 * agreed on at the last sync: a key in the base that one side no longer has was removed there.
 * With an empty base nothing is ever removed.
 */
export interface BookmarkPlan {
  /** To create on the account. */
  upload: string[];
  /** To delete from the account. */
  deleteRemote: string[];
  /** To add to the device. */
  addLocal: string[];
  /** To remove from the device. */
  removeLocal: string[];
  /** What both sides hold once the plan is applied: the next base. */
  merged: string[];
}

export function planBookmarks(local: string[], remote: string[], base: string[]): BookmarkPlan {
  const [l, r, b] = [new Set(local), new Set(remote), new Set(base)];
  const upload = local.filter((k) => !r.has(k) && !b.has(k));
  const deleteRemote = remote.filter((k) => b.has(k) && !l.has(k));
  const addLocal = remote.filter((k) => !l.has(k) && !b.has(k));
  const removeLocal = local.filter((k) => b.has(k) && !r.has(k));
  const gone = new Set(removeLocal);
  const merged = [...local.filter((k) => !gone.has(k)), ...addLocal];
  return { upload, deleteRemote, addLocal, removeLocal, merged };
}
