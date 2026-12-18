// Avviso a comparsa per ogni aggiornamento (richiesta, ordine, consegna) con l'app aperta. Montato nella radice (`_layout.tsx`) fuori dal Stack: si vede sopra
// qualunque schermata, anche sopra le intestazioni. Si chiude da solo dopo qualche secondo, con un tocco porta alla richiesta o all'ordine, con "×" si scarta.
// Se ne arrivano più di uno, il nuovo prende il posto del vecchio.
import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { apriDaLink, ascoltaAvvisi, type AvvisoApp, type RuoloPush } from '@/notifiche';
import { FONT, RAGGIO, useTema } from '@/tema';

const DURATA_MS = 6000;

export function AvvisoInApp({ ruolo }: { ruolo: RuoloPush }) {
  const { c } = useTema();
  const margini = useSafeAreaInsets();
  const [avviso, setAvviso] = useState<AvvisoApp | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const smonta = ascoltaAvvisi((a) => {
      if (timer.current) clearTimeout(timer.current);
      setAvviso(a);
      timer.current = setTimeout(() => setAvviso(null), DURATA_MS);
    });
    return () => {
      smonta();
      if (timer.current) clearTimeout(timer.current);
    };
  }, []);

  if (!avviso) return null;
  const chiudi = () => {
    if (timer.current) clearTimeout(timer.current);
    setAvviso(null);
  };
  return (
    // `box-none`: fuori dalla scheda i tocchi passano alla schermata sotto.
    <View pointerEvents="box-none" style={[stili.contenitore, { top: margini.top + 8 }]}>
      <Pressable
        accessibilityRole="alert"
        accessibilityLabel={`${avviso.titolo}. ${avviso.corpo}`}
        onPress={() => {
          chiudi();
          apriDaLink(avviso.link, ruolo);
        }}
        style={[stili.scheda, { backgroundColor: c.superficie, borderColor: c.bordo, borderLeftColor: c.accento }]}
      >
        <View style={stili.testi}>
          {avviso.titolo ? (
            <Text numberOfLines={1} style={[stili.titolo, { color: c.testo }]}>
              {avviso.titolo}
            </Text>
          ) : null}
          {avviso.corpo ? (
            <Text numberOfLines={3} style={[stili.corpo, { color: c.grigio }]}>
              {avviso.corpo}
            </Text>
          ) : null}
        </View>
        <Pressable accessibilityRole="button" accessibilityLabel="Chiudi avviso" hitSlop={12} onPress={chiudi}>
          <Text style={[stili.chiudi, { color: c.grigio }]}>×</Text>
        </Pressable>
      </Pressable>
    </View>
  );
}

const stili = StyleSheet.create({
  contenitore: { position: 'absolute', left: 12, right: 12, zIndex: 1000, elevation: 1000 },
  scheda: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    padding: 14,
    borderRadius: RAGGIO,
    borderWidth: 1,
    borderLeftWidth: 5,
    shadowColor: '#000',
    shadowOpacity: 0.18,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 8,
  },
  testi: { flex: 1, gap: 2 },
  titolo: { fontFamily: FONT.titolo, fontSize: 15 },
  corpo: { fontFamily: FONT.testo, fontSize: 14, lineHeight: 19 },
  chiudi: { fontFamily: FONT.testoForte, fontSize: 24, lineHeight: 24 },
});
