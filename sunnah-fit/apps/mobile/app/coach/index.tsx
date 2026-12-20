import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ScrollView, StyleSheet, View, type ScrollViewInstance } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import {
  ChevronLeft,
  Mic,
  Paperclip,
  Send,
  Sparkles,
} from 'lucide-react-native';
import {
  AI_DISCLAIMER,
  COACH_PERSONALITIES,
  FOOD_BY_ID,
  toISODate,
  uuid,
  type AiCard,
  type AiMessage,
  type CoachPersonalityId,
} from '@sunnahfit/shared';
import { scaleFoodServing } from '@sunnahfit/nutrition';
import { useTheme } from '@/theme';
import { repository } from '@/repositories';
import { useAddMeal, useDashboard, useWorkoutSessions, todayISO } from '@/hooks/queries';
import { useAppStore } from '@/stores/useAppStore';
import { generateLocalCoachReply } from '@/services/coachService';
import { weeklyNutritionConsistency } from '@/features/dashboard/dashboardService';
import { useToast } from '@/providers/ToastProvider';
import { useHaptics } from '@/hooks/useHaptics';
import { AppScreen } from '@/components/ui/AppScreen';
import { AppHeader } from '@/components/ui/AppHeader';
import { AppText } from '@/components/ui/AppText';
import { AppButton, IconButton } from '@/components/ui/AppButton';
import { AppCard } from '@/components/ui/AppCard';
import { Badge } from '@/components/ui/Badge';
import { AppIcon } from '@/components/ui/AppIcon';
import { PressableScale } from '@/components/ui/PressableScale';
import { TextInput } from '@/components/forms';
import { AlertDialog } from '@/components/feedback/Modals';
import { LoadingSpinner } from '@/components/feedback/Feedback';
import { CoachAvatar } from '@/components/illustrations/Illustrations';
import { ScanningPulse } from '@/components/animations';
import { StructuredCoachCard } from '@/features/coach/StructuredCoachCard';

const SUGGESTED_QUESTIONS = [
  'What should I eat for Suhoor?',
  'Review my nutrition today',
  'Create a 20-minute home workout',
  'Help me plan my meals',
  'Adjust my workout schedule',
  'How is my weekly progress?',
];

const SUGGESTED_BY_PERSONALITY: Record<CoachPersonalityId, string[]> = {
  maryam: SUGGESTED_QUESTIONS,
  zayd: ['Create a 20-minute home workout', 'Adjust my workout schedule', 'How is my weekly progress?'],
  rayyan: ['Create a 20-minute home workout', 'Adjust my workout schedule', 'Help me plan my meals'],
  amina: ['How is my weekly progress?', 'Review my nutrition today', 'Help me plan my meals'],
};

export default function CoachScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ prompt?: string }>();
  const { colors, spacing, radii } = useTheme();
  const toast = useToast();
  const haptics = useHaptics();
  const profile = useAppStore((state) => state.profile);
  const today = todayISO();
  const { data: dashboard } = useDashboard(today);
  const { data: sessions } = useWorkoutSessions();
  const addMeal = useAddMeal();
  const scrollRef = useRef<ScrollViewInstance>(null);
  const autoSent = useRef(false);

  const [loaded, setLoaded] = useState(false);
  const [conversationId, setConversationId] = useState('demo_conversation');
  const [personalityId, setPersonalityId] = useState<CoachPersonalityId>('maryam');
  const [messages, setMessages] = useState<AiMessage[]>([]);
  const [input, setInput] = useState('');
  const [typing, setTyping] = useState(false);
  const [suhoorPrompt, setSuhoorPrompt] = useState(false);

  useEffect(() => {
    let active = true;
    repository
      .getCoachConversation()
      .then((conversation) => {
        if (!active) return;
        setConversationId(conversation.id);
        setPersonalityId(conversation.personalityId);
        setMessages(conversation.messages);
        setLoaded(true);
      })
      .catch(() => setLoaded(true));
    return () => {
      active = false;
    };
  }, []);

  const personality = COACH_PERSONALITIES.find((coach) => coach.id === personalityId) ?? COACH_PERSONALITIES[0]!;

  const persist = useCallback(
    async (nextMessages: AiMessage[], nextPersonality: CoachPersonalityId) => {
      const now = new Date().toISOString();
      await repository.saveCoachConversation({
        id: conversationId,
        userId: profile.userId,
        title: nextMessages.find((message) => message.role === 'user')?.content.slice(0, 50) ?? 'New conversation',
        personalityId: nextPersonality,
        messages: nextMessages,
        createdAt: nextMessages[0]?.createdAt ?? now,
        updatedAt: now,
      });
    },
    [conversationId, profile.userId],
  );

  const scrollToEnd = useCallback(() => {
    requestAnimationFrame(() => scrollRef.current?.scrollToEnd({ animated: true }));
  }, []);

  const send = useCallback(
    async (raw?: string) => {
      const text = (raw ?? input).trim();
      if (!text || typing || !dashboard) return;
      setInput('');
      haptics.light();
      const nowIso = new Date().toISOString();
      const userMessage: AiMessage = {
        id: uuid(),
        conversationId,
        role: 'user',
        content: text,
        createdAt: nowIso,
        isDemo: true,
      };
      const withUser = [...messages, userMessage];
      setMessages(withUser);
      setTyping(true);
      scrollToEnd();

      const weekStart = toISODate(new Date(Date.now() - 6 * 86_400_000));
      const workoutsCompleted = (sessions ?? []).filter(
        (session) => session.status === 'completed' && session.localDate >= weekStart,
      ).length;
      const hydrationAvg = Math.round(
        dashboard.weekly.reduce((sum, day) => sum + day.hydrationMl, 0) / Math.max(1, dashboard.weekly.length),
      );
      const consistency = weeklyNutritionConsistency(dashboard.weekly, dashboard.targets.dailyCalorieTarget);
      const reply = generateLocalCoachReply({
        message: text,
        personalityId,
        dashboard,
        displayName: profile.displayName,
        workoutsCompletedThisWeek: workoutsCompleted,
        weeklyHydrationAverageMl: hydrationAvg,
        weeklyNutritionConsistencyPercent: consistency,
      });

      await new Promise((resolve) => setTimeout(resolve, 650));
      const assistantMessage: AiMessage = {
        id: uuid(),
        conversationId,
        role: 'assistant',
        content: reply.content,
        card: reply.card,
        createdAt: new Date().toISOString(),
        isDemo: true,
      };
      const finalMessages = [...withUser, assistantMessage];
      setMessages(finalMessages);
      setTyping(false);
      haptics.light();
      void persist(finalMessages, personalityId);
      scrollToEnd();
    },
    [conversationId, dashboard, haptics, input, messages, persist, personalityId, profile.displayName, scrollToEnd, sessions, typing],
  );

  useEffect(() => {
    if (!loaded || !params.prompt || autoSent.current || !dashboard) return;
    autoSent.current = true;
    void send(params.prompt);
  }, [loaded, params.prompt, dashboard]);

  useEffect(() => {
    if (messages.length > 0 || typing) scrollToEnd();
  }, [messages.length, scrollToEnd, typing]);

  const selectPersonality = (nextId: CoachPersonalityId) => {
    if (nextId === personalityId) return;
    haptics.selection();
    const nextCoach = COACH_PERSONALITIES.find((coach) => coach.id === nextId)!;
    const greeting: AiMessage = {
      id: uuid(),
      conversationId,
      role: 'assistant',
      content: nextCoach.greeting,
      createdAt: new Date().toISOString(),
      isDemo: true,
    };
    const nextMessages = [...messages, greeting];
    setPersonalityId(nextId);
    setMessages(nextMessages);
    void persist(nextMessages, nextId);
    scrollToEnd();
  };

  const logDemoSuhoor = () => {
    const foods = ['food_oats_dates', 'food_greek_yogurt']
      .map((id) => FOOD_BY_ID[id])
      .filter((food): food is NonNullable<typeof food> => Boolean(food));
    addMeal.mutate(
      {
        localDate: today,
        mealType: 'suhoor',
        source: 'plan',
        items: foods.map((food) => {
          const serving = food.servings[0]!;
          const scaled = scaleFoodServing(food, serving, 1);
          return {
            foodId: food.id,
            name: food.name,
            servingLabel: serving.label,
            quantity: 1,
            grams: scaled.grams,
            nutrition: scaled.nutrition,
            isEstimated: true,
            verificationStatus: 'demonstration' as const,
            emoji: food.id === 'food_oats_dates' ? '🥣' : '🥛',
          };
        }),
      },
      {
        onSuccess: () => {
          haptics.success();
          toast.showToast('Suhoor idea added to your local diary', { variant: 'success' });
        },
        onError: (error) =>
          toast.showToast(error instanceof Error ? error.message : 'Could not add the Suhoor idea.', { variant: 'error' }),
      },
    );
  };

  const handleCardAction = (card: AiCard) => {
    if (card.kind === 'meal_recommendation') {
      if (card.actionLabel?.toLowerCase().includes('suhoor')) setSuhoorPrompt(true);
      else if (card.actionHref) router.push(card.actionHref as never);
      return;
    }
    if (card.kind === 'workout_recommendation') {
      router.push((card.actionHref ?? '/fitness/exercises') as never);
      return;
    }
    if (card.kind === 'confirmation_request') {
      if (card.action === 'log_suhoor_demo') setSuhoorPrompt(true);
      else {
        haptics.selection();
        toast.showToast('Schedule preview noted. Full schedule editing arrives in a future update.', { variant: 'info', durationMs: 3400 });
      }
    }
  };

  const handleCardDismiss = () => {
    haptics.selection();
    toast.showToast('No changes made — your current plan stays as it is.', { variant: 'info' });
  };

  const suggestions = SUGGESTED_BY_PERSONALITY[personalityId] ?? SUGGESTED_QUESTIONS;

  if (!loaded || !dashboard) {
    return (
      <AppScreen edges={['top', 'left', 'right']} scroll={false}>
        <AppHeader back title="AI Coach" />
        <LoadingSpinner label="Opening your local coach…" />
      </AppScreen>
    );
  }

  return (
    <AppScreen
      edges={['top', 'left', 'right']}
      scroll={false}
      keyboardAvoiding
      footer={
        <View style={{ gap: spacing[2] }}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingRight: 8 }}>
            {suggestions.map((question) => (
              <PressableScale
                key={question}
                onPress={() => void send(question)}
                disabled={typing}
                accessibilityRole="button"
                accessibilityLabel={`Ask: ${question}`}
                style={{
                  minHeight: 36,
                  paddingHorizontal: 12,
                  borderRadius: radii.pill,
                  borderWidth: 1,
                  borderColor: colors.border,
                  backgroundColor: colors.surface,
                  justifyContent: 'center',
                }}
              >
                <AppText variant="caption" weight="semibold" tone="secondary" style={{ fontSize: 12 }}>
                  {question}
                </AppText>
              </PressableScale>
            ))}
          </ScrollView>
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'flex-end',
              gap: 6,
              backgroundColor: colors.surface,
              borderWidth: 1,
              borderColor: colors.border,
              borderRadius: 22,
              padding: 5,
            }}
          >
            <IconButton
              icon={Paperclip}
              accessibilityLabel="Add attachment"
              variant="ghost"
              size={40}
              iconSize={19}
              onPress={() =>
                toast.showToast('Attachments are planned for a future phase. Use the Food Scanner to try a sample photo flow.', {
                  variant: 'info',
                  durationMs: 3600,
                })
              }
            />
            <View style={{ flex: 1 }}>
              <TextInput
                value={input}
                onChangeText={setInput}
                placeholder="Ask about meals or workouts…"
                multiline
                maxLength={600}
                containerStyle={{ gap: 0 }}
                inputStyle={{ minHeight: 42, maxHeight: 96, paddingVertical: 9, borderWidth: 0, backgroundColor: 'transparent' }}
                accessibilityLabel="Message your AI coach"
              />
            </View>
            <IconButton
              icon={Mic}
              accessibilityLabel="Voice interaction"
              variant="ghost"
              size={40}
              iconSize={19}
              onPress={() =>
                toast.showToast('Voice interaction is planned for a future phase.', { variant: 'info', durationMs: 3000 })
              }
            />
            <IconButton
              icon={Send}
              accessibilityLabel="Send message"
              variant="primary"
              size={42}
              iconSize={18}
              disabled={!input.trim() || typing}
              onPress={() => void send()}
            />
          </View>
          <AppText variant="caption" tone="muted" align="center" style={{ fontSize: 10.5, lineHeight: 14 }}>
            {AI_DISCLAIMER}
          </AppText>
        </View>
      }
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: spacing[3] }}>
        <IconButton icon={ChevronLeft} accessibilityLabel="Go back" variant="surface" onPress={() => router.back()} />
        <CoachAvatar personalityId={personalityId} size={42} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <AppText variant="caption" weight="semibold" color={colors.primary} style={{ letterSpacing: 0.4 }}>
            AI COACH
          </AppText>
          <AppText variant="cardTitle" weight="bold" numberOfLines={1} style={{ fontSize: 17 }}>
            {personality.name}
          </AppText>
          <AppText variant="caption" tone="secondary" numberOfLines={1} style={{ fontSize: 11.5 }}>
            {personality.tagline}
          </AppText>
        </View>
        <Badge label="Demo coach" tone="demo" />
      </View>

      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: spacing[3] }}>
        {COACH_PERSONALITIES.map((coach) => {
          const selected = coach.id === personalityId;
          return (
            <PressableScale
              key={coach.id}
              onPress={() => selectPersonality(coach.id)}
              accessibilityRole="button"
              accessibilityState={{ selected }}
              accessibilityLabel={`${coach.name}, ${coach.tagline}`}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 8,
                flexBasis: '47%',
                flexGrow: 1,
                minWidth: 0,
                paddingLeft: 6,
                paddingRight: 10,
                paddingVertical: 6,
                borderRadius: 16,
                borderWidth: selected ? 1.5 : 1,
                borderColor: selected ? colors.primary : colors.border,
                backgroundColor: selected ? colors.primarySoft : colors.surface,
              }}
            >
              <CoachAvatar personalityId={coach.id} size={32} />
              <View style={{ flex: 1, minWidth: 0 }}>
                <AppText variant="dataLabel" weight="bold" numberOfLines={1} style={{ fontSize: 12.5 }}>
                  {coach.name}
                </AppText>
                <AppText variant="caption" tone="secondary" numberOfLines={1} style={{ fontSize: 10, lineHeight: 13 }}>
                  {coach.tagline}
                </AppText>
              </View>
            </PressableScale>
          );
        })}
      </View>

      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: 8,
          paddingHorizontal: spacing[3],
          paddingVertical: 8,
          borderRadius: 14,
          backgroundColor: colors.primarySoft,
          marginBottom: spacing[3],
        }}
      >
        <AppIcon icon={Sparkles} size={14} color={colors.primary} />
        <AppText variant="caption" tone="secondary" style={{ flex: 1, fontSize: 11.5, lineHeight: 16 }}>
          Demonstration responses generated on this device. External AI service is not connected yet.
        </AppText>
      </View>

      <ScrollView
        ref={scrollRef}
        style={{ flex: 1 }}
        contentContainerStyle={{ paddingBottom: spacing[4], gap: spacing[3] }}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        onContentSizeChange={scrollToEnd}
      >
        {messages.map((message) => {
          const isUser = message.role === 'user';
          if (isUser) {
            return (
              <View key={message.id} style={{ alignItems: 'flex-end' }}>
                <View
                  style={{
                    maxWidth: '86%',
                    backgroundColor: colors.primary,
                    borderRadius: radii.card,
                    borderBottomRightRadius: 6,
                    paddingHorizontal: spacing[4],
                    paddingVertical: spacing[3],
                  }}
                >
                  <AppText variant="body" color={colors.onPrimary} weight="medium">
                    {message.content}
                  </AppText>
                </View>
              </View>
            );
          }
          const coach = COACH_PERSONALITIES.find((item) => item.id === personalityId) ?? personality;
          return (
            <View key={message.id} style={{ flexDirection: 'row', alignItems: 'flex-start', gap: spacing[2] }}>
              <CoachAvatar personalityId={coach.id} size={32} />
              <View style={{ flex: 1, maxWidth: '90%' }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 4 }}>
                  <AppText variant="caption" weight="semibold" tone="secondary">
                    {coach.name}
                  </AppText>
                  <Badge label="Demo" tone="demo" />
                </View>
                <View
                  style={{
                    backgroundColor: colors.surface,
                    borderColor: colors.border,
                    borderWidth: 1,
                    borderRadius: radii.card,
                    borderTopLeftRadius: 6,
                    padding: spacing[4],
                  }}
                >
                  <AppText variant="body" tone="primary">
                    {message.content}
                  </AppText>
                  {message.card ? (
                    <StructuredCoachCard
                      card={message.card}
                      onAction={handleCardAction}
                      onDismissAction={handleCardDismiss}
                    />
                  ) : null}
                </View>
              </View>
            </View>
          );
        })}
        {typing ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing[2] }}>
            <CoachAvatar personalityId={personalityId} size={32} />
            <View style={{ backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1, borderRadius: radii.card, paddingHorizontal: spacing[4], paddingVertical: spacing[3] }}>
              <ScanningPulse>
                <AppText variant="supporting" tone="secondary">
                  {personality.name} is typing…
                </AppText>
              </ScanningPulse>
            </View>
          </View>
        ) : null}
      </ScrollView>

      <AlertDialog
        visible={suhoorPrompt}
        title="Add this Suhoor idea?"
        message="This will log a demonstration Oats & Dates + Greek yogurt meal to today’s local diary as Suhoor."
        confirmLabel="Add to Suhoor"
        cancelLabel="Not now"
        onConfirm={() => {
          setSuhoorPrompt(false);
          logDemoSuhoor();
        }}
        onCancel={() => setSuhoorPrompt(false)}
      />
    </AppScreen>
  );
}

const styles = StyleSheet.create({});
