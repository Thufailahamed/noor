import { immersiveTopic } from '@noor/quran-content';
import { useQuery } from '@tanstack/react-query';
import { API_URL } from '../config';
import { useStore } from '../store';

export function useTopicLanguage() {
  return useStore((state) => state.language === 'ar' ? 'ar' : 'en');
}

export function usePublishedTopics(enabled = true) {
  const language = useTopicLanguage();
  return useQuery({
    queryKey: ['immersive-topics', language],
    enabled: enabled && API_URL !== null,
    queryFn: async ({ signal }) => {
      const response = await fetch(`${API_URL}/api/v1/immersive/topics?language=${language}`, { signal });
      if (!response.ok) throw new Error('Journeys unavailable');
      return immersiveTopic.array().max(60).parse((await response.json() as { data: unknown }).data);
    },
    retry: false,
  });
}
