import React from 'react';
import { render, fireEvent, waitFor } from '@testing-library/react-native';
import { Entry } from '../Entry';
jest.setTimeout(60000);
jest.mock('@/ui/DesignIcon', () => ({ DesignIcon: () => null }));
const mockSignIn = jest.fn();
const mockSignUp = jest.fn();
jest.mock('@/contexts/AuthContext', () => ({
  useAuth: () => ({
    signIn: mockSignIn,
    signUp: mockSignUp,
    error: null,
    resetPassword: jest.fn(),
  }),
}));
jest.mock('@/services/houseService', () => ({}));
jest.mock('@/services/api', () => ({ newRequestId: () => 'test-id' }));
jest.mock(
  'react-native-safe-area-context',
  () => jest.requireActual('react-native-safe-area-context/jest/mock').default,
);
beforeEach(() => jest.clearAllMocks());
test('login envia credenciais e mostra falha sem falso sucesso', async () => {
  mockSignIn.mockRejectedValue(new Error('E-mail ou senha incorretos.'));
  const ui = render(<Entry />);
  fireEvent.press(ui.getByText('Já tenho uma conta'));
  fireEvent.changeText(ui.getByLabelText('E-mail'), 'ana@example.test');
  fireEvent.changeText(ui.getByLabelText('Senha'), 'incorreta');
  fireEvent.press(ui.getByText('Entrar'));
  await waitFor(() => expect(ui.getByText('E-mail ou senha incorretos.')).toBeTruthy());
  expect(mockSignIn).toHaveBeenCalledWith('ana@example.test', 'incorreta');
  expect(ui.getByLabelText('E-mail').props.value).toBe('ana@example.test');
});
test('envio duplo não cria duas contas', async () => {
  let finish: () => void = () => {};
  mockSignUp.mockImplementation(
    () =>
      new Promise<void>((resolve) => {
        finish = resolve;
      }),
  );
  const ui = render(<Entry />);
  fireEvent.press(ui.getByText('Criar minha conta'));
  fireEvent.changeText(ui.getByLabelText('Seu nome'), 'Ana');
  fireEvent.changeText(ui.getByLabelText('E-mail'), 'ana@example.test');
  fireEvent.changeText(ui.getByLabelText('Senha'), 'Demo123!');
  fireEvent.press(ui.getByText('Criar conta'));
  fireEvent.press(ui.getByText('Aguarde…'));
  expect(mockSignUp).toHaveBeenCalledTimes(1);
  finish();
  await waitFor(() => expect(ui.getByText('Criar conta')).toBeTruthy());
});

test('permite alternar login e cadastro e voltar sem enviar credenciais', () => {
  const ui = render(<Entry />);
  fireEvent.press(ui.getByText('Já tenho uma conta'));
  fireEvent.changeText(ui.getByLabelText('E-mail'), 'ana@example.test');
  expect(ui.getByLabelText('Voltar')).toBeTruthy();
  fireEvent.press(ui.getByText('Não tenho conta — criar conta'));
  expect(ui.getByLabelText('Seu nome')).toBeTruthy();
  expect(ui.getByLabelText('E-mail').props.value).toBe('ana@example.test');
  fireEvent.press(ui.getByText('Já tenho conta — entrar'));
  expect(ui.queryByLabelText('Seu nome')).toBeNull();
  fireEvent.press(ui.getByLabelText('Voltar'));
  expect(ui.getByText('Criar minha conta')).toBeTruthy();
  expect(mockSignIn).not.toHaveBeenCalled();
  expect(mockSignUp).not.toHaveBeenCalled();
});
