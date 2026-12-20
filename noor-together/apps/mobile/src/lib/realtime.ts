import { backoffMs, createDeduper } from '@noor-together/shared-utils';
import { parseRealtimeEvent, type ServerEventType } from '@noor-together/types';
import { useEffect } from 'react';
import { AppState } from 'react-native';
import { api, queryClient } from './api';
import { useSession } from './state';
import { scheduleWidgetSync } from './widgets';

const refetch: Partial<Record<ServerEventType, string[]>> = {
  'world.changed': ['world', 'rewards'],
  'home.changed': ['home'],
  'inventory.changed': ['home'],
  'question.answered': ['daily', 'history', 'overview', 'extra'],
  'question.revealed': ['daily', 'history', 'rewards', 'overview', 'extra'],
  'question.skipped': ['daily', 'history', 'overview'],
  'question.replaced': ['daily', 'history', 'overview'],
  'answer.updated': ['daily', 'history'],
  'answer.withdrawn': ['daily', 'history'],
  'question.reaction': ['daily', 'history'],
  'mood.updated': ['moods', 'moodPartner', 'moodHistory', 'overview'],
  'mood.reaction': ['moods', 'moodPartner', 'moodHistory'],
  'interaction.received': ['interactions', 'overview', 'homeActions'],
  'appreciation.received': ['appreciations', 'overview'],
  'letter.opened': ['letters', 'receivedLetter', 'overview'],
  'letter.reaction': ['letters', 'receivedLetter'],
  'future_letter.delivered': ['futureLetters', 'upcomingLetters', 'timeCapsules', 'overview'],
  'journey.updated': ['journeys', 'journey', 'journeyProgress', 'overview'],
  'ritual.completed': ['rituals', 'ritualHistory'],
  'preference.updated': ['preferences', 'sharedPreferences', 'connectionSettings', 'recommendations'],
  'home.gift': ['homeActions', 'overview'],
  'activity.created': ['overview', 'timeline', 'memories', 'journeys'],
  'message.received': ['messages', 'overview'],
  'message.updated': ['messages'],
  'message.reaction': ['messages'],
  'message.deleted': ['messages'],
  'together.updated': ['togetherActive', 'togetherList'], 'long_distance.updated': ['longDistance', 'overview'],
  'inbox.updated': ['inbox', 'overview'], 'recap.updated': ['recap', 'recaps', 'recapCandidates'], 'date_idea.updated': ['dateIdeas', 'overview'],
  'drawing.created': ['inbox', 'overview', 'drawings'], 'voice_letter.created': ['inbox', 'overview', 'voiceLetters'], 'postcard.created': ['inbox', 'overview', 'postcards'],
  'open_when.created': ['inbox', 'overview', 'openWhenLetters'], 'studio.updated': ['appreciations', 'homeActions', 'inbox'], 'ritual.updated': ['rituals', 'overview'],
  'journey.keepsake': ['journey', 'journeys', 'journeyProgress', 'overview'],
  'game.updated': ['gameSession', 'gameSessions'],
  'couple.updated': ['me', 'pairing'],
  'couple.dissolved': ['gameSession', 'gameSessions', 'me', 'pairing', 'world', 'home', 'daily', 'moods', 'history', 'rewards', 'overview', 'messages', 'letters', 'interactions', 'appreciations', 'journeys', 'rituals', 'preferences', 'timeline'],
};

/** One socket for the couple channel while the app is in front. Events only trigger authorized refetches. */
export function useRealtime(coupleId: string | null, userId: string | null) {
  useEffect(() => {
    if (!coupleId) return;
    let socket: WebSocket | null = null;
    let connecting = false;
    let attempt = 0;
    let closed = false;
    let retry: ReturnType<typeof setTimeout> | undefined;
    let heartbeat: ReturnType<typeof setInterval> | undefined;
    const fresh = createDeduper();

    const connect = async () => {
      if (closed || connecting || AppState.currentState !== 'active' || socket) return;
      connecting = true;
      try {
        const url = await api.realtimeUrl();
        if (closed || AppState.currentState !== 'active') return;
        const next = new WebSocket(url);
        let awaitingPong = false;
        socket = next;
        next.onopen = () => {
          if (closed || AppState.currentState !== 'active') {
            next.close();
            return;
          }
          attempt = 0;
          // Anything missed while disconnected is fetched again.
          void queryClient.invalidateQueries();
          heartbeat = setInterval(() => {
            if (next.readyState !== WebSocket.OPEN) return;
            if (awaitingPong) {
              next.close();
              return;
            }
            awaitingPong = true;
            next.send('ping');
          }, 25_000);
        };
        next.onmessage = (message) => {
          if (closed || next !== socket) return;
          if (message.data === 'pong') {
            awaitingPong = false;
            return;
          }
          const event = parseRealtimeEvent(String(message.data));
          if (!event || !fresh(event.id)) return;
          // Any couple event may change what a widget shows: refresh snapshots once the burst settles.
          if (event.type !== 'presence.changed') scheduleWidgetSync();
          if (event.type === 'presence.changed' && event.actorId !== userId)
            useSession.setState({ presence: Boolean(event.data.online) });
          for (const key of refetch[event.type] ?? []) void queryClient.invalidateQueries({ queryKey: [key] });
          // Academy events carry ids/revisions/status flags only; authorized REST reads apply privacy.
          if (event.type.startsWith('academy.')) void queryClient.invalidateQueries({ queryKey: ['academy'] });
          // Our Deen events are hints to refetch authorized endpoints; they never carry private worship content.
          if (event.type.startsWith('deen.')) void queryClient.invalidateQueries({ queryKey: ['deen'] });
          // Our Memories events are ids/status hints only; authorized REST reads apply visibility and sealed-capsule rules.
          if (event.type.startsWith('memory.') || event.type.startsWith('album.') || event.type.startsWith('scrapbook.') || event.type === 'milestone.created' || event.type.startsWith('capsule.') || event.type === 'film.updated' || event.type === 'anniversary.updated') {
            void queryClient.invalidateQueries({ queryKey: ['memories'] });
          }
          // Our Life events are authorized-refetch hints only (IDs/status flags; never private content).
          if (/^(life\.|calendar\.|task\.|shopping\.|meal\.|expense\.|budget\.|savings\.|dream\.|travel\.|date\.|household\.|document\.|family\.|decision\.|review\.|automation\.|availability\.|celebration\.|grocery\.|planner\.|planning\.|project\.|recurring\.)/.test(event.type)) {
            void queryClient.invalidateQueries({ queryKey: ['life'] });
          }
        };
        next.onclose = (event) => {
          if (next !== socket) return;
          clearInterval(heartbeat);
          socket = null;
          if (closed) return;
          useSession.setState({ presence: false });
          if (event.code !== 4003) schedule();
        };
      } catch {
        schedule();
      } finally {
        connecting = false;
      }
    };
    const schedule = () => {
      clearTimeout(retry);
      if (!closed) retry = setTimeout(connect, backoffMs(attempt++));
    };
    void connect();
    const sub = AppState.addEventListener('change', (state) =>
      state === 'active' ? void connect() : socket?.close(),
    );
    return () => {
      closed = true;
      clearTimeout(retry);
      clearInterval(heartbeat);
      sub.remove();
      socket?.close();
    };
  }, [coupleId, userId]);
}
