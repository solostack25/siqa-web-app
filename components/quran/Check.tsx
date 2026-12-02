// Runs a check: test-outs, end-of-level checks, reviews and refreshers all use this.

import React, { useEffect, useState } from 'react';
import { View, Text, Pressable } from 'react-native';
import { C, Screen, TopBar, Btn, P, H, Arabic, Tajweed, Paper, Bar, sans, disp } from './ui';
import { tvTile } from '../masjid/useTVFocus';
import { play, playLetter, stop } from '../../lib/quran/audio';
import { LETTERS, PASS } from '../../lib/quran/curriculum';
import type { Question } from '../../lib/quran/checks';

export function Check({ title, intro, load, onDone, onBack, passLabel = 'Continue' }: {
  title: string; intro?: string; load: () => Promise<Question[]>; onDone: (score: number) => void; onBack: () => void; passLabel?: string;
}) {
  const [qs, setQs] = useState<Question[] | null>(null);
  const [err, setErr] = useState(false);
  const [i, setI] = useState(0);
  const [right, setRight] = useState(0);
  const [picked, setPicked] = useState<number | null>(null);
  const [shown, setShown] = useState(false);
  const [graded, setGraded] = useState<boolean | null>(null);
  const [finished, setFinished] = useState(false);

  const start = () => { setErr(false); setQs(null); load().then((q) => setQs(q), () => setErr(true)); };
  useEffect(() => { start(); return () => stop(); }, []);

  if (err) return <Screen><TopBar title={title} onBack={onBack} /><P>Couldn't load this check. Check the internet and try again.</P><Btn label="Try again" onPress={start} isDefault /></Screen>;
  if (!qs) return <Screen><TopBar title={title} onBack={onBack} /><P>Getting your questions ready…</P></Screen>;
  if (!qs.length) return <Screen><TopBar title={title} onBack={onBack} /><P>No questions for this one yet.</P><Btn label="Back" onPress={onBack} isDefault /></Screen>;

  const score = right / qs.length;
  if (finished) {
    const passed = score >= PASS;
    return (
      <Screen>
        <TopBar title={title} />
        <View style={{ alignItems: 'center', gap: 18, paddingTop: 30 }}>
          <Text style={{ fontSize: 80 }}>{passed ? '🌟' : '🌱'}</Text>
          <Text style={[disp(), { fontSize: 52, color: C.ink }]}>{right} of {qs.length}</Text>
          <P size={24} color={C.ink}>{passed ? 'MashaAllah! You passed.' : 'Not yet. That\'s how learning works. Let\'s practice this part.'}</P>
          <View style={{ flexDirection: 'row', gap: 14, marginTop: 10 }}>
            <Btn big label={passed ? passLabel : 'Practice it'} onPress={() => onDone(score)} isDefault />
            {!passed ? <Btn big kind="ghost" label="Try again" onPress={() => { setI(0); setRight(0); setPicked(null); setShown(false); setGraded(null); setFinished(false); start(); }} /> : null}
          </View>
        </View>
      </Screen>
    );
  }

  const q = qs[i];
  const answered = q.kind === 'mc' ? picked !== null : graded !== null;
  const next = () => {
    stop();
    setPicked(null); setShown(false); setGraded(null);
    if (i + 1 >= qs.length) setFinished(true); else setI(i + 1);
  };

  return (
    <Screen>
      <TopBar title={title} onBack={onBack} right={<Text style={[sans(700), { fontSize: 20, color: C.ink2 }]}>{i + 1} / {qs.length}</Text>} />
      <Bar value={i / qs.length} />
      {intro && i === 0 && !answered ? <P>{intro}</P> : null}
      <H size={30}>{q.prompt}</H>

      {q.kind === 'mc' ? (
        <>
          {q.show ? (
            <Paper style={{ alignItems: 'center', paddingVertical: 30 }}>
              {q.show.tajweed ? <Tajweed markup={q.show.text} size={84} only={q.show.only} /> : <Arabic size={q.show.text.length <= 3 ? 120 : 84}>{q.show.text}</Arabic>}
            </Paper>
          ) : null}
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 16 }}>
            {q.options.map((o, k) => {
              const state = picked === null ? 'idle' : k === q.answer ? 'right' : k === picked ? 'wrong' : 'idle';
              return (
                <Pressable key={k} {...tvTile(k === 0)} accessibilityRole="button" accessibilityLabel={o.label}
                  onPress={() => {
                    if (picked !== null) return;
                    setPicked(k);
                    if (k === q.answer) setRight((r) => r + 1);
                    if (q.after?.audio) play(q.after.audio);
                    else if (q.after?.letter != null) playLetter(q.after.letter, LETTERS[q.after.letter].ch);
                  }}
                  style={({ focused, hovered }: any) => ({
                    flexBasis: '47%', flexGrow: 1, minHeight: o.arabic ? 130 : 88, borderRadius: 24, alignItems: 'center', justifyContent: 'center', padding: 14,
                    backgroundColor: state === 'right' ? C.goodTint : state === 'wrong' ? C.badTint : o.arabic ? C.paper : C.panel,
                    borderWidth: 4, borderColor: state === 'right' ? C.good : state === 'wrong' ? C.bad : focused || hovered ? C.gold : 'transparent', outlineStyle: 'none',
                  } as any)}>
                  {o.arabic
                    ? <Arabic size={72} color={state === 'idle' ? C.paperInk : C.ink}>{o.label}</Arabic>
                    : <Text style={[sans(700), { fontSize: 26, color: C.ink }]}>{o.label}</Text>}
                </Pressable>
              );
            })}
          </View>
          {picked !== null ? (
            <View style={{ gap: 12 }}>
              <P size={22} color={picked === q.answer ? C.good : C.bad}>
                {picked === q.answer ? 'Correct!' : `It's ${q.options[q.answer].label}.`}{q.explain ? ' ' + q.explain : ''}
              </P>
              <View style={{ flexDirection: 'row', gap: 14 }}>
                <Btn big label={i + 1 >= qs.length ? 'See result' : 'Next'} onPress={next} isDefault />
                {q.after?.audio ? <Btn big kind="ghost" icon="🔊" label="Hear it" onPress={() => play(q.after!.audio!)} /> : null}
                {q.after?.letter != null ? <Btn big kind="ghost" icon="🔊" label="Hear it" onPress={() => playLetter(q.after!.letter!, LETTERS[q.after!.letter!].ch)} /> : null}
              </View>
            </View>
          ) : null}
        </>
      ) : (
        <>
          <Paper style={{ alignItems: 'center', minHeight: 180, justifyContent: 'center' }}>
            {q.hidden && !shown
              ? <Text style={[sans(600), { fontSize: 26, color: C.paperInk2 }]}>Ayah {q.ayah.number} is hidden. Recite it, then tap Show.</Text>
              : <Tajweed markup={q.ayah.tajweed} size={52} colors={false} />}
          </Paper>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 14 }}>
            {q.hidden && !shown ? <Btn big label="Show" onPress={() => setShown(true)} isDefault /> : null}
            {q.audio && (!q.hidden || shown) ? <Btn big kind="ghost" icon="🔊" label="Play it" onPress={() => play(q.audio!)} /> : null}
          </View>
          {(!q.hidden || shown) && graded === null ? (
            <View style={{ flexDirection: 'row', gap: 14 }}>
              <Btn big kind="good" label="I got it right" onPress={() => { setGraded(true); setRight((r) => r + 1); }} flex isDefault={!q.hidden} />
              <Btn big kind="ghost" label="Not yet" onPress={() => setGraded(false)} flex />
            </View>
          ) : null}
          {graded !== null ? <Btn big label={i + 1 >= qs.length ? 'See result' : 'Next'} onPress={next} isDefault /> : null}
        </>
      )}
    </Screen>
  );
}
