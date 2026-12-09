import { describe, expect, it } from 'vitest';
import { createDemoBaselineState } from '../data/scenarios';
import { getNetAvailableQty, validateOrderDraft } from '../engine/coordinationEngine';
import {
  sanitizeText,
  validateCityQuery,
  validateEmailInput,
  validatePromptInput,
  validateQuantityInput,
} from '../services/validators';

describe('Security Input Validators & Stock Invariants', () => {
  it('strips <script> tags, HTML markup, and control characters safely', () => {
    const dirty = '  <script>alert(1)</script><b>Cedar</b>\u0007 Point   ';
    expect(sanitizeText(dirty, 100)).toBe('Cedar Point');
  });

  it('rejects negative, zero, non-integer, and overflow quantities', () => {
    expect(validateQuantityInput(-5, 100).ok).toBe(false);
    expect(validateQuantityInput(0, 100).ok).toBe(false);
    expect(validateQuantityInput(2.5, 100).ok).toBe(false);
    expect(validateQuantityInput(101, 100).ok).toBe(false);
    expect(validateQuantityInput(25, 100)).toEqual({ ok: true, value: 25 });
  });

  it('prevents supply order requests exceeding net available stock', () => {
    const state = createDemoBaselineState();
    const supplier = state.suppliers.find((s) => s.id === 'SUP-01');
    const water = state.inventory.find((i) => i.id === 'INV-01')!;
    const net = getNetAvailableQty(water);

    expect(validateOrderDraft(supplier, [{ item: water, quantity: net }], state.feeds).valid).toBe(
      true,
    );
    const over = validateOrderDraft(supplier, [{ item: water, quantity: net + 1 }], state.feeds);
    expect(over.valid).toBe(false);
    expect(over.errors[0]).toContain('exceeds net available stock');
  });

  it('validates AI prompts, city queries, and email inputs', () => {
    expect(validatePromptInput('   ').ok).toBe(false);
    expect(validatePromptInput('<script>x</script>Check roads').ok).toBe(true);
    expect(validateCityQuery('a').ok).toBe(false);
    expect(validateCityQuery('Chennai').ok).toBe(true);
    expect(validateEmailInput('not-an-email').ok).toBe(false);
    expect(validateEmailInput('maya@reliefgrid.org').ok).toBe(true);
  });
});
