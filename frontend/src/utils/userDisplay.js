/**
 * Formats display name, first name, email, and initials from a Supabase Auth user object.
 */
export function getUserDisplay(user) {
  const email = user?.email || '';
  const metadataName = user?.user_metadata?.full_name?.trim();
  const displayName = metadataName || (email ? email.split('@')[0] : 'Nexa User');
  const parts = displayName.split(/\s+/).filter(Boolean);
  const firstName = parts[0] || 'User';

  let initials = 'NU';
  if (parts.length >= 2) {
    initials = `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  } else if (displayName.length >= 2) {
    initials = displayName.slice(0, 2).toUpperCase();
  } else if (displayName.length === 1) {
    initials = displayName.toUpperCase();
  }

  return {
    displayName,
    firstName,
    email,
    initials,
    isEmailVerified: Boolean(user?.email_confirmed_at),
  };
}
