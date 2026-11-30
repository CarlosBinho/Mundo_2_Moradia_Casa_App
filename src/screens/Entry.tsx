import React, { useRef, useState } from 'react';
import { Text, View } from 'react-native';
import { showAlert } from '@/ui/alert';
import { useAuth } from '@/contexts/AuthContext';
import { Button, ErrorText, Field, IconTile, Page, Row, Section, useTheme } from '@/ui/kit';
import { AppMark } from '@/ui/AppMark';
import * as houses from '@/services/houseService';
import { newRequestId } from '@/services/api';
export function Entry() {
  const { styles } = useTheme();
  const auth = useAuth();
  const [mode, setMode] = useState<'welcome' | 'login' | 'signup' | 'reset'>('welcome');
  const [email, setEmail] = useState(''),
    [password, setPassword] = useState(''),
    [name, setName] = useState(''),
    [busy, setBusy] = useState(false),
    [error, setError] = useState<string | null>(null),
    [notice, setNotice] = useState('');
  const lock = useRef(false);
  const change = (m: typeof mode) => {
    if (lock.current) return;
    setMode(m);
    setError(null);
    setNotice('');
  };
  async function submit() {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setError(null);
    try {
      if (mode === 'signup') await auth.signUp(email, password, name);
      else if (mode === 'login') await auth.signIn(email, password);
      else {
        await auth.resetPassword(email);
        setNotice('Se o e-mail estiver cadastrado, você receberá as orientações.');
      }
    } catch (e) {
      setError((e as Error).message);
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  if (mode === 'welcome')
    return (
      <Page
        title={'Sua casa,\nno mesmo ritmo.'}
        subtitle="Contas claras e mais espaço para conviver."
        hero={
          <View style={{ marginBottom: 24 }}>
            <AppMark size={80} />
          </View>
        }
      >
        <View style={{ gap: 22, marginVertical: 24 }}>
          {(
            [
              [
                'wallet',
                'Contas claras',
                'Veja o que falta pagar, para quem e o que já foi registrado.',
              ],
              ['check', 'Tarefas divididas', 'Rodízio automático, sem precisar perguntar.'],
              ['cart', 'Compras em dia', 'Uma lista só para toda a casa.'],
            ] as const
          ).map(([icon, title, text]) => (
            <View key={title} style={[styles.row, { justifyContent: 'flex-start', gap: 16 }]}>
              <IconTile icon={icon} size={44} />
              <View style={{ flex: 1 }}>
                <Text style={styles.heading}>{title}</Text>
                <Text style={styles.sub}>{text}</Text>
              </View>
            </View>
          ))}
        </View>
        <Button title="Criar minha conta" onPress={() => change('signup')} />
        <Button title="Já tenho uma conta" plain onPress={() => change('login')} />
        <ErrorText message={auth.error} />
      </Page>
    );
  return (
    <Page
      title={
        mode === 'signup'
          ? 'Vamos começar?'
          : mode === 'login'
            ? 'Bom ter você aqui'
            : 'Recuperar senha'
      }
      back={() => change('welcome')}
    >
      {mode === 'signup' && (
        <Field label="Seu nome" value={name} onChangeText={setName} maxLength={80} />
      )}
      <Field
        label="E-mail"
        value={email}
        onChangeText={setEmail}
        keyboardType="email-address"
        autoCapitalize="none"
        autoComplete="email"
      />
      {mode !== 'reset' && (
        <Field
          label="Senha"
          value={password}
          onChangeText={setPassword}
          secureTextEntry
          autoCapitalize="none"
        />
      )}
      <ErrorText message={error} />
      {!!notice && <Text style={styles.sub}>{notice}</Text>}
      <Button
        title={
          busy
            ? 'Aguarde…'
            : mode === 'signup'
              ? 'Criar conta'
              : mode === 'login'
                ? 'Entrar'
                : 'Enviar orientações'
        }
        disabled={busy}
        onPress={() => void submit()}
      />
      {mode === 'login' && (
        <Button title="Esqueci minha senha" plain onPress={() => change('reset')} />
      )}
      <Button
        title={mode === 'login' ? 'Não tenho conta — criar conta' : 'Já tenho conta — entrar'}
        plain
        disabled={busy}
        onPress={() => change(mode === 'login' ? 'signup' : 'login')}
      />
    </Page>
  );
}
export function HouseEntry({ onReady }: { onReady: () => Promise<void> }) {
  const { user, signOut, deleteAccount } = useAuth();
  const [mode, setMode] = useState<'choice' | 'create' | 'join'>('choice');
  const [value, setValue] = useState(''),
    [busy, setBusy] = useState(false),
    [error, setError] = useState<string | null>(null),
    [deleting, setDeleting] = useState(false),
    [needsPassword, setNeedsPassword] = useState(false),
    [password, setPassword] = useState('');
  const request = useRef(newRequestId()),
    lock = useRef(false);
  function change(m: typeof mode) {
    setMode(m);
    setValue('');
    setError(null);
    request.current = newRequestId();
  }
  async function submit() {
    if (lock.current || !user) return;
    lock.current = true;
    setBusy(true);
    setError(null);
    try {
      if (mode === 'create') await houses.createHouse(user.uid, value, request.current);
      else await houses.joinHouseByCode(user.uid, value, request.current);
      await onReady();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
      lock.current = false;
    }
  }
  async function handleDeleteAccount() {
    if (deleting) return;
    setDeleting(true);
    setError(null);
    try {
      await deleteAccount(needsPassword ? password : undefined);
    } catch (e) {
      const err = e as { code?: string; message?: string };
      if (err.code === 'auth/requires-recent-login') {
        setNeedsPassword(true);
      }
      setError(err.message || 'Não foi possível excluir a conta.');
    } finally {
      setDeleting(false);
    }
  }
  return (
    <Page
      title={
        mode === 'choice'
          ? 'Qual é a sua casa?'
          : mode === 'create'
            ? 'Criar minha casa'
            : 'Entrar na casa'
      }
      back={mode !== 'choice' ? () => change('choice') : undefined}
    >
      {mode === 'choice' ? (
        <>
          <Section>
            <Row
              icon="house"
              title="Criar uma casa"
              subtitle="Comece um grupo e convide quem mora com você."
              onPress={() => change('create')}
            />
            <Row
              icon="key"
              iconColor="#636369"
              title="Tenho um código de convite"
              subtitle="Entre usando o código compartilhado pela sua casa."
              onPress={() => change('join')}
            />
          </Section>
          <Section header="Conta">
            <Row
              title="Sair da conta"
              chevron={false}
              onPress={() => void signOut().catch((e) => setError(e.message))}
            />
            {!needsPassword && (
              <Row
                title={deleting ? 'Excluindo conta…' : 'Excluir minha conta'}
                destructive
                onPress={
                  deleting
                    ? undefined
                    : () => {
                        setError(null);
                        showAlert(
                          'Excluir sua conta?',
                          'Esta ação é permanente. Seu acesso ao aplicativo será removido.',
                          [
                            { text: 'Cancelar', style: 'cancel' },
                            {
                              text: 'Excluir conta',
                              style: 'destructive',
                              onPress: () => void handleDeleteAccount(),
                            },
                          ],
                        );
                      }
                }
              />
            )}
          </Section>
          {needsPassword && (
            // Por segurança, o sistema pode pedir a senha de novo antes de excluir.
            <Section
              header="Confirme para excluir a conta"
              footer="Por segurança, digite sua senha novamente."
            >
              <View style={{ padding: 16, gap: 12 }}>
                <Field
                  label="Senha"
                  value={password}
                  onChangeText={setPassword}
                  secureTextEntry
                  autoCapitalize="none"
                />
                <Button
                  title={deleting ? 'Excluindo conta…' : 'Excluir minha conta'}
                  danger
                  disabled={deleting || !password}
                  onPress={() => void handleDeleteAccount()}
                />
                <Button
                  title="Cancelar"
                  plain
                  disabled={deleting}
                  onPress={() => {
                    setNeedsPassword(false);
                    setPassword('');
                    setError(null);
                  }}
                />
              </View>
            </Section>
          )}
        </>
      ) : (
        <>
          <Field
            label={mode === 'create' ? 'Nome da casa' : 'Código de convite'}
            value={value}
            maxLength={mode === 'create' ? 50 : 12}
            autoCapitalize={mode === 'join' ? 'characters' : 'sentences'}
            onChangeText={(v) => {
              setValue(v);
              request.current = newRequestId();
            }}
          />
          <Button
            title={busy ? 'Aguarde…' : mode === 'create' ? 'Criar casa' : 'Entrar com código'}
            disabled={busy}
            onPress={() => void submit()}
          />
        </>
      )}
      <ErrorText message={error} />
    </Page>
  );
}
