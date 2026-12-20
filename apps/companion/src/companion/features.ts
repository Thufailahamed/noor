import { useEffect, useState } from 'react';
import { z } from 'zod';
import { API_URL } from '../config';
const schema = z.object({ stage: z.boolean(), voice: z.boolean() });
const local = { stage: true, voice: true };
let request: Promise<typeof local> | undefined;
export function useFeatures() {
  const [features, update] = useState(local);
  useEffect(() => {
    if (!API_URL) return;
    const endpoint = API_URL + '/api/v1/companion/features';
    request ??= fetch(endpoint)
      .then((r) => r.json())
      .then((value) => schema.parse(value))
      .catch(() => local);
    let active = true;
    void request.then((v) => {
      if (active) update(v);
    });
    return () => {
      active = false;
    };
  }, []);
  return features;
}
