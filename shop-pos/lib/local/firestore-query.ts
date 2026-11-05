import { where, orderBy, limit, type QueryConstraint } from 'firebase/firestore';
import type { Constraint } from './protocol';
export function firestoreConstraints(constraints: Constraint[]): QueryConstraint[] {
  return constraints.map((c) =>
    c.type === 'where'
      ? where(c.field, c.op, c.value)
      : c.type === 'order'
        ? orderBy(c.field, c.direction)
        : limit(c.count),
  );
}
