/**
 * A translation with its footnotes. QuranEnc marks notes in the text as "[3]"; each marker becomes a small
 * tappable number that opens the notes with that one highlighted. The translation's own words are never changed.
 */
import Ionicons from '@expo/vector-icons/Ionicons';
import { fonts, radius } from '@noor/design-system';
import { meaningParts, parseFootnotes } from '@noor/quran-content';
import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, View, type TextStyle } from 'react-native';
import { T, usePalette } from './ui';
import { useT } from './store';

export function MeaningWithNotes({
  text,
  footnotes,
  size,
  textStyle,
  open,
  onToggle,
}: {
  text: string;
  footnotes: string;
  size: number;
  /** Direction and font of the translation. */
  textStyle: TextStyle[];
  open: boolean;
  onToggle: (open: boolean) => void;
}) {
  const t = useT();
  const p = usePalette();
  const notes = useMemo(() => parseFootnotes(footnotes), [footnotes]);
  const parts = useMemo(() => meaningParts(text, notes), [text, notes]);
  const [focus, setFocus] = useState<string | null>(null);

  const openNote = (mark: string) => {
    setFocus(mark);
    onToggle(true);
  };

  return (
    <>
      <T selectable style={[{ fontSize: size, lineHeight: size * 1.62 }, ...textStyle]} color={p.text}>
        {parts.map((part, i) =>
          'text' in part ? (
            part.text
          ) : (
            <T
              key={i}
              onPress={() => openNote(part.mark)}
              accessibilityRole="button"
              accessibilityLabel={`${t('footnote')} ${part.mark}`}
              color={p.accent}
              style={{ fontFamily: fonts.bold, fontSize: size * 0.68, lineHeight: size * 1.62 }}
            >
              {/* A no-break joiner keeps the marker on the line of the word it annotates. */}
              {`\u2060${part.mark}`}
            </T>
          ),
        )}
      </T>
      {notes.length ? (
        <>
          <Pressable
            onPress={() => {
              setFocus(null);
              onToggle(!open);
            }}
            accessibilityRole="button"
            accessibilityState={{ expanded: open }}
            hitSlop={8}
            style={[styles.toggle, { backgroundColor: `${p.accent}14` }]}
          >
            <T variant="caption" color={p.accent} style={{ fontFamily: fonts.bold, fontSize: 12 }}>
              {t('footnotes')} · {notes.length}
            </T>
            <Ionicons name={open ? 'chevron-up' : 'chevron-down'} size={13} color={p.accent} />
          </Pressable>
          {open ? (
            <View style={[styles.notes, { borderColor: p.accent }]}>
              {notes.map((note, i) => {
                const lit = focus !== null && note.mark === focus;
                return (
                  <View key={i} style={[styles.note, lit && { backgroundColor: `${p.accent}1F` }]}>
                    {note.mark ? (
                      <View style={[styles.mark, { backgroundColor: lit ? p.accent : p.surfaceMuted }]}>
                        <T style={styles.markText} color={lit ? '#1A1307' : p.accent}>
                          {note.mark}
                        </T>
                      </View>
                    ) : null}
                    <T variant="caption" secondary={!lit} selectable style={[{ flex: 1 }, ...textStyle]}>
                      {note.text}
                    </T>
                  </View>
                );
              })}
            </View>
          ) : null}
        </>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  toggle: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    alignSelf: 'flex-start',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: radius.pill,
  },
  notes: { borderLeftWidth: 2, paddingLeft: 8, gap: 4 },
  note: { flexDirection: 'row', gap: 8, alignItems: 'flex-start', padding: 6, borderRadius: 8 },
  mark: { minWidth: 22, height: 22, borderRadius: 11, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 5, marginTop: 1 },
  markText: { fontFamily: fonts.bold, fontSize: 11, lineHeight: 14 },
});
