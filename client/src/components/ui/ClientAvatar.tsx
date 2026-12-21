import { Avatar, type AvatarProps } from './Avatar';

/** What the API sends about a client's optional profile photo: when it was last changed (null / missing = no photo). */
export interface AvatarOwner {
  id: string;
  firstName?: string | null;
  lastName?: string | null;
  avatarUpdatedAt?: string | null;
}

/** GET /api/avatars/:id — the client and the team only; the version changes with every new photo. */
export const avatarUrl = (u: Pick<AvatarOwner, 'id' | 'avatarUpdatedAt'>) => (u.avatarUpdatedAt ? `/api/avatars/${encodeURIComponent(u.id)}?v=${Date.parse(u.avatarUpdatedAt) || 0}` : null);

/** The client's profile photo, else the initials. Lists carry `avatarUpdatedAt`, so nothing is requested without a photo. */
export const ClientAvatar = ({ client, ...rest }: { client: AvatarOwner } & Omit<AvatarProps, 'name' | 'src'>) => (
  <Avatar name={`${client.firstName ?? ''} ${client.lastName ?? ''}`.trim()} src={avatarUrl(client)} {...rest} />
);
