import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { Platform } from 'react-native';
import { showAlert } from '@/ui/alert';
import * as Notifications from 'expo-notifications';
import { useAuth } from '@/contexts/AuthContext';
import { useSession } from './Session';
import * as nudgeService from '@/services/nudgeService';
import { Nudge, NudgeKind } from '@/types/nudge';
import { HouseMember } from '@/types/house';

const NudgesContext = createContext<Nudge[]>([]);

/** Lembretes que o usuário recebeu e ainda não abriu. */
export function useNudges() {
  return useContext(NudgesContext);
}

/**
 * Acompanha os lembretes recebidos enquanto o app está aberto. Quando chega um novo,
 * mostra uma notificação local na hora; os demais aparecem no Início.
 */
export function NudgesProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const { house, members } = useSession();
  const [nudges, setNudges] = useState<Nudge[]>([]);
  const uid = user?.uid;

  useEffect(() => {
    if (!uid) return;
    return nudgeService.subscribeNudges(
      uid,
      house.id,
      (all, added) => {
        setNudges(all);
        if (Platform.OS === 'web') return;
        for (const n of added) {
          const sender = members.find((m) => m.userId === n.fromUserId)?.displayName;
          const text = nudgeService.describeNudge(n, sender?.split(' ')[0]);
          // Normalmente a notificação do servidor já chegou. Se não chegar em alguns
          // segundos (ex.: Expo Go, sem permissão), mostra uma local para não perder o aviso.
          setTimeout(() => {
            Notifications.getPresentedNotificationsAsync()
              .then((shown) => {
                if (shown.some((x) => x.request.content.data?.nudgeId === n.id)) return;
                return Notifications.scheduleNotificationAsync({
                  content: {
                    title: text.title,
                    body: text.body,
                    data: { nudgeId: n.id, kind: n.kind, refId: n.refId, houseId: n.houseId },
                  },
                  trigger: null,
                });
              })
              .catch(() => {});
          }, 4000);
        }
      },
      // Sem regras publicadas ou sem rede: o app segue funcionando, só sem lembretes.
      () => setNudges([]),
    );
    // members só é usado para o nome no aviso; não precisa reabrir a escuta quando muda.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [uid, house.id]);

  return <NudgesContext.Provider value={nudges}>{children}</NudgesContext.Provider>;
}

export type NudgeTarget = { kind: NudgeKind; refId: string; title: string };

/**
 * Enviar um lembrete: pergunta em alerta do sistema se o nome de quem envia aparece.
 * `wasSent` informa se já foi enviado (nesta sessão) para mostrar "Lembrado" na tela.
 */
export function useNudgeSender() {
  const { user } = useAuth();
  const { house } = useSession();
  const [sent, setSent] = useState<Record<string, true>>({});
  const key = (refId: string, toUserId: string) => `${refId}:${toUserId}`;

  const send = useCallback(
    async (target: NudgeTarget, to: HouseMember, anonymous: boolean) => {
      const first = to.displayName.split(' ')[0];
      try {
        await nudgeService.sendNudge({
          houseId: house.id,
          fromUserId: user!.uid,
          senderName: user?.displayName?.split(' ')[0],
          toUserId: to.userId,
          anonymous,
          ...target,
        });
        setSent((s) => ({ ...s, [key(target.refId, to.userId)]: true }));
      } catch (e) {
        if (e instanceof nudgeService.AlreadyNudgedError) {
          setSent((s) => ({ ...s, [key(target.refId, to.userId)]: true }));
          showAlert('Lembrete já enviado', `${first} já recebeu um lembrete sobre isso hoje.`);
        } else {
          showAlert('Não foi possível enviar', (e as Error).message);
        }
      }
    },
    [house.id, user],
  );

  const ask = useCallback(
    (target: NudgeTarget, to: HouseMember) => {
      const first = to.displayName.split(' ')[0];
      showAlert(
        `Lembrar ${first}?`,
        `${first} recebe um aviso sobre “${target.title}”. Você escolhe se seu nome aparece.`,
        [
          { text: 'Enviar com meu nome', onPress: () => void send(target, to, false) },
          { text: 'Enviar sem meu nome', onPress: () => void send(target, to, true) },
          { text: 'Cancelar', style: 'cancel' },
        ],
      );
    },
    [send],
  );

  const wasSent = (refId: string, toUserId: string) => !!sent[key(refId, toUserId)];
  return { ask, wasSent };
}
