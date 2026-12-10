// Retailer logos, overlapping, with "+N" past `max`.

import type { Retailer } from '@rc/dc/model';
import {
  Avatar,
  AvatarFallback,
  AvatarGroup,
  AvatarGroupCount,
  AvatarImage,
} from '@rc/ui/components/avatar';
import { retailerInitials } from '../lib/retailers.ts';

interface Props {
  retailers: Retailer[];
  max: number;
}

export const RetailerLogos = ({ retailers, max }: Props) => {
  const shown = retailers.slice(0, max);
  const more = retailers.length - shown.length;
  return (
    <AvatarGroup>
      {shown.map((r) => (
        <Avatar key={r.slug} title={r.name}>
          <AvatarImage src={r.imageUrl} alt={r.name} />
          <AvatarFallback>{retailerInitials(r.name)}</AvatarFallback>
        </Avatar>
      ))}
      {more > 0 && <AvatarGroupCount>+{more}</AvatarGroupCount>}
    </AvatarGroup>
  );
};
