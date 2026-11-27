import { describe, expect, it } from 'vitest';
import { calculateOrder, type CartItem } from './store';
function item(type: string, price = 2070): CartItem { return { product: { id: 'test', title: 'Товар', description: '', price, type, category: 'Штани', sizes: ['S','M','L','XL'], images: [], active: true, is_sample: false, created_at: '' }, size: 'M', quantity: 1 }; }
describe('Store payment policies', () => {
  it('charges no advance for cash on delivery', () => expect(calculateOrder([item('stock')], { stock: 'cod', preorder: 'half' }).advance).toBe(0));
  it('charges 150 UAH stock advance and leaves the rest on receipt', () => expect(calculateOrder([item('stock')], { stock: 'advance', preorder: 'half' })).toMatchObject({ advance: 150, balance: 1920, total: 2070 }));
  it('charges 50% preorder advance', () => expect(calculateOrder([item('preorder',2000)], { stock: 'cod', preorder: 'half' }).advance).toBe(1000));
  it('discounts full preorder payment by 150 UAH', () => expect(calculateOrder([item('preorder',2000)], { stock: 'cod', preorder: 'full' })).toMatchObject({ discount: 150, total: 1850, advance: 1850 }));
  it('keeps mixed cart payments separate', () => expect(calculateOrder([item('stock'),item('preorder',2000)], { stock: 'advance', preorder: 'full' })).toMatchObject({ total: 3920, advance: 2000, balance: 1920, discount: 150 }));
});