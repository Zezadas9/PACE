/** Uma pessoa da equipa: um disco com as iniciais, e um visto se já fez hoje. */

import type { ReactElement } from 'react';
import { initials } from '../../core/utils/format';
import type { TeamMember } from '../../domain/team';
import { Icon } from '../../ui/Icon';

/** A ordem é a de entrada, por isso cada pessoa fica sempre com a mesma cor. */
const TONES = ['violet', 'coral', 'teal', 'gold', 'blue', 'pink'] as const;

export function Person({ member, index }: { member: TeamMember; index: number }): ReactElement {
  return (
    <span
      className="person" data-tone={TONES[index % TONES.length]}
      data-done={String(member.done)} data-paused={String(member.paused)} aria-hidden="true"
    >
      {initials(member.nick)}
      {member.done ? <i><Icon name="check" /></i> : null}
    </span>
  );
}
