import { assertCurrent } from './core';
import { expenseSchema, type ExpenseForm } from '@/lib/validators';
import { atomic, serviceContext, newId, stamped, type ServiceContext } from './core';
import type { Expense } from '@/lib/types';
export async function saveExpense(
  input: ExpenseForm,
  id?: string,
  context?: ServiceContext,
  expectedUpdatedAt?: Date,
) {
  const parsed = expenseSchema.parse(input),
    ctx = serviceContext(context),
    recordId = id || newId(ctx.db, 'expenses');
  return atomic(ctx, async (u) => {
    const old = await u.get('expenses', recordId);
    assertCurrent(old, id, expectedUpdatedAt);
    const next = stamped<Expense>(parsed, recordId, u.now, old);
    u.put('expenses', recordId, next);
    u.audit(
      'expense',
      recordId,
      old,
      next,
      `${old ? 'Updated' : 'Created'} expense: ${next.description}`,
    );
    return next;
  });
}
export async function deleteExpense(id: string, context?: ServiceContext) {
  const ctx = serviceContext(context);
  return atomic(ctx, async (u) => {
    const old = await u.get('expenses', id);
    if (!old) throw new Error('Expense no longer exists.');
    u.remove('expenses', id);
    u.audit('expense', id, old, null, `Deleted expense: ${old.description}`);
  });
}
