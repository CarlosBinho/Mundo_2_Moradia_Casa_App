import { ShoppingItemStatus } from '@/types/shopping';

describe('Regras do Módulo de Compras Compartilhadas (E2.4)', () => {
  function canTransition(current: ShoppingItemStatus, next: ShoppingItemStatus): boolean {
    if (current === 'pending' && next === 'in_cart') return true;
    if (current === 'in_cart' && (next === 'bought' || next === 'pending')) return true;
    if (current === 'bought' && next === 'pending') return true;
    return false;
  }

  test('Permite transição válida de Pendente para No Carrinho', () => {
    expect(canTransition('pending', 'in_cart')).toBe(true);
  });

  test('Permite transição válida de No Carrinho para Comprado', () => {
    expect(canTransition('in_cart', 'bought')).toBe(true);
  });

  test('Permite transição de No Carrinho de volta para Pendente', () => {
    expect(canTransition('in_cart', 'pending')).toBe(true);
  });

  test('Permite comprar novamente (Comprado de volta para Pendente)', () => {
    expect(canTransition('bought', 'pending')).toBe(true);
  });

  test('Bloqueia transição inválida direta de Pendente para Comprado', () => {
    expect(canTransition('pending', 'bought')).toBe(false);
  });

  test('Valida regras de quantidade e limites de caracteres', () => {
    const validateItem = (name: string, quantity: number) => {
      if (!name || name.trim().length === 0) return 'Nome obrigatório';
      if (name.length > 80) return 'Nome muito longo';
      if (quantity < 1 || !Number.isInteger(quantity)) return 'Quantidade inválida';
      return null;
    };

    expect(validateItem('Arroz 5kg', 2)).toBeNull();
    expect(validateItem('', 1)).toBe('Nome obrigatório');
    expect(validateItem('Café', 0)).toBe('Quantidade inválida');
    expect(validateItem('A'.repeat(81), 1)).toBe('Nome muito longo');
  });
});
