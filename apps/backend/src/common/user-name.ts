export type UserName = {
  firstName: string;
  lastName: string;
  middleName: string | null;
};

export const USER_NAME_SELECT = {
  firstName: true,
  lastName: true,
  middleName: true,
} as const;

export function userDisplayName(user: UserName) {
  return [user.lastName, user.firstName, user.middleName]
    .filter(Boolean)
    .join(' ');
}
